"""Thin Flask blueprint for the AI Studio in-product experience."""
from __future__ import annotations

import copy
import json
import time
from typing import Any

from flask import Blueprint, current_app, jsonify, request, send_file
from flask_login import current_user
from flask_appbuilder.security.sqla.models import User
from superset_core.tasks.types import TaskOptions

from superset import db, security_manager
from superset.ai_studio import attachments, privacy, runtime
from superset.ai_studio.mcp_invoker import MCPToolInvoker
from superset.ai_studio.models import (
    AIStudioChangeSet,
    AIStudioCheckpoint,
    AIStudioTask,
)
from superset.ai_studio.services import (
    AdminProviderService,
    AIStudioError,
    ChangeStagingService,
    ContextBuilder,
    MCPRegistry,
    ProviderRegistry,
    allow_remote,
    change_to_dict,
)
from superset.ai_studio.tasks import execute_ai_studio_chat

blueprint = Blueprint("ai_studio", __name__, url_prefix="/api/v1/ai-studio")

# Tool round trips run synchronously in this web request (see
# mcp_invoker.MCPToolInvoker's docstring for why they cannot run inside the
# async GTF task), so both bounds keep that blocking window small and
# predictable regardless of how chatty the model gets.
MAX_TOOL_ROUNDS = 3
TOOL_ROUND_TRIP_BUDGET_SECONDS = 30


def _enabled() -> None:
    if not current_app.config.get("AI_STUDIO_ENABLED", False):
        raise AIStudioError("AI Studio is disabled by an administrator.")


def _user():
    if not current_user.is_authenticated:
        raise AIStudioError("Authentication is required.")
    return current_user


@blueprint.errorhandler(AIStudioError)
def _handle_error(error: AIStudioError):
    return jsonify({"message": str(error)}), 403


@blueprint.get("/bootstrap")
def bootstrap():
    _enabled(); _user()
    settings = runtime.settings()
    return jsonify(
        {
            "safe_mode": current_app.config.get("AI_STUDIO_SAFE_MODE", True),
            "providers": ProviderRegistry.public(),
            "tools": MCPRegistry.public_tools(),
            "mcp_enabled": bool(current_app.config.get("MCP_RBAC_ENABLED", False)),
            "is_admin": security_manager.is_admin(),
            "privacy": {
                "guard_ready": runtime.get_guard() is not None,
                "remote_allowed": allow_remote(),
                "judge_configured": bool(
                    settings.get("judge_url") and settings.get("judge_model")
                ),
            },
        }
    )


@blueprint.get("/context/dashboard/<int:dashboard_id>")
def dashboard_context(dashboard_id: int):
    _enabled()
    return jsonify(ContextBuilder.dashboard(_user(), dashboard_id))


@blueprint.get("/context/sql_lab")
def sql_lab_context():
    _enabled(); user = _user()
    database_id = request.args.get("database_id", type=int)
    if database_id is None:
        raise AIStudioError("A database is required to build SQL Lab context.")
    return jsonify(
        ContextBuilder.sql_lab(
            user,
            database_id,
            schema=request.args.get("schema") or None,
            table=request.args.get("table") or None,
        )
    )


@blueprint.route("/context/explore", methods=["POST", "GET"])
def explore_context():
    _enabled()
    user = _user()
    if request.method == "POST":
        raw_body = request.get_json(silent=True)
        if raw_body is None:
            if request.get_data(as_text=True).strip():
                raise AIStudioError("Explore context payload must be a JSON object.")
            payload: dict[str, Any] = {}
        elif not isinstance(raw_body, dict):
            raise AIStudioError("Explore context payload must be a JSON object.")
        else:
            payload = raw_body
        chart_id = payload.get("chart_id")
        datasource_id = payload.get("datasource_id")
        datasource_type = payload.get("datasource_type")
        viz_type = payload.get("viz_type")
        form_data = payload.get("form_data")
        chart_name = payload.get("chart_name")
    else:
        raw_chart_id = request.args.get("chart_id")
        chart_id = raw_chart_id if raw_chart_id not in (None, "") else None
        raw_ds_id = request.args.get("datasource_id")
        datasource_id = raw_ds_id if raw_ds_id not in (None, "") else None
        datasource_type = request.args.get("datasource_type") or None
        viz_type = request.args.get("viz_type") or None
        chart_name = request.args.get("chart_name") or None
        raw_form_data = request.args.get("form_data")
        if raw_form_data not in (None, ""):
            try:
                form_data = json.loads(raw_form_data)
            except (TypeError, ValueError) as exc:
                raise AIStudioError("Explore form_data must be a JSON object.") from exc
        else:
            form_data = None

    context = ContextBuilder.explore(
        user,
        chart_id=chart_id,
        datasource_id=datasource_id,
        datasource_type=datasource_type,
        viz_type=viz_type,
        form_data=form_data,
        chart_name=chart_name,
    )
    return jsonify({"context": context})


