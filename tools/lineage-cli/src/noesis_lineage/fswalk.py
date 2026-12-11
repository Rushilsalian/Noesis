"""Walk a folder for source files: sorted, ``.gitignore``-aware, no dot-folders, no symlinks.

``.gitignore`` support is a small pure-Python matcher (no dependency): comments, ``!`` negation,
trailing ``/`` (directories only), anchored patterns, ``*``, ``?``, ``[...]`` and ``**``. Every
``.gitignore`` found inside the scanned folder applies to its own subtree; ones above the folder
are not read.
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from pathlib import Path

MAX_FILE_BYTES = 1_048_576  # 1 MB; larger files are truncated by the caller


@dataclass(frozen=True, slots=True)
class _Rule:
    regex: re.Pattern[str]
    negate: bool
    dir_only: bool


def _translate(pattern: str) -> str:
    """One gitignore glob (already stripped of ``!`` and trailing ``/``) as a regex string."""
    anchored = "/" in pattern
    pattern = pattern.lstrip("/")
    out: list[str] = []
    i, n = 0, len(pattern)
    while i < n:
        ch = pattern[i]
        if ch == "*":
            if pattern.startswith("**", i):
                j = i + 2
                if pattern.startswith("/", j) and (i == 0 or pattern[i - 1] == "/"):
                    out.append("(?:.*/)?")  # leading or inner `**/`
                    i = j + 1
                    continue
                if j >= n and i > 0 and pattern[i - 1] == "/":
                    out.append(".*")  # trailing `/**`
                    i = j
                    continue
                out.append("[^/]*")
                i = j
                continue
            out.append("[^/]*")
        elif ch == "?":
            out.append("[^/]")
        elif ch == "[":
            end = pattern.find("]", i + 2)
            if end == -1:
                out.append(re.escape(ch))
            else:
                body = pattern[i + 1 : end]
                if body[:1] == "!":
                    body = "^" + body[1:]
                out.append("[" + body.replace("\\", "\\\\") + "]")
                i = end
        elif ch == "\\" and i + 1 < n:
            i += 1
            out.append(re.escape(pattern[i]))
        else:
            out.append(re.escape(ch))
        i += 1
    body_re = "".join(out)
    return body_re if anchored else "(?:.*/)?" + body_re


def parse_gitignore(text: str) -> list[_Rule]:
    rules: list[_Rule] = []
    for raw in text.splitlines():
        line = raw.rstrip("\r")
        if not line.endswith("\\ "):
            line = line.rstrip(" ")
        if not line or line.startswith("#"):
            continue
        negate = line.startswith("!")
        if negate or line.startswith(("\\#", "\\!")):
            line = line[1:]
        dir_only = line.endswith("/")
        line = line.rstrip("/")
        if not line:
            continue
        try:
            regex = re.compile(_translate(line))
        except re.error:
            continue  # a pattern we cannot read ignores nothing
        rules.append(_Rule(regex, negate, dir_only))
    return rules


def _ignored(rel: str, is_dir: bool, stack: list[tuple[str, list[_Rule]]]) -> bool:
    """Last matching rule wins; ``stack`` is outermost first as (base prefix, rules)."""
    verdict = False
    for base, rules in stack:
        sub = rel[len(base) :] if base else rel
        for rule in rules:
            if rule.dir_only and not is_dir:
                continue
            if rule.regex.fullmatch(sub):
                verdict = not rule.negate
    return verdict


@dataclass(slots=True)
class WalkResult:
    files: list[str] = field(default_factory=list)  # posix paths relative to the root, sorted
    warnings: list[str] = field(default_factory=list)


def walk_files(
    root: Path, suffixes: tuple[str, ...], *, respect_gitignore: bool = True
) -> WalkResult:
    """All files under ``root`` ending in one of ``suffixes`` (lower-case), sorted."""
    result = WalkResult()

    def visit(directory: Path, prefix: str, stack: list[tuple[str, list[_Rule]]]) -> None:
        if respect_gitignore:
            ignore_file = directory / ".gitignore"
            if ignore_file.is_file() and not ignore_file.is_symlink():
                try:
                    text = ignore_file.read_text(encoding="utf-8", errors="replace")
                except OSError:
                    text = ""
                rules = parse_gitignore(text)
                if rules:
                    stack = [*stack, (prefix, rules)]
        try:
            with os.scandir(directory) as it:
                entries = sorted(it, key=lambda e: e.name)
        except OSError as exc:
            result.warnings.append(f"cannot read folder {prefix or '.'}: {exc.strerror or exc}")
            return
        for entry in entries:
            if entry.is_symlink():
                continue
            rel = prefix + entry.name
            if entry.is_dir(follow_symlinks=False):
                if entry.name.startswith("."):
                    continue
                if respect_gitignore and _ignored(rel, True, stack):
                    continue
                visit(Path(entry.path), rel + "/", stack)
            elif (
                entry.is_file(follow_symlinks=False)
                and entry.name.lower().endswith(suffixes)
                and not (respect_gitignore and _ignored(rel, False, stack))
            ):
                result.files.append(rel)

    visit(root, "", [])
    result.files.sort()
    return result


def read_source_text(path: Path, limit: int = MAX_FILE_BYTES) -> tuple[str, bool]:
    """Decode a SQL file (UTF-8, or UTF-16 with a BOM) and cut it at ``limit`` bytes.

    Returns ``(text, truncated)``; a truncated text ends at a line break."""
    with path.open("rb") as handle:
        raw = handle.read(limit + 1)
    truncated = len(raw) > limit
    if truncated:
        raw = raw[:limit]
    if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        text = raw.decode("utf-16", errors="replace")
    else:
        text = raw.decode("utf-8-sig", errors="replace")
    if truncated:
        cut = text.rfind("\n")
        text = text[:cut] if cut > 0 else text
    return text.replace("\r\n", "\n").replace("\r", "\n"), truncated
