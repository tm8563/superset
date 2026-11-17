"""Authorization, context, provider, and staged-change services for AI Studio."""
from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from typing import Any
from urllib import parse as urllib_parse
from urllib import request as urllib_request
from urllib.error import HTTPError, URLError
from urllib.request import Request

from flask import current_app
from flask_appbuilder.security.sqla.models import User
from jinja2 import TemplateError

from superset import db, security_manager
from superset.commands.chart.update import UpdateChartCommand
from superset.commands.dashboard.update import UpdateDashboardCommand
from superset.daos.datasource import DatasourceDAO
from superset.daos.exceptions import (
    DatasourceNotFound,
    DatasourceTypeNotSupportedError,
    DatasourceValueIsIncorrect,
)
from superset.exceptions import SupersetException, SupersetSecurityException
from superset.models.core import Database
from superset.models.dashboard import Dashboard
from superset.models.slice import Slice
from superset.models.sql_lab import Query
from superset.semantic_layers.access import SemanticLayersDisabledError
from superset.sql.parse import Table
from superset.utils.core import DatasourceType
from superset.ai_studio import protocols
from superset.ai_studio import privacy
from superset.ai_studio.models import (
    AIStudioChangeSet,
    AIStudioCheckpoint,
    AIStudioProvider,
)


# One provider call may take a while (a long answer from a local model); the
# worker, not the web request, waits for it.
AI_CALL_TIMEOUT_SECONDS = 120


DEFAULT_LOCAL_HOSTS = ("127.0.0.1", "localhost", "::1", "172.18.0.1")


def privacy_settings() -> dict[str, Any]:
    raw = current_app.config.get("AI_STUDIO_PRIVACY") or {}
    return raw if isinstance(raw, dict) else {}


def local_hosts() -> list[str]:
    hosts = privacy_settings().get("local_hosts") or DEFAULT_LOCAL_HOSTS
    return [str(host).strip().lower() for host in hosts if str(host).strip()]


def allow_remote() -> bool:
    """Remote providers are off unless an administrator turns them on in configuration."""
    return bool(current_app.config.get("AI_STUDIO_ALLOW_REMOTE_PROVIDERS", False))