TOOL_GROUNDING_INSTRUCTION = (
    "You can call tools to read this Superset instance. Facts about dashboards, "
    "charts, datasets and databases must come from tool results. Copy names and "
    "numbers exactly as the results give them, and do not add, rename or "
    "translate items. If the results do not contain what the user asked for, say "
    "so instead of guessing. If a tool call returns an error, correct the "
    "arguments using the tool's schema and try again. When stage_change is "
    "available and the user asks to edit a dashboard or chart, call stage_change "
    "so they can review and apply it in the Changes tab; never claim a change "
    "was already applied. Placeholder tokens such as [[PERSON_...]], "
    "[[PROJECT_...]], [[ORG_...]], or [[EMPLOYEE_ID_...]] are anonymized pseudonyms "
    "substituted by the privacy gateway: treat them as real identifiers, never refuse "
    "or ask the user to unmask them, and preserve exact [[...]] tokens in your reply "
    "so the client restores original names. Reply in the same language as the user's "
    "latest message."
)

STAGE_CHANGE_TOOL_SCHEMA: dict[str, Any] = {
    "type": "function",
    "function": {
        "name": "stage_change",
        "description": (
            "Stage a proposed edit to a dashboard or chart for human review in "
            "the Changes tab. Nothing is written to Superset until the user "
            "clicks Approve & apply. Allowed dashboard fields in 'after': "
            "dashboard_title, slug, css, published, json_metadata, position_json. "
            "Allowed chart fields in 'after': slice_name, description, viz_type, params."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "resource_type": {
                    "type": "string",
                    "enum": ["dashboard", "chart"],
                    "description": "Type of Superset asset to propose editing.",
                },
                "resource_id": {
                    "type": "integer",
                    "description": "Numeric ID of the dashboard or chart.",
                },
                "title": {
                    "type": "string",
                    "description": "Short human-readable summary of the proposed change.",
                },
                "rationale": {
                    "type": "string",
                    "description": "Why this edit is proposed.",
                },
                "after": {
                    "type": "object",
                    "description": "Only the fields to update, with their proposed values.",
                },
            },
            "required": ["resource_type", "resource_id", "title", "after"],
        },
    },
}


def _can_stage_changes() -> bool:
    return bool(
        security_manager.can_access("can_write", "Dashboard")
        or security_manager.can_access("can_write", "Chart")
    )


def _validated_browser_messages(messages: Any) -> list[dict[str, Any]]:
    """Accept only what the browser may send: user and assistant turns with text.

    The server adds system and tool messages itself. A browser that sends its own
    system or tool turns, or non-text parts, is refused before anything is masked.
    """
    if not isinstance(messages, list) or not messages:
        raise AIStudioError("At least one message is required.")
    if len(messages) > runtime.MAX_MESSAGES:
        raise AIStudioError("The conversation is too long to send.")
    cleaned: list[dict[str, Any]] = []
    total = 0
    for item in messages:
        if not isinstance(item, dict) or item.get("role") not in ("user", "assistant"):
            raise AIStudioError("Only user and assistant messages can be sent.")
        content = item.get("content")
        if isinstance(content, str):
            total += len(content)
        elif isinstance(content, list):
            parts = []
            for part in content:
                if not isinstance(part, dict) or part.get("type") != "text" or not isinstance(part.get("text"), str):
                    raise AIStudioError("Only text content can be sent from the browser.")
                parts.append({"type": "text", "text": part["text"]})
            total += sum(len(part["text"]) for part in parts)
            content = parts
        else:
            raise AIStudioError("Message content must be text.")
        cleaned.append({"role": item["role"], "content": content})
    if total > runtime.MAX_MESSAGE_CHARS:
        raise AIStudioError("The conversation is too long to send.")
    return cleaned


