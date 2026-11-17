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
"""Unit tests for Chart Explore AI Studio context, RBAC, and Privacy Guard integration."""
from __future__ import annotations

import json
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest

from superset.ai_studio import privacy, register_ai_studio
from superset.ai_studio.services import AIStudioError, ContextBuilder, PermissionDenied
from superset.daos.exceptions import DatasourceNotFound
from superset.errors import ErrorLevel, SupersetError, SupersetErrorType
from superset.exceptions import SupersetSecurityException
from superset.models.sql_lab import Query
from superset.utils.core import DatasourceType


def _make_column(name: str, col_type: str = "VARCHAR", is_dttm: bool = False):
    return SimpleNamespace(column_name=name, type=col_type, is_dttm=is_dttm)


def _make_metric(name: str, verbose_name: str | None = None):
    return SimpleNamespace(metric_name=name, verbose_name=verbose_name)


def _make_table_ds(
    ds_id: int = 28,
    name: str = "mh.v_project_hours",
    columns=None,
    metrics=None,
    deleted_at=None,
):
    return SimpleNamespace(
        id=ds_id,
        type="table",
        name=name,
        table_name=name,
        perm=f"[hsc_bi].[{name}](id:{ds_id})",
        deleted_at=deleted_at,
        columns=columns
        if columns is not None
        else [
            _make_column("dept_name", "VARCHAR", False),
            _make_column("work_date", "DATE", True),
            _make_column("hours", "NUMERIC", False),
        ],
        metrics=metrics
        if metrics is not None
        else [
            _make_metric("count", "Row Count"),
            _make_metric("hours_sum", "Total Hours"),
        ],
    )


def _make_chart(
    chart_id: int = 10,
    slice_name: str = "Project Hours by Dept",
    datasource_id: int = 28,
    datasource_type: str = "table",
    datasource_name: str = "mh.v_project_hours",
    viz_type: str = "echarts_timeseries_bar",
    form_data=None,
    deleted_at=None,
):
    fd = (
        form_data
        if form_data is not None
        else {
            "slice_id": chart_id,
            "viz_type": viz_type,
            "datasource": f"{datasource_id}__{datasource_type}",
            "metrics": ["hours_sum"],
            "groupby": ["dept_name"],
            "time_range": "Last 30 days",
            "granularity_sqla": "work_date",
            "row_limit": 500,
            "adhoc_filters": [
                {
                    "clause": "WHERE",
                    "expressionType": "SIMPLE",
                    "subject": "dept_name",
                    "operator": "IN",
                    "comparator": ["Engineering"],
                }
            ],
        }
    )
    return SimpleNamespace(
        id=chart_id,
        slice_name=slice_name,
        datasource_id=datasource_id,
        datasource_type=datasource_type,
        datasource_name=datasource_name,
        viz_type=viz_type,
        form_data=fd,
        params=json.dumps(fd),
        deleted_at=deleted_at,
    )


@pytest.fixture
def ai_studio_client(app):
    register_ai_studio(app)
    prior_enabled = app.config.get("AI_STUDIO_ENABLED")
    app.config["AI_STUDIO_ENABLED"] = True
    auth_user = SimpleNamespace(is_authenticated=True, id=7, username="analyst")
    with patch("superset.ai_studio.api.current_user", auth_user):
        yield app.test_client()
    if prior_enabled is None:
        app.config.pop("AI_STUDIO_ENABLED", None)
    else:
        app.config["AI_STUDIO_ENABLED"] = prior_enabled


