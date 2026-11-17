"""Natural-language Q&A Visual planner and RBAC/RLS-safe dataset executor.

Supports English, Thai, and Japanese questions against any authorized Superset
dataset or semantic view:
1. Authorizes access up front via ``superset.common.tabular_query.resolve_explorable``.
2. Resolves a structured query plan using either fast deterministic bilingual
   schema matching or an active privacy-checked AI Studio LLM (schema metadata
   only -- row values are never uploaded to external providers).
3. Executes the validated query through ``execute_tabular_query`` so native
   Superset RLS filters, caching, Jinja macros, and ``hsc_reader`` isolation
   remain in force.
"""
from __future__ import annotations

import datetime as dt
from decimal import Decimal
import json
import logging
import re
from typing import Any

from flask import current_app

from superset.ai_studio import privacy, runtime
from superset.ai_studio.services import AIStudioError, ProviderRegistry, _send_chat_request, allow_remote, local_hosts
from superset.common.chart_data import ChartDataResultFormat
from superset.common.tabular_query import (
    TabularQueryValidationError,
    build_query_dict,
    execute_tabular_query,
    resolve_explorable,
    validate_query_names,
)
from superset.exceptions import SupersetSecurityException

logger = logging.getLogger(__name__)

_GRAIN_SYNONYMS: list[tuple[str, tuple[str, ...]]] = [
    ("P1Y", ("yearly", "year", "annual", "years", "รายปี", "ปี", "年別", "年", "毎年")),
    ("P3M", ("quarterly", "quarter", "quarters", "ไตรมาส", "四半期")),
    ("P1M", ("monthly", "month", "months", "รายเดือน", "เดือน", "月別", "月次", "月")),
    ("P1W", ("weekly", "week", "weeks", "รายสัปดาห์", "สัปดาห์", "週別", "週")),
    ("P1D", ("daily", "day", "days", "รายวัน", "วัน", "日別", "日")),
]

_TREND_WORDS = (
    "trend", "over time", "timeline", "history", "series", "month", "year", "quarter",
    "แนวโน้ม", "ตามเวลา", "รายเดือน", "รายปี", "推移", "時系列", "月別", "年別",
)
_PIE_WORDS = (
    "share", "proportion", "breakdown", "percentage", "ratio", "pie", "donut",
    "สัดส่วน", "เปอร์เซ็นต์", "ร้อยละ", "แบ่งตาม", "割合", "構成比", "円グラフ",
)
_KPI_WORDS = (
    "total", "overall", "how many", "how much", "kpi", "grand total", "single",
    "ทั้งหมด", "รวมทั้งหมด", "เท่าไหร่", "กี่", "合計", "全体", "総数",
)
_TABLE_WORDS = ("table", "list", "rows", "records", "detail", "ตาราง", "รายการ", "表", "一覧")
_ASC_WORDS = ("lowest", "smallest", "least", "bottom", "min", "minimum", "น้อยที่สุด", "น้อยสุด", "ต่ำสุด", "最小", "下位")
_DESC_WORDS = ("highest", "largest", "most", "top", "max", "maximum", "มากที่สุด", "มากสุด", "สูงสุด", "最大", "上位")

# Concept synonyms mapping English / Thai / Japanese business terms to column fragments
_CONCEPT_HINTS: list[tuple[tuple[str, ...], tuple[str, ...]]] = [
    (("hour", "hours", "manhour", "manhours", "duration", "ชั่วโมง", "เวลาทำงาน", "ชม.", "工数", "時間"), ("hour", "hours", "工数", "mh", "time")),
    (("cost", "amount", "sales", "revenue", "budget", "price", "value", "ยอดขาย", "รายได้", "ต้นทุน", "ราคา", "มูลค่า", "จำนวนเงิน", "売上", "金額", "原価", "費用"), ("amount", "sales", "rev", "cost", "price", "val", "budget", "total")),
    (("count", "headcount", "people", "person", "member", "staff", "จำนวนคน", "พนักงาน", "จำนวน", "คน", "件数", "人数", "count"), ("count", "headcount", "emp", "user", "staff", "num", "qty")),
    (("department", "dept", "division", "unit", "team", "แผนก", "ฝ่าย", "หน่วยงาน", "สาขา", "ส่วนงาน", "部門", "部署", "組織"), ("dept", "department", "div", "unit", "org", "branch", "team", "部門", "部署")),
    (("project", "proj", "pj", "job", "task", "โครงการ", "โปรเจกต์", "งาน", "案件", "プロジェクト"), ("pj", "project", "proj", "prefix", "task", "job")),
    (("employee", "worker", "owner", "assignee", "staff", "name", "พนักงาน", "ผู้รับผิดชอบ", "ชื่อ", "社員", "従業員", "氏名", "担当者"), ("emp", "employee", "name", "user", "staff", "owner", "assignee")),
    (("category", "type", "class", "kind", "group", "หมวดหมู่", "ประเภท", "กลุ่ม", "ชนิด", "区分", "分類", "種類", "種別"), ("type", "class", "cat", "group", "kind", "status")),
    (("date", "time", "month", "year", "period", "วันที่", "เดือน", "ปี", "ช่วงเวลา", "年月", "日付", "期間"), ("date", "month", "year", "dt", "time", "dttm", "ym")),
]

