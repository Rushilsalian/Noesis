# Claude skills for Noesis products

Each folder is a self-contained [Claude skill](https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview): a `SKILL.md` plus helper `scripts/` and `references/`.

`noesis-embed/references/snippets.md` is generated from the `embed_snippet` tool, so the skill and the MCP server give the same code. Regenerate it when the templates change.

| Skill | Product | MCP alternative |
|---|---|---|
| [`noesis-lineage`](noesis-lineage/SKILL.md) | Lineage by Noesis | [`tools/lineage-mcp`](../lineage-mcp) |
| [`noesis-embed`](noesis-embed/SKILL.md) | Embed by Noesis | [`packages/embed-mcp`](../../packages/embed-mcp) |

## Install

Claude Code, for one project or for every project:

```bash
cp -r tools/claude-skills/noesis-lineage tools/claude-skills/noesis-embed .claude/skills/     # this project
cp -r tools/claude-skills/noesis-lineage tools/claude-skills/noesis-embed ~/.claude/skills/   # all projects
```

On claude.ai, zip the skill folder and upload it under *Settings → Capabilities → Skills*.

## Test

```bash
python -m pytest tools/claude-skills/tests          # noesis-lineage script
node --test tools/claude-skills/tests/*.test.mjs   # noesis-embed script
```

Spec: [`docs/specs/mcp-and-skills.md`](../../docs/specs/mcp-and-skills.md).