def test_explore_context_saved_chart_post_and_get(ai_studio_client):
    chart = _make_chart()
    ds = _make_table_ds()
    sec = MagicMock()
    sec.can_access_chart.return_value = True
    sec.is_admin.return_value = False
    sec.can_access.return_value = True
    sec.is_editor.return_value = True

    with (
        patch("superset.ai_studio.services.db.session.get", return_value=chart),
        patch("superset.ai_studio.services.DatasourceDAO.get_datasource", return_value=ds),
        patch("superset.ai_studio.services.security_manager", sec),
    ):
        resp = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={"chart_id": 10},
        )
        assert resp.status_code == 200
        body = resp.get_json()
        ctx = body["context"]
        assert ctx["view"] == "explore"
        assert ctx["chart_id"] == 10
        assert ctx["chart_name"] == "Project Hours by Dept"
        assert ctx["datasource_id"] == 28
        assert ctx["datasource_type"] == "table"
        assert ctx["datasource_name"] == "mh.v_project_hours"
        assert ctx["viz_type"] == "echarts_timeseries_bar"
        assert ctx["metrics"] == ["hours_sum"]
        assert ctx["groupby"] == ["dept_name"]
        assert len(ctx["filters"]) == 1
        assert ctx["filters"][0]["subject"] == "dept_name"
        assert ctx["time_range"] == "Last 30 days"
        assert ctx["granularity_sqla"] == "work_date"
        assert ctx["row_limit"] == 500
        assert [c["name"] for c in ctx["columns"]] == ["dept_name", "work_date", "hours"]
        assert [m["name"] for m in ctx["available_metrics"]] == ["count", "hours_sum"]
        assert ctx["permissions"] == {
            "chart_read": True,
            "chart_write": True,
            "datasource_read": True,
        }

        # GET support for simple ID-based queries
        get_resp = ai_studio_client.get("/api/v1/ai-studio/context/explore?chart_id=10")
        assert get_resp.status_code == 200
        assert get_resp.get_json()["context"]["chart_id"] == 10
        # Chart's own datasource was already covered by can_access_chart
        sec.can_access_datasource.assert_not_called()


def test_explore_context_unsaved_chart_and_form_data_datasource(ai_studio_client):
    ds = _make_table_ds(ds_id=42, name="mh.ref_pj_prefix")
    sec = MagicMock()
    sec.can_access_datasource.return_value = True
    sec.is_admin.return_value = False
    sec.can_access.return_value = False

    with (
        patch("superset.ai_studio.services.DatasourceDAO.get_datasource", return_value=ds) as mock_dao,
        patch("superset.ai_studio.services.security_manager", sec),
    ):
        resp = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={
                "datasource_id": 42,
                "datasource_type": "table",
                "viz_type": "big_number_total",
                "chart_name": "Draft Prefix Count",
                "form_data": {
                    "metric": {"label": "Total", "aggregate": "COUNT", "column": {"column_name": "prefix"}},
                    "groupby": ["category"],
                    "row_limit": 100,
                },
            },
        )
        assert resp.status_code == 200
        ctx = resp.get_json()["context"]
        assert ctx["view"] == "explore"
        assert ctx["chart_id"] is None
        assert ctx["chart_name"] == "Draft Prefix Count"
        assert ctx["datasource_id"] == 42
        assert ctx["datasource_name"] == "mh.ref_pj_prefix"
        assert ctx["viz_type"] == "big_number_total"
        assert ctx["metrics"] == [{"label": "Total", "aggregate": "COUNT", "column": "prefix"}]
        assert ctx["groupby"] == ["category"]
        assert ctx["permissions"] == {
            "chart_read": False,
            "chart_write": False,
            "datasource_read": True,
        }
        mock_dao.assert_called_once_with(DatasourceType.TABLE, 42)
        sec.can_access_datasource.assert_called_once_with(ds)

        # Fallback parsing of form_data.datasource "<id>__<type>" when top-level datasource_id omitted
        resp2 = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={"form_data": {"datasource": "42__table", "viz_type": "table"}},
        )
        assert resp2.status_code == 200
        assert resp2.get_json()["context"]["datasource_id"] == 42


