"""scan-files and scan-dbt: discovery, provenance, determinism, diff round trip, import guard."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from typer.testing import CliRunner

from conftest import FIXTURES
from noesis_lineage.catalog.source import CatalogData
from noesis_lineage.cli import app
from noesis_lineage.fswalk import parse_gitignore, walk_files
from noesis_lineage.graph import GraphOptions
from noesis_lineage.scan import build_graph
from noesis_lineage.scandbt import scan_dbt
from noesis_lineage.scanfiles import scan_files
from noesis_lineage.validate import validate_graph

NOW = datetime(2026, 12, 1, 12, 0, 0, tzinfo=UTC)
DBT = FIXTURES / "dbt"
runner = CliRunner()


def write_tree(root: Path, files: dict[str, str]) -> Path:
    for rel, text in files.items():
        path = root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(text.encode("utf-8"))
    return root


def scan(root: Path, dialect: str = "tsql", **kw: Any) -> dict[str, Any]:
    graph = scan_files(root, dialect=dialect, now=NOW, **kw).graph
    validate_graph(graph)
    return graph


def by_id(graph: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {n["id"]: n for n in graph["nodes"]}


def edge_ids(graph: dict[str, Any]) -> set[str]:
    return {e["id"] for e in graph["edges"]}


def codes(node: dict[str, Any]) -> list[str]:
    return [i["code"] for i in node.get("parseIssues", [])]


TSQL_TREE = {
    "a.sql": (
        "CREATE TABLE dbo.orders (id INT NOT NULL, customer_id INT, total DECIMAL(10,2));\n"
        "GO\n"
        "CREATE VIEW dbo.v_orders AS\n"
        "SELECT o.id, c.name FROM dbo.orders o JOIN dbo.customers c ON c.id = o.customer_id;\n"
        "GO\n"
        "CREATE PROCEDURE dbo.p_load AS\n"
        "BEGIN\n"
        "  INSERT INTO dbo.orders (id) SELECT id FROM dbo.staging;\n"
        "END\n"
        "GO\n"
    ),
    "sub/b.sql": (
        "ALTER VIEW dbo.v_orders AS SELECT id FROM dbo.orders;\n"
        "GO\n"
        "UPDATE dbo.orders SET total = 0 WHERE id = 1;\n"
    ),
}


# -- scan-files: discovery ----------------------------------------------------------------
def test_files_discovery_provenance_and_redefinition(tmp_path: Path) -> None:
    graph = scan(write_tree(tmp_path / "db", TSQL_TREE))
    nodes = by_id(graph)
    assert graph["meta"]["inputKind"] == "files"
    assert graph["meta"]["dialect"] == "tsql"

    orders = nodes["[dbo].[orders]"]
    assert orders["type"] == "table" and orders["origin"] == "ddl"
    assert orders["source"] == {"file": "a.sql", "line": 1}
    assert [c["name"] for c in orders["columns"]] == ["id", "customer_id", "total"]
    assert orders["columns"][0] == {"name": "id", "dataType": "INTEGER", "nullable": False}
    assert orders["columns"][2]["dataType"] == "NUMERIC(10, 2)"

    proc = nodes["[dbo].[p_load]"]
    assert proc["source"] == {"file": "a.sql", "line": 6}  # the CREATE line, after two GO batches
    assert proc["parseStatus"] == "ok"

    # the ALTER VIEW in sub/b.sql wins over the CREATE VIEW in a.sql
    view = nodes["[dbo].[v_orders]"]
    assert view["source"] == {"file": "sub/b.sql", "line": 1}
    assert codes(view) == ["redefined"]
    assert "a.sql:3" in view["parseIssues"][0]["message"]
    assert "reads:[dbo].[orders]->[dbo].[v_orders]" in edge_ids(graph)
    assert "reads:[dbo].[customers]->[dbo].[v_orders]" not in edge_ids(graph)  # old body is gone
    assert "[dbo].[customers]" not in nodes


def test_files_inferred_tables_get_origin_and_first_reference(tmp_path: Path) -> None:
    graph = scan(write_tree(tmp_path / "db", TSQL_TREE))
    staging = by_id(graph)["[dbo].[staging]"]
    assert staging["type"] == "table" and staging["origin"] == "inferred"
    assert staging["source"] == {"file": "a.sql", "line": 8}
    assert "columns" not in staging
    assert "reads:[dbo].[staging]->[dbo].[p_load]" in edge_ids(graph)


def test_files_dml_without_create_becomes_a_script_node(tmp_path: Path) -> None:
    graph = scan(write_tree(tmp_path / "db", TSQL_TREE))
    script = by_id(graph)["[~files].[sub/b.sql]"]
    assert script["type"] == "script" and script["schema"] == "~files"
    assert script["source"] == {"file": "sub/b.sql", "line": 1}
    assert "parseStatus" not in script and "origin" not in script
    assert "writes:[~files].[sub/b.sql]->[dbo].[orders]" in edge_ids(graph)
    assert "[~files].[a.sql]" not in by_id(graph)  # a.sql only defines objects


def test_files_script_id_is_lower_case_posix_and_issues_keep_file_lines(tmp_path: Path) -> None:
    root = write_tree(
        tmp_path / "db",
        {
            "Seeds/Load.SQL": "CREATE TABLE dbo.t (a INT);\n\nINSERT INTO dbo.t SELECT 1;\nEXEC (@sql);\n"
        },
    )
    graph = scan(root)
    script = by_id(graph)["[~files].[seeds/load.sql]"]
    assert script["source"]["file"] == "Seeds/Load.SQL"  # `source` keeps the real casing
    issue = next(i for i in script["parseIssues"] if i["code"] == "dynamic_sql")
    assert issue["line"] == 4
    assert "writes:[~files].[seeds/load.sql]->[dbo].[t]" in edge_ids(graph)


def test_files_no_absolute_paths_and_default_schema(tmp_path: Path) -> None:
    root = write_tree(tmp_path / "db", {"x.sql": "CREATE TABLE t (a INT);\nSELECT a FROM t;\n"})
    graph = scan(root, default_schema="app")
    assert "[app].[t]" in by_id(graph)
    text = json.dumps(graph)
    assert str(tmp_path) not in text and tmp_path.as_posix() not in text


def test_files_unreadable_header_is_reported_not_dropped(tmp_path: Path) -> None:
    root = write_tree(tmp_path / "db", {"bad.sql": "CREATE PROCEDURE\n"})
    script = by_id(scan(root))["[~files].[bad.sql]"]
    assert codes(script) == ["parse_error"]


def test_files_postgres(tmp_path: Path) -> None:
    root = write_tree(
        tmp_path / "pg",
        {
            "schema.sql": (
                "CREATE TABLE public.users (id serial PRIMARY KEY, email text NOT NULL, bio text);\n"
                "CREATE OR REPLACE VIEW public.v_users AS SELECT id, email FROM public.users;\n"
                "CREATE FUNCTION public.f_touch() RETURNS void LANGUAGE plpgsql AS $$\n"
                "BEGIN\n"
                "  UPDATE public.users SET bio = 'x' WHERE id = 1;\n"
                "END;\n"
                "$$;\n"
                "CREATE TEMP TABLE scratch (a int);\n"
            ),
            "load.sql": "INSERT INTO public.users (email) SELECT email FROM staging.raw;\n",
        },
    )
    graph = scan(root, "postgres")
    nodes = by_id(graph)
    assert graph["meta"]["dialect"] == "postgres"
    users = nodes["[public].[users]"]
    assert [(c["name"], c["nullable"]) for c in users["columns"]] == [
        ("id", False),
        ("email", False),
        ("bio", True),
    ]
    assert nodes["[public].[v_users]"]["source"] == {"file": "schema.sql", "line": 2}
    assert nodes["[public].[f_touch]"]["type"] == "function"
    assert nodes["[public].[f_touch]"]["parseStatus"] == "ok"
    assert "writes:[public].[f_touch]->[public].[users]" in edge_ids(graph)
    assert not any("scratch" in nid for nid in nodes)  # temp tables are not objects
    assert nodes["[staging].[raw]"]["origin"] == "inferred"
    assert "writes:[~files].[load.sql]->[public].[users]" in edge_ids(graph)


def test_files_large_file_is_truncated_with_an_issue(tmp_path: Path) -> None:
    filler = "-- padding padding padding padding padding padding padding\n" * 20_000
    root = write_tree(
        tmp_path / "db",
        {
            "big.sql": "CREATE TABLE dbo.big (a INT);\nGO\n"
            + filler
            + "CREATE TABLE dbo.lost (a INT);\n"
        },
    )
    assert (root / "big.sql").stat().st_size > 1_048_576
    nodes = by_id(scan(root))
    assert codes(nodes["[dbo].[big]"]) == ["truncated"]
    assert "[dbo].[lost]" not in nodes


def test_files_utf16_with_bom_is_decoded(tmp_path: Path) -> None:
    root = tmp_path / "db"
    root.mkdir()
    (root / "u.sql").write_bytes("CREATE TABLE dbo.wide (a INT);\n".encode("utf-16"))
    assert "[dbo].[wide]" in by_id(scan(root))


# -- scan-files: gitignore and walking -----------------------------------------------------
def test_gitignore_patterns_and_dot_folders(tmp_path: Path) -> None:
    root = write_tree(
        tmp_path / "db",
        {
            ".gitignore": (
                "# comment\n*.tmp.sql\n!keep.tmp.sql\n/top_only.sql\nbuild/\n**/gen/*.sql\n"
                "docs/**\n"
            ),
            "keep.tmp.sql": "SELECT 1;",
            "drop.tmp.sql": "SELECT 1;",
            "top_only.sql": "SELECT 1;",
            "nested/top_only.sql": "SELECT 1;",
            "build/out.sql": "SELECT 1;",
            "src/build": "a file called build",
            "src/gen/x.sql": "SELECT 1;",
            "src/real/y.sql": "SELECT 1;",
            "docs/a/b.sql": "SELECT 1;",
            ".git/hooks.sql": "SELECT 1;",
            ".hidden/z.sql": "SELECT 1;",
            "inner/.gitignore": "private.sql\n",
            "inner/private.sql": "SELECT 1;",
            "inner/public.sql": "SELECT 1;",
            "Z.SQL": "SELECT 1;",
        },
    )
    walked = walk_files(root, (".sql",))
    assert walked.files == [
        "Z.SQL",
        "inner/public.sql",
        "keep.tmp.sql",
        "nested/top_only.sql",
        "src/real/y.sql",
    ]
    assert walk_files(root, (".sql",), respect_gitignore=False).files != walked.files


def test_gitignore_rule_parsing_ignores_garbage() -> None:
    assert parse_gitignore("\n# only a comment\n   \n/\n") == []
    assert len(parse_gitignore("a[\nb\\\n")) >= 1  # an unterminated class is literal, no crash


def test_files_respects_gitignore_end_to_end(tmp_path: Path) -> None:
    root = write_tree(
        tmp_path / "db",
        {
            ".gitignore": "generated/\n",
            "keep.sql": "CREATE TABLE dbo.kept (a INT);",
            "generated/skip.sql": "CREATE TABLE dbo.skipped (a INT);",
        },
    )
    nodes = by_id(scan(root))
    assert "[dbo].[kept]" in nodes and "[dbo].[skipped]" not in nodes


# -- scan-files: catalog overlay -----------------------------------------------------------
def test_catalog_snapshot_loads_first_and_ddl_overrides_it(tmp_path: Path) -> None:
    snapshot = {
        "formatVersion": 2,
        "dialect": "tsql",
        "serverVersion": "16",
        "databaseName": "shop",
        "objects": [
            {"schema": "dbo", "name": "orders", "type": "U"},
            {"schema": "dbo", "name": "customers", "type": "U"},
            {"schema": "dbo", "name": "v_old", "type": "V"},
        ],
        "columns": [
            {
                "schema": "dbo",
                "table": "orders",
                "name": "legacy_col",
                "dataType": "int",
                "nullable": True,
            },
            {
                "schema": "dbo",
                "table": "customers",
                "name": "id",
                "dataType": "int",
                "nullable": False,
            },
        ],
        "modules": [
            {
                "schema": "dbo",
                "name": "v_old",
                "definition": "CREATE VIEW dbo.v_old AS SELECT id FROM dbo.customers",
            }
        ],
        "dependencies": [],
        "foreignKeys": [],
        "synonyms": [],
        "rowCounts": [],
    }
    snap = tmp_path / "snapshot.json"
    snap.write_text(json.dumps(snapshot), encoding="utf-8")
    root = write_tree(
        tmp_path / "db",
        {
            "orders.sql": "CREATE TABLE dbo.orders (id INT, customer_id INT);\nSELECT id FROM dbo.customers;\n"
        },
    )
    graph = scan(root, catalog=snap)
    nodes = by_id(graph)
    assert [c["name"] for c in nodes["[dbo].[orders]"]["columns"]] == ["id", "customer_id"]
    assert nodes["[dbo].[orders]"]["origin"] == "ddl"
    assert "redefined" not in codes(
        nodes["[dbo].[orders]"]
    )  # overriding a catalog is not a redefinition
    assert nodes["[dbo].[customers]"]["origin"] == "catalog"
    assert "source" not in nodes["[dbo].[customers]"]  # a catalog has no file
    assert nodes["[dbo].[v_old]"]["origin"] == "catalog"
    assert nodes["[dbo].[v_old]"]["parseStatus"] == "ok"
    assert "reads:[dbo].[customers]->[dbo].[v_old]" in edge_ids(graph)
    assert "[~files].[orders.sql]" in nodes  # the SELECT


def test_catalog_snapshot_v1_fixture_is_accepted(tmp_path: Path) -> None:
    root = write_tree(tmp_path / "db", {"a.sql": "SELECT BusinessEntityID FROM Person.Person;"})
    graph = scan(root, catalog=FIXTURES / "catalog" / "adventureworks.json")
    person = by_id(graph)["[person].[person]"]
    assert person["origin"] == "catalog" and person["columns"]
    assert "reads:[person].[person]->[~files].[a.sql]" in edge_ids(graph)


def test_catalog_snapshot_errors_exit_1(tmp_path: Path) -> None:
    root = write_tree(tmp_path / "db", {"a.sql": "SELECT 1;"})
    bad = tmp_path / "bad.json"
    bad.write_text("{not json", encoding="utf-8")
    out = tmp_path / "o.json"
    for catalog in (bad, tmp_path / "missing.json"):
        result = runner.invoke(
            app, ["scan-files", str(root), "--catalog", str(catalog), "-o", str(out)]
        )
        assert result.exit_code == 1 and not out.exists()
    bad.write_text(json.dumps({"formatVersion": 9}), encoding="utf-8")
    result = runner.invoke(app, ["scan-files", str(root), "--catalog", str(bad), "-o", str(out)])
    assert result.exit_code == 1


def test_legacy_fixture_scripts_scan_like_the_snapshot_source(tmp_path: Path) -> None:
    root = tmp_path / "legacy"
    root.mkdir()
    shutil.copy(FIXTURES / "legacy.sql", root / "legacy.sql")
    shutil.copy(FIXTURES / "legacy_linked.sql", root / "legacy_linked.sql")
    graph = scan(root, catalog=FIXTURES / "catalog" / "adventureworks.json")
    summary = graph["meta"]["parseSummary"]
    assert summary["failed"] == 1  # the WITH ENCRYPTION stub
    assert summary["ok"] >= 20
    assert graph["meta"]["objectCounts"]["procedures"] >= 15


# -- scan-files: determinism, CLI, diff ------------------------------------------------------
def test_files_output_is_deterministic_and_order_independent(tmp_path: Path) -> None:
    first = write_tree(tmp_path / "one", TSQL_TREE)
    second = write_tree(tmp_path / "two", dict(reversed(list(TSQL_TREE.items()))))
    a = json.dumps(scan_files(first, dialect="tsql", now=NOW).graph)
    assert a == json.dumps(scan_files(first, dialect="tsql", now=NOW).graph)
    assert a == json.dumps(scan_files(second, dialect="tsql", now=NOW).graph)


def test_files_cli_writes_validated_json_with_lf(tmp_path: Path) -> None:
    root = write_tree(tmp_path / "db", TSQL_TREE)
    out = tmp_path / "lineage.json"
    result = runner.invoke(app, ["scan-files", str(root), "--dialect", "tsql", "-o", str(out)])
    assert result.exit_code == 0, result.output
    assert "Nothing was uploaded." in result.stderr
    raw = out.read_bytes()
    assert b"\r\n" not in raw and raw.endswith(b"\n")
    validate_graph(json.loads(raw))
    result = runner.invoke(app, ["scan-files", str(tmp_path / "nope"), "-o", str(out)])
    assert result.exit_code == 1
    result = runner.invoke(app, ["scan-files", str(root), "--dialect", "mysql", "-o", str(out)])
    assert result.exit_code == 2  # M5 adds the other dialects


def test_include_sql_stores_module_text(tmp_path: Path) -> None:
    root = write_tree(tmp_path / "db", TSQL_TREE)
    nodes = by_id(scan(root, include_sql=True))
    assert nodes["[dbo].[p_load]"]["sql"].startswith("CREATE PROCEDURE dbo.p_load")


def test_build_graph_is_pure_and_matches_scan_defaults() -> None:
    result = build_graph(
        CatalogData(server_version="", database_name="d"), dialect="postgres", now=NOW
    )
    assert result.graph["nodes"] == []
    assert "inputKind" not in result.graph["meta"]  # database scans keep their output shape
    assert build_graph(
        CatalogData(server_version="", database_name="d"),
        dialect="tsql",
        options=GraphOptions(dialect="postgres"),  # the explicit dialect wins
        now=NOW,
    ).graph["meta"]["parseSummary"] == {"ok": 0, "partial": 0, "failed": 0}


def _fail_on_removed_dependents(
    base: Path, head: Path, tmp_path: Path
) -> tuple[int, dict[str, Any]]:
    paths = []
    for name, root in (("base", base), ("head", head)):
        out = tmp_path / f"{name}.json"
        assert (
            runner.invoke(
                app, ["scan-files", str(root), "--dialect", "tsql", "-o", str(out)]
            ).exit_code
            == 0
        )
        paths.append(out)
    result = runner.invoke(
        app, ["diff", str(paths[0]), str(paths[1]), "--json", "--fail-on", "removed-dependents"]
    )
    return result.exit_code, json.loads(result.stdout)


def test_diff_between_two_scan_files_runs(tmp_path: Path) -> None:
    base = write_tree(tmp_path / "base" / "db", TSQL_TREE)
    same = write_tree(tmp_path / "same" / "db", TSQL_TREE)
    code, diff = _fail_on_removed_dependents(base, same, tmp_path)
    assert code == 0 and diff["summary"]["nodesAdded"] == 0

    # a PR drops a column the view still reads
    changed = dict(TSQL_TREE)
    changed["a.sql"] = TSQL_TREE["a.sql"].replace(
        "customer_id INT, total DECIMAL(10,2)", "customer_id INT"
    )
    changed["sub/b.sql"] = TSQL_TREE["sub/b.sql"].replace("SELECT id FROM", "SELECT id, total FROM")
    base_cols = write_tree(tmp_path / "b2" / "db", {**TSQL_TREE, "sub/b.sql": changed["sub/b.sql"]})
    head_cols = write_tree(tmp_path / "h2" / "db", changed)
    code, diff = _fail_on_removed_dependents(base_cols, head_cols, tmp_path)
    assert code == 1
    assert [f["code"] for f in diff["findings"]] == ["removed_with_dependents"]
    assert diff["findings"][0]["id"] == "[dbo].[orders]"

    # a PR deletes a CREATE TABLE that a procedure still reads: the table is now inferred
    only_proc = {k: v for k, v in TSQL_TREE.items() if k != "a.sql"}
    only_proc["a.sql"] = "\n".join(TSQL_TREE["a.sql"].split("\nGO\n")[2:])
    base_t = write_tree(tmp_path / "b4" / "db", TSQL_TREE)
    head_t = write_tree(tmp_path / "h4" / "db", only_proc)
    code, diff = _fail_on_removed_dependents(base_t, head_t, tmp_path)
    assert code == 1
    assert "[dbo].[orders]" in {f["id"] for f in diff["findings"]}
    assert "[dbo].[orders]" not in diff["nodes"]["removed"]

    # a PR deletes a procedure that another one calls
    callers = {**TSQL_TREE, "c.sql": "CREATE PROCEDURE dbo.p_all AS EXEC dbo.p_load;\n"}
    base_calls = write_tree(tmp_path / "b3" / "db", callers)
    head_calls = write_tree(
        tmp_path / "h3" / "db", {k: v for k, v in callers.items() if k != "a.sql"}
    )
    code, diff = _fail_on_removed_dependents(base_calls, head_calls, tmp_path)
    assert code == 1
    assert "[dbo].[p_load]" in {f["id"] for f in diff["findings"]}  # p_all still calls it


def test_ci_example_commands_work(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Replay the `uvx noesis-lineage ...` lines of examples/lineage-diff.yml."""
    example = Path(__file__).parent.parent / "examples" / "lineage-diff.yml"
    text = example.read_text(encoding="utf-8").replace("\\\n", " ")
    commands = [
        re.sub(r"^\s*run:\s*\|?\s*", "", line).strip()
        for line in text.splitlines()
        if "noesis-lineage" in line and "uvx" in line
    ]
    assert len(commands) == 3
    write_tree(tmp_path / "base" / "db", TSQL_TREE)
    write_tree(
        tmp_path / "work" / "db",
        {**TSQL_TREE, "sub/b.sql": TSQL_TREE["sub/b.sql"] + "\nSELECT 1;\n"},
    )
    monkeypatch.chdir(tmp_path / "work")
    exit_codes = []
    for command in commands:
        match = re.search(r"noesis-lineage ((?:scan-files|diff) .*)", command)
        assert match is not None, command
        argv = match.group(1).split(" > ")[0].split()
        result = runner.invoke(app, argv)
        exit_codes.append(result.exit_code)
        if ">" in command:
            (tmp_path / "work" / "diff.json").write_text(result.stdout, encoding="utf-8")
    assert exit_codes == [0, 0, 0]
    assert (
        json.loads((tmp_path / "work" / "diff.json").read_text(encoding="utf-8"))["diffVersion"]
        == 1
    )


