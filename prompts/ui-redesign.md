# Noesis UI redesign add-on

Copy into your repo root (merge folders):

```
.mcp.json                          6 free MCP servers (below)
.claude/agents/ui-designer.md      design system + redesign
.claude/agents/visual-qa.md        screenshots + audits via MCP
prompts/phase-4.5-ui-redesign.md   the phase prompt
```

If you already have a `.mcp.json`, merge these entries into it.

| Server | Source | Purpose |
|---|---|---|
| shadcn | official, shadcn-ui/ui | base components |
| magicui | official, magicuidesign/mcp | animated marketing components |
| playwright | microsoft/playwright-mcp | screenshots, flows |
| chrome-devtools | ChromeDevTools/chrome-devtools-mcp | performance, accessibility, console |
| context7 | upstash/context7 | current library docs |
| iconify | iconify-mcp-server (community, GPL-3.0; dev tool only) | icon search |

Skill installed during the phase (after your approval): UI UX Pro Max (MIT).

## Run
```bash
claude            # approve the project MCP servers when prompted
> /mcp            # all six should show Connected
> /phase 4.5-ui-redesign
```

Claude pauses after proposing three design directions so you can pick one.