def test_explore_context_query_datasource_authorship_path(ai_studio_client):
    query_ds = MagicMock(spec=Query)
    query_ds.id = 77
    query_ds.type = "query"
    query_ds.tab_name = "Adhoc Labor Query"
    query_ds.name = "sqllab_adhoc_labor_query"
    query_ds.deleted_at = None
    query_ds.columns = [_make_column("emp_id", "INTEGER"), _make_column("hours", "FLOAT")]

    sec = MagicMock()
    sec.is_admin.return_value = False
    sec.can_access.return_value = True

    with (
        patch("superset.ai_studio.services.DatasourceDAO.get_datasource", return_value=query_ds),
        patch("superset.ai_studio.services.security_manager", sec),
    ):
        resp = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={"datasource_id": 77, "datasource_type": "query", "viz_type": "table"},
        )
        assert resp.status_code == 200
        ctx = resp.get_json()["context"]
        assert ctx["datasource_id"] == 77
        assert ctx["datasource_type"] == "query"
        assert ctx["datasource_name"] == "Adhoc Labor Query"
        assert ctx["available_metrics"] == []
        sec.raise_for_access.assert_called_once_with(
            query=query_ds,
            datasource=query_ds,
            allow_query_authorship_bypass=True,
            allow_editorship=False,
        )

        # Denied when raise_for_access rejects non-author
        sec.raise_for_access.side_effect = SupersetSecurityException(
            SupersetError(
                message="Forbidden",
                error_type=SupersetErrorType.GENERIC_BACKEND_ERROR,
                level=ErrorLevel.ERROR,
            )
        )
        denied = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={"datasource_id": 77, "datasource_type": "query"},
        )
        assert denied.status_code == 403


def test_explore_context_rbac_denies_unauthorized_or_missing_chart_without_leak(ai_studio_client):
    secret_chart = _make_chart(chart_id=55, slice_name="SECRET_EXEC_COMP")
    sec = MagicMock()
    sec.can_access_chart.return_value = False

    with (
        patch("superset.ai_studio.services.db.session.get", return_value=secret_chart),
        patch("superset.ai_studio.services.security_manager", sec),
    ):
        resp = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={"chart_id": 55},
        )
        assert resp.status_code == 403
        assert "SECRET_EXEC_COMP" not in resp.get_data(as_text=True)

    # Missing chart returns identical 403
    with (
        patch("superset.ai_studio.services.db.session.get", return_value=None),
        patch("superset.ai_studio.services.security_manager", sec),
    ):
        resp_missing = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={"chart_id": 9999},
        )
        assert resp_missing.status_code == 403
        assert resp_missing.get_json()["message"] == resp.get_json()["message"]


def test_explore_context_rbac_denies_unauthorized_or_missing_datasource(ai_studio_client):
    secret_ds = _make_table_ds(ds_id=99, name="SECRET_PAYROLL")
    sec = MagicMock()
    sec.can_access_datasource.return_value = False

    with (
        patch("superset.ai_studio.services.DatasourceDAO.get_datasource", return_value=secret_ds),
        patch("superset.ai_studio.services.security_manager", sec),
    ):
        resp = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={"datasource_id": 99, "datasource_type": "table"},
        )
        assert resp.status_code == 403
        assert "SECRET_PAYROLL" not in resp.get_data(as_text=True)

    with (
        patch("superset.ai_studio.services.DatasourceDAO.get_datasource", side_effect=DatasourceNotFound()),
        patch("superset.ai_studio.services.security_manager", sec),
    ):
        resp_missing = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={"datasource_id": 8888, "datasource_type": "table"},
        )
        assert resp_missing.status_code == 403