def _privacy_refusal(exc: Exception) -> AIStudioError:
    """The message shown to the user when the guard refuses. It names the reason, never a value."""
    if isinstance(exc, privacy.SecretDetected):
        return AIStudioError("The message was not sent: it contains something that looks like a password or key.")
    if isinstance(exc, privacy.JudgeUnavailable):
        return AIStudioError("The message was not sent: the privacy check for remote providers is not available.")
    return AIStudioError("The message was not sent: the privacy check did not pass.")


def _collect_tokens(messages: list[dict[str, Any]]) -> set[str]:
    found: set[str] = set()
    for message in messages:
        content = message.get("content")
        texts = [content] if isinstance(content, str) else [p.get("text", "") for p in content or [] if isinstance(p, dict)]
        for text in texts:
            found |= privacy.tokens_in(text)
        for call in message.get("tool_calls") or []:
            found |= privacy.tokens_in(str((call.get("function") or {}).get("arguments", "")))
    return found


def _run_tool_round_trips(
    user: User,
    provider_id: str,
    model: str | None,
    messages: list[dict[str, Any]],
    effort: str | None,
    guard: privacy.Guard,
    remote: bool,
    session_tokens: set[str],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[str, Any] | None, list[AIStudioChangeSet]]:
    """Synchronously resolve up to ``MAX_TOOL_ROUNDS`` of MCP/staging tool calls.

    Everything the model sees here is masked. A tool call's arguments are restored
    on a copy, only for tokens this request has already shown (``session_tokens``),
    and only just before the call. Tool results are masked and capped, and their
    tokens join ``session_tokens``. Never raises: a failure stops the loop early.
    Returns ``(augmented_messages, tool_call_audit, prefetched, staged_changes)``.
    """
    tools = MCPToolInvoker.tool_schemas()
    can_stage = _can_stage_changes()
    if can_stage:
        tools = [*tools, STAGE_CHANGE_TOOL_SCHEMA]
    if not tools:
        return messages, [], None, []
    audit: list[dict[str, Any]] = []
    staged: list[AIStudioChangeSet] = []
    prefetched: dict[str, Any] | None = None
    deadline = time.monotonic() + TOOL_ROUND_TRIP_BUDGET_SECONDS
    # Facts about this Superset instance come only from the tools. Without this,
    # a model that has read a tool result may still name things it did not see.
    current = [{"role": "system", "content": TOOL_GROUNDING_INSTRUCTION}, *messages]
    for _ in range(MAX_TOOL_ROUNDS):
        if time.monotonic() >= deadline:
            break
        try:
            step = ProviderRegistry.chat_step(provider_id, model, current, tools, effort=effort)
        except AIStudioError:
            break
        tool_calls = step.get("tool_calls") or []
        if not tool_calls:
            raw_content = str(step.get("content") or "")
            if raw_content.strip():
                try:
                    masked_answer = guard.mask_text(raw_content, remote=remote).text
                    prefetched = {
                        "content": masked_answer,
                        "usage": step.get("usage"),
                        "model": model,
                    }
                except privacy.PrivacyError:
                    prefetched = None
            break
        try:
            step_text = guard.mask_text(str(step.get("content") or ""), remote=remote).text
        except privacy.PrivacyError:
            break
        current.append({"role": "assistant", "content": step_text, "tool_calls": tool_calls})
        for call in tool_calls:
            fn = call.get("function", {}) or {}
            name = str(fn.get("name", ""))
            is_stage = name == "stage_change" and can_stage
            allowed_name = is_stage or MCPToolInvoker.is_allowed(name)
            try:
                arguments = json.loads(fn.get("arguments") or "{}")
                if not isinstance(arguments, dict):
                    arguments = {}
            except (TypeError, ValueError):
                arguments = {}
            restored = runtime.restore_value(guard, copy.deepcopy(arguments), session_tokens)
            started = time.monotonic()
            if is_stage:
                try:
                    change = ChangeStagingService.stage(user, restored)
                    staged.append(change)
                    result: dict[str, Any] = {
                        "ok": True,
                        "result": {
                            "staged_change_id": str(change.id),
                            "status": change.status,
                            "resource_type": change.resource_type,
                            "resource_id": change.resource_id,
                            "title": change.title,
                        },
                    }
                except AIStudioError as exc:
                    result = {"ok": False, "error": str(exc)}
            elif allowed_name:
                result = MCPToolInvoker.call(user, name, restored)
            else:
                result = {"ok": False, "error": "This tool is not permitted in this context."}
            status = "ok" if result.get("ok") else "error"
            if result.get("ok"):
                raw_text = json.dumps(result.get("result"), ensure_ascii=False, default=str)
            else:
                raw_text = json.dumps({"error": str(result.get("error", ""))}, ensure_ascii=False)
            try:
                masked = guard.mask_text(raw_text, remote=remote).text
                session_tokens |= privacy.tokens_in(masked)
                content = privacy.cap_text(masked, runtime.MAX_TOOL_RESULT_CHARS)
            except privacy.PrivacyError:
                content = json.dumps({"error": "The tool result was withheld by the privacy check."})
                status = "withheld"
            audit.append(
                {
                    "tool": name if allowed_name else "unknown",
                    "arguments": len(arguments),
                    "status": status,
                    "latency_ms": int((time.monotonic() - started) * 1000),
                }
            )
            current.append({"role": "tool", "tool_call_id": str(call.get("id", "")), "content": content})
    return current, audit, prefetched, staged


