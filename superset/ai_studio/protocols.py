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
"""Wire formats for the AI providers AI Studio can talk to.

AI Studio keeps one internal conversation shape, the OpenAI chat-completions
shape (``role``/``content``, assistant ``tool_calls``, ``role: tool`` results).
Each provider family gets a pair of pure functions here: one turns the internal
request into the vendor's request body, the other turns the vendor's response
back into the internal message shape. The rest of AI Studio (the tool loop, the
audit trail, the task runner) never sees a vendor format.

Supported families (the ``api_format`` of a provider row):

- ``openai``: OpenAI, Ollama (``/v1``), vLLM, LM Studio, OpenRouter,
  Groq, Mistral, DeepSeek, and any other OpenAI-compatible server.
- ``azure``: Azure OpenAI deployment or ``/openai/v1`` endpoints.
- ``anthropic``: Anthropic's Messages API (Claude).
- ``gemini``: Google's Gemini ``generateContent`` API.

This module imports nothing from Superset and does no I/O, so it can be tested
with the plain standard library.
"""

from __future__ import annotations

import base64
import copy
import json
import re
from typing import Any
from urllib import parse as urllib_parse

API_FORMATS = ("openai", "anthropic", "gemini", "azure")
ANTHROPIC_VERSION = "2023-06-01"
ANTHROPIC_MAX_TOKENS = 4096

_DATA_URL = re.compile(r"^data:([^;,]+);base64,(.*)$", re.DOTALL)


class ProtocolError(ValueError):
    """The internal conversation cannot be expressed in the provider's format."""


def _text_of(content: Any) -> str:
    """Plain text of a message's content (a string, or a list of text parts)."""
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "".join(
            str(part.get("text", ""))
            for part in content
            if isinstance(part, dict) and part.get("type") == "text"
        )
    return str(content)


def _parse_arguments(raw: Any) -> dict[str, Any]:
    if isinstance(raw, dict):
        return raw
    try:
        value = json.loads(raw or "{}")
    except (TypeError, ValueError):
        return {}
    return value if isinstance(value, dict) else {}


def _usage(prompt: int | None, completion: int | None) -> dict[str, int] | None:
    if prompt is None and completion is None:
        return None
    prompt = int(prompt or 0)
    completion = int(completion or 0)
    return {
        "prompt_tokens": prompt,
        "completion_tokens": completion,
        "total_tokens": prompt + completion,
    }


def inline_schema(
    schema: Any,
    defs: dict[str, Any] | None = None,
    seen: frozenset[str] = frozenset(),
) -> Any:
    """Replace ``$ref`` pointers with the definitions they name.

    MCP tools describe their arguments with ``$defs`` and ``$ref``. Gemini does
    not accept references, so they are inlined before a schema is sent to it
    (Anthropic accepts them, but inlining is harmless there).
    """
    if defs is None and isinstance(schema, dict):
        defs = schema.get("$defs", {}) or {}
    if isinstance(schema, list):
        return [inline_schema(item, defs, seen) for item in schema]
    if not isinstance(schema, dict):
        return schema
    ref = schema.get("$ref")
    if isinstance(ref, str) and ref.startswith("#/$defs/"):
        name = ref[len("#/$defs/") :]
        target = (defs or {}).get(name)
        if target is not None and name not in seen:
            merged = {k: v for k, v in schema.items() if k != "$ref"}
            return {
                **inline_schema(copy.deepcopy(target), defs, seen | {name}),
                **inline_schema(merged, defs, seen | {name}),
            }
    return {
        key: inline_schema(value, defs, seen)
        for key, value in schema.items()
        if key != "$defs"
    }


_GEMINI_UNSUPPORTED_KEYS = {
    "$schema",
    "additionalProperties",
    "title",
    "default",
    "examples",
    "$id",
    "const",
    "exclusiveMinimum",
    "exclusiveMaximum",
}


def _is_null_schema(node: Any) -> bool:
    return isinstance(node, dict) and node.get("type") == "null"


def _gemini_schema(schema: Any) -> Any:
    """A JSON schema reduced to the subset Gemini's function declarations accept."""
    if isinstance(schema, list):
        return [_gemini_schema(item) for item in schema]
    if not isinstance(schema, dict):
        return schema
    cleaned: dict[str, Any] = {}
    for key, value in schema.items():
        if key in _GEMINI_UNSUPPORTED_KEYS:
            continue
        if key == "type" and isinstance(value, list):
            non_null = [t for t in value if t != "null"]
            if non_null:
                cleaned["type"] = non_null[0]
            continue
        if key in ("anyOf", "oneOf") and isinstance(value, list):
            branches = [_gemini_schema(item) for item in value if not _is_null_schema(item)]
            if len(branches) == 1 and isinstance(branches[0], dict):
                for b_key, b_val in branches[0].items():
                    cleaned.setdefault(b_key, b_val)
            elif branches:
                cleaned["anyOf"] = branches
            continue
        cleaned[key] = _gemini_schema(value)
    # Gemini wants a type on every schema node; an enum of strings is a string.
    if "enum" in cleaned and "type" not in cleaned:
        cleaned["type"] = "string"
    if "properties" in cleaned and "type" not in cleaned:
        cleaned["type"] = "object"
    return cleaned


