# Claude skills for Noesis products

Each folder is a self-contained [Claude skill](https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview): a `SKILL.md` plus helper `scripts/` and `references/`.

| Skill | Product | MCP alternative |
|---|---|---|
| [`noesis-lineage`](noesis-lineage/SKILL.md) | Lineage by Noesis | [`tools/lineage-mcp`](../lineage-mcp) |

## Install

Claude Code, for one project or for every project:

```bash
cp -r tools/claude-skills/noesis-lineage .claude/skills/       # this project
cp -r tools/claude-skills/noesis-lineage ~/.claude/skills/     # all projects
```

On claude.ai, zip the skill folder and upload it under *Settings → Capabilities → Skills*.

## Test

```bash
python -m pytest tools/claude-skills/tests
```

Spec: [`docs/specs/mcp-and-skills.md`](../../docs/specs/mcp-and-skills.md).
