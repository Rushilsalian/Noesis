# Agentic readiness: www.usenoesis.dev (checked 2026-12-09)

## Lighthouse Agentic Browsing
Unavailable: PSI HTTP 429 (daily quota, no API key) for mobile and desktop. X/N not reported. Raw: raw/agentic-lighthouse.json. Retry with a Google API key.
Paths that would add counted audits: publish /llms.txt (currently 404, so dropped from fraction); WebMCP tools only if forms/transactions exist.

## Agent-UX heuristic (separate from Lighthouse): 100/100, complete
1253 a11y nodes, 68 interactive, 0 unnamed interactive, 0 div-onclick widgets, 19 landmarks, no forms.

## Findings
- P0 pass: server-rendered (1113 words without JS); robots.txt reachable (200); unknown URLs return a real 404.
- P1 opportunity: no Content-Signal in robots.txt (draft preference, Cloudflare policy/IETF draft, checked 2026-09-23). Draft: fixes/agentic-robots.txt.
- P1 opportunity: /llms.txt and /llms-full.txt are 404 (community proposal; Google Search ignores it; Lighthouse counts it). Draft: fixes/agentic-llms.txt (geo agent owns 03-llms.txt; reconcile).
- P1 note: robots.txt Sitemap line points to apex usenoesis.dev while canonical host is www; confirm they resolve consistently.
- P1 opportunity: no Markdown delivery (no Accept negotiation, no alternate link, /index.md 404).
- P2 opportunity: no WebMCP (draft, WebKit opposes; no forms to expose). No ai-catalog.json, api-catalog, agent-card, oauth, ucp well-known files (all 404; drafts/proposals, not defects; irrelevant to a marketing site).

## Access policy (robots.txt: `User-Agent: * Allow: /`, no named groups)
- Training crawlers: allowed (fall through to *). Add Content-Signal ai-train=no and named groups if undesired.
- Search crawlers/AI search: allowed.
- User-triggered agents: allowed; ChatGPT-User may not apply robots, Claude-User honours, Perplexity-User and Google-Agent generally ignore it (vendor docs).

Standards facts checked 2026-09-23 (vendor-matrix). Browser sandbox: no warning observed. No ranking/citation effects promised.