def test_explore_context_prevents_cross_datasource_bypass(ai_studio_client):
    # User can view chart 10 (on dataset 28), but attempts to swap datasource_id=99 or form_data.datasource="99__table"
    chart = _make_chart(chart_id=10, datasource_id=28, datasource_type="table")
    forbidden_ds = _make_table_ds(ds_id=99, name="SECRET_PAYROLL")
    sec = MagicMock()
    sec.can_access_chart.return_value = True
    sec.can_access_datasource.return_value = False

    with (
        patch("superset.ai_studio.services.db.session.get", return_value=chart),
        patch("superset.ai_studio.services.DatasourceDAO.get_datasource", return_value=forbidden_ds) as mock_dao,
        patch("superset.ai_studio.services.security_manager", sec),
    ):
        resp_ds = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={"chart_id": 10, "datasource_id": 99, "datasource_type": "table"},
        )
        assert resp_ds.status_code == 403
        assert "SECRET_PAYROLL" not in resp_ds.get_data(as_text=True)
        mock_dao.assert_called_with(DatasourceType.TABLE, 99)
        sec.can_access_datasource.assert_called_with(forbidden_ds)

        resp_fd = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={"chart_id": 10, "form_data": {"datasource": "99__table"}},
        )
        assert resp_fd.status_code == 403
        assert "SECRET_PAYROLL" not in resp_fd.get_data(as_text=True)


def test_explore_context_ignores_client_spoofed_metadata(ai_studio_client):
    chart = _make_chart(chart_id=10, slice_name="Real Chart Title", datasource_id=28)
    ds = _make_table_ds(ds_id=28, name="real.dataset")
    sec = MagicMock()
    sec.can_access_chart.return_value = True
    sec.is_admin.return_value = True

    with (
        patch("superset.ai_studio.services.db.session.get", return_value=chart),
        patch("superset.ai_studio.services.DatasourceDAO.get_datasource", return_value=ds),
        patch("superset.ai_studio.services.security_manager", sec),
    ):
        resp = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={
                "chart_id": 10,
                "chart_name": "SPOOFED CHART",
                "datasource_name": "SPOOFED DATASET",
                "columns": [{"name": "evil_col"}],
                "available_metrics": [{"name": "evil_metric"}],
                "form_data": {"slice_id": 999, "viz_type": "pie"},
            },
        )
        assert resp.status_code == 200
        ctx = resp.get_json()["context"]
        assert ctx["chart_id"] == 10
        assert ctx["chart_name"] == "Real Chart Title"
        assert ctx["datasource_name"] == "real.dataset"
        assert ctx["viz_type"] == "pie"
        assert all(c["name"] != "evil_col" for c in ctx["columns"])
        assert all(m["name"] != "evil_metric" for m in ctx["available_metrics"])


def test_explore_context_rejects_malformed_inputs_without_500(ai_studio_client):
    for payload in (
        {},
        {"chart_id": True},
        {"datasource_id": False},
        {"chart_id": -1},
        {"chart_id": "²"},
        {"chart_id": "9" * 5000},
        {"datasource_id": "abc"},
        {"datasource_id": "²"},
        {"datasource_id": "9" * 5000},
        {"datasource_id": 28, "form_data": "not-a-dict"},
        {"datasource_id": 28, "datasource_type": "unknown_type"},
        {"datasource_id": 28, "datasource_type": "saved_query"},
        {"form_data": {"datasource": "bad_format"}},
        {"form_data": {"datasource": "²__table"}},
        {"form_data": {"datasource": f"{'9' * 5000}__table"}},
        {"form_data": {"datasource": "1__saved_query"}},
    ):
        resp = ai_studio_client.post("/api/v1/ai-studio/context/explore", json=payload)
        assert resp.status_code == 403, f"Expected 403 for {payload}, got {resp.status_code}"
        assert isinstance(resp.get_json().get("message"), str)

    bad_list = ai_studio_client.post("/api/v1/ai-studio/context/explore", json=["bad"])
    assert bad_list.status_code == 403

    bad_get = ai_studio_client.get("/api/v1/ai-studio/context/explore?chart_id=abc")
    assert bad_get.status_code == 403

    bad_get_unicode = ai_studio_client.get("/api/v1/ai-studio/context/explore?chart_id=%C2%B2")
    assert bad_get_unicode.status_code == 403

    bad_get_fd = ai_studio_client.get("/api/v1/ai-studio/context/explore?datasource_id=28&form_data=notjson")
    assert bad_get_fd.status_code == 403


