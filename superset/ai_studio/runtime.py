# Licensed to the Apache Software Foundation (ASF) under one
# or more contributor license agreements.  See the NOTICE file
# distributed with this work for additional information
# regarding copyright ownership.  The ASF licenses this file
# to you under the Apache License, Version 2.0 (the
# "License"); you may not use this file except in compliance
# with the License.  You may obtain a copy of the License at
#
#   http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing,
# software distributed under the License is distributed on an
# "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
# KIND, either express or implied.  See the License for the
# specific language governing permissions and limitations
# under the License.
"""Runtime wiring for the AI Studio privacy guard.

Loads the dictionary and key named in AI_STUDIO_PRIVACY, builds the small judge
client, and exposes the remote-provider switch. Nothing here prints or logs a
sensitive value. If the guard is not configured, every caller fails closed.
"""

from __future__ import annotations

import json
import os
import urllib.request
from typing import Any, Callable

from flask import current_app

from superset.ai_studio import privacy
from superset.ai_studio.services import AIStudioError, allow_remote, local_hosts, privacy_settings

MAX_MESSAGES = 80
MAX_MESSAGE_CHARS = 60000
MAX_TOOL_RESULT_CHARS = 8000

_cache: dict[str, Any] = {"key": None, "guard": None}


class JudgeError(privacy.JudgeUnavailable):
    """The judge did not return a usable answer."""


def settings() -> dict[str, Any]:
    return privacy_settings()


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Never follow a redirect: a redirect could move a local call to another host."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D401
        return None


def _file_stamp(path: str) -> tuple[str, float, int]:
    stat = os.stat(path)
    return path, stat.st_mtime, stat.st_size


def get_guard() -> privacy.Guard | None:
    """The configured guard, or None when the dictionary or key is not set up."""
    config = settings()
    dictionary_path = config.get("dictionary_path")
    key_path = config.get("key_path")
    if not dictionary_path or not key_path:
        return None
    try:
        stamp = (_file_stamp(dictionary_path), _file_stamp(key_path))
    except OSError:
        return None
    if _cache["key"] == stamp and _cache["guard"] is not None:
        return _cache["guard"]
    judge = make_judge(config)
    try:
        guard = privacy.build_guard(dictionary_path, key_path, judge=judge, judge_required_for_remote=True)
    except (privacy.PrivacyError, OSError, ValueError, KeyError):
        return None
    _cache.update(key=stamp, guard=guard)
    return guard


def require_guard() -> privacy.Guard:
    guard = get_guard()
    if guard is None:
        raise AIStudioError(
            "AI Studio cannot run until its privacy guard is set up by an administrator."
        )
    return guard


def make_judge(config: dict[str, Any] | None = None) -> Callable[[str], list[str]] | None:
    """A judge that asks a small local model for personal-data spans, or None if not configured."""
    config = settings() if config is None else config
    url = config.get("judge_url")
    model = config.get("judge_model")
    if not url or not model:
        return None
    url = str(url).rstrip("/")

    def judge(text: str) -> list[str]:
        if not text.strip():
            return []
        payload = json.dumps(
            {
                "model": model,
                "stream": False,
                "format": "json",
                "options": {"temperature": 0, "seed": 7},
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            'Identify personal names of individuals (in any script), employee IDs, '
                            'email addresses, telephone numbers, or street addresses in the text.\n'
                            'Return JSON ONLY: {"spans": ["exact substring", ...]}.\n'
                            'NEVER include generic nouns, roles, BI terms (dashboard, chart, project, '
                            'table, dataset, database, member, staff, owner, user, summary, hours), '
                            'technical identifiers (snake_case names, IDs), or tokens like [[PERSON_...]].\n'
                            'If there are none, return {"spans": []}.\n'
                            'Examples:\n'
                            'Input: "The dashboard contains 4 charts." -> {"spans": []}\n'
                            'Input: "Ask Somchai Phanich or 山田太郎 at somchai@example.com." -> '
                            '{"spans": ["Somchai Phanich", "山田太郎", "somchai@example.com"]}\n'
                            'Input: "Project Analysis has Staff [[PERSON_abc]] on duty." -> {"spans": []}'
                        ),
                    },
                    {"role": "user", "content": text},
                ],
            },
            ensure_ascii=False,
        ).encode("utf-8")
        request = urllib.request.Request(
            url + "/api/chat", data=payload, headers={"Content-Type": "application/json"}, method="POST"
        )
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoRedirect())
        try:
            with opener.open(request, timeout=15) as response:  # nosec B310: admin-configured local judge
                body = json.loads(response.read())
            content = (body.get("message") or {}).get("content") or ""
            parsed = json.loads(content)
        except (OSError, ValueError, TypeError) as exc:
            raise JudgeError("the privacy judge did not return a usable answer") from exc
        spans = parsed.get("spans") if isinstance(parsed, dict) else None
        if not isinstance(spans, list):
            raise JudgeError("the privacy judge returned an unexpected shape")
        return [span for span in spans if isinstance(span, str) and span in text]

    return judge


def restore_value(guard: privacy.Guard, value: Any, allowed: set[str] | None) -> Any:
    """Restore tokens inside a JSON-like value. Returns a copy."""
    if isinstance(value, str):
        return guard.restore(value, allowed)
    if isinstance(value, list):
        return [restore_value(guard, item, allowed) for item in value]
    if isinstance(value, dict):
        return {restore_value(guard, k, allowed) if isinstance(k, str) else k: restore_value(guard, v, allowed) for k, v in value.items()}
    return value


def contains_token_markers(value: Any) -> bool:
    """True if any string in a JSON-like value holds a token or a redaction marker."""
    if isinstance(value, str):
        return "[[" in value or bool(privacy.tokens_in(value))
    if isinstance(value, list):
        return any(contains_token_markers(item) for item in value)
    if isinstance(value, dict):
        return any(contains_token_markers(k) or contains_token_markers(v) for k, v in value.items())
    return False


__all__ = [
    "MAX_MESSAGES",
    "MAX_MESSAGE_CHARS",
    "MAX_TOOL_RESULT_CHARS",
    "JudgeError",
    "contains_token_markers",
    "get_guard",
    "make_judge",
    "require_guard",
    "restore_value",
    "settings",
]