_TOP_N_RE = re.compile(r"(?:top|bottom|อันดับ(?:แรก)?|แค่|จำนวน)\s*(\d{1,3})|(\d{1,3})\s*(?:อันดับ|รายการ|items|rows|件)", re.IGNORECASE)


def _schema_catalog(explorable: Any) -> dict[str, Any]:
    columns = []
    for col in getattr(explorable, "columns", []) or []:
        columns.append(
            {
                "name": col.column_name,
                "label": getattr(col, "verbose_name", None) or col.column_name,
                "is_dttm": bool(getattr(col, "is_dttm", False)),
                "is_numeric": bool(getattr(col, "is_numeric", False))
                or str(getattr(col, "type", "") or "").upper() in {
                    "INT", "INTEGER", "BIGINT", "SMALLINT", "FLOAT", "DOUBLE",
                    "DECIMAL", "NUMERIC", "REAL", "DOUBLE PRECISION",
                },
                "groupby": bool(getattr(col, "groupby", True)),
            }
        )
    metrics = []
    for met in getattr(explorable, "metrics", []) or []:
        metrics.append(
            {
                "name": met.metric_name,
                "label": getattr(met, "verbose_name", None) or met.metric_name,
            }
        )
    return {
        "name": getattr(explorable, "table_name", None) or getattr(explorable, "name", "Dataset"),
        "columns": columns,
        "metrics": metrics,
    }


def build_starter_questions(catalog: dict[str, Any]) -> list[str]:
    metrics = catalog.get("metrics") or []
    cols = catalog.get("columns") or []
    num_cols = [c for c in cols if c["is_numeric"] and not c["is_dttm"]]
    dim_cols = [c for c in cols if not c["is_numeric"] and not c["is_dttm"]]
    dttm_cols = [c for c in cols if c["is_dttm"]]

    metric_label = (
        metrics[0]["label"]
        if metrics
        else (num_cols[0]["label"] if num_cols else "count")
    )
    out: list[str] = []
    if dim_cols:
        out.append(f"Top 10 {dim_cols[0]['label']} by {metric_label}")
    if len(dim_cols) > 1:
        out.append(f"Breakdown of {metric_label} by {dim_cols[1]['label']}")
    if dttm_cols:
        out.append(f"Monthly trend of {metric_label}")
    out.append(f"Total {metric_label}")
    return out[:4]


def _score_text_match(question_lower: str, name: str, label: str) -> float:
    score = 0.0
    for cand in {name.lower(), label.lower()}:
        if not cand or len(cand) < 2:
            continue
        if cand in question_lower:
            score += 10.0 + min(len(cand), 20) * 0.2
        else:
            tokens = [tok for tok in re.split(r"[\s_\-()（）]+", cand) if len(tok) >= 2]
            hits = sum(1 for tok in tokens if tok in question_lower)
            if hits:
                score += hits * 4.0

    for q_terms, col_frags in _CONCEPT_HINTS:
        if any(term in question_lower for term in q_terms):
            combined = f"{name.lower()} {label.lower()}"
            if any(frag in combined for frag in col_frags):
                score += 5.0
    return score