# --------------------------------------------------------------------------
# Anthropic Messages API
# --------------------------------------------------------------------------


def _anthropic_image(url: str) -> dict[str, Any]:
    match = _DATA_URL.match(url)
    if match:
        return {
            "type": "image",
            "source": {
                "type": "base64",
                "media_type": match.group(1),
                "data": match.group(2),
            },
        }
    return {"type": "image", "source": {"type": "url", "url": url}}


def _anthropic_blocks(content: Any) -> list[dict[str, Any]]:
    if isinstance(content, str):
        return [{"type": "text", "text": content}] if content else []
    blocks: list[dict[str, Any]] = []
    for part in content or []:
        if not isinstance(part, dict):
            continue
        if part.get("type") == "text" and part.get("text"):
            blocks.append({"type": "text", "text": part["text"]})
        elif part.get("type") == "image_url":
            url = (part.get("image_url") or {}).get("url", "")
            if url:
                blocks.append(_anthropic_image(url))
    return blocks


def to_anthropic_request(
    model: str,
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """The body of a ``POST /v1/messages`` call."""
    system_parts: list[str] = []
    converted: list[dict[str, Any]] = []

    def add(role: str, blocks: list[dict[str, Any]]) -> None:
        if not blocks:
            return
        # The API wants strict user/assistant alternation; merge neighbours.
        if converted and converted[-1]["role"] == role:
            converted[-1]["content"].extend(blocks)
        else:
            converted.append({"role": role, "content": blocks})

    for message in messages:
        role = message.get("role")
        if role == "system":
            text = _text_of(message.get("content"))
            if text:
                system_parts.append(text)
        elif role == "user":
            add("user", _anthropic_blocks(message.get("content")))
        elif role == "assistant":
            blocks = _anthropic_blocks(message.get("content"))
            for call in message.get("tool_calls") or []:
                fn = call.get("function", {}) or {}
                blocks.append(
                    {
                        "type": "tool_use",
                        "id": str(call.get("id", "")),
                        "name": str(fn.get("name", "")),
                        "input": _parse_arguments(fn.get("arguments")),
                    }
                )
            add("assistant", blocks)
        elif role == "tool":
            add(
                "user",
                [
                    {
                        "type": "tool_result",
                        "tool_use_id": str(message.get("tool_call_id", "")),
                        "content": _text_of(message.get("content")),
                    }
                ],
            )
    if not converted:
        raise ProtocolError("The conversation has no message to send.")
    body: dict[str, Any] = {
        "model": model,
        "max_tokens": ANTHROPIC_MAX_TOKENS,
        "messages": converted,
    }
    if system_parts:
        body["system"] = "\n\n".join(system_parts)
    if tools:
        body["tools"] = [
            {
                "name": tool["function"]["name"],
                "description": tool["function"].get("description", ""),
                "input_schema": inline_schema(
                    tool["function"].get("parameters")
                    or {"type": "object", "properties": {}}
                ),
            }
            for tool in tools
        ]
    return body


def from_anthropic_response(body: dict[str, Any]) -> dict[str, Any]:
    """The internal (OpenAI-shaped) message for an Anthropic response."""
    texts: list[str] = []
    tool_calls: list[dict[str, Any]] = []
    for block in body.get("content") or []:
        if not isinstance(block, dict):
            continue
        if block.get("type") == "text":
            texts.append(str(block.get("text", "")))
        elif block.get("type") == "tool_use":
            tool_calls.append(
                {
                    "id": str(block.get("id", "")),
                    "type": "function",
                    "function": {
                        "name": str(block.get("name", "")),
                        "arguments": json.dumps(block.get("input") or {}),
                    },
                }
            )
    usage = body.get("usage") or {}
    message: dict[str, Any] = {
        "role": "assistant",
        "content": "".join(texts),
        "usage": _usage(usage.get("input_tokens"), usage.get("output_tokens")),
    }
    if tool_calls:
        message["tool_calls"] = tool_calls
    return message


# --------------------------------------------------------------------------
# Google Gemini generateContent API
# --------------------------------------------------------------------------


def _gemini_parts(content: Any) -> list[dict[str, Any]]:
    if isinstance(content, str):
        return [{"text": content}] if content else []
    parts: list[dict[str, Any]] = []
    for part in content or []:
        if not isinstance(part, dict):
            continue
        if part.get("type") == "text" and part.get("text"):
            parts.append({"text": part["text"]})
        elif part.get("type") == "image_url":
            url = (part.get("image_url") or {}).get("url", "")
            match = _DATA_URL.match(url)
            if match:
                parts.append(
                    {"inlineData": {"mimeType": match.group(1), "data": match.group(2)}}
                )
            elif url:
                parts.append({"fileData": {"fileUri": url}})
    return parts


def _tool_result_payload(content: Any) -> dict[str, Any]:
    text = _text_of(content)
    try:
        value = json.loads(text)
    except (TypeError, ValueError):
        return {"result": text}
    return value if isinstance(value, dict) else {"result": value}


def to_gemini_request(
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """The body of a ``models/{model}:generateContent`` call (the model is in the URL)."""
    system_parts: list[str] = []
    names_by_id: dict[str, str] = {}
    contents: list[dict[str, Any]] = []

    def add(role: str, parts: list[dict[str, Any]]) -> None:
        if not parts:
            return
        if contents and contents[-1]["role"] == role:
            contents[-1]["parts"].extend(parts)
        else:
            contents.append({"role": role, "parts": parts})

    for message in messages:
        role = message.get("role")
        if role == "system":
            text = _text_of(message.get("content"))
            if text:
                system_parts.append(text)
        elif role == "user":
            add("user", _gemini_parts(message.get("content")))
        elif role == "assistant":
            parts = _gemini_parts(message.get("content"))
            for call in message.get("tool_calls") or []:
                fn = call.get("function", {}) or {}
                name = str(fn.get("name", ""))
                names_by_id[str(call.get("id", ""))] = name
                parts.append(
                    {
                        "functionCall": {
                            "name": name,
                            "args": _parse_arguments(fn.get("arguments")),
                        }
                    }
                )
            add("model", parts)
        elif role == "tool":
            name = names_by_id.get(str(message.get("tool_call_id", "")), "tool")
            add(
                "user",
                [
                    {
                        "functionResponse": {
                            "name": name,
                            "response": _tool_result_payload(message.get("content")),
                        }
                    }
                ],
            )
    if not contents:
        raise ProtocolError("The conversation has no message to send.")
    body: dict[str, Any] = {"contents": contents}
    if system_parts:
        body["systemInstruction"] = {"parts": [{"text": "\n\n".join(system_parts)}]}
    if tools:
        declarations = []
        for tool in tools:
            decl: dict[str, Any] = {
                "name": tool["function"]["name"],
                "description": tool["function"].get("description", ""),
            }
            params = _gemini_schema(
                inline_schema(tool["function"].get("parameters") or {})
            )
            # Gemini v1beta rejects OBJECT schemas whose properties dict is empty.
            if isinstance(params, dict) and params.get("properties"):
                decl["parameters"] = params
            declarations.append(decl)
        body["tools"] = [{"functionDeclarations": declarations}]
    return body


def from_gemini_response(body: dict[str, Any]) -> dict[str, Any]:
    """The internal (OpenAI-shaped) message for a Gemini response."""
    candidates = body.get("candidates") or []
    if not candidates:
        raise ProtocolError("The provider returned no candidate answer.")
    parts = ((candidates[0] or {}).get("content") or {}).get("parts") or []
    texts: list[str] = []
    tool_calls: list[dict[str, Any]] = []
    for index, part in enumerate(parts):
        if not isinstance(part, dict):
            continue
        if "text" in part:
            texts.append(str(part["text"]))
        elif "functionCall" in part:
            call = part["functionCall"] or {}
            name = str(call.get("name", ""))
            # Gemini has no call ids; the name and position make one unique
            # within the turn, which is what the tool loop needs to match results.
            tool_calls.append(
                {
                    "id": f"{name}-{index}",
                    "type": "function",
                    "function": {
                        "name": name,
                        "arguments": json.dumps(call.get("args") or {}),
                    },
                }
            )
    usage = body.get("usageMetadata") or {}
    message: dict[str, Any] = {
        "role": "assistant",
        "content": "".join(texts),
        "usage": _usage(
            usage.get("promptTokenCount"), usage.get("candidatesTokenCount")
        ),
    }
    if tool_calls:
        message["tool_calls"] = tool_calls
    return message


# --------------------------------------------------------------------------
# Tool calls written as text
# --------------------------------------------------------------------------

_TEXT_TOOL_CALL = re.compile(r"<tool_call>\s*(\{.*?\})\s*</tool_call>", re.DOTALL)


def recover_text_tool_calls(message: dict[str, Any]) -> dict[str, Any]:
    """Read tool calls a model wrote as text, when the server did not parse them.

    Qwen-family models behind OpenAI-compatible servers sometimes answer with
    ``<tool_call>{"name": ..., "arguments": {...}}</tool_call>`` in the content
    and no structured ``tool_calls``. When that happens and the structured field
    is empty, the blocks become real tool calls and are removed from the text.
    Anything else is returned unchanged.
    """
    if message.get("tool_calls") or not isinstance(message.get("content"), str):
        return message
    calls: list[dict[str, Any]] = []
    for index, match in enumerate(_TEXT_TOOL_CALL.finditer(message["content"])):
        try:
            payload = json.loads(match.group(1))
        except ValueError:
            continue
        name = payload.get("name") if isinstance(payload, dict) else None
        if not isinstance(name, str) or not name:
            continue
        arguments = payload.get("arguments", {})
        calls.append(
            {
                "id": f"text-call-{index}",
                "type": "function",
                "function": {
                    "name": name,
                    "arguments": arguments
                    if isinstance(arguments, str)
                    else json.dumps(arguments or {}),
                },
            }
        )
    if not calls:
        return message
    text = _TEXT_TOOL_CALL.sub("", message["content"]).strip()
    return {**message, "content": text, "tool_calls": calls}


# --------------------------------------------------------------------------
# Routing
# --------------------------------------------------------------------------


def _append_path(base_url: str, suffix: str) -> str:
    """Append ``suffix`` to the URL path while preserving any query string."""
    parts = urllib_parse.urlsplit(base_url.strip())
    path = parts.path.rstrip("/")
    if not path.endswith(suffix):
        path = f"{path}{suffix}"
    return urllib_parse.urlunsplit((parts.scheme, parts.netloc, path, parts.query, ""))


def _is_azure_host(base_url: str | None) -> bool:
    if not base_url:
        return False
    host = (urllib_parse.urlsplit(base_url).hostname or "").lower()
    return host.endswith(".openai.azure.com") or host.endswith(".cognitiveservices.azure.com")


def endpoint_for(api_format: str, base_url: str, model: str) -> str:
    """The URL a chat request is posted to for a provider family."""
    if api_format == "anthropic":
        return _append_path(base_url, "/messages")
    if api_format == "gemini":
        parts = urllib_parse.urlsplit(base_url.strip())
        path = parts.path.rstrip("/")
        if not path.endswith(":generateContent"):
            path = f"{path}/models/{urllib_parse.quote(model, safe='')}:generateContent"
        return urllib_parse.urlunsplit((parts.scheme, parts.netloc, path, parts.query, ""))
    return _append_path(base_url, "/chat/completions")


def models_endpoint_for(api_format: str, base_url: str) -> str | None:
    """The URL used to list offered models for a provider family, or None if unsupported."""
    parts = urllib_parse.urlsplit(base_url.strip())
    path = parts.path.rstrip("/")
    for suffix in ("/chat/completions", "/messages"):
        if path.endswith(suffix):
            path = path[: -len(suffix)]
            break
    if api_format == "azure":
        if "/deployments/" in path and not path.endswith("/openai/v1"):
            return None
        path = f"{path}/models"
    else:
        path = f"{path}/models"
    return urllib_parse.urlunsplit((parts.scheme, parts.netloc, path, parts.query, ""))


def parse_models_response(api_format: str, body: dict[str, Any]) -> list[str]:
    """Extract model IDs from a ``GET /models`` response for any supported family."""
    if api_format == "gemini":
        items = body.get("models") or []
        names = []
        for item in items:
            if not isinstance(item, dict):
                continue
            methods = item.get("supportedGenerationMethods")
            if isinstance(methods, list) and "generateContent" not in methods:
                continue
            name = str(item.get("name") or "").strip()
            if name.startswith("models/"):
                name = name[len("models/") :]
            if name:
                names.append(name)
        return sorted(dict.fromkeys(names))
    items = body.get("data") or body.get("models") or []
    names = []
    for item in items:
        if isinstance(item, dict):
            name = str(item.get("id") or item.get("name") or "").strip()
            if name:
                names.append(name)
    return sorted(dict.fromkeys(names))


def auth_headers(
    api_format: str,
    api_key: str | None,
    base_url: str | None = None,
) -> dict[str, str]:
    """Headers that carry the key in the way the provider family expects it."""
    headers = {"Content-Type": "application/json"}
    if api_format == "anthropic":
        headers["anthropic-version"] = ANTHROPIC_VERSION
    if not api_key:
        return headers
    if api_format == "anthropic":
        headers["x-api-key"] = api_key
    elif api_format == "gemini":
        headers["x-goog-api-key"] = api_key
    elif api_format == "azure" or (api_format == "openai" and _is_azure_host(base_url)):
        headers["api-key"] = api_key
    else:
        headers["Authorization"] = f"Bearer {api_key}"
    return headers


def encode_image_b64(data: bytes, mime: str) -> str:
    """A data URL for image bytes (used when a caller holds raw bytes)."""
    return f"data:{mime};base64,{base64.b64encode(data).decode('ascii')}"
