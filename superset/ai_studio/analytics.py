"""ML driver analysis (Key Influencers & Top Segments) for Power BI-style AI visuals."""
from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd

try:
    from scipy import stats as scipy_stats
except ImportError:  # pragma: no cover - optional fallback in pre-rebuild hosts
    scipy_stats = None

try:
    from sklearn.linear_model import Ridge
    from sklearn.metrics import r2_score
    from sklearn.preprocessing import StandardScaler
    from sklearn.tree import DecisionTreeRegressor
except ImportError:  # pragma: no cover - optional fallback in pre-rebuild hosts
    Ridge = None  # type: ignore[assignment]
    r2_score = None  # type: ignore[assignment]
    StandardScaler = None  # type: ignore[assignment]
    DecisionTreeRegressor = None  # type: ignore[assignment]


MAX_ROWS = 10000
MAX_CATEGORIES_PER_FACTOR = 20
MAX_INFLUENCERS = 15
MAX_SEGMENTS = 6


def _finite(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    return num if math.isfinite(num) else None


def _welch_pvalue(group_vals: np.ndarray, rest_vals: np.ndarray) -> float | None:
    if len(group_vals) < 2 or len(rest_vals) < 2:
        return None
    if scipy_stats is not None:
        _, pval = scipy_stats.ttest_ind(group_vals, rest_vals, equal_var=False)
        if np.isfinite(pval):
            return float(pval)
    # Normal approximation for large/pre-rebuild fallback
    v1 = float(np.var(group_vals, ddof=1))
    v2 = float(np.var(rest_vals, ddof=1))
    se = math.sqrt(v1 / len(group_vals) + v2 / len(rest_vals))
    if se <= 1e-12:
        return 1.0 if abs(float(np.mean(group_vals) - np.mean(rest_vals))) <= 1e-12 else 0.0
    z = abs(float(np.mean(group_vals) - np.mean(rest_vals))) / se
    # Complementary error function gives exact two-sided normal tail p-value
    return float(math.erfc(z / math.sqrt(2.0)))


def _prepare_frame(
    rows: list[dict[str, Any]],
    target_metric: str,
    factor_columns: list[str],
) -> pd.DataFrame:
    df = pd.DataFrame(rows[:MAX_ROWS])
    if target_metric not in df.columns:
        raise ValueError(f"Target metric '{target_metric}' is missing from query rows.")
    df["_target"] = pd.to_numeric(df[target_metric], errors="coerce")
    df = df.dropna(subset=["_target"]).copy()
    if len(df) < 3:
        raise ValueError("At least 3 numeric observations are required for driver analysis.")

    for col in factor_columns:
        if col not in df.columns:
            continue
        series = df[col].where(pd.notna(df[col]), "(Missing)").astype(str).str.strip()
        series = series.replace("", "(Missing)")
        top_vals = series.value_counts().nlargest(MAX_CATEGORIES_PER_FACTOR).index
        df[col] = np.where(series.isin(top_vals), series, "(Other)")
    return df


def _fit_standardized_ridge(
    design_df: pd.DataFrame, target: np.ndarray
) -> tuple[np.ndarray, float]:
    """Return (standardized_weights, r2) via sklearn Ridge or pure NumPy ridge."""
    x = design_df.to_numpy(dtype=float)
    y = target.astype(float)
    y_centered = y - np.mean(y)
    if x.shape[1] == 0:
        return np.zeros(0), 0.0

    if Ridge is not None and StandardScaler is not None and r2_score is not None:
        scaler = StandardScaler(with_mean=True, with_std=True)
        x_scaled = scaler.fit_transform(x)
        # Drop near-zero variance columns cleanly inside model fit
        model = Ridge(alpha=1.0, fit_intercept=True, random_state=42)
        model.fit(x_scaled, y)
        pred = model.predict(x_scaled)
        r2 = float(max(0.0, r2_score(y, pred)))
        return model.coef_.astype(float), r2

    # NumPy Ridge closed-form fallback (unit tests or minimal env)
    means = np.mean(x, axis=0)
    stds = np.std(x, axis=0)
    stds = np.where(stds < 1e-12, 1.0, stds)
    x_scaled = (x - means) / stds
    gram = x_scaled.T @ x_scaled + np.eye(x_scaled.shape[1])
    coef = np.linalg.solve(gram, x_scaled.T @ y_centered)
    pred = x_scaled @ coef + np.mean(y)
    ss_tot = float(np.sum((y - np.mean(y)) ** 2))
    ss_res = float(np.sum((y - pred) ** 2))
    r2 = max(0.0, 1.0 - ss_res / ss_tot) if ss_tot > 1e-12 else 0.0
    return coef.astype(float), r2


def _extract_top_segments(
    design_df: pd.DataFrame,
    target: np.ndarray,
    direction: str,
    overall_mean: float,
) -> list[dict[str, Any]]:
    n = len(target)
    if DecisionTreeRegressor is None or n < 12 or design_df.shape[1] < 1:
        return []

    min_leaf = max(4, n // 15)
    tree = DecisionTreeRegressor(max_depth=3, min_samples_leaf=min_leaf, random_state=42)
    tree.fit(design_df.to_numpy(dtype=float), target)
    t = tree.tree_
    feature_names = list(design_df.columns)
    segments: list[dict[str, Any]] = []

    def walk(node_id: int, rules: list[str]) -> None:
        left = int(t.children_left[node_id])
        right = int(t.children_right[node_id])
        if left == right:
            count = int(t.n_node_samples[node_id])
            mean_val = float(t.value[node_id][0][0])
            if not rules or count < min_leaf:
                return
            is_fav = mean_val >= overall_mean if direction == "increase" else mean_val <= overall_mean
            if not is_fav:
                return
            ratio = (
                mean_val / overall_mean
                if abs(overall_mean) > 1e-9
                else (1.0 + (mean_val - overall_mean))
            )
            segments.append(
                {
                    "id": len(segments) + 1,
                    "rules": rules,
                    "mean": round(mean_val, 4),
                    "delta": round(mean_val - overall_mean, 4),
                    "ratio": round(ratio, 3),
                    "count": count,
                    "share_pct": round((count / n) * 100.0, 1),
                }
            )
            return

        feat_idx = int(t.feature[node_id])
        feat = feature_names[feat_idx]
        # One-hot feature is "col===val"
        if "===" in feat:
            col, val = feat.split("===", 1)
            walk(left, [*rules, f"{col} != {val}"])
            walk(right, [*rules, f"{col} = {val}"])
        else:
            thresh = float(t.threshold[node_id])
            walk(left, [*rules, f"{feat} <= {thresh:.2f}"])
            walk(right, [*rules, f"{feat} > {thresh:.2f}"])

    walk(0, [])
    segments.sort(
        key=lambda seg: seg["mean"] if direction == "increase" else -seg["mean"],
        reverse=True,
    )
    for idx, seg in enumerate(segments[:MAX_SEGMENTS], start=1):
        seg["rank"] = idx
    return segments[:MAX_SEGMENTS]


def compute_key_influencers(
    rows: list[dict[str, Any]],
    target_metric: str,
    factor_columns: list[str],
    direction: str = "increase",
) -> dict[str, Any]:
    """Fit regularized multivariable model + univariate statistical tests."""
    clean_dir = "decrease" if str(direction).lower() == "decrease" else "increase"
    factors = [str(col) for col in factor_columns if str(col) and str(col) != target_metric]
    if not factors:
        raise ValueError("Select at least one explanatory factor column.")

    df = _prepare_frame(rows, target_metric, factors)
    target = df["_target"].to_numpy(dtype=float)
    overall_mean = float(np.mean(target))
    overall_std = float(np.std(target, ddof=1)) if len(target) > 1 else 0.0

    encoded_parts: list[pd.DataFrame] = []
    categorical_cols = [c for c in factors if c in df.columns]
    for col in categorical_cols:
        dummies = pd.get_dummies(df[col], prefix=col, prefix_sep="===", dtype=float)
        encoded_parts.append(dummies)

    if not encoded_parts:
        raise ValueError("None of the selected factor columns exist in the dataset rows.")

    design_df = pd.concat(encoded_parts, axis=1)
    weights, r2 = _fit_standardized_ridge(design_df, target)
    weight_map = dict(zip(design_df.columns, weights))

    influencers: list[dict[str, Any]] = []
    factor_summaries: dict[str, list[dict[str, Any]]] = {}

    for col in categorical_cols:
        col_breakdown: list[dict[str, Any]] = []
        grouped = df.groupby(col, sort=False)["_target"]
        for val_name, grp in grouped:
            vals = grp.to_numpy(dtype=float)
            count = int(len(vals))
            if count == 0:
                continue
            mean_val = float(np.mean(vals))
            rest_vals = df.loc[df[col] != val_name, "_target"].to_numpy(dtype=float)
            rest_mean = float(np.mean(rest_vals)) if len(rest_vals) > 0 else overall_mean
            delta = mean_val - rest_mean
            ratio = (
                mean_val / rest_mean
                if abs(rest_mean) > 1e-9
                else (1.0 if abs(delta) <= 1e-9 else 0.0)
            )
            feat_key = f"{col}==={val_name}"
            std_effect = float(weight_map.get(feat_key, 0.0))
            pval = _welch_pvalue(vals, rest_vals)
            col_breakdown.append(
                {
                    "value": str(val_name),
                    "mean": round(mean_val, 4),
                    "count": count,
                    "share_pct": round((count / len(df)) * 100.0, 1),
                    "delta_vs_rest": round(delta, 4),
                    "delta_vs_overall": round(mean_val - overall_mean, 4),
                    "p_value": round(pval, 6) if pval is not None else None,
                }
            )

            favors_target = delta > 0 if clean_dir == "increase" else delta < 0
            if not favors_target:
                continue

            # Blend standardized Ridge weight magnitude with empirical lift magnitude
            # normalized by target std so high-impact rare vs common factors rank sensibly.
            scale = overall_std if overall_std > 1e-9 else 1.0
            impact_score = abs(std_effect) / scale * 0.65 + (abs(delta) / scale) * 0.35
            influencers.append(
                {
                    "id": feat_key,
                    "column": col,
                    "value": str(val_name),
                    "mean": round(mean_val, 4),
                    "rest_mean": round(rest_mean, 4),
                    "delta": round(delta, 4),
                    "ratio": round(ratio, 3),
                    "standardized_beta": round(std_effect, 4),
                    "impact_score": round(impact_score, 4),
                    "p_value": round(pval, 6) if pval is not None else None,
                    "significant": bool(pval is not None and pval < 0.05),
                    "count": count,
                    "share_pct": round((count / len(df)) * 100.0, 1),
                }
            )

        col_breakdown.sort(
            key=lambda item: item["mean"],
            reverse=(clean_dir == "increase"),
        )
        factor_summaries[col] = col_breakdown[:MAX_CATEGORIES_PER_FACTOR]

    influencers.sort(
        key=lambda item: (item["significant"], item["impact_score"], abs(item["delta"])),
        reverse=True,
    )
    top_influencers = influencers[:MAX_INFLUENCERS]
    top_segments = _extract_top_segments(design_df, target, clean_dir, overall_mean)

    return {
        "target_metric": target_metric,
        "direction": clean_dir,
        "sample_count": int(len(df)),
        "overall_mean": round(overall_mean, 4),
        "overall_std": round(overall_std, 4),
        "r2_score": round(r2, 4),
        "influencers": top_influencers,
        "segments": top_segments,
        "factor_breakdowns": factor_summaries,
    }
