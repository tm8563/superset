"""Hardened subprocess executor for Python (Matplotlib/Seaborn) & R (ggplot2) visuals.

Defense-in-depth layers:
1. Authorization gate in ``api.py``: anonymous callers rejected (403); non-editors
   ("Viewer") may execute ONLY the exact script saved inside an accessible
   database Chart (``slice_id``), never modified or ad-hoc client code.
2. Pre-execution static validator: Python AST check + R lexical check blocking
   OS, network, filesystem-delete, DB driver, and eval/dunder escape patterns.
3. Process isolation: dedicated 0o700 temporary working directory containing ONLY
   ``dataset.csv`` (Superset RLS-filtered query rows), non-root privilege drop to
   ``superset`` when invoked as root, scrubbed environment with ZERO secrets or
   DB credentials, OS ``resource.setrlimit`` CPU/file caps, and strict 12s timeout.
"""
from __future__ import annotations

import ast
import base64
import csv
import io
import os
import pwd
import re
import resource
import shutil
import subprocess
import sys
import tempfile
import textwrap
import time
from typing import Any

MAX_SCRIPT_CHARS = 12000
MAX_ROWS = 10000
EXECUTION_TIMEOUT_SECONDS = 12
MAX_STDOUT_CHARS = 4000
MAX_IMAGE_BYTES = 5 * 1024 * 1024

ALLOWED_PYTHON_ROOT_MODULES = frozenset(
    {
        "collections",
        "datetime",
        "functools",
        "itertools",
        "json",
        "math",
        "matplotlib",
        "numpy",
        "pandas",
        "re",
        "scipy",
        "seaborn",
        "sklearn",
        "statistics",
    }
)

FORBIDDEN_PYTHON_NAMES = frozenset(
    {
        "__import__",
        "breakpoint",
        "compile",
        "delattr",
        "dir",
        "eval",
        "exec",
        "getattr",
        "globals",
        "input",
        "locals",
        "memoryview",
        "open",
        "setattr",
        "vars",
    }
)

FORBIDDEN_R_PATTERNS = re.compile(
    r"(?:^|[^A-Za-z0-9_.])("
    r"system|system2|shell|shell\.exec|pipe|fifo|socketConnection|url|download\.file|"
    r"install\.packages|remove\.packages|Sys\.getenv|Sys\.setenv|Sys\.unsetenv|"
    r"Sys\.glob|Sys\.which|unlink|file\.remove|file\.rename|file\.copy|file\.create|"
    r"dir\.create|dyn\.load|assignInNamespace|getFromNamespace|unlockBinding|"
    r"parse|eval|do\.call|loadNamespace|requireNamespace|\.Internal|\.Primitive|\.Call|\.C"
    r")\s*\(|:::",
    re.MULTILINE,
)

FORBIDDEN_R_PKG_LOAD_RE = re.compile(
    r"(?:library|require)\s*\(\s*['\"]?([A-Za-z0-9.]+)['\"]?",
    re.MULTILINE,
)

ALLOWED_R_PACKAGES = frozenset(
    {
        "base",
        "datasets",
        "ggplot2",
        "graphics",
        "grDevices",
        "grid",
        "jsonlite",
        "methods",
        "RColorBrewer",
        "scales",
        "stats",
        "tibble",
        "utils",
        "viridisLite",
    }
)


class ScriptValidationError(ValueError):
    """Raised when user script violates security/resource rules before execution."""