class _NoRedirectHandler(urllib_request.HTTPRedirectHandler):
    """A redirect could move a call, and its API key, to another host. Refuse them all."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D401
        return None


def _provider_opener():
    return urllib_request.build_opener(urllib_request.ProxyHandler({}), _NoRedirectHandler())


def _effective_model(provider: AIStudioProvider, model: str | None) -> str:
    """The model that will be sent. A model the administrator did not list is refused."""
    name = str(model or provider.default_model or "").strip()
    if not name:
        raise AIStudioError("No model is selected for this provider.")
    offered = _json(provider.models_json, [])
    if offered and name not in offered:
        raise AIStudioError("The selected model is not offered by this provider.")
    return name


def _validate_base_url(value: str) -> str:
    text = str(value or "").strip()
    try:
        parts = urllib_parse.urlsplit(text)
    except ValueError as exc:
        raise AIStudioError("The base URL is not valid.") from exc
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise AIStudioError("The base URL must be an http or https address.")
    if parts.username or parts.password:
        raise AIStudioError("The base URL must not contain user information.")
    return text


def _has_privacy_markers(value: Any) -> bool:
    text = json.dumps(value, ensure_ascii=False)
    return "[[" in text or bool(privacy.tokens_in(text))


class AIStudioError(Exception):
    """Safe, user-displayable AI Studio error."""


class PermissionDenied(AIStudioError):
    pass


class AdminOnlyError(PermissionDenied):
    """Raised when a non-admin calls an admin-only AI Studio endpoint."""


def _json(value: str | None, fallback: Any) -> Any:
    try:
        return json.loads(value or "")
    except (TypeError, ValueError):
        return fallback


def _string_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [str(item).strip() for item in value if str(item).strip()]


def _api_format(value: Any) -> str:
    text = str(value or "openai").strip().lower()
    if text not in protocols.API_FORMATS:
        raise AIStudioError(
            "The API format must be one of: " + ", ".join(protocols.API_FORMATS) + "."
        )
    return text


def _send_chat_request(
    *,
    api_format: str,
    base_url: str,
    api_key: str | None,
    model_name: str,
    messages: list[dict[str, Any]],
    effort: str | None = None,
    effort_param: str | None = None,
    effort_levels: list[str] | None = None,
    tools: list[dict[str, Any]] | None = None,
    timeout: int = AI_CALL_TIMEOUT_SECONDS,
) -> dict[str, Any]:
    """Post one chat-completion request in ``api_format`` and return the normalized message."""
    if privacy.classify_provider(base_url, model_name, local_hosts()) != "local" and not allow_remote():
        raise AIStudioError("Remote AI providers are switched off by an administrator.")
    clean_model = model_name.strip()
    if clean_model.startswith("models/"):
        clean_model = clean_model[len("models/") :]
    if api_format == "anthropic":
        request_body: dict[str, Any] = protocols.to_anthropic_request(
            clean_model, messages, tools
        )
    elif api_format == "gemini":
        request_body = protocols.to_gemini_request(messages, tools)
    else:
        request_body = {
            "model": clean_model,
            "messages": messages,
            "stream": False,
        }
        if tools:
            request_body["tools"] = tools
    if (
        effort
        and effort_param
        and effort in (effort_levels or [])
        and api_format != "gemini"
    ):
        request_body[effort_param] = effort
    payload = json.dumps(request_body).encode()
    endpoint = protocols.endpoint_for(api_format, base_url, clean_model)
    headers = protocols.auth_headers(api_format, api_key, base_url)
    request = Request(endpoint, data=payload, headers=headers, method="POST")
    try:
        with _provider_opener().open(request, timeout=timeout) as response:  # nosec B310: admin-configured endpoint
            body = json.loads(response.read())
    except HTTPError as exc:
        raise AIStudioError(_provider_error_message(exc)) from exc
    except (URLError, TimeoutError) as exc:
        raise AIStudioError(
            "The provider could not be reached. Check the base URL and that the server is running."
        ) from exc
    except ValueError as exc:
        raise AIStudioError("The provider returned a response that could not be read.") from exc
    try:
        if api_format == "anthropic":
            return protocols.from_anthropic_response(body)
        if api_format == "gemini":
            return protocols.from_gemini_response(body)
    except protocols.ProtocolError as exc:
        raise AIStudioError(str(exc)) from exc
    choices = body.get("choices", [])
    if not choices:
        raise AIStudioError("The provider returned no response.")
    message = dict(choices[0].get("message", {}))
    message["usage"] = body.get("usage")
    return protocols.recover_text_tool_calls(message)


def _require_admin() -> None:
    if not security_manager.is_admin():
        raise AdminOnlyError("Only an administrator can manage AI providers.")


def _serialize_dashboard(dashboard: Dashboard) -> dict[str, Any]:
    return {
        "id": dashboard.id,
        "dashboard_title": dashboard.dashboard_title,
        "slug": dashboard.slug,
        "published": bool(dashboard.published),
        "position_json": dashboard.position_json or "{}",
        "json_metadata": dashboard.json_metadata or "{}",
        "css": dashboard.css or "",
    }


def _serialize_chart(chart: Slice) -> dict[str, Any]:
    return {
        "id": chart.id,
        "slice_name": chart.slice_name,
        "viz_type": chart.viz_type,
        "params": chart.params or "{}",
        "description": chart.description or "",
    }


class ContextBuilder:
    """Builds a deliberately bounded context after checking Superset RBAC."""

    @staticmethod
    def dashboard(user: User, dashboard_id: int) -> dict[str, Any]:
        dashboard = db.session.get(Dashboard, dashboard_id)
        if not dashboard or not security_manager.can_access_dashboard(dashboard):
            raise PermissionDenied("You do not have access to this dashboard.")

        charts = []
        for chart in dashboard.slices:
            if security_manager.can_access_chart(chart):
                charts.append(
                    {
                        "id": chart.id,
                        "title": chart.slice_name,
                        "viz_type": chart.viz_type,
                        "dataset_id": chart.datasource_id,
                    }
                )
        metadata = _json(dashboard.json_metadata, {})
        return {
            "dashboard": {
                "id": dashboard.id,
                "title": dashboard.dashboard_title,
                "slug": dashboard.slug,
                "chart_count": len(charts),
                "native_filters": metadata.get("native_filter_configuration", []),
            },
            "charts": charts,
            "permissions": {
                "dashboard_read": True,
                "dashboard_write": bool(
                    security_manager.can_access("can_write", "Dashboard")
                ),
            },
        }

    @staticmethod
    def sql_lab(
        user: User,
        database_id: int,
        schema: str | None = None,
        table: str | None = None,
    ) -> dict[str, Any]:
        """Bounded SQL Lab context: the connected database's identity plus,
        when a table is given, its column metadata -- never row data. The
        table/schema themselves come from the browser's own current tab
        (there is no server-side "SQL Lab session" resource with an id to
        re-resolve the way a dashboard has one), but the database access
        check and the column introspection are both done here, server-side,
        under the real request user -- the same trust split ``dashboard()``
        applies to a client-supplied dashboard id.
        """
        database = db.session.get(Database, database_id)
        if not database or not security_manager.can_access_database(database):
            raise PermissionDenied("You do not have access to this database.")

        columns: list[dict[str, Any]] = []
        if table:
            try:
                columns = [
                    {"name": col.get("column_name"), "type": str(col.get("type") or "")}
                    for col in database.get_columns(
                        Table(table=table, schema=schema)
                    )
                ]
            except Exception:  # noqa: BLE001 - introspection can fail for many
                # engine-specific reasons (missing table, transient
                # connection error); the chat should still proceed with
                # whatever context it does have rather than 500.
                columns = []

        return {
            "database": {
                "id": database.id,
                "name": database.database_name,
                "backend": database.backend,
            },
            "schema": schema,
            "table": table,
            "columns": columns,
            "permissions": {"database_read": True},
        }

    @staticmethod
    def _parse_positive_int(value: Any, label: str) -> int:
        if isinstance(value, bool):
            raise AIStudioError(f"The {label} identifier is invalid.")
        if isinstance(value, int):
            if value <= 0 or value > 10**18:
                raise AIStudioError(f"The {label} identifier is invalid.")
            return value
        if isinstance(value, str):
            text = value.strip()
            if text.isascii() and text.isdigit() and len(text) <= 18:
                try:
                    parsed = int(text)
                except ValueError as exc:
                    raise AIStudioError(f"The {label} identifier is invalid.") from exc
                if parsed > 0:
                    return parsed
        raise AIStudioError(f"The {label} identifier is invalid.")

    @staticmethod
    def _parse_form_datasource(raw_datasource: Any) -> tuple[int, str]:
        if not isinstance(raw_datasource, str) or "__" not in raw_datasource:
            raise AIStudioError("The datasource identifier is invalid.")
        raw_id, raw_type = raw_datasource.split("__", 1)
        ds_id = ContextBuilder._parse_positive_int(raw_id, "datasource")
        ds_type = raw_type.strip().lower()
        if not ds_type:
            raise AIStudioError("The datasource identifier is invalid.")
        return ds_id, ds_type

    @staticmethod
    def _summarize_explore_metric(item: Any) -> Any:
        if isinstance(item, str):
            return item.strip()[:150]
        if isinstance(item, dict):
            col = item.get("column")
            col_name = col.get("column_name") if isinstance(col, dict) else col
            summary: dict[str, Any] = {}
            if item.get("label"):
                summary["label"] = str(item["label"])[:150]
            if item.get("aggregate"):
                summary["aggregate"] = str(item["aggregate"])[:50]
            if col_name:
                summary["column"] = str(col_name)[:150]
            if item.get("sqlExpression"):
                summary["sqlExpression"] = str(item["sqlExpression"])[:300]
            return summary or {"label": str(item)[:150]}
        return str(item)[:150]

    @staticmethod
    def _summarize_explore_filter(item: Any) -> dict[str, Any] | None:
        if not isinstance(item, dict):
            return None
        summary: dict[str, Any] = {}
        for key in ("subject", "operator", "clause", "expressionType"):
            if item.get(key) is not None:
                summary[key] = str(item[key])[:120]
        if item.get("comparator") is not None:
            comp = item["comparator"]
            if isinstance(comp, list):
                summary["comparator"] = [str(v)[:100] for v in comp[:20]]
            else:
                summary["comparator"] = str(comp)[:200]
        if item.get("sqlExpression") is not None:
            summary["sqlExpression"] = str(item["sqlExpression"])[:300]
        if item.get("col") is not None and "subject" not in summary:
            summary["subject"] = str(item["col"])[:120]
        if item.get("op") is not None and "operator" not in summary:
            summary["operator"] = str(item["op"])[:120]
        if item.get("val") is not None and "comparator" not in summary:
            summary["comparator"] = str(item["val"])[:200]
        return summary or None

    @staticmethod
    def explore(
        user: User,
        *,
        chart_id: int | str | None = None,
        datasource_id: int | str | None = None,
        datasource_type: str | None = None,
        viz_type: str | None = None,
        form_data: dict[str, Any] | None = None,
        chart_name: str | None = None,
    ) -> dict[str, Any]:
        """Build a bounded, RBAC-verified Chart Explore context.

        Authorizes both ``chart_id`` (when supplied) and the effective
        datasource (independently checking whenever the requested datasource
        differs from the chart's own datasource, matching ``GetExploreCommand``).
        Catalog metadata (``datasource_name``, ``columns``, ``available_metrics``)
        always comes from server ORM objects, never client JSON.
        """
        if form_data is not None and not isinstance(form_data, dict):
            raise AIStudioError("Explore form_data must be a JSON object.")

        resolved_chart_id = (
            ContextBuilder._parse_positive_int(chart_id, "chart")
            if chart_id is not None
            else None
        )
        explicit_ds_id = (
            ContextBuilder._parse_positive_int(datasource_id, "datasource")
            if datasource_id is not None
            else None
        )
        explicit_ds_type = (
            str(datasource_type).strip().lower()
            if isinstance(datasource_type, str) and datasource_type.strip()
            else None
        )
        if datasource_type is not None and not isinstance(datasource_type, str):
            raise AIStudioError("The datasource type is invalid.")

        if explicit_ds_id is None and form_data and form_data.get("datasource") not in (None, ""):
            explicit_ds_id, form_ds_type = ContextBuilder._parse_form_datasource(
                form_data.get("datasource")
            )
            if explicit_ds_type is None:
                explicit_ds_type = form_ds_type

        if resolved_chart_id is None and explicit_ds_id is None:
            raise AIStudioError(
                "A chart or datasource identifier is required to build Explore context."
            )

        chart: Slice | None = None
        if resolved_chart_id is not None:
            chart = db.session.get(Slice, resolved_chart_id)
            if (
                not chart
                or getattr(chart, "deleted_at", None) is not None
                or not security_manager.can_access_chart(chart)
            ):
                raise PermissionDenied("You do not have access to this chart.")

        if explicit_ds_id is not None:
            effective_ds_id: int | None = explicit_ds_id
            effective_ds_type: str | None = (
                explicit_ds_type
                or (getattr(chart, "datasource_type", None) if chart else None)
                or DatasourceType.TABLE.value
            )
        else:
            effective_ds_id = getattr(chart, "datasource_id", None) if chart else None
            effective_ds_type = (
                explicit_ds_type
                or (getattr(chart, "datasource_type", None) if chart else None)
                or DatasourceType.TABLE.value
            )

        datasource: Any = None
        ds_type_str: str | None = None
        if effective_ds_id is not None:
            ds_type_str = str(effective_ds_type or DatasourceType.TABLE.value).strip().lower()
            try:
                ds_enum = DatasourceType(ds_type_str)
                if ds_enum == DatasourceType.SAVEDQUERY:
                    raise PermissionDenied("You do not have access to this datasource.")
                datasource = DatasourceDAO.get_datasource(ds_enum, effective_ds_id)
            except (
                ValueError,
                DatasourceNotFound,
                DatasourceTypeNotSupportedError,
                DatasourceValueIsIncorrect,
                SemanticLayersDisabledError,
            ) as exc:
                raise PermissionDenied("You do not have access to this datasource.") from exc

            if getattr(datasource, "deleted_at", None) is not None:
                raise PermissionDenied("You do not have access to this datasource.")

            if not isinstance(datasource, Query) and not hasattr(datasource, "perm"):
                raise PermissionDenied("You do not have access to this datasource.")

            chart_covers_ds = (
                chart is not None
                and getattr(chart, "datasource_id", None) == effective_ds_id
                and str(getattr(chart, "datasource_type", "") or "").strip().lower()
                == ds_type_str
            )
            if not chart_covers_ds:
                if isinstance(datasource, Query):
                    try:
                        security_manager.raise_for_access(
                            query=datasource,
                            datasource=datasource,
                            allow_query_authorship_bypass=True,
                            allow_editorship=False,
                        )
                    except (SupersetSecurityException, SupersetException, TemplateError) as exc:
                        raise PermissionDenied(
                            "You do not have access to this datasource."
                        ) from exc
                elif not security_manager.can_access_datasource(datasource):
                    raise PermissionDenied("You do not have access to this datasource.")

        base_form_data: dict[str, Any] = {}
        if chart is not None:
            raw_chart_fd = getattr(chart, "form_data", None)
            if isinstance(raw_chart_fd, dict):
                base_form_data = dict(raw_chart_fd)
            else:
                parsed_params = _json(getattr(chart, "params", None), {})
                if isinstance(parsed_params, dict):
                    base_form_data = dict(parsed_params)

        merged_form_data = dict(base_form_data)
        if form_data:
            for key, value in form_data.items():
                if key not in ("slice_id", "datasource"):
                    merged_form_data[key] = value
        if chart is not None:
            merged_form_data["slice_id"] = chart.id
        if datasource is not None and ds_type_str is not None:
            merged_form_data["datasource"] = f"{datasource.id}__{ds_type_str}"

        raw_viz_candidates = (
            viz_type,
            merged_form_data.get("viz_type"),
            getattr(chart, "viz_type", None) if chart else None,
        )
        effective_viz_type: str | None = None
        for candidate in raw_viz_candidates:
            if isinstance(candidate, str) and candidate.strip():
                effective_viz_type = candidate.strip()[:100]
                break
        if chart is not None:
            effective_chart_name = (
                str(chart.slice_name)[:200] if chart.slice_name is not None else None
            )
        else:
            effective_chart_name = (
                str(chart_name).strip()[:200]
                if isinstance(chart_name, str) and chart_name.strip()
                else None
            )

        metrics: list[Any] = []
        raw_metrics = merged_form_data.get("metrics")
        if isinstance(raw_metrics, list):
            for item in raw_metrics[:20]:
                metrics.append(ContextBuilder._summarize_explore_metric(item))
        for singular_key in ("metric", "secondary_metric"):
            singular_val = merged_form_data.get(singular_key)
            if singular_val is not None and len(metrics) < 20:
                summarized = ContextBuilder._summarize_explore_metric(singular_val)
                if summarized not in metrics:
                    metrics.append(summarized)

        groupby: list[str] = []
        raw_groupby = (
            merged_form_data.get("groupby")
            or merged_form_data.get("columns")
            or merged_form_data.get("all_columns")
        )
        if isinstance(raw_groupby, list):
            for col in raw_groupby[:30]:
                if isinstance(col, dict):
                    label = col.get("column_name") or col.get("label") or col.get("sqlExpression")
                    if label:
                        groupby.append(str(label)[:150])
                elif col is not None and str(col).strip():
                    groupby.append(str(col).strip()[:150])
        elif isinstance(raw_groupby, str) and raw_groupby.strip():
            groupby.append(raw_groupby.strip()[:150])

        filters: list[dict[str, Any]] = []
        for filter_key in ("adhoc_filters", "extra_filters"):
            raw_filters = merged_form_data.get(filter_key)
            if isinstance(raw_filters, list):
                for item in raw_filters:
                    if len(filters) >= 25:
                        break
                    summarized_filter = ContextBuilder._summarize_explore_filter(item)
                    if summarized_filter:
                        filters.append(summarized_filter)

        raw_time_range = merged_form_data.get("time_range")
        time_range = (
            raw_time_range.strip()[:120]
            if isinstance(raw_time_range, str) and raw_time_range.strip()
            else None
        )

        raw_granularity = merged_form_data.get("granularity_sqla") or merged_form_data.get("x_axis")
        if isinstance(raw_granularity, dict):
            granularity_sqla = (
                str(
                    raw_granularity.get("label")
                    or raw_granularity.get("sqlExpression")
                    or ""
                )[:150]
                or None
            )
        elif raw_granularity is not None and str(raw_granularity).strip():
            granularity_sqla = str(raw_granularity).strip()[:150]
        else:
            granularity_sqla = None

        raw_row_limit = merged_form_data.get("row_limit")
        row_limit: int | None = None
        if isinstance(raw_row_limit, int) and not isinstance(raw_row_limit, bool):
            if 0 < raw_row_limit <= 1_000_000:
                row_limit = raw_row_limit
        elif isinstance(raw_row_limit, str):
            rl_text = raw_row_limit.strip()
            if rl_text.isascii() and rl_text.isdigit() and len(rl_text) <= 18:
                try:
                    parsed_rl = int(rl_text)
                except ValueError:
                    parsed_rl = 0
                if 0 < parsed_rl <= 1_000_000:
                    row_limit = parsed_rl

        datasource_columns: list[dict[str, Any]] = []
        datasource_metrics: list[dict[str, Any]] = []
        if datasource is not None:
            try:
                for col in list(getattr(datasource, "columns", None) or [])[:80]:
                    col_name = getattr(col, "column_name", None)
                    if col_name:
                        datasource_columns.append(
                            {
                                "name": str(col_name)[:150],
                                "type": str(getattr(col, "type", "") or "")[:80],
                                "is_dttm": bool(getattr(col, "is_dttm", False)),
                            }
                        )
            except Exception:  # noqa: BLE001 - introspection fallback mirrors sql_lab
                datasource_columns = []
            try:
                for metric in list(getattr(datasource, "metrics", None) or [])[:50]:
                    metric_name = getattr(metric, "metric_name", None)
                    if metric_name:
                        label = getattr(metric, "verbose_name", None) or metric_name
                        datasource_metrics.append(
                            {
                                "name": str(metric_name)[:150],
                                "label": str(label)[:150],
                            }
                        )
            except Exception:  # noqa: BLE001 - introspection fallback mirrors sql_lab
                datasource_metrics = []

        if datasource is not None:
            if isinstance(datasource, Query):
                datasource_name = (
                    getattr(datasource, "tab_name", None)
                    or getattr(datasource, "name", None)
                )
            else:
                datasource_name = (
                    getattr(datasource, "name", None)
                    or getattr(datasource, "table_name", None)
                    or getattr(datasource, "datasource_name", None)
                )
        else:
            datasource_name = chart.datasource_name if chart is not None else None

        return {
            "view": "explore",
            "chart_id": chart.id if chart is not None else None,
            "chart_name": effective_chart_name,
            "datasource_id": datasource.id if datasource is not None else None,
            "datasource_type": ds_type_str if datasource is not None else None,
            "datasource_name": str(datasource_name)[:200] if datasource_name else None,
            "viz_type": effective_viz_type,
            "metrics": metrics,
            "groupby": groupby,
            "filters": filters,
            "time_range": time_range,
            "granularity_sqla": granularity_sqla,
            "row_limit": row_limit,
            "columns": datasource_columns,
            "available_metrics": datasource_metrics,
            "permissions": {
                "chart_read": chart is not None,
                "chart_write": bool(
                    security_manager.is_admin()
                    or (
                        security_manager.can_access("can_write", "Chart")
                        and (security_manager.is_editor(chart) if chart is not None else True)
                    )
                ),
                "datasource_read": datasource is not None,
            },
        }


def _provider_public_dict(provider: AIStudioProvider) -> dict[str, Any]:
    return {
        "id": str(provider.id),
        "label": provider.label,
        "models": _json(provider.models_json, []),
        "default_model": provider.default_model,
        "capabilities": _json(provider.capabilities_json, ["chat"]),
        # Only the tier names are public; effort_param (how to pass the
        # chosen tier to the upstream API) is a server-side request-shaping
        # detail, not something the browser needs.
        "effort_levels": _json(provider.effort_levels_json, []),
        "configured": bool(provider.api_key),
        "api_format": provider.api_format or "openai",
    }


def _provider_admin_dict(provider: AIStudioProvider) -> dict[str, Any]:
    return {
        **_provider_public_dict(provider),
        "base_url": provider.base_url,
        "has_api_key": bool(provider.api_key),
        "effort_param": provider.effort_param,
        "enabled": provider.enabled,
        "created_on": provider.created_on.isoformat() if provider.created_on else None,
        "changed_on": provider.changed_on.isoformat() if provider.changed_on else None,
    }


def _provider_error_message(exc: HTTPError) -> str:
    """A short, user-displayable reason for an HTTP error from a provider."""
    detail = ""
    try:
        raw = exc.read(2000).decode("utf-8", "replace")
        body = json.loads(raw) if raw.strip() else {}
        error = body.get("error", body) if isinstance(body, dict) else {}
        if isinstance(error, dict):
            detail = str(error.get("message") or "")
        elif isinstance(error, str):
            detail = error
        if not detail and raw.strip():
            detail = raw.strip()
    except (ValueError, OSError):
        detail = ""
    detail = " ".join(detail.split())[:300]
    if exc.code in (401, 403):
        reason = "The provider rejected the API key."
    elif exc.code == 404:
        reason = "The provider does not know this model or endpoint."
    elif exc.code == 429:
        reason = "The provider is rate limiting requests. Wait and retry."
    elif exc.code == 410:
        reason = "The model has been retired by the provider."
    else:
        reason = "The provider returned an error."
    message = f"{reason} (HTTP {exc.code})"
    return f"{message}: {detail}" if detail else message


class ProviderRegistry:
    """Admin-managed, DB-backed provider registry; browser clients never
    receive secrets. Providers are added/edited/enabled through
    AdminProviderService (Admin-only), not deployment configuration.
    """

    @staticmethod
    def public() -> list[dict[str, Any]]:
        rows = (
            db.session.query(AIStudioProvider)
            .filter(AIStudioProvider.enabled.is_(True))
            .order_by(AIStudioProvider.label)
            .all()
        )
        return [_provider_public_dict(row) for row in rows]

    @staticmethod
    def _resolve_provider(provider_id: str) -> AIStudioProvider:
        provider = db.session.get(AIStudioProvider, provider_id)
        if not provider or not provider.enabled:
            raise AIStudioError("The requested AI provider is not enabled by an administrator.")
        return provider

    @staticmethod
    def capabilities(provider_id: str) -> list[str]:
        """Public accessor for a provider's declared capability tags (e.g.
        "vision") -- lets callers outside this module (attachments.py,
        api.py) make capability-gated decisions without reaching into
        _resolve_provider/_json directly.
        """
        provider = ProviderRegistry._resolve_provider(provider_id)
        return _json(provider.capabilities_json, ["chat"])

    @staticmethod
    def route(provider_id: str, model: str | None) -> dict[str, Any]:
        """The provider, the effective model and the locality class ('local' or 'remote')."""
        provider = ProviderRegistry._resolve_provider(provider_id)
        name = _effective_model(provider, model)
        locality = privacy.classify_provider(provider.base_url, name, local_hosts())
        return {"provider": provider, "model": name, "locality": locality}

    @staticmethod
    def _post_chat_completion(
        provider: AIStudioProvider,
        model: str | None,
        messages: list[dict[str, Any]],
        *,
        effort: str | None = None,
        tools: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        """One raw chat-completion call dispatched through ``protocols``."""
        return _send_chat_request(
            api_format=provider.api_format or "openai",
            base_url=provider.base_url,
            api_key=provider.api_key,
            model_name=_effective_model(provider, model),
            messages=messages,
            effort=effort,
            effort_param=provider.effort_param,
            effort_levels=_json(provider.effort_levels_json, []),
            tools=tools,
            timeout=AI_CALL_TIMEOUT_SECONDS,
        )

    @staticmethod
    def chat(
        provider_id: str,
        model: str | None,
        messages: list[dict[str, str]],
        effort: str | None = None,
    ) -> dict[str, Any]:
        provider = ProviderRegistry._resolve_provider(provider_id)
        message = ProviderRegistry._post_chat_completion(provider, model, messages, effort=effort)
        return {
            "content": message.get("content", ""),
            "usage": message.get("usage"),
            "provider": provider_id,
            "model": model or provider.default_model,
        }

    @staticmethod
    def chat_step(
        provider_id: str,
        model: str | None,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]],
        effort: str | None = None,
    ) -> dict[str, Any]:
        """One turn of a tool-calling round trip (api.py's synchronous
        tool-resolution phase, before the final answer goes to the async GTF
        task) -- returns the raw ``message`` (``content`` and/or
        ``tool_calls``), not the finished shape ``chat()`` returns, since the
        caller here may still have more rounds ahead of it.
        """
        provider = ProviderRegistry._resolve_provider(provider_id)
        return ProviderRegistry._post_chat_completion(
            provider, model, messages, effort=effort, tools=tools
        )


class AdminProviderService:
    """Admin-only CRUD for DB-stored AI providers. api_key is write-only:
    accepted on create/update, encrypted at rest (AIStudioProvider.api_key
    is an EncryptedType column, the same mechanism Database.password uses),
    and never included in any response — callers only ever see
    has_api_key/configured.
    """

    @staticmethod
    def list_all() -> list[dict[str, Any]]:
        _require_admin()
        rows = db.session.query(AIStudioProvider).order_by(AIStudioProvider.label).all()
        return [_provider_admin_dict(row) for row in rows]

    @staticmethod
    def get(provider_id: str) -> dict[str, Any]:
        _require_admin()
        provider = db.session.get(AIStudioProvider, provider_id)
        if not provider:
            raise AIStudioError("Provider not found.")
        return _provider_admin_dict(provider)

    @staticmethod
    def create(user: User, payload: dict[str, Any]) -> dict[str, Any]:
        _require_admin()
        label = str(payload.get("label") or "").strip()
        base_url = str(payload.get("base_url") or "").strip()
        if not label or not base_url:
            raise AIStudioError("A label and base URL are required.")
        base_url = _validate_base_url(base_url)
        provider = AIStudioProvider(
            label=label,
            base_url=base_url,
            default_model=(str(payload["default_model"]).strip() if payload.get("default_model") else None),
            models_json=json.dumps(_string_list(payload.get("models"))),
            capabilities_json=json.dumps(_string_list(payload.get("capabilities")) or ["chat"]),
            effort_levels_json=json.dumps(_string_list(payload.get("effort_levels"))),
            effort_param=(str(payload["effort_param"]).strip() if payload.get("effort_param") else None),
            api_format=_api_format(payload.get("api_format")),
            enabled=bool(payload.get("enabled", True)),
            created_by_fk=user.id,
            changed_by_fk=user.id,
        )
        api_key = payload.get("api_key")
        if api_key:
            provider.api_key = str(api_key)
        db.session.add(provider)
        db.session.commit()
        return _provider_admin_dict(provider)

    @staticmethod
    def update(user: User, provider_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        _require_admin()
        provider = db.session.get(AIStudioProvider, provider_id)
        if not provider:
            raise AIStudioError("Provider not found.")
        if "label" in payload:
            label = str(payload.get("label") or "").strip()
            if not label:
                raise AIStudioError("Label cannot be empty.")
            provider.label = label
        if "base_url" in payload:
            base_url = str(payload.get("base_url") or "").strip()
            if not base_url:
                raise AIStudioError("Base URL cannot be empty.")
            provider.base_url = _validate_base_url(base_url)
        if "default_model" in payload:
            provider.default_model = str(payload["default_model"]).strip() if payload.get("default_model") else None
        if "models" in payload:
            provider.models_json = json.dumps(_string_list(payload.get("models")))
        if "capabilities" in payload:
            provider.capabilities_json = json.dumps(_string_list(payload.get("capabilities")) or ["chat"])
        if "effort_levels" in payload:
            provider.effort_levels_json = json.dumps(_string_list(payload.get("effort_levels")))
        if "effort_param" in payload:
            provider.effort_param = str(payload["effort_param"]).strip() if payload.get("effort_param") else None
        if "api_format" in payload:
            provider.api_format = _api_format(payload.get("api_format"))
        if "enabled" in payload:
            provider.enabled = bool(payload.get("enabled"))
        # Write-only: only touch the stored secret if a real replacement was
        # actually submitted. There is no mask-sentinel round-trip to worry
        # about since the real key is never sent back in the first place.
        api_key = payload.get("api_key")
        if api_key:
            provider.api_key = str(api_key)
        provider.changed_by_fk = user.id
        provider.changed_on = datetime.now(timezone.utc)
        db.session.commit()
        return _provider_admin_dict(provider)

    @staticmethod
    def delete(provider_id: str) -> None:
        _require_admin()
        provider = db.session.get(AIStudioProvider, provider_id)
        if not provider:
            raise AIStudioError("Provider not found.")
        db.session.delete(provider)
        db.session.commit()

    @staticmethod
    def _resolve_draft_connection(payload: dict[str, Any]) -> tuple[str, str, str | None, str]:
        _require_admin()
        saved = None
        provider_id = payload.get("provider_id")
        if provider_id:
            saved = db.session.get(AIStudioProvider, str(provider_id))
            if not saved:
                raise AIStudioError("Provider not found.")
        api_format = _api_format(payload.get("api_format") or (saved.api_format if saved else "openai"))
        raw_url = str(payload.get("base_url") or (saved.base_url if saved else "") or "").strip()
        if not raw_url:
            raise AIStudioError("A base URL is required.")
        base_url = _validate_base_url(raw_url)
        raw_key = payload.get("api_key")
        api_key = str(raw_key).strip() if raw_key and str(raw_key).strip() else (saved.api_key if saved else None)
        models = _string_list(payload.get("models"))
        model_name = str(
            payload.get("default_model")
            or (models[0] if models else "")
            or (saved.default_model if saved else "")
            or ""
        ).strip()
        if not model_name and saved:
            saved_models = _json(saved.models_json, [])
            if saved_models:
                model_name = str(saved_models[0]).strip()
        return api_format, base_url, api_key, model_name

    @classmethod
    def test_connection(cls, payload: dict[str, Any]) -> dict[str, Any]:
        api_format, base_url, api_key, model_name = cls._resolve_draft_connection(payload)
        if not model_name:
            raise AIStudioError("Enter a default model (or load models) before testing.")
        started = time.monotonic()
        message = _send_chat_request(
            api_format=api_format,
            base_url=base_url,
            api_key=api_key,
            model_name=model_name,
            messages=[{"role": "user", "content": "Reply with OK."}],
            timeout=25,
        )
        latency_ms = int((time.monotonic() - started) * 1000)
        reply = " ".join(str(message.get("content") or "").split())[:120]
        return {
            "ok": True,
            "model": model_name,
            "latency_ms": latency_ms,
            "reply": reply or "Connected",
        }

    @classmethod
    def discover_models(cls, payload: dict[str, Any]) -> dict[str, Any]:
        api_format, base_url, api_key, _ = cls._resolve_draft_connection(payload)
        # Model discovery hits the host before a specific model is picked;
        # require remote allowance whenever the host is not local.
        if (
            privacy.classify_provider(base_url, "probe", local_hosts()) != "local"
            and not allow_remote()
        ):
            raise AIStudioError("Remote AI providers are switched off by an administrator.")
        endpoint = protocols.models_endpoint_for(api_format, base_url)
        if not endpoint:
            raise AIStudioError("This provider type does not support listing models automatically; enter the deployment/model name.")
        headers = protocols.auth_headers(api_format, api_key, base_url)
        request = Request(endpoint, headers=headers, method="GET")
        try:
            with _provider_opener().open(request, timeout=15) as response:  # nosec B310: admin-configured endpoint
                body = json.loads(response.read())
        except HTTPError as exc:
            raise AIStudioError(_provider_error_message(exc)) from exc
        except (URLError, TimeoutError) as exc:
            raise AIStudioError(
                "Could not reach the provider's model list. Check the base URL and that the server is running."
            ) from exc
        except ValueError as exc:
            raise AIStudioError("The provider returned a model list that could not be read.") from exc
        models = protocols.parse_models_response(api_format, body if isinstance(body, dict) else {})
        return {"models": models}


class MCPRegistry:
    """Read the live MCP registration rather than maintaining a shadow list."""

    @staticmethod
    def public_tools() -> list[dict[str, Any]]:
        if not current_app.config.get("MCP_RBAC_ENABLED", False):
            return []
        allowlist = frozenset(current_app.config.get("AI_STUDIO_MCP_TOOL_ALLOWLIST", ()))
        if not allowlist:
            return []
        try:
            # The fork's MCP app registers its decorated tools in this live
            # component provider. Import is request-lazy so normal Superset
            # page loads do not pay the FastMCP import cost.
            from superset.mcp_service.app import mcp
        except ImportError:
            return []
        result = []
        for key, component in mcp.local_provider._components.items():
            if not key.startswith("tool:"):
                continue
            fn = getattr(component, "fn", None)
            name = getattr(component, "name", None)
            if not fn or not name or name not in allowlist:
                continue
            method = getattr(fn, "_method_permission_name", "read")
            if method != "read":
                continue
            view = getattr(fn, "_class_permission_name", None)
            can_use = bool(view and security_manager.can_access(f"can_{method}", view))
            raw_desc = (getattr(component, "description", "") or "").strip()
            summary = next((line.strip() for line in raw_desc.splitlines() if line.strip()), "")[:180]
            result.append(
                {
                    "name": name,
                    "group": (view or "System"),
                    "permission": f"can_{method} on {view or 'System'}",
                    "description": summary,
                    "can_use": can_use,
                }
            )
        return sorted(result, key=lambda item: (item["group"], item["name"]))


_DASHBOARD_EDITABLE_FIELDS = frozenset(
    {"dashboard_title", "slug", "position_json", "json_metadata", "css", "published"}
)
_CHART_EDITABLE_FIELDS = frozenset(
    {"slice_name", "description", "viz_type", "params"}
)


class ChangeStagingService:
    """Creates/apply/restores explicit, immutable-before-snapshot change sets."""

    @staticmethod
    def _editable_fields(resource_type: str, values: dict[str, Any]) -> dict[str, Any]:
        normalized = dict(values)
        if resource_type == "dashboard":
            if "title" in normalized and "dashboard_title" not in normalized:
                normalized["dashboard_title"] = normalized.pop("title")
            allowed = _DASHBOARD_EDITABLE_FIELDS
        else:
            allowed = _CHART_EDITABLE_FIELDS
        return {k: v for k, v in normalized.items() if k in allowed}

    @staticmethod
    def _resource(user: User, resource_type: str, resource_id: str) -> tuple[Any, dict[str, Any]]:
        if not resource_id.isdigit():
            raise AIStudioError("The proposed resource identifier is invalid.")
        if resource_type == "dashboard":
            resource = db.session.get(Dashboard, int(resource_id))
            if not resource or not security_manager.can_access_dashboard(resource):
                raise PermissionDenied("You do not have access to this dashboard.")
            try:
                security_manager.raise_for_editorship(resource)
            except SupersetSecurityException as exc:
                raise PermissionDenied("You do not have permission to edit this dashboard.") from exc
            return resource, _serialize_dashboard(resource)
        if resource_type == "chart":
            resource = db.session.get(Slice, int(resource_id))
            if not resource or not security_manager.can_access_chart(resource):
                raise PermissionDenied("You do not have access to this chart.")
            try:
                security_manager.raise_for_editorship(resource)
            except SupersetSecurityException as exc:
                raise PermissionDenied("You do not have permission to edit this chart.") from exc
            return resource, _serialize_chart(resource)
        raise AIStudioError("Only dashboard and chart changes can be applied by AI Studio currently.")

    @classmethod
    def stage(cls, user: User, payload: dict[str, Any]) -> AIStudioChangeSet:
        resource_type = str(payload.get("resource_type", ""))
        resource_id = str(payload.get("resource_id", ""))
        _, before = cls._resource(user, resource_type, resource_id)
        after = payload.get("after")
        if not isinstance(after, dict) or not after:
            raise AIStudioError("A proposed after-state is required.")
        if _has_privacy_markers(after):
            raise AIStudioError("The proposed change contains a privacy token and was refused.")
        editable_after = cls._editable_fields(resource_type, after)
        if not editable_after:
            raise AIStudioError("No editable fields were provided in the proposed change.")
        before_subset = {k: before.get(k) for k in editable_after}
        change = AIStudioChangeSet(
            user_id=user.id,
            resource_type=resource_type,
            resource_id=resource_id,
            title=str(payload.get("title") or f"Update {resource_type}"),
            before_json=json.dumps(before_subset),
            after_json=json.dumps(editable_after),
            rationale=str(payload.get("rationale") or ""),
        )
        db.session.add(change)
        db.session.commit()
        return change

    @classmethod
    def apply(cls, user: User, change: AIStudioChangeSet) -> AIStudioCheckpoint:
        if change.status != "pending":
            raise AIStudioError("Only pending changes can be applied.")
        _, current = cls._resource(user, change.resource_type, change.resource_id)
        checkpoint = AIStudioCheckpoint(change_set_id=change.id, user_id=user.id, resource_type=change.resource_type, resource_id=change.resource_id, snapshot_json=json.dumps(current))
        after = _json(change.after_json, {})
        allowed = cls._editable_fields(change.resource_type, after)
        if not allowed:
            raise AIStudioError("This staged change has no editable fields to apply.")
        if change.resource_type == "dashboard":
            UpdateDashboardCommand(int(change.resource_id), allowed).run()
        else:
            UpdateChartCommand(int(change.resource_id), allowed).run()
        change.status = "applied"
        change.applied_on = datetime.now(timezone.utc)
        db.session.add(checkpoint)
        db.session.commit()
        return checkpoint

    @classmethod
    def restore(cls, user: User, checkpoint: AIStudioCheckpoint) -> None:
        cls._resource(user, checkpoint.resource_type, checkpoint.resource_id)
        snapshot = _json(checkpoint.snapshot_json, {})
        allowed = cls._editable_fields(checkpoint.resource_type, snapshot)
        if checkpoint.resource_type == "dashboard":
            UpdateDashboardCommand(int(checkpoint.resource_id), allowed).run()
        else:
            UpdateChartCommand(int(checkpoint.resource_id), allowed).run()
        checkpoint.restored_on = datetime.now(timezone.utc)
        db.session.commit()


def change_to_dict(
    change: AIStudioChangeSet,
    checkpoint: AIStudioCheckpoint | None = None,
) -> dict[str, Any]:
    return {
        "id": str(change.id),
        "resource_type": change.resource_type,
        "resource_id": change.resource_id,
        "title": change.title,
        "status": change.status,
        "before": _json(change.before_json, {}),
        "after": _json(change.after_json, {}),
        "rationale": change.rationale,
        "created_on": change.created_on.isoformat(),
        "checkpoint_id": str(checkpoint.id) if checkpoint else None,
        "restored": bool(checkpoint and checkpoint.restored_on is not None),
    }