def plan_deterministic_query(question: str, catalog: dict[str, Any]) -> dict[str, Any]:
    """Resolve an EN/TH/JA natural-language prompt strictly onto dataset schema names."""
    q = str(question or "").strip()
    ql = q.lower()
    metrics = catalog.get("metrics") or []
    columns = catalog.get("columns") or []

    # 1. Rank metrics & numeric columns
    best_metric: Any = None
    best_metric_score = -1.0
    for met in metrics:
        sc = _score_text_match(ql, met["name"], met["label"])
        if met["name"].lower() != "count":
            sc += 0.5  # Prefer domain metric over generic COUNT(*) unless count requested
        if sc > best_metric_score:
            best_metric_score = sc
            best_metric = met["name"]

    num_cols = [c for c in columns if c["is_numeric"] and not c["is_dttm"]]
    if (best_metric is None or best_metric_score < 2.0) and num_cols:
        best_num = max(
            num_cols,
            key=lambda c: _score_text_match(ql, c["name"], c["label"]),
        )
        num_score = _score_text_match(ql, best_num["name"], best_num["label"])
        if num_score > best_metric_score and num_score > 0:
            best_metric = {
                "expressionType": "SIMPLE",
                "column": {"column_name": best_num["name"]},
                "aggregate": "SUM",
                "label": best_num["label"] or f"SUM({best_num['name']})",
            }
            best_metric_score = num_score

    if best_metric is None:
        if metrics:
            best_metric = metrics[0]["name"]
        elif num_cols:
            col_name = num_cols[0]["name"]
            best_metric = {
                "expressionType": "SIMPLE",
                "column": {"column_name": col_name},
                "aggregate": "SUM",
                "label": num_cols[0]["label"] or f"SUM({col_name})",
            }
        else:
            best_metric = "count"

    # 2. Detect time grain & temporal column preference
    time_grain: str | None = None
    for grain, words in _GRAIN_SYNONYMS:
        if any(w in ql for w in words):
            time_grain = grain
            break

    dttm_cols = [c for c in columns if c["is_dttm"]]
    dim_candidates = [c for c in columns if not c["is_numeric"]]

    scored_dims = []
    for c in dim_candidates:
        sc = _score_text_match(ql, c["name"], c["label"])
        if sc > 0 and c["name"].lower().endswith(("_code", "_id")):
            sc -= 0.2  # Prefer human-readable label columns on ties
        scored_dims.append((c, sc))
    scored_dims.sort(key=lambda item: item[1], reverse=True)

    groupby: list[str] = []
    for col, sc in scored_dims:
        if sc >= 3.0 and col["name"] not in groupby:
            groupby.append(col["name"])
        if len(groupby) >= 2:
            break

    want_trend = any(w in ql for w in _TREND_WORDS)
    if want_trend and dttm_cols:
        primary_dt = dttm_cols[0]["name"]
        if primary_dt not in groupby:
            groupby.insert(0, primary_dt)
        time_grain = time_grain or "P1M"

    # 3. Chart intent & limit
    want_kpi = any(w in ql for w in _KPI_WORDS) and not groupby
    if not groupby and not want_kpi:
        non_dt = [c for c in dim_candidates if not c["is_dttm"]]
        if non_dt:
            groupby = [non_dt[0]["name"]]

    viz_hint = "bar"
    if any(w in ql for w in _TABLE_WORDS):
        viz_hint = "table"
    elif want_kpi or not groupby:
        viz_hint = "kpi"
    elif want_trend or (dttm_cols and dttm_cols[0]["name"] in groupby and len(groupby) == 1):
        viz_hint = "line"
    elif any(w in ql for w in _PIE_WORDS):
        viz_hint = "pie"

    order_desc = not any(w in ql for w in _ASC_WORDS)
    if any(w in ql for w in _DESC_WORDS):
        order_desc = True

    row_limit = 20 if viz_hint in ("bar", "table") else (12 if viz_hint == "pie" else 100)
    m = _TOP_N_RE.search(q)
    if m:
        parsed_n = int(m.group(1) or m.group(2))
        row_limit = max(1, min(parsed_n, 200))

    return {
        "metrics": [best_metric],
        "groupby": groupby,
        "time_column": dttm_cols[0]["name"] if dttm_cols else None,
        "time_grain": time_grain if (groupby and dttm_cols and dttm_cols[0]["name"] in groupby) else None,
        "order_desc": order_desc,
        "row_limit": row_limit,
        "viz_hint": viz_hint,
        "planner": "deterministic",
    }