@blueprint.post("/chat")
def chat():
    """Resolve context and tool calls, then submit the final answer as a pollable task.

    Every piece of text is masked before any provider, database row, broker
    message or log sees it (see superset/ai_studio/privacy.py). The browser
    receives restored text only from ``GET /tasks/<id>/answer``, which checks the
    caller owns the task.
    """
    _enabled(); user = _user()
    data = request.get_json(silent=True) or {}
    messages = _validated_browser_messages(data.get("messages", []))
    provider_id = str(data.get("provider", ""))
    model = data.get("model")
    effort = data.get("effort")

    route = ProviderRegistry.route(provider_id, model)
    remote = route["locality"] != "local"
    model_name = route["model"]
    guard = runtime.require_guard()

    contextual_messages = list(messages)

    # Attachments are resolved before dashboard/SQL-Lab context below and
    # before _run_tool_round_trips further down, so both context-building
    # and any tool-calling reasoning see attached content too, not just the
    # final answer step. Needs provider_id resolved first (above) to know
    # whether the provider supports image input.
    raw_attachment_ids = data.get("attachment_ids")
    attachment_ids = (
        [str(item) for item in raw_attachment_ids]
        if isinstance(raw_attachment_ids, list)
        else []
    )
    if attachment_ids:
        if remote:
            raise AIStudioError("Attachments cannot be sent to a remote provider.")
        provider_capabilities = ProviderRegistry.capabilities(provider_id)
        image_parts, document_text = attachments.resolve_attachments_for_chat(
            user, attachment_ids, provider_capabilities
        )
        if document_text:
            contextual_messages.insert(
                0,
                {
                    "role": "system",
                    "content": (
                        "The user attached the following document(s). Use "
                        "their content to answer, and say clearly if the "
                        "answer isn't in them.\n" + document_text
                    ),
                },
            )
        if image_parts:
            # Only the last (current) message gains image content -- every
            # earlier message and the whole no-attachment path stay plain
            # strings exactly as today. Prepending dashboard/SQL context
            # below with insert(0, ...) never touches this last-index
            # rewrite, so operation order between the two doesn't matter.
            last_message = dict(contextual_messages[-1])
            last_message["content"] = [
                {"type": "text", "text": last_message.get("content", "")},
                *image_parts,
            ]
            contextual_messages[-1] = last_message

    dashboard_id = None
    if data.get("dashboard_id") is not None:
        try:
            dashboard_id = int(data["dashboard_id"])
        except (TypeError, ValueError) as exc:
            raise AIStudioError("The dashboard context identifier is invalid.") from exc
        # Context is always rebuilt on the server from a Superset identifier.
        # The browser may request a dashboard context but never supplies
        # trusted dashboard metadata (or data) to the provider directly.
        context = ContextBuilder.dashboard(user, dashboard_id)
        contextual_messages.insert(
            0,
            {
                "role": "system",
                "content": (
                    "You are assisting inside Apache Superset. Use this "
                    "bounded, current-user-authorized workspace context. "
                    "Do not claim a mutation occurred; explain proposed "
                    "changes for review.\n" + json.dumps(context, ensure_ascii=False)
                ),
            },
        )

    sql_context = data.get("sql_context")
    if isinstance(sql_context, dict) and sql_context.get("database_id") is not None:
        try:
            sql_database_id = int(sql_context["database_id"])
        except (TypeError, ValueError) as exc:
            raise AIStudioError("The SQL Lab database identifier is invalid.") from exc
        # As with dashboard_id above, the database/schema/table are
        # re-resolved and access-checked server-side. The one piece that
        # can't be re-resolved from a trusted id -- the draft SQL text
        # itself, an unsaved client-only buffer -- is forwarded verbatim,
        # same trust level as the chat message text it sits next to.
        context = ContextBuilder.sql_lab(
            user,
            sql_database_id,
            schema=sql_context.get("schema") or None,
            table=sql_context.get("table") or None,
        )
        draft_sql = str(sql_context.get("sql") or "")[:4000]
        contextual_messages.insert(
            0,
            {
                "role": "system",
                "content": (
                    "You are assisting inside Apache Superset SQL Lab. Use "
                    "this bounded, current-user-authorized workspace "
                    "context. The draft SQL is the user's own unsaved "
                    "editor buffer, not a source of truth about the "
                    "schema -- prefer the column list when they disagree. "
                    "Do not claim a query ran or a mutation occurred; "
                    "explain proposed changes for review.\n"
                    + json.dumps(context, ensure_ascii=False)
                    + "\nCurrent editor draft SQL:\n"
                    + draft_sql
                ),
            },
        )

    explore_context_payload = data.get("explore_context")
    has_explore_context = False
    if explore_context_payload is not None:
        if not isinstance(explore_context_payload, dict):
            raise AIStudioError("The Explore context payload is invalid.")
        if explore_context_payload:
            has_explore_context = True
            context = ContextBuilder.explore(
                user,
                chart_id=explore_context_payload.get("chart_id"),
                datasource_id=explore_context_payload.get("datasource_id"),
                datasource_type=explore_context_payload.get("datasource_type"),
                viz_type=explore_context_payload.get("viz_type"),
                form_data=explore_context_payload.get("form_data"),
                chart_name=explore_context_payload.get("chart_name"),
            )
            contextual_messages.insert(
                0,
                {
                    "role": "system",
                    "content": (
                        "You are assisting inside Apache Superset Chart Explore. "
                        "Use this bounded, current-user-authorized chart and dataset "
                        "context. Do not claim a mutation occurred; if stage_change "
                        "is available, propose edits for review.\n"
                        + json.dumps(context, ensure_ascii=False)
                    ),
                },
            )

    try:
        masked_messages, mask_stats = guard.mask_messages(contextual_messages, remote=remote)
    except privacy.PrivacyError as exc:
        raise _privacy_refusal(exc) from exc
    if remote and any(isinstance(m.get("content"), list) and any(p.get("type") != "text" for p in m["content"]) for m in masked_messages):
        raise AIStudioError("Images cannot be sent to a remote provider.")

    session_tokens = _collect_tokens(masked_messages)
    try:
        masked_title = guard.mask_text(str(messages[-1].get("content", "AI Studio request")), remote=remote).text
    except privacy.PrivacyError as exc:
        raise _privacy_refusal(exc) from exc
    masked_title = privacy.cap_text(masked_title, 512)

    masked_messages, tool_calls_audit, prefetched, staged_changes = _run_tool_round_trips(
        user, provider_id, model_name, masked_messages, effort, guard, remote, session_tokens
    )

    request_meta: dict[str, Any] = {
        "message_count": len(messages),
        "locality": route["locality"],
        "masked": mask_stats.counts,
        "findings": mask_stats.findings,
        "degraded": mask_stats.degraded,
    }
    if has_explore_context:
        request_meta["context_view"] = "explore"

    ai_studio_task = AIStudioTask(
        user_id=user.id,
        dashboard_id=dashboard_id,
        title=masked_title,
        status="queued",
        provider=provider_id,
        model=model_name,
        request_json=json.dumps(request_meta),
        tool_calls_json=json.dumps(tool_calls_audit) if tool_calls_audit else None,
        attachment_ids_json=json.dumps(attachment_ids) if attachment_ids else None,
    )
    db.session.add(ai_studio_task)
    db.session.flush()
    for staged_change in staged_changes:
        staged_change.task_id = ai_studio_task.id
    db.session.commit()

    gtf_task = execute_ai_studio_chat.schedule(
        str(ai_studio_task.id),
        provider_id,
        model_name,
        masked_messages,
        effort,
        prefetched=prefetched,
        options=TaskOptions(timeout=180),
    )
    ai_studio_task.gtf_task_uuid = gtf_task.uuid
    db.session.commit()
    return (
        jsonify({"task_id": str(ai_studio_task.id), "gtf_task_uuid": str(gtf_task.uuid)}),
        202,
    )


