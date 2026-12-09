"""stdio MCP server exposing offline Lineage tools. Logs go to stderr only."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from mcp.server.fastmcp import FastMCP
from pydantic import Field

from noesis_lineage_mcp import tools
from noesis_lineage_mcp.tools import Sandbox, ToolError

mcp = FastMCP(
    "noesis-lineage",
    instructions=(
        "Lineage by Noesis: SQL Server / PostgreSQL table, view and procedure lineage. "
        "Work from a lineage.json file (default 'lineage.json' in the allowed root). "
        "Start with lineage_summary, use lineage_find to get node ids, then lineage_node or "
        "lineage_impact. Nothing is ever uploaded."
    ),
)

PathArg = Annotated[str, Field(description="lineage.json path, relative to the allowed root")]
NodeArg = Annotated[str, Field(description="Node id, 'schema.name' or a unique 'name'")]


def _run(fn: Any, *args: Any, **kwargs: Any) -> dict[str, Any]:
    try:
        result: dict[str, Any] = fn(Sandbox.from_env(), *args, **kwargs)
    except ToolError as exc:
        raise ValueError(str(exc)) from None
    return result


@mcp.tool()
def lineage_summary(path: PathArg = "lineage.json") -> dict[str, Any]:
    """Counts by node type and edge kind, parse summary, and modules that failed to parse."""
    return _run(tools.summary, path)


@mcp.tool()
def lineage_find(
    query: Annotated[str, Field(description="Case-insensitive part of a schema or object name")],
    path: PathArg = "lineage.json",
    type: Literal["table", "view", "procedure", "function", "external"] | None = None,
    limit: Annotated[int, Field(ge=1, le=100)] = 25,
) -> dict[str, Any]:
    """Find tables, views, procedures and functions by name."""
    return _run(tools.find, path, query, type, limit)


@mcp.tool()
def lineage_node(node: NodeArg, path: PathArg = "lineage.json") -> dict[str, Any]:
    """One object's columns, parse status, incoming and outgoing edges, and extracted rules."""
    return _run(tools.node, path, node)


@mcp.tool()
def lineage_impact(
    node: NodeArg,
    path: PathArg = "lineage.json",
    column: Annotated[str | None, Field(description="Trace one column")] = None,
    direction: Literal["down", "up", "both"] = "down",
    max_depth: Annotated[int, Field(ge=1, le=100)] = 20,
) -> dict[str, Any]:
    """Transitive blast radius (down) or provenance (up) of an object or column."""
    return _run(tools.impact, path, node, column, direction, max_depth)


@mcp.tool()
def lineage_render(
    path: PathArg = "lineage.json",
    output: Annotated[str, Field(description="HTML file to write")] = "lineage.html",
) -> dict[str, Any]:
    """Write a self-contained, offline lineage.html viewer."""
    return _run(tools.render, path, output)


@mcp.tool()
def lineage_scan(
    dialect: Literal["tsql", "postgres"],
    server: Annotated[str, Field(description="Host or host,port")],
    database: str,
    output: str = "lineage.json",
    user: Annotated[str | None, Field(description="Login; defaults to env")] = None,
    port: int = 5432,
    auth: Literal["sql", "windows", "entra"] = "sql",
    schemas: list[str] | None = None,
    include_sql: bool = False,
    trust_server_certificate: bool = False,
) -> dict[str, Any]:
    """Read-only catalog scan that writes lineage.json. Passwords come from the server env only.
    Disabled unless NOESIS_LINEAGE_MCP_ALLOW_SCAN=1."""
    return _run(
        tools.scan,
        dialect=dialect,
        server=server,
        database=database,
        output=output,
        user=user,
        port=port,
        auth=auth,
        schemas=schemas,
        include_sql=include_sql,
        trust_server_certificate=trust_server_certificate,
    )


def main() -> None:
    mcp.run()  # stdio


if __name__ == "__main__":
    main()