def validate_python_script(code: str) -> None:
    text = str(code or "")
    if not text.strip():
        raise ScriptValidationError("Python script cannot be empty.")
    if len(text) > MAX_SCRIPT_CHARS:
        raise ScriptValidationError(f"Python script exceeds {MAX_SCRIPT_CHARS} characters.")
    try:
        tree = ast.parse(text, mode="exec")
    except SyntaxError as exc:
        raise ScriptValidationError(
            f"Python syntax error at line {exc.lineno}: {exc.msg}"
        ) from exc

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root = alias.name.split(".", 1)[0]
                if root not in ALLOWED_PYTHON_ROOT_MODULES:
                    raise ScriptValidationError(
                        f"Module '{alias.name}' is not allowed in Script Visuals."
                    )
        elif isinstance(node, ast.ImportFrom):
            mod = node.module or ""
            root = mod.split(".", 1)[0]
            if node.level != 0 or root not in ALLOWED_PYTHON_ROOT_MODULES:
                raise ScriptValidationError(
                    f"Import from '{mod}' is not allowed in Script Visuals."
                )
        elif isinstance(node, ast.Name) and node.id in FORBIDDEN_PYTHON_NAMES:
            raise ScriptValidationError(
                f"Builtin '{node.id}' is not permitted in Script Visuals."
            )
        elif isinstance(node, ast.Attribute) and node.attr.startswith("__"):
            raise ScriptValidationError(
                f"Dunder attribute '{node.attr}' is not permitted in Script Visuals."
            )


def validate_r_script(code: str) -> None:
    text = str(code or "")
    if not text.strip():
        raise ScriptValidationError("R script cannot be empty.")
    if len(text) > MAX_SCRIPT_CHARS:
        raise ScriptValidationError(f"R script exceeds {MAX_SCRIPT_CHARS} characters.")

    # Strip single-line comments before scanning tokens
    stripped = "\n".join(line.split("#", 1)[0] for line in text.splitlines())
    m = FORBIDDEN_R_PATTERNS.search(stripped)
    if m:
        raise ScriptValidationError(
            f"R call '{m.group(1) or m.group(0)}' is not permitted in Script Visuals."
        )
    for pkg_match in FORBIDDEN_R_PKG_LOAD_RE.finditer(stripped):
        pkg = pkg_match.group(1)
        if pkg not in ALLOWED_R_PACKAGES:
            raise ScriptValidationError(
                f"R package '{pkg}' is not allow-listed in Script Visuals."
            )