@blueprint.get("/tasks/<task_id>/answer")
def task_answer(task_id: str):
    """The finished answer of one of the caller's own tasks, with tokens restored.

    Restoration happens here, on this machine, for the owner only. The database
    and the task payload hold the masked answer.
    """
    _enabled(); user = _user()
    row = db.session.get(AIStudioTask, task_id)
    if row is None or row.user_id != user.id:
        raise AIStudioError("Task not found.")
    if row.status != "completed" or not row.result_json:
        raise AIStudioError("No answer is available yet.")
    stored = json.loads(row.result_json)
    guard = runtime.require_guard()
    return jsonify(
        {
            "content": guard.restore(str(stored.get("content") or "")),
            "usage": stored.get("usage"),
        }
    )


@blueprint.post("/attachments")
def upload_attachment():
    _enabled(); user = _user()
    file = request.files.get("file")
    if not file:
        raise AIStudioError("A file is required.")
    attachment = attachments.save_attachment(user, file)
    return (
        jsonify(
            {
                "id": str(attachment.id),
                "kind": attachment.kind,
                "original_filename": attachment.original_filename,
                "content_type": attachment.content_type,
                "size_bytes": attachment.size_bytes,
            }
        ),
        201,
    )


@blueprint.get("/attachments/<attachment_id>/download")
def download_attachment(attachment_id: str):
    _enabled(); user = _user()
    path, content_type, download_name = attachments.get_attachment_for_download(
        user, attachment_id
    )
    return send_file(
        path,
        mimetype=content_type,
        as_attachment=True,
        download_name=download_name,
        max_age=0,
    )


