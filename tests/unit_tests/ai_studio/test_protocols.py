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
"""Wire-format tests for AI Studio's provider protocols.

No network: the vendor responses are written out by hand from their public
documentation. These tests pin what is sent and how the reply is read back; a
live call to each vendor is a separate, manual check (see runbook 5aq).
"""

import base64
import json

from superset.ai_studio import protocols

TOOL = {
    "type": "function",
    "function": {
        "name": "list_dashboards",
        "description": "List dashboards.",
        "parameters": {
            "type": "object",
            "$defs": {
                "Filter": {
                    "type": "object",
                    "properties": {"col": {"type": "string"}},
                    "additionalProperties": False,
                }
            },
            "properties": {
                "request": {
                    "type": "object",
                    "properties": {
                        "filters": {"type": "array", "items": {"$ref": "#/$defs/Filter"}},
                        "page_size": {"type": "integer", "default": 10},
                    },
                    "additionalProperties": False,
                }
            },
        },
    },
}

CONVERSATION = [
    {"role": "system", "content": "Be brief."},
    {"role": "user", "content": "How many dashboards?"},
    {
        "role": "assistant",
        "content": None,
        "tool_calls": [
            {
                "id": "call_1",
                "type": "function",
                "function": {
                    "name": "list_dashboards",
                    "arguments": json.dumps({"request": {"page_size": 5}}),
                },
            }
        ],
    },
    {"role": "tool", "tool_call_id": "call_1", "content": json.dumps({"count": 3})},
]


def test_inline_schema_replaces_refs_and_drops_defs():
    schema = protocols.inline_schema(TOOL["function"]["parameters"])
    assert "$defs" not in schema
    filters = schema["properties"]["request"]["properties"]["filters"]
    assert filters["items"] == {
        "type": "object",
        "properties": {"col": {"type": "string"}},
        "additionalProperties": False,
    }


def test_gemini_schema_drops_keys_gemini_rejects():
    cleaned = protocols._gemini_schema(
        protocols.inline_schema(TOOL["function"]["parameters"])
    )
    text = json.dumps(cleaned)
    assert "additionalProperties" not in text
    assert "default" not in text
    assert '"type": "integer"' in text


def test_anthropic_request_moves_system_and_turns_tool_rounds_into_blocks():
    body = protocols.to_anthropic_request("claude-x", CONVERSATION, [TOOL])
    assert body["model"] == "claude-x"
    assert body["system"] == "Be brief."
    assert body["max_tokens"] == protocols.ANTHROPIC_MAX_TOKENS
    roles = [m["role"] for m in body["messages"]]
    assert roles == ["user", "assistant", "user"]
    assert body["messages"][1]["content"] == [
        {
            "type": "tool_use",
            "id": "call_1",
            "name": "list_dashboards",
            "input": {"request": {"page_size": 5}},
        }
    ]
    assert body["messages"][2]["content"] == [
        {"type": "tool_result", "tool_use_id": "call_1", "content": '{"count": 3}'}
    ]
    assert body["tools"][0]["name"] == "list_dashboards"
    assert body["tools"][0]["input_schema"]["properties"]["request"]["properties"]["filters"]["items"]["properties"]["col"] == {"type": "string"}


def test_anthropic_request_merges_neighbouring_turns_and_keeps_images():
    png = base64.b64encode(b"\x89PNG").decode()
    body = protocols.to_anthropic_request(
        "m",
        [
            {"role": "user", "content": "one"},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": "two"},
                    {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{png}"}},
                ],
            },
            {"role": "assistant", "content": "ok"},
        ],
    )
    assert len(body["messages"]) == 2
    first = body["messages"][0]["content"]
    assert first[0] == {"type": "text", "text": "one"}
    assert first[2] == {
        "type": "image",
        "source": {"type": "base64", "media_type": "image/png", "data": png},
    }


