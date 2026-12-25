# 10 · 1 missing WHERE clause (Embed tenant isolation)

**Product:** Embed · **Type:** Why use it: security / tenant isolation · **Target:** 40s · **CTA:** Follow

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **63 OK** ✅ | #1 Cost Confession | 1 missing WHERE clause. Worst bug ever. | CLIENT A DATA → CLIENT B 💀 |
| 39 WEAK | #14 The Callout | Tenant filter frontend pe laga diya? Bhai, ruk. | TENANT FILTER ON FRONTEND? |
| 29 WEAK | #16 Verbatim Question | Tumhara embedded dashboard ek WHERE clause bhool gaya toh kya hoga? | 1 WHERE CLAUSE AWAY |

## Script

```script
1 missing WHERE clause. Worst bug ever.
Client A ka data, Client B ki screen pe. Multi-tenant SaaS ka sabse bada nightmare.
Aur kuch teams tenant filter frontend pe laga deti hain. Bro, ek URL param badlo aur sab khul jaata hai.
Embed mein ye shortcut possible hi nahi rakha.
Har dataset mein tenant column compulsory hai.
Tumhara server ek short-lived signed token banata hai.
Tenant filter usi verified token se aata hai, aur server pe har query mein inject hota hai.
Browser se koi tenant badal nahi sakta.
Upar se read-only connection, timeouts, row limits, audit logs.
Kyunki "trust me bro" koi security model nahi hai.
Follow karo. Ek WHERE clause pe company mat daao.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` founder slowly turns away from screen | **CLIENT A DATA → CLIENT B 💀** |
| 2 | `[OTS]` | MULTI-TENANT NIGHTMARE |
| 3 | `[SCR]` URL bar `?tenant=12` changed to `13` (mock app) | ?tenant=13 😬 |
| 4 | `[OTS]` | NOT IN EMBED |
| 5 | `[SCR]` dataset settings with tenant column field | TENANT COLUMN: REQUIRED |
| 6 | `[SCR]` server code minting token (dummy secret) | SHORT-LIVED SIGNED TOKEN |
| 7 | `[TXT]` simple diagram: token → server → `WHERE tenant = ?` | FILTER INJECTED SERVER-SIDE |
| 8 | `[HND]` | BROWSER CAN'T CHANGE IT |
| 9 | `[SCR]` audit log view | READ-ONLY. TIMEOUTS. LOGS. |
| 10 | `[SIL]` | "TRUST ME BRO" ≠ SECURITY |
| 11 | `[OTS]` | FOLLOW |

**Loop:** "WHERE clause" echoes the hook.

**Fact check:** tenant column required, signed short-lived token, server-side tenant filter, read-only connections with timeouts and row caps, audit logs: all from embed.mdx and CLAUDE.md rule 8. Never show a real secret or real token on screen; use a dummy value and blur it anyway.

**Caption seed:** In Embed the tenant filter comes from a verified token and is applied on the server for every query. The browser never decides whose data it sees.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  116 words  ·  ~42.2s at 165 wpm  ·  target 40.0s
========================================================================
  0:00.0   2.5s  HOOK    1 missing WHERE clause. Worst bug ever.
  0:02.5   5.5s          Client A ka data, Client B ki screen pe. Multi-tenant SaaS ka sabse bada nightmare.
                         ^ 5.5s on one beat
  0:08.0   3.6s          Aur kuch teams tenant filter frontend pe laga deti hain.
  0:11.6   3.6s          Bro, ek URL param badlo aur sab khul jaata hai.
  0:15.3   2.9s          Embed mein ye shortcut possible hi nahi rakha.
  0:18.2   2.5s          Har dataset mein tenant column compulsory hai.
  0:20.7   2.9s  MID     Tumhara server ek short-lived signed token banata hai.
  0:23.6   6.2s          Tenant filter usi verified token se aata hai, aur server pe har query mein inject hota hai.
                         ^ 6.2s on one beat
  0:29.8   2.5s          Browser se koi tenant badal nahi sakta.
  0:32.4   3.3s          Upar se read-only connection, timeouts, row limits, audit logs.
  0:35.6   3.3s          Kyunki "trust me bro" koi security model nahi hai.
  0:38.9   3.3s  CTA     Follow karo. Ek WHERE clause pe company mat daao.
------------------------------------------------------------------------
  - Beat(s) 2, 8 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 3-5 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "clause, where" from the hook. Second watches are free reach.
  - Length is on target (42.2s against 40.0s).
```
