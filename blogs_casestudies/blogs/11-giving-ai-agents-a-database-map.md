---
title: "Give your AI coding agent a map of your database before it writes a migration"
slug: mcp-server-database-lineage-ai-agents
type: blog
product: Lineage MCP + Claude skill
keyword: mcp server database claude code migration
meta_description: AI agents write migrations without knowing what depends on what. How an MCP server over a local lineage file gives them impact analysis, and the safety choices that keep it from leaking credentials.
related_content: reels/15, 16, 18
status: draft
verify_before_publish: >
  Package state. As of the last internal notes, the MCP server installed from git, not PyPI, and
  the Embed MCP was private. Check tools/lineage-mcp/README.md and noesis_marketing/md/IDEAS.md
  before stating any install command. Remove the install section if unpublished.
---

# Give your AI coding agent a map of your database before it writes a migration

Ask an agent to "rename this column" and it will happily edit the migration and the code it can see. It cannot see the stored procedure in another schema that reads the column. The fix is context, not a smarter model.

## What the agent is missing

A repository contains application code. The database contains logic too: views, procedures and functions. If the agent has no map of those, every schema change is a guess.

## The idea

Scan the database once into a local `lineage.json`. Expose that file to the agent through an **MCP server** so it can ask questions instead of guessing.

The Lineage MCP server provides six tools:

| Tool | Use |
|---|---|
| `lineage_summary` | Counts by type, parse summary, modules that failed to parse |
| `lineage_find` | Find objects by name |
| `lineage_node` | One object: columns, edges, rules |
| `lineage_impact` | Downstream blast radius or upstream provenance, per object or column |
| `lineage_render` | Write the offline HTML viewer |
| `lineage_scan` | Read-only scan (off unless explicitly enabled) |

A good prompt becomes: "Before changing `orders.OrderDate`, call `lineage_impact` and list the procedures I need to update."

## Skill vs MCP: which one

A **Claude skill** is instructions and scripts the agent loads when relevant; an **MCP server** is a running tool the agent calls. Skills are lighter and good for procedure and conventions; MCP is right when the agent needs live, structured answers. Noesis ships both for Lineage and Embed.

## Safety decisions that matter

An agent that can read your database is an agent that can be prompt-injected. The design choices:

- **Runs locally over stdio and uploads nothing.** There is no `share` tool.
- **Passwords come from the server's environment**, never from tool arguments, so a manipulated agent cannot send them elsewhere.
- **Scanning is off by default** and limited to the single database configured in the environment.
- **Paths are confined** to a root folder; absolute paths, `..`, dot-folders and UNC paths are refused.
- **Render and scan refuse to overwrite** files that are not lineage files.
- **Text from the graph is clipped and labelled untrusted**, because object names and rules can contain injected instructions.

## What it cannot do

It only knows what the scan parsed. Dynamic SQL built at run time and encrypted modules are marked `partial` or `failed`. Tell the agent to treat those as "unknown", not "safe".

## Try it

See `tools/lineage-mcp/README.md` in the repository for the install command for your client. Verify the current instructions there rather than copying from any blog post, ours included.
