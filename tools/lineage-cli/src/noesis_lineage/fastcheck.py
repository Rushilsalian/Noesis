"""Compiles the subset of JSON Schema our generated schemas use into plain closures.

Checking a 47,000-object graph with ``jsonschema`` takes most of a minute. The compiled check
answers valid / not valid from the same schema file; ``validate`` falls back to ``jsonschema``
for the error messages. An unknown keyword raises, so a schema change can never be skipped."""

from __future__ import annotations

import re
from collections.abc import Callable
from typing import Any

Check = Callable[[Any], bool]

_IGNORED = frozenset({"$schema", "format"})  # Draft202012Validator does not check formats either
_KNOWN = _IGNORED | {
    "type", "const", "enum", "pattern", "minLength", "maxLength", "minimum", "maximum",
    "items", "minItems", "maxItems", "properties", "required", "additionalProperties",
}  # fmt: skip


class UnsupportedSchemaError(Exception):
    """The schema uses a keyword this compiler does not implement."""


def compile_schema(schema: dict[str, Any]) -> Check:
    unknown = set(schema) - _KNOWN
    if unknown:
        raise UnsupportedSchemaError(", ".join(sorted(unknown)))
    kind = schema.get("type")
    if kind == "object":
        return _object(schema)
    if kind == "array":
        return _array(schema)
    if kind == "string":
        return _string(schema)
    if kind in {"integer", "number"}:
        return _number(schema, integer=kind == "integer")
    if kind == "boolean" and not set(schema) - _IGNORED - {"type"}:
        return lambda v: isinstance(v, bool)
    raise UnsupportedSchemaError(f"type {kind!r}")


def _object(schema: dict[str, Any]) -> Check:
    if schema.get("additionalProperties") is not False:
        raise UnsupportedSchemaError("additionalProperties")
    checks = {name: compile_schema(sub) for name, sub in schema.get("properties", {}).items()}
    required = frozenset(schema.get("required", ()))
    if not required <= checks.keys():
        raise UnsupportedSchemaError("required")

    def check(value: Any) -> bool:
        if not isinstance(value, dict) or not required <= value.keys():
            return False
        for name, item in value.items():
            sub = checks.get(name)
            if sub is None or not sub(item):
                return False
        return True

    return check


def _array(schema: dict[str, Any]) -> Check:
    item = compile_schema(schema["items"])
    low, limit = schema.get("minItems", 0), schema.get("maxItems")

    def check(value: Any) -> bool:
        if not isinstance(value, list) or (limit is not None and len(value) > limit):
            return False
        return len(value) >= low and all(map(item, value))

    return check


def _string(schema: dict[str, Any]) -> Check:
    low, high = schema.get("minLength", 0), schema.get("maxLength")
    pattern = re.compile(schema["pattern"]) if "pattern" in schema else None
    allowed = frozenset(schema["enum"]) if "enum" in schema else None
    if "const" in schema:
        allowed = frozenset({schema["const"]})
    passed: set[str] = set()  # node ids repeat many times; remember the ones that matched

    def check(value: Any) -> bool:
        if not isinstance(value, str) or (allowed is not None and value not in allowed):
            return False
        if len(value) < low or (high is not None and len(value) > high):
            return False
        if pattern is None or value in passed:
            return True
        if pattern.search(value) is None:
            return False
        passed.add(value)
        return True

    return check


def _number(schema: dict[str, Any], *, integer: bool) -> Check:
    low, high = schema.get("minimum"), schema.get("maximum")
    if "enum" in schema:
        raise UnsupportedSchemaError("enum on a number")
    has_const, const = "const" in schema, schema.get("const")

    def check(value: Any) -> bool:
        if isinstance(value, bool) or not isinstance(value, int | float):
            return False
        if integer and not float(value).is_integer():
            return False
        if (low is not None and value < low) or (high is not None and value > high):
            return False
        return not has_const or value == const

    return check
