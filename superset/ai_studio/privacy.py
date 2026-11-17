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
"""Privacy guard for AI Studio and the local data tools.

Sensitive values from the warehouse (names, employee numbers, contact details,
department, project and vendor names) never reach a model in clear text. Each
known value is replaced by a keyed token such as ``[[PERSON_3f9a0c1d7b2e4f60]]``.
The token is an HMAC of the normalized value, so it is stable across requests and
depends on a secret key file that stays on this machine. Restoring a token back
to its value is possible only on this machine, and only for tokens the request
has actually seen.

Design rules (see runbook section 5ar):

- The deterministic guard is authoritative. The optional judge only adds spans.
- Text is normalized before matching: NFKC, then format and combining characters
  removed, Lao and Thai digits folded to ASCII, a small confusables map, casefold,
  and separators (spaces, punctuation) dropped from the match skeleton only.
- Masking works on decoded string leaves. JSON strings are decoded, masked, and
  re-encoded with ensure_ascii=False, so escaped names cannot hide.
- Remote providers fail closed: a secret pattern or a missing required judge
  blocks the request. Local requests keep going and report the degraded state.
- Caps are applied after masking and never cut inside a token.

This module imports only the standard library, so it can be tested without
Superset and can be imported by the host-side learner by file path.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import re
import unicodedata
from dataclasses import dataclass, field
from typing import Any, Callable, Iterable, Mapping, Sequence
from urllib.parse import urlsplit

CATEGORIES = ("PERSON", "EMPLOYEE_ID", "CONTACT", "VENDOR", "PROJECT", "ORG")
# Matching order when two values share the same skeleton: the most sensitive wins.
CATEGORY_PRIORITY = {name: index for index, name in enumerate(CATEGORIES)}
REDACTED_KINDS = ("PERSON_REDACTED", "CONTACT_REDACTED", "EMPLOYEE_ID_REDACTED", "SECRET_REDACTED")
TOKEN_HEX_DIGITS = 16
# Shortest skeleton accepted per category. Names are short in Japanese (a two-character
# surname is a real case), so PERSON accepts two; codes and labels need three to avoid
# matching ordinary words.
MIN_SKELETON_LENGTH = {"PERSON": 2, "EMPLOYEE_ID": 3, "CONTACT": 3, "VENDOR": 3, "PROJECT": 3, "ORG": 3}
DICTIONARY_FORMAT = 1

_TOKEN_CATEGORY = "|".join(CATEGORIES)
_TOKEN_KIND = "|".join(list(CATEGORIES) + list(REDACTED_KINDS))
# Canonical token: [[CATEGORY_hex16]] or [[REDACTED_KIND]].
TOKEN_RE = re.compile(r"\[\[(" + _TOKEN_KIND + r")(?:_([0-9a-f]{%d}))?\]\]" % TOKEN_HEX_DIGITS)
# Lenient form a model may write back: brackets optional or partial.
LENIENT_TOKEN_RE = re.compile(
    r"(?<![A-Za-z0-9])\[{0,2}(" + _TOKEN_CATEGORY + r")_([0-9a-f]{%d})\]{0,2}(?![A-Za-z0-9])" % TOKEN_HEX_DIGITS
)
# One pattern for both forms, tried in a single pass: groups 1-2 canonical, 3-4 lenient.
TOKEN_ANY_RE = re.compile(
    r"\[\[(" + _TOKEN_KIND + r")(?:_([0-9a-f]{%d}))?\]\]" % TOKEN_HEX_DIGITS
    + r"|(?<![A-Za-z0-9])\[{0,2}(" + _TOKEN_CATEGORY + r")_([0-9a-f]{%d})\]{0,2}(?![A-Za-z0-9])" % TOKEN_HEX_DIGITS
)
_PLACEHOLDER_OPEN = "\ue000"
_PLACEHOLDER_CLOSE = "\ue001"

_CONFUSABLES = {
    "\u0430": "a",  # Cyrillic a
    "\u0435": "e",  # Cyrillic ie
    "\u043e": "o",  # Cyrillic o
    "\u0440": "p",  # Cyrillic er
    "\u0441": "c",  # Cyrillic es
    "\u0445": "x",  # Cyrillic ha
    "\u0443": "y",  # Cyrillic u
    "\u0456": "i",  # Cyrillic byelorussian-ukrainian i
    "\u0458": "j",  # Cyrillic je
    "\u0455": "s",  # Cyrillic dze
    "\u03b1": "a",  # Greek alpha
    "\u03b5": "e",  # Greek epsilon
    "\u03b9": "i",  # Greek iota
    "\u03ba": "k",  # Greek kappa
    "\u03bf": "o",  # Greek omicron
    "\u03c1": "p",  # Greek rho
    "\u03c4": "t",  # Greek tau
    "\u03c5": "u",  # Greek upsilon
    "\u03c7": "x",  # Greek chi
}
_DIGIT_FOLD = {}
for _base in (0x0E50, 0x0ED0):  # Thai digits, Lao digits
    for _offset in range(10):
        _DIGIT_FOLD[_base + _offset] = str(_offset)


class PrivacyError(Exception):
    """Base class for privacy failures that callers must handle."""


class PrivacyBlocked(PrivacyError):
    """The request must not be sent. The message names the reason, never a value."""


class JudgeUnavailable(PrivacyError):
    """The required judge could not give a verdict."""


class SecretDetected(PrivacyBlocked):
    """A secret-looking pattern was found in text bound for a remote provider."""


def normalize_nfkc(text: str) -> str:
    """Compatibility-normalize the whole string. Matching always starts here."""
    return unicodedata.normalize("NFKC", text)


def _skeleton(text_nfkc: str) -> tuple[str, list[int]]:
    """Match skeleton of an NFKC string, with a map from each skeleton index to its text index."""
    chars: list[str] = []
    origin: list[int] = []
    for index, char in enumerate(text_nfkc):
        if unicodedata.category(char)[0] in ("C", "M", "Z", "P", "S"):
            continue
        for folded in char.casefold():
            out = _CONFUSABLES.get(folded, _DIGIT_FOLD.get(ord(folded), folded))
            chars.append(out)
            origin.append(index)
    return "".join(chars), origin


def skeleton_of(text: str) -> str:
    """The match skeleton of a value, as used for dictionary keys and comparisons."""
    return _skeleton(normalize_nfkc(text))[0]


def _token(category: str, skeleton: str, key: bytes) -> str:
    digest = hmac.new(key, f"{category}\x00{skeleton}".encode("utf-8"), hashlib.sha256).hexdigest()
    return f"[[{category}_{digest[:TOKEN_HEX_DIGITS]}]]"


def key_id_of(key: bytes) -> str:
    """A short, non-secret fingerprint of the key, stored next to the dictionary."""
    return hashlib.sha256(b"key-id\x00" + key).hexdigest()[:12]


@dataclass(frozen=True)
class Entry:
    skeleton: str
    category: str
    canonical: str
    token: str


class Dictionary:
    """Sensitive values, keyed by skeleton, with their tokens under one key."""

    def __init__(self, entries: Iterable[Entry], key_id: str):
        self.key_id = key_id
        self._by_skeleton: dict[str, Entry] = {}
        self._by_token: dict[str, Entry] = {}
        for entry in entries:
            self._by_skeleton.setdefault(entry.skeleton, entry)
            self._by_token.setdefault(entry.token, entry)
        # longest first, so "A B C" wins over "A B"
        self._ordered = sorted(self._by_skeleton.values(), key=lambda e: (-len(e.skeleton), CATEGORY_PRIORITY[e.category]))

    @classmethod
    def build(cls, values: Iterable[tuple[str, str]], key: bytes) -> tuple["Dictionary", list[str]]:
        """Build from (category, raw value) pairs. Returns the dictionary and a list of skipped values.

        Values whose skeleton is shorter than MIN_SKELETON_LENGTH are skipped and reported,
        because they would match ordinary text. Two different skeletons that yield the same
        token raise PrivacyError, which the build must treat as a failed build.
        """
        entries: dict[str, Entry] = {}
        skipped: list[str] = []
        for category, raw in values:
            if category not in CATEGORY_PRIORITY:
                raise PrivacyError("unknown category in dictionary build")
            normalized = normalize_nfkc(str(raw)).strip()
            skeleton = skeleton_of(normalized)
            if len(skeleton) < MIN_SKELETON_LENGTH[category]:
                skipped.append(normalized)
                continue
            if skeleton in entries:
                continue
            token = _token(category, skeleton, key)
            for other in entries.values():
                if other.token == token and other.skeleton != skeleton:
                    raise PrivacyError("token collision inside the dictionary build; use another key")
            entries[skeleton] = Entry(skeleton=skeleton, category=category, canonical=normalized, token=token)
        return cls(entries.values(), key_id_of(key)), skipped

    @classmethod
    def from_mapping(cls, data: Mapping[str, Any], key: bytes) -> "Dictionary":
        if data.get("format") != DICTIONARY_FORMAT:
            raise PrivacyError("unsupported dictionary format")
        if data.get("key_id") != key_id_of(key):
            raise PrivacyError("dictionary was built with a different key")
        entries = []
        for item in data.get("entries", []):
            category = item["category"]
            normalized = normalize_nfkc(item["value"]).strip()
            skeleton = skeleton_of(normalized)
            entries.append(Entry(skeleton, category, normalized, _token(category, skeleton, key)))
        return cls(entries, data["key_id"])

    def to_mapping(self) -> dict[str, Any]:
        """The JSON form written by the learner. Contains raw values: keep it 0600 and local."""
        return {
            "format": DICTIONARY_FORMAT,
            "key_id": self.key_id,
            "entries": [{"value": e.canonical, "category": e.category} for e in self._ordered],
        }

    def __len__(self) -> int:
        return len(self._by_skeleton)

    def counts(self) -> dict[str, int]:
        result = {name: 0 for name in CATEGORIES}
        for entry in self._by_skeleton.values():
            result[entry.category] += 1
        return result

    def lookup_token(self, token: str) -> Entry | None:
        return self._by_token.get(token)

    def ordered(self) -> Sequence[Entry]:
        return self._ordered


@dataclass
class MaskResult:
    text: str
    counts: dict[str, int] = field(default_factory=dict)
    findings: dict[str, int] = field(default_factory=dict)
    degraded: bool = False

    def add(self, other: "MaskResult") -> None:
        for name, value in other.counts.items():
            self.counts[name] = self.counts.get(name, 0) + value
        for name, value in other.findings.items():
            self.findings[name] = self.findings.get(name, 0) + value
        self.degraded = self.degraded or other.degraded


_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}")
_INTL_PHONE_RE = re.compile(r"\+\d[\d\s().\-]{7,}\d")
_KEYWORD_PHONE_RE = re.compile(r"(?i)(tel|phone|mobile|fax|電話|携帯|โทร|ໂທ)([^\d\n]{0,12})(\+?\d[\d\s().\-]{6,}\d)")
_KEYWORD_ID_RE = re.compile(
    r"(?i)(employee|emp|staff|account|従業員|社員|アカウント|番号|\bid\b|マスタ)([^\d\n]{0,12})(\d{6,12})"
)
_SECRET_PATTERNS = [
    re.compile(r"(?i)\b(?:pass(?:word|wd)|secret|api[_\-]?key)\b\s*(?:=|:|\bis\b)\s*\S+"),
    re.compile(r"(?i)\bpassword\s+'[^']*'"),
    re.compile(r"\bsk-[A-Za-z0-9_\-]{16,}"),
    re.compile(r"\bghp_[A-Za-z0-9]{20,}"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    re.compile(r"(?i)\b[a-z][a-z0-9+.\-]*://[^\s:/@]+:[^\s@/]+@"),
    re.compile(r"(?i)\bBearer\s+[A-Za-z0-9._~+/=\-]{16,}"),
]
_CLOUD_MARK_RE = re.compile(r"(^|[:\-_./@])cloud($|[:\-_./@])")


def classify_provider(base_url: str, model: str | None, local_hosts: Iterable[str]) -> str:
    """'local' or 'remote'. Anything that is not clearly local is remote.

    Local means: http or https, no user information in the URL, the host is on the
    explicit list, and the effective model name carries no cloud marker. The model
    name is normalized first, because the browser chooses it.
    """
    try:
        parts = urlsplit(base_url or "")
    except ValueError:
        return "remote"
    if parts.scheme not in ("http", "https") or parts.username or parts.password:
        return "remote"
    host = (parts.hostname or "").lower()
    if not host or host not in {str(h).strip().lower() for h in local_hosts}:
        return "remote"
    if not model_is_local(model):
        return "remote"
    return "local"


def model_is_local(model: str | None) -> bool:
    """A model name is local only if it has no cloud marker. A missing name is not local."""
    if not model or not str(model).strip():
        return False
    name = normalize_nfkc(str(model)).strip().casefold()
    if _CLOUD_MARK_RE.search(name):
        return False
    return True


def cap_text(text: str, limit: int) -> str:
    """Cut a masked text to limit characters without splitting a token.

    Apply only after masking. If a token would be cut, the cut moves before it.
    """
    if len(text) <= limit:
        return text
    cut = limit
    last_open = text.rfind("[[", 0, cut)
    if last_open != -1 and text.find("]]", last_open, cut) == -1:
        cut = last_open
    return text[:cut] + " …(truncated)"


def _canonical_of(match: re.Match) -> tuple[str, str | None]:
    """(kind-or-category, hex or None) for a match of TOKEN_ANY_RE, either form."""
    if match.group(1) is not None:
        return match.group(1), match.group(2)
    return match.group(3), match.group(4)


def tokens_in(text: str) -> set[str]:
    """Canonical token strings present in text (lenient forms are canonicalized)."""
    found = set()
    for match in TOKEN_ANY_RE.finditer(text):
        kind, digest = _canonical_of(match)
        if digest:
            found.add(f"[[{kind}_{digest}]]")
    return found


class Guard:
    """Masks outbound text, restores tokens locally, and binds tokens in SQL."""

    def __init__(
        self,
        dictionary: Dictionary,
        key: bytes,
        *,
        judge: Callable[[str], list[str]] | None = None,
        judge_required_for_remote: bool = True,
    ):
        if dictionary.key_id != key_id_of(key):
            raise PrivacyError("dictionary and key do not match")
        self.dictionary = dictionary
        self.key = key
        self.judge = judge
        self.judge_required_for_remote = judge_required_for_remote

    # ------------------------------------------------------------------ masking
    def mask_text(self, text: str, *, remote: bool) -> MaskResult:
        if not isinstance(text, str) or text == "":
            return MaskResult(text if isinstance(text, str) else "")
        result = MaskResult(text="")
        working = normalize_nfkc(text)
        working, dictionary_counts = self._mask_dictionary(working)
        result.counts.update(dictionary_counts)

        # Tokens are protected from the residual scanners by placeholders.
        protected: list[str] = []

        def protect(match: re.Match) -> str:
            protected.append(match.group(0))
            return f"{_PLACEHOLDER_OPEN}{len(protected) - 1}{_PLACEHOLDER_CLOSE}"

        shielded = TOKEN_ANY_RE.sub(protect, working)

        shielded, findings = self._residual(shielded, remote=remote, result=result)
        result.findings.update(findings)

        if self.judge is not None:
            shielded, judged = self._apply_judge(shielded, remote=remote, result=result)
            result.counts["PERSON_REDACTED"] = result.counts.get("PERSON_REDACTED", 0) + judged
        elif remote and self.judge_required_for_remote:
            raise JudgeUnavailable("no privacy judge is configured for a remote provider")
        else:
            result.degraded = True

        restored = re.sub(
            _PLACEHOLDER_OPEN + r"(\d+)" + _PLACEHOLDER_CLOSE,
            lambda m: protected[int(m.group(1))],
            shielded,
        )
        result.text = restored
        return result

    def _mask_dictionary(self, text: str) -> tuple[str, dict[str, int]]:
        skeleton, origin = _skeleton(text)
        spans: list[tuple[int, int, str]] = []
        for entry in self.dictionary.ordered():
            needle = entry.skeleton
            start = skeleton.find(needle)
            while start != -1:
                spans.append((start, start + len(needle), entry.token))
                start = skeleton.find(needle, start + 1)
        if not spans:
            return text, {}
        # Resolve overlaps: longest first, then leftmost.
        chosen: list[tuple[int, int, str]] = []
        occupied = [False] * len(skeleton)
        for start, end, token in sorted(spans, key=lambda s: (-(s[1] - s[0]), s[0])):
            if any(occupied[start:end]):
                continue
            for index in range(start, end):
                occupied[index] = True
            chosen.append((start, end, token))
        counts: dict[str, int] = {}
        # Map skeleton spans to text spans, then rebuild the text from the back.
        text_spans = []
        for start, end, token in chosen:
            text_start = origin[start]
            text_end = origin[end - 1] + 1
            text_spans.append((text_start, text_end, token))
            category = token[2:-2].rsplit("_", 1)[0]
            counts[category] = counts.get(category, 0) + 1
        for text_start, text_end, token in sorted(text_spans, reverse=True):
            text = text[:text_start] + token + text[text_end:]
        return text, counts

    def _residual(self, text: str, *, remote: bool, result: MaskResult) -> tuple[str, dict[str, int]]:
        findings: dict[str, int] = {}

        def bump(name: str, count: int = 1) -> None:
            if count:
                findings[name] = findings.get(name, 0) + count

        # Secrets first: remote requests are blocked, local ones are redacted.
        for pattern in _SECRET_PATTERNS:
            hits = len(pattern.findall(text))
            if hits:
                if remote:
                    raise SecretDetected("a secret-looking value was found in a request bound for a remote provider")
                bump("secret", hits)
                text = pattern.sub("[[SECRET_REDACTED]]", text)

        text, hits = _EMAIL_RE.subn("[[CONTACT_REDACTED]]", text)
        bump("email", hits)

        text, hits = _INTL_PHONE_RE.subn("[[CONTACT_REDACTED]]", text)
        bump("phone", hits)

        def phone_repl(match: re.Match) -> str:
            return match.group(1) + match.group(2) + "[[CONTACT_REDACTED]]"

        text, hits = _KEYWORD_PHONE_RE.subn(phone_repl, text)
        bump("phone", hits)

        def id_repl(match: re.Match) -> str:
            return match.group(1) + match.group(2) + "[[EMPLOYEE_ID_REDACTED]]"

        text, hits = _KEYWORD_ID_RE.subn(id_repl, text)
        bump("id", hits)
        return text, findings

    def _apply_judge(self, text: str, *, remote: bool, result: MaskResult) -> tuple[str, int]:
        assert self.judge is not None
        try:
            spans = self.judge(text)
        except Exception as exc:  # any judge failure is a judge failure
            if remote and self.judge_required_for_remote:
                raise JudgeUnavailable("the privacy judge failed for a remote provider") from exc
            result.degraded = True
            return text, 0
        if spans is None:
            if remote and self.judge_required_for_remote:
                raise JudgeUnavailable("the privacy judge returned no verdict")
            result.degraded = True
            return text, 0
        count = 0
        placeholders = [
            (m.start(), m.end())
            for m in re.finditer(
                re.escape(_PLACEHOLDER_OPEN) + r"\d+" + re.escape(_PLACEHOLDER_CLOSE),
                text,
            )
        ]

        def _in_placeholder(start: int, end: int) -> bool:
            return any(p_start < end and start < p_end for p_start, p_end in placeholders)

        candidates = sorted(
            {s.strip() for s in spans if isinstance(s, str) and s.strip()},
            key=len,
            reverse=True,
        )
        for needle in candidates:
            min_len = 3 if needle.isascii() else 2
            if (
                len(needle) < min_len
                or "_" in needle
                or any(c in needle for c in (_PLACEHOLDER_OPEN, _PLACEHOLDER_CLOSE, "[", "]"))
            ):
                continue
            prefix = r"(?<![A-Za-z0-9_])" if (needle[0].isascii() and (needle[0].isalnum() or needle[0] == "_")) else ""
            suffix = r"(?![A-Za-z0-9_])" if (needle[-1].isascii() and (needle[-1].isalnum() or needle[-1] == "_")) else ""
            pattern = re.compile(prefix + re.escape(needle) + suffix)
            matches = [m for m in pattern.finditer(text) if not _in_placeholder(m.start(), m.end())]
            if not matches:
                continue
            for m in reversed(matches):
                text = text[: m.start()] + "[[PERSON_REDACTED]]" + text[m.end() :]
                count += 1
            # Recompute placeholder offsets cleanly after modifying `text`
            placeholders = [
                (m.start(), m.end())
                for m in re.finditer(
                    re.escape(_PLACEHOLDER_OPEN) + r"\d+" + re.escape(_PLACEHOLDER_CLOSE),
                    text,
                )
            ]
        return text, count

    # -------------------------------------------------------- structured input
    def mask_messages(self, messages: Sequence[Mapping[str, Any]], *, remote: bool) -> tuple[list[dict[str, Any]], MaskResult]:
        """Return masked copies of chat messages. The input is not modified."""
        total = MaskResult(text="")
        masked: list[dict[str, Any]] = []
        for message in messages:
            copy: dict[str, Any] = dict(message)
            content = copy.get("content")
            if isinstance(content, str):
                sub = self.mask_text(content, remote=remote)
                total.add(sub)
                copy["content"] = sub.text
            elif isinstance(content, list):
                parts = []
                for part in content:
                    if isinstance(part, dict) and isinstance(part.get("text"), str):
                        sub = self.mask_text(part["text"], remote=remote)
                        total.add(sub)
                        parts.append({**part, "text": sub.text})
                    else:
                        parts.append(part)
                copy["content"] = parts
            if isinstance(copy.get("tool_calls"), list):
                calls = []
                for call in copy["tool_calls"]:
                    if isinstance(call, dict):
                        call = dict(call)
                        function = dict(call.get("function") or {})
                        if isinstance(function.get("arguments"), str):
                            sub = self.mask_json_string(function["arguments"], remote=remote)
                            total.add(sub)
                            function["arguments"] = sub.text
                        if isinstance(function.get("name"), str):
                            sub = self.mask_text(function["name"], remote=remote)
                            total.add(sub)
                            function["name"] = sub.text
                        call["function"] = function
                    calls.append(call)
                copy["tool_calls"] = calls
            masked.append(copy)
        return masked, total

    def mask_json_string(self, value: str, *, remote: bool) -> MaskResult:
        """Mask a string that may hold JSON. Strings inside JSON are masked after decoding."""
        try:
            decoded = json.loads(value)
        except (TypeError, ValueError):
            return self.mask_text(value, remote=remote)
        total = MaskResult(text="")

        def walk(node: Any) -> Any:
            if isinstance(node, str):
                sub = self.mask_text(node, remote=remote)
                total.add(sub)
                return sub.text
            if isinstance(node, list):
                return [walk(item) for item in node]
            if isinstance(node, dict):
                return {walk(key) if isinstance(key, str) else key: walk(item) for key, item in node.items()}
            return node

        masked = walk(decoded)
        total.text = json.dumps(masked, ensure_ascii=False)
        return total

    def mask_value(self, value: Any, *, remote: bool) -> Any:
        """Mask any JSON-like Python value. Returns a masked copy."""
        if isinstance(value, str):
            return self.mask_text(value, remote=remote).text
        if isinstance(value, list):
            return [self.mask_value(item, remote=remote) for item in value]
        if isinstance(value, dict):
            return {self.mask_value(k, remote=remote) if isinstance(k, str) else k: self.mask_value(v, remote=remote) for k, v in value.items()}
        return value

    def safe_error_text(self, text: str, *, limit: int = 300) -> str:
        """Mask, then cap, an error message. Used before storage, display or model use."""
        try:
            masked = self.mask_text(str(text), remote=False).text
        except PrivacyError:
            masked = "[[SECRET_REDACTED]]"
        return cap_text(masked, limit)

    # -------------------------------------------------------------- restoring
    def restore(self, text: str, allowed: Iterable[str] | None = None) -> str:
        """Replace tokens with their values. Only local callers may use this.

        If allowed is given, only tokens in that set are restored; anything else stays a
        token. Lenient forms written by a model are accepted.
        """
        allow = None if allowed is None else set(allowed)

        def repl(match: re.Match) -> str:
            kind, digest = _canonical_of(match)
            if not digest:
                return match.group(0)
            token = f"[[{kind}_{digest}]]"
            if allow is not None and token not in allow:
                return match.group(0)
            entry = self.dictionary.lookup_token(token)
            return entry.canonical if entry is not None else match.group(0)

        return TOKEN_ANY_RE.sub(repl, text)

    # ------------------------------------------------------------------- SQL
    def bind_sql(self, sql: str) -> tuple[str, dict[str, str]]:
        """Replace tokens in model-written SQL with named parameters.

        The statement must be one SELECT or WITH statement. Tokens become %(pN)s and their
        values travel as parameters, never as text inside the statement. Unknown tokens
        raise PrivacyError.
        """
        stripped = sql.strip()
        if stripped.endswith(";"):
            stripped = stripped[:-1].rstrip()
        if ";" in stripped:
            raise PrivacyError("only one statement may be run")
        first = re.match(r"\s*([A-Za-z]+)", stripped)
        if not first or first.group(1).upper() not in ("SELECT", "WITH"):
            raise PrivacyError("only SELECT and WITH statements may be run")
        params: dict[str, str] = {}
        mapping: dict[str, str] = {}

        def repl(match: re.Match) -> str:
            kind, digest = _canonical_of(match)
            if not digest:
                raise PrivacyError("the statement contains a token that cannot be read")
            token = f"[[{kind}_{digest}]]"
            entry = self.dictionary.lookup_token(token)
            if entry is None:
                raise PrivacyError("the statement uses a value that the dictionary does not know")
            if token not in mapping:
                name = f"p{len(mapping)}"
                mapping[token] = name
                params[name] = entry.canonical
            return f"%({mapping[token]})s"

        bound = TOKEN_ANY_RE.sub(repl, stripped)
        if re.search(r"\[\[", bound):
            raise PrivacyError("the statement contains a token that cannot be read")
        return bound, params


def load_dictionary_file(path: str, key: bytes) -> Dictionary:
    with open(path, "r", encoding="utf-8") as handle:
        return Dictionary.from_mapping(json.load(handle), key)


def load_key_file(path: str) -> bytes:
    with open(path, "rb") as handle:
        key = handle.read()
    if len(key) < 32:
        raise PrivacyError("the key file is too short")
    return key


def build_guard(dictionary_path: str, key_path: str, **kwargs: Any) -> Guard:
    key = load_key_file(key_path)
    return Guard(load_dictionary_file(dictionary_path, key), key, **kwargs)


__all__ = [
    "CATEGORIES",
    "Dictionary",
    "Guard",
    "JudgeUnavailable",
    "MaskResult",
    "PrivacyBlocked",
    "PrivacyError",
    "SecretDetected",
    "build_guard",
    "cap_text",
    "classify_provider",
    "key_id_of",
    "load_dictionary_file",
    "load_key_file",
    "model_is_local",
    "normalize_nfkc",
    "skeleton_of",
    "tokens_in",
]