def test_explore_context_saved_query_and_permless_datasource_fail_closed(ai_studio_client):
    permless_ds = SimpleNamespace(id=55, type="table", name="no_perm_ds", deleted_at=None)
    sec = MagicMock()
    sec.is_admin.return_value = False
    sec.can_access_datasource.side_effect = AttributeError("'SimpleNamespace' object has no attribute 'perm'")

    with (
        patch("superset.ai_studio.services.DatasourceDAO.get_datasource", return_value=permless_ds),
        patch("superset.ai_studio.services.security_manager", sec),
    ):
        resp_saved_query = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={"datasource_id": 55, "datasource_type": "saved_query"},
        )
        assert resp_saved_query.status_code == 403

        resp_permless = ai_studio_client.post(
            "/api/v1/ai-studio/context/explore",
            json={"datasource_id": 55, "datasource_type": "table"},
        )
        assert resp_permless.status_code == 403
        sec.can_access_datasource.assert_not_called()


def test_explore_context_sanitizes_row_limit_time_range_and_viz_type(ai_studio_client):
    ds = _make_table_ds(ds_id=28, name="mh.v_project_hours")
    sec = MagicMock()
    sec.can_access_datasource.return_value = True
    sec.is_admin.return_value = False
    sec.can_access.return_value = False

    with (
        patch("superset.ai_studio.services.DatasourceDAO.get_datasource", return_value=ds),
        patch("superset.ai_studio.services.security_manager", sec),
    ):
        for bad_rl in ("²", "9" * 5000, -5, 0, 5_000_000, True):
            resp = ai_studio_client.post(
                "/api/v1/ai-studio/context/explore",
                json={
                    "datasource_id": 28,
                    "datasource_type": "table",
                    "form_data": {
                        "row_limit": bad_rl,
                        "time_range": 12345,
                        "viz_type": {"bad": "dict"},
                    },
                },
            )
            assert resp.status_code == 200
            ctx = resp.get_json()["context"]
            assert ctx["row_limit"] is None
            assert ctx["time_range"] is None
            assert ctx["viz_type"] is None


def test_explore_context_auth_and_feature_flag_required(app):
    register_ai_studio(app)
    client = app.test_client()

    # Feature disabled -> 403
    app.config["AI_STUDIO_ENABLED"] = False
    auth_user = SimpleNamespace(is_authenticated=True, id=7, username="analyst")
    with patch("superset.ai_studio.api.current_user", auth_user):
        resp_disabled = client.post("/api/v1/ai-studio/context/explore", json={"chart_id": 10})
        assert resp_disabled.status_code == 403

    # Unauthenticated -> 403
    app.config["AI_STUDIO_ENABLED"] = True
    anon_user = SimpleNamespace(is_authenticated=False)
    with patch("superset.ai_studio.api.current_user", anon_user):
        resp_anon = client.post("/api/v1/ai-studio/context/explore", json={"chart_id": 10})
        assert resp_anon.status_code == 403


