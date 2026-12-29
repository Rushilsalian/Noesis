# EP 06 · Developer ka din (use case 2)

**Series:** Ek WHERE Clause Door · **Arc:** Use case: integration · **Product:** Embed · **Target:** 45s · **CTA:** Follow for EP 07

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **51 OK** ✅ | #23 The Statistic | 1 component. 1 token route. Dashboard live. | 1 COMPONENT · 1 ROUTE |
| 52 OK | #3 Nobody Tells You | Nobody tells you: embedding is mostly one server route. | IT'S ONE SERVER ROUTE |
| 30 WEAK | #24 The Reveal | Developer ka asli kaam, sirf do jagah. | ONLY 2 PLACES |

## Script

```script
1 component. 1 token route. Dashboard live.
Developer ka view. Sab kuch code mein.
Backend pe ek route. User ka tenant lo, signed token banao.
Embed ki API key sirf server pe. Browser tak kabhi nahi.
Frontend pe React component. React nahi? Web component.
SDK open source hai, Apache 2.0. CSS variables se theme karo.
Token short-lived hai. Expire hua, naya maango.
Query slow hui? Timeout aur row cap database ko bachate hain.
Error aaya, toh clear error code. Guess karne ki zaroorat nahi.
Ek dashboard, har customer ke liye alag data.
Agla episode, finale: WHERE clause ka kya hua. 1 component, yaad rakhna.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **1 COMPONENT · 1 ROUTE** |
| sting | `[TXT]` | EK WHERE CLAUSE DOOR · EP 06 |
| 2 | `[SCR]` editor, split screen | THE CODE |
| 3 | `[SCR]` token route (dummy key, blurred) | SERVER: MINT TOKEN |
| 4 | `[TXT]` key icon stays in server box | KEY STAYS ON SERVER |
| 5 | `[SCR]` <NoesisEmbed> and the web component tag | REACT OR WEB COMPONENT |
| 6 | `[SCR]` CSS custom properties | OPEN SOURCE SDK |
| 7 | `[TXT]` timer | SHORT-LIVED TOKEN |
| 8 | `[SCR]` timeout error in demo workspace | TIMEOUT + ROW CAP |
| 9 | `[SCR]` query_timeout / datasource_unreachable | CLEAR ERROR CODES |
| 10 | `[OTS]` | 1 DASHBOARD · N TENANTS |
| 11 | `[SIL]` | NEXT: FINALE |

## Accuracy notes

- React component and web component, Apache-2.0 SDK `noesis-embed`, CSS custom properties: embed.mdx.
- Error codes `query_timeout` and `datasource_unreachable` come from `packages/query-engine/src/connectors/errors.ts`.
- Check the current docs (app.usenoesis.dev/docs/embed) for the exact component and token route names before recording, and copy them, don't retype them.
- Don't mention the Embed MCP server here until `@noesis/embed-mcp` is published (it is `private: true`).

**Caption seed:** What a developer actually writes to embed customer dashboards: one server route that mints a short-lived token, and one component.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  105 words  ·  ~38.2s at 165 wpm  ·  target 45.0s
========================================================================
  0:00.0   2.5s  HOOK    1 component. 1 token route. Dashboard live.
  0:02.5   2.5s          Developer ka view. Sab kuch code mein.
  0:05.1   4.0s          Backend pe ek route. User ka tenant lo, signed token banao.
  0:09.1   4.0s          Embed ki API key sirf server pe. Browser tak kabhi nahi.
  0:13.1   2.9s          Frontend pe React component. React nahi? Web component.
  0:16.0   4.4s  MID     SDK open source hai, Apache 2.0. CSS variables se theme karo.
                         ^ 4.4s on one beat
  0:20.4   2.5s          Token short-lived hai. Expire hua, naya maango.
  0:22.9   4.0s          Query slow hui? Timeout aur row cap database ko bachate hain.
  0:26.9   4.0s          Error aaya, toh clear error code. Guess karne ki zaroorat nahi.
  0:30.9   2.9s          Ek dashboard, har customer ke liye alag data.
  0:33.8   4.4s  CTA     Agla episode, finale: WHERE clause ka kya hua. 1 component, yaad rakhna.
                         ^ 4.4s on one beat
------------------------------------------------------------------------
  - Beat(s) 6, 11 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "1, component" from the hook. Second watches are free reach.
  - 6.8s under target. Either add 18 words or shoot it short. Short is usually right.
```