def _try_llm_query_plan(question: str, catalog: dict[str, Any]) -> dict[str, Any] | None:
    """Optionally refine query plan with active AI Studio provider (schema-only metadata)."""
    try:
        providers = ProviderRegistry.public()
        active = next((p for p in providers if p.get("enabled")), None)
        if not active:
            return None
        from superset import db
        from superset.ai_studio.models import AIStudioProvider

        provider = db.session.get(AIStudioProvider, active["id"])
        if not provider or not provider.enabled:
            return None

        is_local = privacy.classify_provider(provider.base_url, provider.default_model or "", local_hosts()) == "local"
        if not is_local:
            if not allow_remote():
                return None
            guard = runtime.get_guard()
            if guard is None:
                return None
            # Mask user question before leaving local host; never upload row data.
            masked_q, _ = privacy.mask_text(question, guard=guard)
        else:
            masked_q = question

        schema_json = json.dumps(
            {
                "dataset": catalog["name"],
                "metrics": catalog["metrics"][:30],
                "columns": [
                    {"name": c["name"], "label": c["label"], "is_dttm": c["is_dttm"], "is_numeric": c["is_numeric"]}
                    for c in catalog["columns"][:40]
                ],
            },
            ensure_ascii=False,
        )
        prompt = (
            "Convert this BI question into a JSON query plan using ONLY exact column/metric `name` values "
            "from the schema below. Output strict JSON with keys: "
            '`{"metric": string, "groupby": [string], "time_grain": "P1M"|"P1Y"|"P1W"|"P1D"|null, '
            '"viz_hint": "bar"|"line"|"pie"|"kpi"|"table", "order_desc": boolean, "row_limit": integer}`.\n'
            f"Schema: {schema_json}\nQuestion: {masked_q}"
        )
        reply = _send_chat_request(
            api_format=provider.api_format or "openai",
            base_url=provider.base_url,
            api_key=provider.api_key,
            model_name=provider.default_model or "",
            messages=[
                {"role": "system", "content": "Return a single JSON object only. No markdown."},
                {"role": "user", "content": prompt},
            ],
            timeout=8,
        )
        content = str(reply.get("content") or "").strip()
        match = re.search(r"\{[\s\S]*\}", content)
        if not match:
            return None
        parsed = json.loads(match.group(0))
        if not isinstance(parsed, dict):
            return None
        return parsed
    except Exception:  # noqa: BLE001 - fall back seamlessly to deterministic planner
        logger.debug("Q&A LLM planner fallback to deterministic matcher", exc_info=True)
        return None


def _sanitize_plan_against_catalog(
    raw_plan: dict[str, Any], catalog: dict[str, Any], fallback_plan: dict[str, Any]
) -> dict[str, Any]:
    valid_metrics = {m["name"] for m in catalog["metrics"]}
    valid_dims = {c["name"] for c in catalog["columns"]}
    numeric_dims = {c["name"] for c in catalog["columns"] if c["is_numeric"] and not c["is_dttm"]}
    dttm_dims = [c["name"] for c in catalog["columns"] if c["is_dttm"]]

    metric_req = raw_plan.get("metric")
    metrics_out = fallback_plan["metrics"]
    if isinstance(metric_req, str):
        if metric_req in valid_metrics:
            metrics_out = [metric_req]
        elif metric_req in numeric_dims:
            metrics_out = [
                {
                    "expressionType": "SIMPLE",
                    "column": {"column_name": metric_req},
                    "aggregate": "SUM",
                    "label": f"SUM({metric_req})",
                }
            ]

    raw_gb = raw_plan.get("groupby")
    groupby_out: list[str] = []
    if isinstance(raw_gb, list):
        for col in raw_gb[:2]:
            if isinstance(col, str) and col in valid_dims and col not in groupby_out:
                groupby_out.append(col)
    if not groupby_out and raw_plan.get("viz_hint") != "kpi":
        groupby_out = fallback_plan["groupby"]

    viz_hint = str(raw_plan.get("viz_hint") or fallback_plan["viz_hint"]).lower()
    if viz_hint not in ("bar", "line", "pie", "kpi", "table"):
        viz_hint = fallback_plan["viz_hint"]

    time_grain = raw_plan.get("time_grain")
    if time_grain not in ("P1D", "P1W", "P1M", "P3M", "P1Y"):
        time_grain = fallback_plan.get("time_grain")
    if not (dttm_dims and any(c in dttm_dims for c in groupby_out)):
        time_grain = None

    try:
        row_limit = max(1, min(int(raw_plan.get("row_limit") or fallback_plan["row_limit"]), 200))
    except (TypeError, ValueError):
        row_limit = fallback_plan["row_limit"]

    return {
        "metrics": metrics_out,
        "groupby": groupby_out,
        "time_column": dttm_dims[0] if dttm_dims else None,
        "time_grain": time_grain,
        "order_desc": bool(raw_plan.get("order_desc", fallback_plan["order_desc"])),
        "row_limit": row_limit,
        "viz_hint": viz_hint,
        "planner": "ai_studio",
    }