def test_chat_with_explore_context_reresolves_and_masks_before_schedule(ai_studio_client):
    chart = _make_chart(chart_id=10, slice_name="Employee Hours for Alice")
    ds = _make_table_ds(ds_id=28, name="mh.v_project_hours")
    sec = MagicMock()
    sec.can_access_chart.return_value = True
    sec.is_admin.return_value = True

    seen_unmasked = []

    class _SpyGuard:
        def mask_messages(self, msgs, remote=False):
            seen_unmasked.append((msgs, remote))
            masked = []
            for m in msgs:
                item = dict(m)
                if isinstance(item.get("content"), str):
                    item["content"] = item["content"].replace("Alice", "[[PERSON_1]]")
                masked.append(item)
            stats = SimpleNamespace(counts={"PERSON": 1}, findings=[], degraded=False)
            return masked, stats

        def mask_text(self, text, remote=False):
            return SimpleNamespace(text=text.replace("Alice", "[[PERSON_1]]"))

    added_tasks = []

    def _fake_add(obj):
        added_tasks.append(obj)

    def _fake_flush():
        for obj in added_tasks:
            if getattr(obj, "id", None) is None:
                obj.id = uuid4()

    fake_session = MagicMock()
    fake_session.get.return_value = chart
    fake_session.add.side_effect = _fake_add
    fake_session.flush.side_effect = _fake_flush
    fake_schedule = MagicMock(return_value=SimpleNamespace(uuid="gtf-uuid-123"))

    with (
        patch("superset.ai_studio.api.ProviderRegistry.route", return_value={"locality": "local", "model": "qwen2.5:14b"}),
        patch("superset.ai_studio.api.runtime.require_guard", return_value=_SpyGuard()),
        patch("superset.ai_studio.api._run_tool_round_trips", side_effect=lambda u, p, m, msgs, e, g, r, s: (msgs, [], None, [])),
        patch("superset.ai_studio.api.db.session", fake_session),
        patch("superset.ai_studio.services.db.session", fake_session),
        patch("superset.ai_studio.services.DatasourceDAO.get_datasource", return_value=ds),
        patch("superset.ai_studio.services.security_manager", sec),
        patch("superset.ai_studio.api.execute_ai_studio_chat.schedule", fake_schedule),
    ):
        resp = ai_studio_client.post(
            "/api/v1/ai-studio/chat",
            json={
                "provider": "1",
                "messages": [{"role": "user", "content": "Explain this chart for Alice"}],
                "explore_context": {
                    "chart_id": 10,
                    "datasource_name": "CLIENT_SPOOF_IGNORED",
                },
            },
        )
        assert resp.status_code == 202
        body = resp.get_json()
        assert body["gtf_task_uuid"] == "gtf-uuid-123"
        assert len(seen_unmasked) == 1
        pre_mask_msgs, _ = seen_unmasked[0]
        assert pre_mask_msgs[0]["role"] == "system"
        assert "Chart Explore" in pre_mask_msgs[0]["content"]
        assert "CLIENT_SPOOF_IGNORED" not in pre_mask_msgs[0]["content"]
        assert "Employee Hours for Alice" in pre_mask_msgs[0]["content"]

        # Schedule received masked messages only
        scheduled_msgs = fake_schedule.call_args.args[3]
        assert "Alice" not in scheduled_msgs[0]["content"]
        assert "[[PERSON_1]]" in scheduled_msgs[0]["content"]

        # Task metadata logged context_view
        assert json.loads(added_tasks[0].request_json)["context_view"] == "explore"