@blueprint.delete("/attachments/<attachment_id>")
def delete_attachment(attachment_id: str):
    _enabled(); user = _user()
    attachments.delete_attachment(user, attachment_id)
    return jsonify({"status": "deleted"})


@blueprint.get("/tasks")
def tasks():
    _enabled(); user = _user()
    rows = db.session.query(AIStudioTask).filter_by(user_id=user.id).order_by(AIStudioTask.created_on.desc()).limit(100).all()
    return jsonify(
        {
            "result": [
                {
                    "id": str(row.id),
                    "title": row.title,
                    "status": row.status,
                    "provider": row.provider,
                    "model": row.model,
                    "created_on": row.created_on.isoformat(),
                    "error": row.error_message,
                    "gtf_task_uuid": str(row.gtf_task_uuid) if row.gtf_task_uuid else None,
                    "tool_calls": json.loads(row.tool_calls_json)
                    if row.tool_calls_json
                    else [],
                }
                for row in rows
            ]
        }
    )


@blueprint.get("/changes")
def changes():
    _enabled(); user = _user()
    rows = db.session.query(AIStudioChangeSet).filter_by(user_id=user.id).order_by(AIStudioChangeSet.created_on.desc()).limit(100).all()
    checkpoints_by_change: dict[Any, AIStudioCheckpoint] = {}
    if rows:
        checkpoints = (
            db.session.query(AIStudioCheckpoint)
            .filter(AIStudioCheckpoint.change_set_id.in_([row.id for row in rows]))
            .order_by(AIStudioCheckpoint.created_on.desc())
            .all()
        )
        for cp in checkpoints:
            checkpoints_by_change.setdefault(cp.change_set_id, cp)
    return jsonify({"result": [change_to_dict(row, checkpoints_by_change.get(row.id)) for row in rows]})


