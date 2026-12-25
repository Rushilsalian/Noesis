"""M6: column lineage through variables, parameters and EXEC/CALL."""

from __future__ import annotations

import re
from typing import Any

from dialect_fixtures import mysql_catalog, oracle_catalog, snowflake_catalog
from noesis_lineage.catalog.source import CatalogData, ColumnRow, ModuleRow, ObjectRow
from noesis_lineage.graph import GraphOptions, build_graph
from noesis_lineage.impact import compute_impact
from noesis_lineage.parse.flow import MAX_CALL_DEPTH, list_parameters, strip_into, tsql_parameters
from noesis_lineage.validate import validate_graph


def _graph(
    dialect: str,
    schema: str,
    modules: dict[str, str],
    tables: dict[str, list[str]],
    kinds: dict[str, str] | None = None,
) -> dict[str, Any]:
    data = CatalogData(server_version="1", database_name="db")
    data.default_schema = schema
    data.objects = [ObjectRow(schema, t, "U") for t in tables]
    data.objects += [ObjectRow(schema, m, (kinds or {}).get(m, "P")) for m in modules]
    data.columns = [
        ColumnRow(schema, t, c, "int", True) for t, cols in tables.items() for c in cols
    ]
    data.modules = [ModuleRow(schema, n, d) for n, d in modules.items()]
    graph = build_graph(data, GraphOptions(dialect=dialect)).graph
    validate_graph(graph)
    return graph


def _node(graph: dict[str, Any], name: str) -> dict[str, Any]:
    return next(n for n in graph["nodes"] if n["name"] == name)


def _edges(graph: dict[str, Any], to_name: str | None = None) -> list[dict[str, Any]]:
    return [
        e
        for e in graph.get("columnEdges", [])
        if to_name is None or e["toNode"].endswith(f"[{to_name}]")
    ]


def _short(e: dict[str, Any]) -> tuple[Any, ...]:
    return (
        e["fromNode"].rsplit("[", 1)[-1].rstrip("]"),
        e["fromColumn"],
        e.get("fromRole", "column"),
        e["toNode"].rsplit("[", 1)[-1].rstrip("]"),
        e["toColumn"],
        e.get("toRole", "column"),
        e["kind"],
        tuple(
            re.sub(r"\[[^\]]+\]\.", "", v).replace("[", "").replace("]", "")
            for v in e.get("via", [])
        ),
    )


TS_TABLES = {"s": ["a", "amt", "col"], "t": ["a", "b", "c"]}


def _ts(modules: dict[str, str], tables: dict[str, list[str]] | None = None) -> dict[str, Any]:
    return _graph("tsql", "dbo", modules, tables or TS_TABLES, dict.fromkeys(modules, "P"))


def test_tsql_set_assignment_and_parameter_source() -> None:
    g = _ts(
        {
            "p1": """CREATE PROCEDURE dbo.p1 @p int, @n varchar(10) = 'x' AS
DECLARE @v int
SET @v = @p + 1
INSERT INTO dbo.t (a, b) VALUES (@v, @n)""",
        }
    )
    node = _node(g, "p1")
    assert node["parseStatus"] == "ok"
    assert node["parameters"] == [
        {"name": "@p", "dataType": "int", "mode": "in"},
        {"name": "@n", "dataType": "varchar(10)", "mode": "in"},
    ]
    got = {_short(e) for e in _edges(g, "t")}
    assert ("p1", "@p", "parameter", "t", "a", "column", "transform", ("p1:@v",)) in got
    assert ("p1", "@n", "parameter", "t", "b", "column", "direct", ()) in got
    edge = next(e for e in g["columnEdges"] if e["toColumn"] == "a")
    assert edge["fromRole"] == "parameter" and edge["expression"] == "@p + 1"


def test_tsql_select_assignment_keeps_aggregate_kind() -> None:
    g = _ts(
        {
            "p2": """CREATE PROCEDURE dbo.p2 AS
DECLARE @v int, @w int = 0
SELECT @v = SUM(amt) FROM dbo.s
SET @w = @v
INSERT INTO dbo.t (a) VALUES (@w)""",
        }
    )
    got = {_short(e) for e in _edges(g, "t")}
    assert ("s", "amt", "column", "t", "a", "column", "aggregate", ("p2:@v", "p2:@w")) in got