# -- scan-dbt -------------------------------------------------------------------------------
def test_dbt_manifest_models_sources_seeds_and_edges() -> None:
    graph = scan_dbt(DBT / "jaffle", manifest=DBT / "manifest.json", now=NOW).graph
    validate_graph(graph)
    nodes = by_id(graph)
    assert graph["meta"]["inputKind"] == "dbt" and graph["meta"]["dialect"] == "postgres"

    kinds = {nid: (n["type"], n["origin"]) for nid, n in nodes.items()}
    assert kinds["[analytics].[raw_customers]"] == ("table", "dbt")  # seed
    assert kinds["[stripe].[payment]"] == ("table", "dbt")  # source
    assert kinds["[analytics].[stg_orders]"] == ("view", "dbt")
    assert kinds["[analytics].[customers]"] == ("table", "dbt")  # materialized table
    assert kinds["[analytics].[orders]"] == ("table", "dbt")  # incremental
    assert not any("test" in nid or "audit" in nid for nid in nodes)

    assert nodes["[analytics].[customers]"]["source"] == {
        "file": "models/marts/customers.sql",
        "line": 1,
    }
    assert nodes["[stripe].[payment]"]["source"]["file"] == "models/staging/sources.yml"
    assert [c["name"] for c in nodes["[analytics].[raw_orders]"]["columns"]] == [
        "id",
        "user_id",
        "order_date",
        "status",
    ]
    assert nodes["[analytics].[stg_orders]"]["parseStatus"] == "ok"
    assert "parseStatus" not in nodes["[analytics].[customers]"]

    edges = {e["id"]: e["source"] for e in graph["edges"]}
    assert edges["reads:[analytics].[stg_customers]->[analytics].[customers]"] in {
        "parsed",
        "dependency",
    }
    assert edges["reads:[stripe].[payment]->[analytics].[orders]"] in {"parsed", "dependency"}
    # no compiled SQL: the depends_on edge is the only evidence
    assert edges["reads:[analytics].[customers]->[analytics].[legacy_report]"] == "dependency"

    legacy = nodes["[analytics].[legacy_report]"]
    assert legacy["parseStatus"] == "partial" and codes(legacy) == ["definition_unavailable"]

    pairs = {
        (c["fromNode"], c["fromColumn"], c["toNode"], c["toColumn"]) for c in graph["columnEdges"]
    }
    assert (
        "[analytics].[raw_orders]",
        "user_id",
        "[analytics].[stg_orders]",
        "customer_id",
    ) in pairs
    assert ("[stripe].[payment]", "amount", "[analytics].[orders]", "amount") in pairs
    assert graph["rules"]  # compiled SQL goes through the same rule extraction as scan
    assert graph["meta"]["parseSummary"] == {"ok": 2, "partial": 1, "failed": 0}


