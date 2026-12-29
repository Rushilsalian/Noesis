# 17 · Claude ne mere SaaS mein dashboard laga diya (Embed MCP)

**Product:** Embed MCP server (`@noesis/embed-mcp`) · **Type:** Explainer / demo · **Target:** 40s · **CTA:** Follow
**Status gate:** ⚠️ `private: true`, not on npm, runs from the repo only. Shoot as "coming soon". Before posting, verify token minting against a **test workspace** (open item in `manual_attention.md`).

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **80 STRONG** ✅ | #2 Negative Command | Stop hand-writing embed code. 1 prompt kaafi hai. | 1 PROMPT → EMBEDDED |
| 41 WEAK | #18 Cold Open Demo | Claude, mere Next.js app mein customer dashboard laga do. Dekho. | "ADD DASHBOARDS TO MY APP" |
| 41 WEAK | #16 Verbatim Question | invalid_token error aaya? Claude se poocho, wo Embed jaanta hai. | invalid_token? ASK CLAUDE |

## Script

```script
Stop hand-writing embed code. 1 prompt kaafi hai.
Ye hai Embed ka MCP server.
Claude ko bolo: Next.js App Router mein dashboard chahiye.
Wo server pe token route aur client component likhta hai. Express, React, web component bhi.
Tenant signed-in user se aata hai, browser se nahi. Rule tool mein hi hai.
Ek tenant ka view test karna hai? Short-lived test token, max 15 minute.
origin_not_allowed jaisa error? Claude matlab aur fix batata hai.
Go-live se pehle multi-tenant checklist.
API key environment mein. Results mein kabhi nahi.
Testing chal rahi hai. Jaldi aa raha hai.
Follow karo. 1 prompt, aur dashboard live.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SCR]` prompt in Claude Code | **1 PROMPT → EMBEDDED** |
| 2 | `[OTS]` | EMBED MCP |
| 3 | `[SCR]` prompt text | NEXT.JS APP ROUTER |
| 4 | `[SCR]` generated token route + `<NoesisDashboard>` | SERVER ROUTE + COMPONENT |
| 5 | `[ZM]` on `tenantExpr: user.…` | TENANT FROM SIGNED-IN USER |
| 6 | `[SCR]` `embed_mint_token` result (token blurred) | TEST TOKEN ≤ 15 MIN |
| 7 | `[SCR]` `embed_explain_error` for `origin_not_allowed` | ERRORS EXPLAINED |
| 8 | `[SCR]` `embed_checklist` | GO-LIVE CHECKLIST |
| 9 | `[HND]` | KEY STAYS IN ENV |
| 10 | `[OTS]` | TESTING NOW |
| 11 | `[SIL]` | COMING SOON |

**Fact check:** tools `embed_snippet` (nextjs-app-router, express, react, web-component; `tenantExpr` must be a path on the signed-in `user`), `embed_mint_token` (default 300 s, max 900 s), `embed_explain_error`, `embed_checklist`; key read from env and never in results. From `packages/embed-mcp/README.md`. Error names from `tools/claude-skills/noesis-embed/SKILL.md`. Use a test workspace and blur every token and key on screen.

**Caption seed:** Embed as an MCP server: Claude writes the token route and the dashboard component, mints a test token for one tenant, and explains embed errors. Coming soon.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  105 words  ·  ~38.2s at 165 wpm  ·  target 40.0s
========================================================================
  0:00.0   2.9s  HOOK    Stop hand-writing embed code. 1 prompt kaafi hai.
  0:02.9   2.2s          Ye hai Embed ka MCP server.
  0:05.1   3.6s          Claude ko bolo: Next.js App Router mein dashboard chahiye.
  0:08.7   5.5s          Wo server pe token route aur client component likhta hai. Express, React, web component bhi.
                         ^ 5.5s on one beat
  0:14.2   5.1s  MID     Tenant signed-in user se aata hai, browser se nahi. Rule tool mein hi hai.
                         ^ 5.1s on one beat
  0:19.3   4.7s          Ek tenant ka view test karna hai? Short-lived test token, max 15 minute.
                         ^ 4.7s on one beat
  0:24.0   4.0s          origin_not_allowed jaisa error? Claude matlab aur fix batata hai.
  0:28.0   1.8s          Go-live se pehle multi-tenant checklist.
  0:29.8   2.9s          API key environment mein. Results mein kabhi nahi.
  0:32.7   2.9s          Testing chal rahi hai. Jaldi aa raha hai.
  0:35.6   2.5s  CTA     Follow karo. 1 prompt, aur dashboard live.
------------------------------------------------------------------------
  - Beat(s) 4, 5, 6 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "1, prompt" from the hook. Second watches are free reach.
  - Length is on target (38.2s against 40.0s).
```