def run_qa_query(
    *,
    datasource_id: int,
    datasource_type: str = "table",
    question: str = "",
    use_ai: bool = True,
    filters: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Authorize dataset, plan query from natural language, and execute via QueryContext."""
    try:
        resolved = resolve_explorable(datasource_type, datasource_id)
    except SupersetSecurityException as exc:
        raise AIStudioError("You do not have permission to query this dataset.") from exc
    except Exception as exc:
        raise AIStudioError(f"Could not resolve dataset: {exc}") from exc

    catalog = _schema_catalog(resolved.explorable)
    starters = build_starter_questions(catalog)

    clean_q = str(question or "").strip()
    if not clean_q:
        return {
            "dataset": catalog["name"],
            "question": "",
            "starters": starters,
            "columns": catalog["columns"],
            "metrics": catalog["metrics"],
            "data": [],
        }

    plan = plan_deterministic_query(clean_q, catalog)
    if use_ai:
        llm_plan = _try_llm_query_plan(clean_q, catalog)
        if llm_plan:
            plan = _sanitize_plan_against_catalog(llm_plan, catalog, plan)

    safe_filters: list[dict[str, Any]] = []
    for f in filters or []:
        if (
            isinstance(f, dict)
            and isinstance(f.get("col"), str)
            and f["col"] in resolved.valid_dimensions
            and isinstance(f.get("op"), str)
        ):
            safe_filters.append(f)

    # Validate names against explorable
    err_list = validate_query_names(
        resolved.valid_metrics,
        resolved.valid_dimensions,
        metrics=plan["metrics"],
        dimensions=plan["groupby"],
        filters=safe_filters,
    )
    if err_list:
        raise AIStudioError("; ".join(err_list))

    first_metric = plan["metrics"][0]
    metric_label = (
        first_metric
        if isinstance(first_metric, str)
        else str(first_metric.get("label") or "value")
    )
    order_spec = [(metric_label, plan["order_desc"])] if plan["metrics"] else None
    if plan["time_grain"] and plan["groupby"] and plan["groupby"][0] == plan.get("time_column"):
        order_spec = [(plan["groupby"][0], False)]

    query_dict = build_query_dict(
        time_column=plan.get("time_column"),
        metrics=plan["metrics"],
        dimensions=plan["groupby"],
        filters=safe_filters,
        time_grain=plan.get("time_grain"),
        grain_column=plan.get("time_column") if plan.get("time_grain") else None,
        limit=plan["row_limit"],
        order=order_spec,
        order_desc=plan["order_desc"],
    )

    try:
        payload = execute_tabular_query(
            datasource_id,
            datasource_type,
            query_dict,
            result_format=ChartDataResultFormat.JSON,
        )
    except (TabularQueryValidationError, SupersetSecurityException) as exc:
        raise AIStudioError(str(exc)) from exc

    result_block = (payload.get("queries") or payload.get("result") or [{}])[0]
    raw_rows = result_block.get("data") or []
    colnames = [str(c) for c in (result_block.get("colnames") or [])]
    coltypes = [
        getattr(ct, "value", ct) for ct in (result_block.get("coltypes") or [])
    ]

    def _json_safe(val: Any) -> Any:
        if isinstance(val, Decimal):
            return float(val)
        if isinstance(val, (dt.datetime, dt.date)):
            return val.isoformat()
        if hasattr(val, "value"):
            return val.value
        return val

    rows = [
        {str(k): _json_safe(v) for k, v in dict(row).items()}
        for row in raw_rows
        if isinstance(row, dict)
    ]

    return {
        "dataset": catalog["name"],
        "question": clean_q,
        "starters": starters,
        "viz_hint": plan["viz_hint"],
        "planner": plan["planner"],
        "interpreted": {
            "metric": metric_label,
            "groupby": plan["groupby"],
            "time_grain": plan.get("time_grain"),
            "order_desc": plan["order_desc"],
            "row_limit": plan["row_limit"],
        },
        "colnames": colnames,
        "coltypes": coltypes,
        "data": rows,
    }