def test_dbt_manifest_is_picked_up_from_target_and_dialect_follows_adapter(tmp_path: Path) -> None:
    project = tmp_path / "proj"
    shutil.copytree(DBT / "jaffle", project)
    (project / "target").mkdir()
    manifest = json.loads((DBT / "manifest.json").read_text(encoding="utf-8"))
    manifest["metadata"]["adapter_type"] = "sqlserver"
    for node in manifest["nodes"].values():
        if node.get("compiled_code"):
            node["compiled_code"] = node["compiled_code"].replace('"', "")
    (project / "target" / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    graph = scan_dbt(project, now=NOW).graph
    assert graph["meta"]["dialect"] == "tsql"
    assert by_id(graph)["[analytics].[stg_orders]"]["parseStatus"] == "ok"
    old = json.loads((DBT / "manifest.json").read_text(encoding="utf-8"))
    old["nodes"]["model.jaffle.customers"]["compiled_sql"] = old["nodes"][
        "model.jaffle.customers"
    ].pop("compiled_code")
    (project / "target" / "manifest.json").write_text(json.dumps(old), encoding="utf-8")
    assert "reads:[analytics].[stg_customers]->[analytics].[customers]" in edge_ids(
        scan_dbt(project, now=NOW).graph
    )  # `compiled_sql` of older manifests


def test_dbt_unmapped_adapter_warns(tmp_path: Path) -> None:
    manifest = json.loads((DBT / "manifest.json").read_text(encoding="utf-8"))
    manifest["metadata"]["adapter_type"] = "snowflake"
    path = tmp_path / "m.json"
    path.write_text(json.dumps(manifest), encoding="utf-8")
    result = scan_dbt(DBT / "jaffle", manifest=path, now=NOW)
    assert any("snowflake" in w for w in result.warnings)
    assert result.graph["meta"]["dialect"] == "postgres"


def test_dbt_without_manifest_is_partial_with_jinja_unrendered() -> None:
    result = scan_dbt(DBT / "jaffle", now=NOW)
    graph = result.graph
    validate_graph(graph)
    nodes = by_id(graph)
    assert graph["meta"]["inputKind"] == "dbt"
    assert any("no manifest.json" in w for w in result.warnings)
    models = [n for n in nodes.values() if n["type"] == "view"]
    assert {n["name"] for n in models} == {
        "stg_customers",
        "stg_orders",
        "customers",
        "orders",
        "legacy_report",
    }
    for model in models:
        assert model["parseStatus"] == "partial" and codes(model) == ["jinja_unrendered"]
        assert model["origin"] == "dbt" and model["source"]["file"].startswith("models/")
    assert graph["meta"]["parseSummary"] == {"ok": 0, "partial": 5, "failed": 0}
    edges = {e["id"]: e["source"] for e in graph["edges"]}
    assert set(edges.values()) == {"dependency"}
    assert "reads:[dbt].[stg_orders]->[dbt].[orders]" in edges  # ref('stg_orders')
    assert "reads:[dbt].[raw_customers]->[dbt].[stg_customers]" in edges  # a seed
    assert "reads:[stripe].[payment]->[dbt].[orders]" in edges  # source('stripe', 'payment')
    assert "reads:[dbt].[calendar]->[dbt].[legacy_report]" in edges  # ref('shared_pkg', 'calendar')
    assert nodes["[dbt].[calendar]"]["origin"] == "inferred"
    assert nodes["[dbt].[calendar]"]["source"] == {
        "file": "models/marts/legacy_report.sql",
        "line": 3,
    }
    assert nodes["[stripe].[payment]"]["source"]["line"] == 9  # after the `{# ... #}` comment
    assert not graph["columnEdges"] if "columnEdges" in graph else True
    assert graph["rules"] == []


def test_dbt_commented_jinja_refs_are_ignored(tmp_path: Path) -> None:
    root = write_tree(
        tmp_path / "p",
        {"models/m.sql": "{# {{ ref('ghost') }} #}\nselect 1 from {{ ref('real') }}\n"},
    )
    ids = set(by_id(scan_dbt(root, now=NOW).graph))
    assert "[dbt].[real]" in ids and "[dbt].[ghost]" not in ids


def test_dbt_errors_exit_1(tmp_path: Path) -> None:
    empty = tmp_path / "empty"
    empty.mkdir()
    out = tmp_path / "o.json"
    for argv in (
        ["scan-dbt", str(empty)],
        ["scan-dbt", str(tmp_path / "missing")],
        ["scan-dbt", str(DBT / "jaffle"), "--manifest", str(tmp_path / "nope.json")],
    ):
        result = runner.invoke(app, [*argv, "-o", str(out)])
        assert result.exit_code == 1 and not out.exists()
    junk = tmp_path / "junk.json"
    junk.write_text("[1, 2]", encoding="utf-8")
    result = runner.invoke(
        app, ["scan-dbt", str(DBT / "jaffle"), "--manifest", str(junk), "-o", str(out)]
    )
    assert result.exit_code == 1


def test_dbt_output_is_deterministic_and_validates_through_the_cli(tmp_path: Path) -> None:
    outs = []
    for i in range(2):
        out = tmp_path / f"o{i}.json"
        result = runner.invoke(
            app,
            [
                "scan-dbt",
                str(DBT / "jaffle"),
                "--manifest",
                str(DBT / "manifest.json"),
                "-o",
                str(out),
            ],
        )
        assert result.exit_code == 0, result.output
        graph = json.loads(out.read_text(encoding="utf-8"))
        graph["meta"].pop("scannedAt")
        outs.append(graph)
    validate_graph({**outs[0], "meta": {**outs[0]["meta"], "scannedAt": NOW.isoformat()}})
    assert outs[0] == outs[1]
    text = json.dumps(outs[0])
    assert str(DBT) not in text and "\\\\" not in text


# -- import guard ---------------------------------------------------------------------------
GUARD = (
    "bad=[m for m in sys.modules if m.split('.')[0] in "
    "('httpx','pyodbc','pg8000','requests','urllib3','aiohttp') "
    "or m.startswith(('noesis_lineage.share','noesis_lineage.catalog.mssql',"
    "'noesis_lineage.catalog.postgres','urllib.request','http.client'))];"
    "print(bad)"
)


def test_running_the_scan_commands_loads_no_driver_or_network_module(tmp_path: Path) -> None:
    root = write_tree(
        tmp_path / "db", {"a.sql": "CREATE TABLE dbo.t (a INT);\nSELECT a FROM dbo.t;\n"}
    )
    code = (
        "import sys; sys.setrecursionlimit(5000)\n"
        "from noesis_lineage.cli import app\n"
        "for argv in (['scan-files', sys.argv[1], '-o', sys.argv[2]],"
        " ['scan-dbt', sys.argv[3], '-o', sys.argv[2]]):\n"
        "    try:\n        app(argv)\n    except SystemExit as exc:\n        assert exc.code in (0, None)\n"
        + GUARD.replace(
            "m.startswith(('noesis_lineage.share','noesis_lineage.catalog.mssql',",
            "m.startswith(('noesis_lineage.share',",
        ).replace("'noesis_lineage.catalog.postgres','urllib", "'urllib")
    )
    out = subprocess.run(
        [
            sys.executable,
            "-I",
            "-c",
            code,
            str(root),
            str(tmp_path / "o.json"),
            str(DBT / "jaffle"),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    assert out.stdout.strip().splitlines()[-1] == "[]"


@pytest.mark.parametrize(
    "entry", ["noesis_lineage.scanfiles", "noesis_lineage.scandbt", "noesis_lineage.scan"]
)
def test_offline_scan_modules_import_no_driver_or_network_module(entry: str) -> None:
    code = f"import sys, {entry};" + GUARD.replace(
        "'noesis_lineage.catalog.postgres',",
        "'noesis_lineage.catalog.postgres','noesis_lineage.cli',",
    )
    out = subprocess.run(
        [sys.executable, "-I", "-c", code], capture_output=True, text=True, check=True
    )
    assert out.stdout.strip() == "[]"