def test_chat_explore_context_blocks_secret_and_unauthorized_before_schedule(ai_studio_client):
    chart = _make_chart(chart_id=10)
    ds = _make_table_ds(ds_id=28)
    sec = MagicMock()
    sec.can_access_chart.return_value = True
    sec.is_admin.return_value = True

    secret_guard = MagicMock()
    secret_guard.mask_messages.side_effect = privacy.SecretDetected("API key in filter")
    fake_schedule = MagicMock()

    with (
        patch("superset.ai_studio.api.ProviderRegistry.route", return_value={"locality": "local", "model": "qwen2.5:14b"}),
        patch("superset.ai_studio.api.runtime.require_guard", return_value=secret_guard),
        patch("superset.ai_studio.services.db.session.get", return_value=chart),
        patch("superset.ai_studio.services.DatasourceDAO.get_datasource", return_value=ds),
        patch("superset.ai_studio.services.security_manager", sec),
        patch("superset.ai_studio.api.execute_ai_studio_chat.schedule", fake_schedule),
    ):
        resp_secret = ai_studio_client.post(
            "/api/v1/ai-studio/chat",
            json={
                "provider": "1",
                "messages": [{"role": "user", "content": "Analyze"}],
                "explore_context": {
                    "chart_id": 10,
                    "form_data": {
                        "adhoc_filters": [
                            {"clause": "WHERE", "sqlExpression": "token = 'sk-1234567890abcdef'"}
                        ]
                    },
                },
            },
        )
        assert resp_secret.status_code == 403
        assert "password or key" in resp_secret.get_json()["message"]
        fake_schedule.assert_not_called()

    # Unauthorized explore_context aborts before mask or schedule
    sec.can_access_chart.return_value = False
    clean_guard = MagicMock()
    with (
        patch("superset.ai_studio.api.ProviderRegistry.route", return_value={"locality": "local", "model": "qwen2.5:14b"}),
        patch("superset.ai_studio.api.runtime.require_guard", return_value=clean_guard),
        patch("superset.ai_studio.services.db.session.get", return_value=chart),
        patch("superset.ai_studio.services.security_manager", sec),
        patch("superset.ai_studio.api.execute_ai_studio_chat.schedule", fake_schedule),
    ):
        resp_unauth = ai_studio_client.post(
            "/api/v1/ai-studio/chat",
            json={
                "provider": "1",
                "messages": [{"role": "user", "content": "Analyze"}],
                "explore_context": {"chart_id": 10},
            },
        )
        assert resp_unauth.status_code == 403
        clean_guard.mask_messages.assert_not_called()
        fake_schedule.assert_not_called()

    # Non-dict explore_context rejected cleanly
    with (
        patch("superset.ai_studio.api.ProviderRegistry.route", return_value={"locality": "local", "model": "qwen2.5:14b"}),
        patch("superset.ai_studio.api.runtime.require_guard", return_value=clean_guard),
        patch("superset.ai_studio.api.execute_ai_studio_chat.schedule", fake_schedule),
    ):
        resp_bad = ai_studio_client.post(
            "/api/v1/ai-studio/chat",
            json={
                "provider": "1",
                "messages": [{"role": "user", "content": "Analyze"}],
                "explore_context": "not-a-dict",
            },
        )
        assert resp_bad.status_code == 403
        fake_schedule.assert_not_called()


def test_chat_without_explore_context_regression(ai_studio_client):
    guard = MagicMock()
    guard.mask_messages.return_value = (
        [{"role": "user", "content": "Hello"}],
        SimpleNamespace(counts={}, findings=[], degraded=False),
    )
    guard.mask_text.return_value = SimpleNamespace(text="Hello")

    added_tasks = []
    fake_session = MagicMock()
    fake_session.add.side_effect = added_tasks.append
    fake_session.flush.side_effect = lambda: setattr(added_tasks[0], "id", uuid4())
    fake_schedule = MagicMock(return_value=SimpleNamespace(uuid="gtf-plain-1"))

    with (
        patch("superset.ai_studio.api.ProviderRegistry.route", return_value={"locality": "local", "model": "qwen2.5:14b"}),
        patch("superset.ai_studio.api.runtime.require_guard", return_value=guard),
        patch("superset.ai_studio.api._run_tool_round_trips", side_effect=lambda u, p, m, msgs, e, g, r, s: (msgs, [], None, [])),
        patch("superset.ai_studio.api.db.session", fake_session),
        patch("superset.ai_studio.api.execute_ai_studio_chat.schedule", fake_schedule),
        patch("superset.ai_studio.services.ContextBuilder.explore") as mock_explore,
    ):
        resp = ai_studio_client.post(
            "/api/v1/ai-studio/chat",
            json={"provider": "1", "messages": [{"role": "user", "content": "Hello"}]},
        )
        assert resp.status_code == 202
        assert resp.get_json()["gtf_task_uuid"] == "gtf-plain-1"
        mock_explore.assert_not_called()
        assert "context_view" not in json.loads(added_tasks[0].request_json)