def test_anthropic_response_becomes_the_internal_message():
    message = protocols.from_anthropic_response(
        {
            "content": [
                {"type": "text", "text": "Let me check."},
                {"type": "tool_use", "id": "toolu_9", "name": "list_dashboards", "input": {"request": {}}},
            ],
            "stop_reason": "tool_use",
            "usage": {"input_tokens": 12, "output_tokens": 7},
        }
    )
    assert message["content"] == "Let me check."
    assert message["tool_calls"] == [
        {
            "id": "toolu_9",
            "type": "function",
            "function": {"name": "list_dashboards", "arguments": '{"request": {}}'},
        }
    ]
    assert message["usage"] == {"prompt_tokens": 12, "completion_tokens": 7, "total_tokens": 19}


def test_gemini_request_uses_model_role_function_calls_and_named_responses():
    body = protocols.to_gemini_request(CONVERSATION, [TOOL])
    assert body["systemInstruction"] == {"parts": [{"text": "Be brief."}]}
    assert [c["role"] for c in body["contents"]] == ["user", "model", "user"]
    assert body["contents"][1]["parts"] == [
        {"functionCall": {"name": "list_dashboards", "args": {"request": {"page_size": 5}}}}
    ]
    # the response carries the function's name, found from the call that asked for it
    assert body["contents"][2]["parts"] == [
        {"functionResponse": {"name": "list_dashboards", "response": {"count": 3}}}
    ]
    declaration = body["tools"][0]["functionDeclarations"][0]
    assert declaration["name"] == "list_dashboards"
    assert "$defs" not in json.dumps(declaration)


def test_gemini_non_object_tool_result_is_wrapped():
    body = protocols.to_gemini_request(
        [
            {"role": "user", "content": "x"},
            {"role": "assistant", "tool_calls": [{"id": "a", "function": {"name": "t", "arguments": "{}"}}]},
            {"role": "tool", "tool_call_id": "a", "content": "plain text"},
        ]
    )
    assert body["contents"][2]["parts"][0]["functionResponse"]["response"] == {"result": "plain text"}


def test_gemini_response_text_and_function_calls():
    message = protocols.from_gemini_response(
        {
            "candidates": [
                {
                    "content": {
                        "role": "model",
                        "parts": [
                            {"text": "Checking. "},
                            {"functionCall": {"name": "list_charts", "args": {"page_size": 2}}},
                        ],
                    }
                }
            ],
            "usageMetadata": {"promptTokenCount": 4, "candidatesTokenCount": 3},
        }
    )
    assert message["content"] == "Checking. "
    assert message["tool_calls"][0]["function"] == {
        "name": "list_charts",
        "arguments": '{"page_size": 2}',
    }
    assert message["tool_calls"][0]["id"] == "list_charts-1"
    assert message["usage"]["total_tokens"] == 7


def test_gemini_response_without_candidates_is_an_error():
    try:
        protocols.from_gemini_response({"promptFeedback": {"blockReason": "SAFETY"}})
    except protocols.ProtocolError:
        return
    raise AssertionError("expected ProtocolError")


def test_endpoints_and_auth_headers_per_family():
    assert protocols.endpoint_for("openai", "http://h/v1/", "m") == "http://h/v1/chat/completions"
    assert protocols.endpoint_for("anthropic", "https://api.anthropic.com/v1", "m") == (
        "https://api.anthropic.com/v1/messages"
    )
    assert protocols.endpoint_for("gemini", "https://g/v1beta", "gemini-x") == (
        "https://g/v1beta/models/gemini-x:generateContent"
    )
    assert protocols.auth_headers("openai", "k")["Authorization"] == "Bearer k"
    anthropic = protocols.auth_headers("anthropic", "k")
    assert anthropic["x-api-key"] == "k" and anthropic["anthropic-version"] == protocols.ANTHROPIC_VERSION
    assert protocols.auth_headers("gemini", "k")["x-goog-api-key"] == "k"
    # no key: no auth header is invented (a local Ollama needs none)
    assert "Authorization" not in protocols.auth_headers("openai", None)


