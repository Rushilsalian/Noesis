"""MySQL / MariaDB script splitting with the client's ``DELIMITER`` command.

``mysql`` and ``mysqldump`` scripts change the statement terminator (``DELIMITER //``) so that a
``BEGIN ... END`` body can hold ``;``. This splitter honours that, and skips strings, backtick
names and ``--``, ``#`` and ``/* */`` comments while looking for the terminator.
"""

from __future__ import annotations

import re

_DELIMITER_LINE = re.compile(r"[ \t]*delimiter[ \t]+(\S+)[ \t]*(?:\r?\n|\Z)", re.IGNORECASE)


def split_mysql_script(text: str) -> list[tuple[int, str]]:
    """``(line, statement text)`` pairs; the terminator itself is not part of the text."""
    out: list[tuple[int, str]] = []
    delimiter = ";"
    n = len(text)
    i = 0
    line = 1
    start = 0
    start_line = 1
    at_line_start = True
    while i < n:
        ch = text[i]
        if at_line_start and not text[start:i].strip():
            m = _DELIMITER_LINE.match(text, i)
            if m is not None:
                delimiter = m.group(1)
                line += text.count("\n", i, m.end())
                i = m.end()
                start = i
                start_line = line
                at_line_start = True
                continue
        at_line_start = False
        if ch == "\n":
            line += 1
            at_line_start = True
            i += 1
            continue
        if ch in "'\"`":
            end = _skip_quoted(text, i)
            line += text.count("\n", i, end)
            i = end
            continue
        if ch == "#" or (text.startswith("--", i) and (i + 2 >= n or text[i + 2] in " \t\r\n")):
            end = text.find("\n", i)
            i = n if end == -1 else end
            continue
        if text.startswith("/*", i):
            end = text.find("*/", i + 2)
            end = n if end == -1 else end + 2
            line += text.count("\n", i, end)
            i = end
            continue
        if text.startswith(delimiter, i):
            _emit(out, text[start:i], start_line)
            i += len(delimiter)
            start = i
            start_line = line
            continue
        i += 1
    _emit(out, text[start:], start_line)
    return out


def _skip_quoted(text: str, i: int) -> int:
    """Index after the quoted run that starts at ``i`` (handles ``\\x`` and doubled quotes)."""
    quote = text[i]
    n = len(text)
    j = i + 1
    while j < n:
        if text[j] == "\\" and quote != "`":
            j += 2
            continue
        if text[j] == quote:
            if j + 1 < n and text[j + 1] == quote:
                j += 2
                continue
            return j + 1
        j += 1
    return n


def _emit(out: list[tuple[int, str]], raw: str, start_line: int) -> None:
    stripped = raw.strip()
    if not stripped:
        return
    lead = raw[: len(raw) - len(raw.lstrip())]
    out.append((start_line + lead.count("\n"), stripped))