def test_exec_by_name_and_by_position_and_output_flow_back() -> None:
    g = _ts(
        {
            "callee": """CREATE PROCEDURE dbo.callee @p int, @o int OUTPUT AS
INSERT INTO dbo.t (c) VALUES (@p)
SET @o = (SELECT MAX(a) FROM dbo.s)""",
            "by_name": """CREATE PROCEDURE dbo.by_name AS
DECLARE @x int, @r int
SELECT @x = col FROM dbo.s
EXEC dbo.callee @p = @x, @o = @r OUTPUT
INSERT INTO dbo.t (b) VALUES (@r)""",
            "by_pos": """CREATE PROCEDURE dbo.by_pos AS
DECLARE @x int, @r int
SELECT @x = col FROM dbo.s
EXEC dbo.callee @x, @r OUTPUT
INSERT INTO dbo.t (b) VALUES (@r)""",
        }
    )
    got = {_short(e) for e in g["columnEdges"]}
    assert ("callee", "@p", "parameter", "t", "c", "column", "direct", ()) in got
    assert ("callee", "@o", "parameter", "t", "b", "column", "aggregate", ()) not in got
    assert ("s", "a", "column", "callee", "@o", "parameter", "aggregate", ()) in got
    for caller in ("by_name", "by_pos"):
        # argument into the callee parameter, then through it to the written column
        assert (
            "s", "col", "column", "callee", "@p", "parameter", "direct", (f"{caller}:@x",)
        ) in got  # fmt: skip
        assert (
            "s", "col", "column", "t", "c", "column", "direct", (f"{caller}:@x", "callee:@p")
        ) in got  # fmt: skip
        # OUTPUT flows back: callee hops first, then the callee parameter, then the caller var
        assert (
            "s", "a", "column", "t", "b", "column", "aggregate", ("callee:@o", f"{caller}:@r")
        ) in got  # fmt: skip


def test_parameter_passed_down_is_a_source_for_the_caller() -> None:
    g = _ts(
        {
            "inner_p": "CREATE PROCEDURE dbo.inner_p @q int AS INSERT INTO dbo.t (c) VALUES (@q)",
            "outer_p": "CREATE PROCEDURE dbo.outer_p @z int AS EXEC dbo.inner_p @z",
        }
    )
    got = {_short(e) for e in g["columnEdges"]}
    assert ("outer_p", "@z", "parameter", "inner_p", "@q", "parameter", "direct", ()) in got
    assert ("outer_p", "@z", "parameter", "t", "c", "column", "direct", ("inner_p:@q",)) in got


def test_recursion_cap_and_cycles() -> None:
    n = 11  # p0 -> p1 -> ... -> p10, p10 writes
    modules = {
        f"p{i}": f"CREATE PROCEDURE dbo.p{i} @x int AS EXEC dbo.p{i + 1} @x" for i in range(n - 1)
    }
    modules[f"p{n - 1}"] = (
        f"CREATE PROCEDURE dbo.p{n - 1} @x int AS INSERT INTO dbo.t (c) VALUES (@x)"
    )
    g = _ts(modules)
    reach = {
        e["fromNode"].rsplit("[", 1)[-1].rstrip("]")
        for e in g["columnEdges"]
        if e["toNode"].endswith("[t]") and e.get("via")
    }
    assert f"p{n - 1 - MAX_CALL_DEPTH}" in reach  # exactly MAX_CALL_DEPTH callee levels deep
    assert f"p{n - 2 - MAX_CALL_DEPTH}" not in reach  # one level further is not followed
    assert (
        len(
            next(
                e
                for e in g["columnEdges"]
                if e["toNode"].endswith("[t]") and e["fromNode"].endswith("[p2]")
            )["via"]
        )
        == MAX_CALL_DEPTH
    )

    cyc = _ts(
        {
            "a": "CREATE PROCEDURE dbo.a @x int AS INSERT INTO dbo.t (c) VALUES (@x) EXEC dbo.b @x",
            "b": "CREATE PROCEDURE dbo.b @x int AS EXEC dbo.a @x",
        }
    )
    got = {_short(e) for e in cyc["columnEdges"]}
    assert ("a", "@x", "parameter", "t", "c", "column", "direct", ()) in got
    assert ("b", "@x", "parameter", "t", "c", "column", "direct", ("a:@x",)) in got
    assert all(len(e.get("via", [])) <= 16 for e in cyc["columnEdges"])