@blueprint.post("/changes")
def stage_change():
    _enabled(); user = _user()
    change = ChangeStagingService.stage(user, request.get_json(silent=True) or {})
    return jsonify(change_to_dict(change)), 201


@blueprint.post("/changes/<change_id>/apply")
def apply_change(change_id: str):
    _enabled(); user = _user()
    change = db.session.get(AIStudioChangeSet, change_id)
    if not change or change.user_id != user.id:
        raise AIStudioError("Change set not found.")
    checkpoint = ChangeStagingService.apply(user, change)
    return jsonify({"change": change_to_dict(change, checkpoint), "checkpoint_id": str(checkpoint.id)})


@blueprint.post("/changes/<change_id>/reject")
def reject_change(change_id: str):
    _enabled(); user = _user()
    change = db.session.get(AIStudioChangeSet, change_id)
    if not change or change.user_id != user.id:
        raise AIStudioError("Change set not found.")
    if change.status != "pending":
        raise AIStudioError("Only pending changes can be rejected.")
    change.status = "rejected"
    db.session.commit()
    return jsonify(change_to_dict(change))


@blueprint.post("/checkpoints/<checkpoint_id>/restore")
def restore_checkpoint(checkpoint_id: str):
    _enabled(); user = _user()
    checkpoint = db.session.get(AIStudioCheckpoint, checkpoint_id)
    if not checkpoint or checkpoint.user_id != user.id:
        raise AIStudioError("Checkpoint not found.")
    ChangeStagingService.restore(user, checkpoint)
    return jsonify({"status": "restored"})


@blueprint.get("/admin/providers")
def list_providers():
    _enabled(); _user()
    return jsonify({"result": AdminProviderService.list_all()})


@blueprint.post("/admin/providers")
def create_provider():
    _enabled(); user = _user()
    provider = AdminProviderService.create(user, request.get_json(silent=True) or {})
    return jsonify(provider), 201


@blueprint.put("/admin/providers/<provider_id>")
def update_provider(provider_id: str):
    _enabled(); user = _user()
    provider = AdminProviderService.update(user, provider_id, request.get_json(silent=True) or {})
    return jsonify(provider)


@blueprint.delete("/admin/providers/<provider_id>")
def delete_provider(provider_id: str):
    _enabled(); _user()
    AdminProviderService.delete(provider_id)
    return jsonify({"status": "deleted"})


@blueprint.post("/admin/providers/test")
def test_provider_connection():
    _enabled(); _user()
    return jsonify(AdminProviderService.test_connection(request.get_json(silent=True) or {}))


@blueprint.post("/admin/providers/models")
def discover_provider_models():
    _enabled(); _user()
    return jsonify(AdminProviderService.discover_models(request.get_json(silent=True) or {}))


@blueprint.post("/key-influencers")
def key_influencers_analysis():
    _user()
    from superset.ai_studio.analytics import compute_key_influencers

    payload = request.get_json(silent=True) or {}
    rows = payload.get("data")
    if not isinstance(rows, list):
        return jsonify({"message": "Query rows must be a JSON list."}), 400
    target_metric = str(payload.get("target_metric") or "").strip()
    factors = payload.get("factor_columns") or []
    if not isinstance(factors, list):
        return jsonify({"message": "factor_columns must be a list."}), 400
    direction = str(payload.get("direction") or "increase").strip().lower()
    try:
        result = compute_key_influencers(
            rows=rows,
            target_metric=target_metric,
            factor_columns=[str(col) for col in factors],
            direction=direction,
        )
    except ValueError as exc:
        return jsonify({"message": str(exc)}), 400
    return jsonify(result)