def test_text_tool_call_becomes_a_structured_call():
    message = protocols.recover_text_tool_calls(
        {
            "role": "assistant",
            "content": 'Let me check.\n<tool_call>\n{"name": "list_dashboards", "arguments": {"request": {"page_size": 3}}}\n</tool_call>',
        }
    )
    assert message["content"] == "Let me check."
    assert message["tool_calls"] == [
        {
            "id": "text-call-0",
            "type": "function",
            "function": {
                "name": "list_dashboards",
                "arguments": '{"request": {"page_size": 3}}',
            },
        }
    ]


def test_structured_calls_and_plain_text_are_left_alone():
    structured = {"role": "assistant", "content": "x", "tool_calls": [{"id": "a"}]}
    assert protocols.recover_text_tool_calls(structured) is structured
    plain = {"role": "assistant", "content": "Just an answer."}
    assert protocols.recover_text_tool_calls(plain) is plain


def test_malformed_text_tool_call_is_not_invented():
    broken = {"role": "assistant", "content": '<tool_call>{"name": </tool_call>'}
    assert protocols.recover_text_tool_calls(broken) is broken


def test_gemini_schema_collapses_pydantic_optional_anyof_and_omits_empty_object():
    tool_with_optional = {
        "type": "function",
        "function": {
            "name": "list_dashboards",
            "description": "List dashboards.",
            "parameters": {
                "type": "object",
                "properties": {
                    "search": {
                        "anyOf": [{"type": "string"}, {"type": "null"}],
                        "default": None,
                        "description": "Search text.",
                    },
                    "page": {"type": ["integer", "null"]},
                },
            },
        },
    }
    zero_arg_tool = {
        "type": "function",
        "function": {
            "name": "health_check",
            "description": "Health check.",
            "parameters": {"type": "object", "properties": {}},
        },
    }
    body = protocols.to_gemini_request(
        [{"role": "user", "content": "check"}],
        [tool_with_optional, zero_arg_tool],
    )
    decls = body["tools"][0]["functionDeclarations"]
    assert decls[0]["parameters"]["properties"]["search"] == {
        "type": "string",
        "description": "Search text.",
    }
    assert decls[0]["parameters"]["properties"]["page"] == {"type": "integer"}
    assert "parameters" not in decls[1]


def test_azure_and_query_preserving_endpoints_and_headers():
    azure_base = "https://res.openai.azure.com/openai/deployments/gpt-4o?api-version=2024-10-21"
    assert protocols.endpoint_for("azure", azure_base, "gpt-4o") == (
        "https://res.openai.azure.com/openai/deployments/gpt-4o/chat/completions?api-version=2024-10-21"
    )
    assert protocols.endpoint_for(
        "openai",
        "https://res.openai.azure.com/openai/deployments/gpt-4o/chat/completions?api-version=2024-10-21",
        "gpt-4o",
    ) == "https://res.openai.azure.com/openai/deployments/gpt-4o/chat/completions?api-version=2024-10-21"
    azure_headers = protocols.auth_headers("azure", "az-k", azure_base)
    assert azure_headers["api-key"] == "az-k"
    assert "Authorization" not in azure_headers
    inferred_azure = protocols.auth_headers("openai", "az-k", azure_base)
    assert inferred_azure["api-key"] == "az-k"


def test_models_endpoint_and_response_parsing():
    assert protocols.models_endpoint_for("openai", "http://172.18.0.1:11434/v1") == (
        "http://172.18.0.1:11434/v1/models"
    )
    assert protocols.models_endpoint_for("gemini", "https://g/v1beta") == "https://g/v1beta/models"
    assert protocols.models_endpoint_for(
        "azure",
        "https://res.openai.azure.com/openai/deployments/dep?api-version=2024-10-21",
    ) is None
    assert protocols.parse_models_response(
        "openai", {"data": [{"id": "gpt-4.1"}, {"id": "gpt-4.1-mini"}]}
    ) == ["gpt-4.1", "gpt-4.1-mini"]
    assert protocols.parse_models_response(
        "gemini",
        {
            "models": [
                {"name": "models/gemini-2.5-flash", "supportedGenerationMethods": ["generateContent"]},
                {"name": "models/embedding-001", "supportedGenerationMethods": ["embedContent"]},
            ]
        },
    ) == ["gemini-2.5-flash"]