def test_unparseable_assignment_gives_variable_unresolved_without_changing_status() -> None:
    g = _ts(
        {
            "u": """CREATE PROCEDURE dbo.u AS
DECLARE @v int
SELECT @v = FROM FROM dbo.s
INSERT INTO dbo.t (a) VALUES (@v)""",
            "d": """CREATE PROCEDURE dbo.d AS
DECLARE @v int, @res int
EXEC sp_executesql N'SELECT 1', N'@o int OUTPUT', @o = @res OUTPUT
INSERT INTO dbo.t (a) VALUES (@res)""",
        }
    )
    d = _node(g, "d")
    codes = [i["code"] for i in d["parseIssues"]]
    assert "variable_unresolved" in codes
    assert codes == ["variable_unresolved"]
    assert d["parseStatus"] == "ok"  # the note alone never downgrades a module
    u = _node(g, "u")
    assert "parse_error" in [i["code"] for i in u["parseIssues"]]


def test_variable_unresolved_alone_keeps_status_ok() -> None:
    g = _ts(
        {
            "k": """CREATE PROCEDURE dbo.k AS
DECLARE @res int
EXEC sys.sp_unknown_proc @res OUTPUT
INSERT INTO dbo.t (a) VALUES (@res)""",
        }
    )
    k = _node(g, "k")
    assert [i["code"] for i in k.get("parseIssues", [])] == ["variable_unresolved"]
    assert k["parseStatus"] == "ok"


PG_TABLES = {"t": ["a", "b"], "s": ["x", "y"]}


def test_plpgsql_assignment_into_perform_and_call() -> None:
    g = _graph(
        "postgres",
        "public",
        {
            "p1": """CREATE FUNCTION public.p1(p_id int, p_name text, OUT p_out int) RETURNS int
LANGUAGE plpgsql AS $$
DECLARE v_y numeric := 1;
BEGIN
  v_y := p_id * 2;
  SELECT x, y INTO v_a, v_b FROM public.s;
  INSERT INTO public.t(a, b) VALUES (v_y, v_a);
  CALL public.p2(p_id);
  PERFORM public.p3(p_name);
  p_out := v_b;
END $$""",
            "p2": "CREATE PROCEDURE public.p2(x int) LANGUAGE plpgsql AS $$ BEGIN "
            "INSERT INTO public.t(a) VALUES (x); END $$",
            "p3": "CREATE FUNCTION public.p3(x text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN "
            "INSERT INTO public.t(b) VALUES (x); END $$",
        },
        PG_TABLES,
        {"p1": "FN", "p2": "P", "p3": "FN"},
    )
    assert _node(g, "p1")["parameters"] == [
        {"name": "p_id", "dataType": "int", "mode": "in"},
        {"name": "p_name", "dataType": "text", "mode": "in"},
        {"name": "p_out", "dataType": "int", "mode": "out"},
    ]
    got = {_short(e) for e in g["columnEdges"]}
    assert ("p1", "p_id", "parameter", "t", "a", "column", "transform", ("p1:v_y",)) in got
    assert ("s", "x", "column", "t", "b", "column", "direct", ("p1:v_a",)) in got
    assert ("s", "y", "column", "p1", "p_out", "parameter", "direct", ("p1:v_b",)) in got
    assert ("p1", "p_id", "parameter", "p2", "x", "parameter", "direct", ()) in got
    assert ("p1", "p_id", "parameter", "t", "a", "column", "direct", ("p2:x",)) in got
    assert ("p1", "p_name", "parameter", "t", "b", "column", "direct", ("p3:x",)) in got