def _write_dataset_csv(csv_path: str, rows: list[dict[str, Any]]) -> list[str]:
    bounded = rows[:MAX_ROWS]
    if not bounded:
        with open(csv_path, "w", encoding="utf-8", newline="") as fh:
            fh.write("")
        return []
    headers = list(dict.fromkeys(k for row in bounded if isinstance(row, dict) for k in row.keys()))
    with open(csv_path, "w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=headers, extrasaction="ignore")
        writer.writeheader()
        for row in bounded:
            if isinstance(row, dict):
                writer.writerow({k: row.get(k, "") for k in headers})
    return headers


def _python_interpreter() -> str:
    venv_py = "/app/.venv/bin/python"
    if os.path.exists(venv_py):
        return venv_py
    return sys.executable


def _drop_privileges_preexec(uid: int | None, gid: int | None):
    def _preexec() -> None:
        resource.setrlimit(resource.RLIMIT_CPU, (10, 10))
        resource.setrlimit(resource.RLIMIT_FSIZE, (20 * 1024 * 1024, 20 * 1024 * 1024))
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        if uid is not None and gid is not None and os.geteuid() == 0:
            os.setgid(gid)
            os.setuid(uid)

    return _preexec


def _superset_uid_gid() -> tuple[int | None, int | None]:
    try:
        pw = pwd.getpwnam("superset")
        return pw.pw_uid, pw.pw_gid
    except KeyError:
        return None, None


def _python_harness(width: int, height: int, dark: bool) -> str:
    w_in = round(max(4.0, min(14.0, width / 100.0)), 2)
    h_in = round(max(2.6, min(9.0, height / 100.0)), 2)
    bg = "#141414" if dark else "#ffffff"
    fg = "#e5e7eb" if dark else "#1f2937"
    grid_c = "#303030" if dark else "#e5e7eb"
    return textwrap.dedent(
        f"""
        import json, os, sys
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        import numpy as np
        import pandas as pd
        try:
            import seaborn as sns
        except Exception:
            sns = None

        THEME_MODE = {"'dark'" if dark else "'light'"}
        PALETTE = ["#4E79A7", "#F28E2B", "#E15759", "#76B7B2", "#59A14F", "#EDC948", "#B07AA1", "#FF9DA7"]
        plt.rcParams.update({{
            "figure.figsize": ({w_in}, {h_in}),
            "figure.facecolor": "{bg}",
            "axes.facecolor": "{bg}",
            "axes.edgecolor": "{grid_c}",
            "axes.labelcolor": "{fg}",
            "xtick.color": "{fg}",
            "ytick.color": "{fg}",
            "text.color": "{fg}",
            "grid.color": "{grid_c}",
            "font.family": "sans-serif",
            "font.sans-serif": ["IPAPGothic", "IPAGothic", "WenQuanYi Zen Hei", "DejaVu Sans"],
            "axes.unicode_minus": False,
            "axes.prop_cycle": plt.cycler(color=PALETTE),
        }})

        dataset = pd.read_csv("dataset.csv") if os.path.getsize("dataset.csv") > 0 else pd.DataFrame()
        df = dataset

        with open("user_script.py", "r", encoding="utf-8") as _f:
            _src = _f.read()

        _raw_builtins = __builtins__ if isinstance(__builtins__, dict) else __builtins__.__dict__
        _safe_builtins = {{
            k: v for k, v in _raw_builtins.items()
            if k not in {{"eval", "exec", "compile", "open", "input", "breakpoint", "globals", "locals"}}
        }}
        _ns = {{"__builtins__": _safe_builtins, "dataset": dataset, "df": df, "pd": pd, "np": np, "plt": plt, "sns": sns, "THEME_MODE": THEME_MODE, "PALETTE": PALETTE}}
        exec(compile(_src, "<python_visual>", "exec"), _ns, _ns)

        if not os.path.exists("output.png"):
            figs = plt.get_fignums()
            if figs:
                plt.figure(figs[-1]).savefig("output.png", dpi=144, bbox_inches="tight", facecolor="{bg}")
        """
    ).strip()


def _r_harness(width: int, height: int, dark: bool) -> str:
    px_w = max(480, min(1600, int(width * 1.4)))
    px_h = max(320, min(1100, int(height * 1.4)))
    bg = "#141414" if dark else "#ffffff"
    fg = "#e5e7eb" if dark else "#1f2937"
    return textwrap.dedent(
        f"""
        options(repos = NULL)
        dataset <- if (file.info("dataset.csv")$size > 0) read.csv("dataset.csv", check.names = FALSE, stringsAsFactors = FALSE) else data.frame()
        df <- dataset
        THEME_MODE <- {"'dark'" if dark else "'light'"}
        THEME_BG <- "{bg}"
        THEME_FG <- "{fg}"
        PALETTE <- c("#4E79A7", "#F28E2B", "#E15759", "#76B7B2", "#59A14F", "#EDC948", "#B07AA1", "#FF9DA7")
        png(filename = "output.png", width = {px_w}, height = {px_h}, res = 132, bg = THEME_BG)
        par(col.axis = THEME_FG, col.lab = THEME_FG, col.main = THEME_FG, fg = THEME_FG, bg = THEME_BG)
        .res <- source("user_script.R", local = TRUE, echo = FALSE)
        if (!is.null(.res$value) && inherits(.res$value, "gg")) {{
            print(.res$value)
        }}
        dev.off()
        """
    ).strip()


def run_script_in_sandbox(
    *,
    language: str,
    code: str,
    rows: list[dict[str, Any]],
    width: int = 720,
    height: int = 440,
    dark: bool = False,
) -> dict[str, Any]:
    """Validate and execute Python or R visualization code inside an isolated subprocess."""
    lang = str(language or "").strip().lower()
    if lang not in ("python", "r"):
        raise ScriptValidationError("Unsupported script language (must be 'python' or 'r').")

    if lang == "python":
        validate_python_script(code)
    else:
        validate_r_script(code)

    started = time.monotonic()
    tmpdir = tempfile.mkdtemp(prefix="hsc_script_")
    uid, gid = _superset_uid_gid()

    try:
        if uid is not None and gid is not None and os.geteuid() == 0:
            os.chown(tmpdir, uid, gid)
            os.chmod(tmpdir, 0o700)

        csv_path = os.path.join(tmpdir, "dataset.csv")
        _write_dataset_csv(csv_path, rows)

        if lang == "python":
            user_path = os.path.join(tmpdir, "user_script.py")
            harness_path = os.path.join(tmpdir, "_harness.py")
            with open(user_path, "w", encoding="utf-8") as fh:
                fh.write(code)
            with open(harness_path, "w", encoding="utf-8") as fh:
                fh.write(_python_harness(width, height, dark))
            cmd = [_python_interpreter(), "-I", harness_path]
        else:
            rscript = shutil.which("Rscript")
            if not rscript:
                raise RuntimeError("Rscript runtime is not installed on this server.")
            user_path = os.path.join(tmpdir, "user_script.R")
            harness_path = os.path.join(tmpdir, "_harness.R")
            with open(user_path, "w", encoding="utf-8") as fh:
                fh.write(code)
            with open(harness_path, "w", encoding="utf-8") as fh:
                fh.write(_r_harness(width, height, dark))
            cmd = [rscript, "--vanilla", harness_path]

        if uid is not None and gid is not None and os.geteuid() == 0:
            for p in (csv_path, user_path, harness_path):
                os.chown(p, uid, gid)

        # Explicitly scrub environment so DB DSNs, API keys, and .env secrets never leak
        clean_env = {
            "PATH": os.environ.get("PATH", "/usr/local/bin:/usr/bin:/bin"),
            "HOME": tmpdir,
            "TMPDIR": tmpdir,
            "MPLBACKEND": "Agg",
            "MPLCONFIGDIR": tmpdir,
            "LANG": "C.UTF-8",
            "LC_ALL": "C.UTF-8",
        }

        proc = subprocess.run(
            cmd,
            cwd=tmpdir,
            env=clean_env,
            capture_output=True,
            text=True,
            timeout=EXECUTION_TIMEOUT_SECONDS,
            preexec_fn=_drop_privileges_preexec(uid, gid),
            close_fds=True,
            check=False,
        )
        duration_ms = int((time.monotonic() - started) * 1000)

        output_png = os.path.join(tmpdir, "output.png")
        image_data_url: str | None = None
        if os.path.exists(output_png):
            size = os.path.getsize(output_png)
            if 0 < size <= MAX_IMAGE_BYTES:
                with open(output_png, "rb") as img_fh:
                    b64 = base64.b64encode(img_fh.read()).decode("ascii")
                    image_data_url = f"data:image/png;base64,{b64}"

        stdout_text = (proc.stdout or "")[:MAX_STDOUT_CHARS]
        stderr_text = (proc.stderr or "")[:MAX_STDOUT_CHARS]
        return {
            "ok": proc.returncode == 0 and bool(image_data_url or stdout_text.strip()),
            "returncode": proc.returncode,
            "image_data_url": image_data_url,
            "stdout": stdout_text,
            "stderr": stderr_text,
            "duration_ms": duration_ms,
        }
    except subprocess.TimeoutExpired:
        return {
            "ok": False,
            "returncode": -1,
            "image_data_url": None,
            "stdout": "",
            "stderr": f"Script execution timed out after {EXECUTION_TIMEOUT_SECONDS}s.",
            "duration_ms": EXECUTION_TIMEOUT_SECONDS * 1000,
        }
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)