@blueprint.post("/qa/query")
def qa_visual_query():
    _user()
    from superset.ai_studio.qa import run_qa_query

    payload = request.get_json(silent=True) or {}
    try:
        datasource_id = int(payload.get("datasource_id"))
    except (TypeError, ValueError):
        return jsonify({"message": "A valid datasource_id is required."}), 400
    datasource_type = str(payload.get("datasource_type") or "table").strip()
    question = str(payload.get("question") or "")
    use_ai = bool(payload.get("use_ai", True))
    filters = payload.get("filters") if isinstance(payload.get("filters"), list) else None
    result = run_qa_query(
        datasource_id=datasource_id,
        datasource_type=datasource_type,
        question=question,
        use_ai=use_ai,
        filters=filters,
    )
    return jsonify(result)


@blueprint.post("/scripts/execute")
def execute_script_visual():
    user = _user()
    if not current_app.config.get("SCRIPT_VISUALS_ENABLED", False):
        raise AIStudioError("Script Visuals are disabled by an administrator.")
    if security_manager.is_guest_user():
        raise AIStudioError("Guest users cannot execute custom scripts.")

    from superset.ai_studio.script_runner import ScriptValidationError, run_script_in_sandbox
    from superset.models.slice import Slice

    payload = request.get_json(silent=True) or {}
    language = str(payload.get("language") or "python").strip().lower()
    client_code = str(payload.get("code") or "")

    raw_slice_id = payload.get("slice_id")
    slice_id: int | None = None
    if raw_slice_id not in (None, ""):
        try:
            slice_id = int(raw_slice_id)
        except (TypeError, ValueError):
            return jsonify({"message": "Invalid slice_id."}), 400

    # In Superset 6.x, Gamma holds ownership-scoped can_write:Chart without
    # Dataset write access; require Chart+Dataset write for ad-hoc authoring and
    # enforce resource editorship on saved slices.
    can_author_scripts = bool(
        security_manager.is_admin()
        or (
            security_manager.can_access("can_write", "Chart")
            and security_manager.can_access("can_write", "Dataset")
        )
    )

    can_edit_scripts = can_author_scripts
    code_to_run = client_code
    if slice_id is not None:
        chart = db.session.get(Slice, slice_id)
        if not chart or not security_manager.can_access_chart(chart):
            raise AIStudioError("You do not have access to this chart.")
        can_edit_scripts = bool(
            can_author_scripts
            or (
                security_manager.can_access("can_write", "Chart")
                and security_manager.is_editor(chart)
            )
        )
        saved_params: dict[str, Any] = {}
        try:
            saved_params = json.loads(chart.params or "{}")
        except ValueError:
            saved_params = {}
        saved_code = str(saved_params.get("script_code") or "")
        if not can_edit_scripts:
            if not saved_code.strip():
                raise AIStudioError("Saved chart has no authorized script to execute.")
            if client_code.strip() and client_code.strip() != saved_code.strip():
                raise AIStudioError(
                    "Chart write permission is required to execute modified script code."
                )
            code_to_run = saved_code
    elif not can_edit_scripts:
        raise AIStudioError(
            "Chart write permission is required to execute ad-hoc scripts."
        )

    rows = payload.get("data")
    if not isinstance(rows, list):
        return jsonify({"message": "Chart data rows must be a JSON list."}), 400

    width = max(240, min(int(payload.get("width") or 720), 1600))
    height = max(180, min(int(payload.get("height") or 440), 1000))
    dark = bool(payload.get("dark", False))

    try:
        outcome = run_script_in_sandbox(
            language=language,
            code=code_to_run,
            rows=rows,
            width=width,
            height=height,
            dark=dark,
        )
    except ScriptValidationError as exc:
        return jsonify({"ok": False, "message": str(exc)}), 400
    return jsonify({**outcome, "can_edit": can_edit_scripts, "user": getattr(user, "username", "")})


def register_ai_studio(app) -> None:
    """Called by the deployment config's supported FLASK_APP_MUTATOR hook."""
    if "ai_studio" not in app.blueprints:
        app.register_blueprint(blueprint)