def test_header_parameter_parsing() -> None:
    assert [
        (p.name, p.mode)
        for p in tsql_parameters("CREATE PROC dbo.x @a int, @b int = 1 OUT AS SELECT 1")
    ] == [("@a", "in"), ("@b", "inout")]
    got = list_parameters(
        "CREATE FUNCTION f(IN a int, INOUT b numeric(10,2) DEFAULT 1, OUT c text, int)", "postgres"
    )
    assert [(p.name, p.data_type, p.mode) for p in got] == [
        ("a", "int", "in"),
        ("b", "numeric(10,2)", "inout"),
        ("c", "text", "out"),
    ]
    ora = list_parameters(
        "CREATE PROCEDURE p (a IN NUMBER, b IN OUT VARCHAR2, c OUT NUMBER) IS BEGIN NULL; END;",
        "oracle",
    )
    assert [(p.name, p.mode) for p in ora] == [("a", "in"), ("b", "inout"), ("c", "out")]
    cleaned = strip_into("SELECT a, b BULK COLLECT INTO v1, v2 FROM t WHERE x = 1", "oracle")
    assert cleaned is not None and cleaned[1] == ["v1", "v2"] and "INTO" not in cleaned[0]
    assert strip_into("SELECT a INTO new_schema.new_tbl FROM t", "postgres") is None


def _fixture_edges(data: CatalogData, dialect: str) -> set[tuple[Any, ...]]:
    graph = build_graph(data, GraphOptions(dialect=dialect)).graph
    validate_graph(graph)
    return {_short(e) for e in graph.get("columnEdges", [])}


def test_mysql_fixture_parameter_source() -> None:
    got = _fixture_edges(mysql_catalog(), "mysql")
    assert (
        "sp_log_action",
        "p_action",
        "parameter",
        "audit_log",
        "action",
        "column",
        "direct",
        (),
    ) in got


def test_oracle_fixture_parameter_source() -> None:
    got = _fixture_edges(oracle_catalog(), "oracle")
    assert (
        "order_pkg.place_order",
        "p_total",
        "parameter",
        "orders",
        "total",
        "column",
        "direct",
        (),
    ) in got


def test_snowflake_fixture_parameter_source_and_let() -> None:
    got = _fixture_edges(snowflake_catalog(), "snowflake")
    assert (
        "sp_log_action",
        "ACTION",
        "parameter",
        "audit_log",
        "action",
        "column",
        "direct",
        (),
    ) in got
    g = _graph(
        "snowflake",
        "SALES",
        {
            "SP_LET": 'CREATE PROCEDURE "SALES"."SP_LET"(N NUMBER) RETURNS VARCHAR LANGUAGE SQL AS '
            "$$BEGIN LET v NUMBER := :n * 2; INSERT INTO sales.t (a) VALUES (:v); RETURN 'ok'; END;$$"
        },
        {"T": ["A"]},
    )
    edges = {_short(e) for e in g.get("columnEdges", [])}
    assert ("sp_let", "N", "parameter", "t", "a", "column", "transform", ("sp_let:v",)) in edges


def test_impact_follows_parameter_hops_and_prints_via() -> None:
    g = _ts(
        {
            "callee": "CREATE PROCEDURE dbo.callee @p int AS INSERT INTO dbo.t (c) VALUES (@p)",
            "caller": """CREATE PROCEDURE dbo.caller AS
DECLARE @x int
SELECT @x = col FROM dbo.s
EXEC dbo.callee @x""",
        }
    )
    res = compute_impact(g, "dbo.s", column="col", direction="down")
    payload = res.to_dict()
    hops = payload["hops"]
    assert any(h["toNode"].endswith("[t]") and h["toColumn"] == "c" for h in hops)
    assert any(h["toNode"].endswith("[callee]") and h["toColumn"] == "@p" for h in hops)
    assert all("via" in h for h in hops)
    assert any(h["via"] == ["[dbo].[caller]:@x", "[dbo].[callee]:@p"] for h in hops)
    up = compute_impact(g, "dbo.t", column="c", direction="up").to_dict()
    assert any(h["toNode"].endswith("[s]") for h in up["hops"])
