# EP 04 · Filter server lagayega (Embed enters)

**Series:** Ek WHERE Clause Door · **Arc:** Embed resolving · **Product:** Embed · **Target:** 45s · **CTA:** Follow for EP 05

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **52 OK** ✅ | #3 Nobody Tells You | Nobody tells you: tenant filter frontend ka nahi. | NOT THE FRONTEND'S JOB |
| 39 WEAK | #22 Contrarian Flip | Tenant filter likhna band karo. Server lagayega. | STOP WRITING IT |
| 51 OK | #23 The Statistic | 3 steps. Tenant filter tumhare haath mein nahi. | 3 STEPS · 0 MANUAL FILTERS |

## Script

```script
Nobody tells you: tenant filter frontend ka nahi.
Isliye Embed banaya. Noesis ka doosra launch product.
Step one: apna Postgres, MySQL ya SQL Server jodo. Read-only user se.
Step two: dataset banao, aur batao tenant column kaunsa hai.
Bina tenant column ke dataset embed hi nahi hota.
Step three: tumhara server ek short-lived signed token banata hai.
Browser sirf token bhejta hai. Tenant id URL mein nahi hota.
Embed token verify karta hai, aur har query mein filter server pe lagata hai.
Values bound parameters mein jaati hain. String jod ke SQL kabhi nahi.
Upar se timeout, row cap, caching aur audit log.
Agla episode: ek clinic chain ka dashboard. Filter ab frontend ka kaam nahi.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **NOT THE FRONTEND'S JOB** |
| sting | `[TXT]` | EK WHERE CLAUSE DOOR · EP 04 |
| 2 | `[OTS]` | EMBED BY NOESIS |
| 3 | `[SCR]` connect datasource form (demo) | 1. CONNECT READ-ONLY |
| 4 | `[SCR]` dataset editor, tenant column picker | 2. PICK TENANT COLUMN |
| 5 | `[ZM]` | NO TENANT COLUMN = NO EMBED |
| 6 | `[SCR]` server route minting a token (dummy key) | 3. SIGNED TOKEN |
| 7 | `[TXT]` browser → token → Embed | NO TENANT IN THE URL |
| 8 | `[TXT]` filter injected server-side | FILTER ON EVERY QUERY |
| 9 | `[SCR]` parameterised SQL | BOUND PARAMETERS |
| 10 | `[TXT]` | + TIMEOUT · ROW CAP · AUDIT |
| 11 | `[SIL]` | NEXT: CLINIC USE CASE |

## Accuracy notes

- Every claim maps to a rule or the product page: read-only connections (rule 9), tenant column required on every embeddable dataset and filter injected server-side from a verified token (rule 8), bound parameters (rule 9), short-lived signed token, caching, row limits and audit logs (embed.mdx).
- Blur the API key and token even on the demo workspace.

**Caption seed:** Embed takes the tenant filter out of your hands: a tenant column on every dataset, a signed short-lived token, and the filter added server-side on every query.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  116 words  ·  ~42.2s at 165 wpm  ·  target 45.0s
========================================================================
  0:00.0   2.9s  HOOK    Nobody tells you: tenant filter frontend ka nahi.
  0:02.9   2.9s          Isliye Embed banaya. Noesis ka doosra launch product.
  0:05.8   4.4s          Step one: apna Postgres, MySQL ya SQL Server jodo. Read-only user se.
                         ^ 4.4s on one beat
  0:10.2   3.6s          Step two: dataset banao, aur batao tenant column kaunsa hai.
  0:13.8   3.3s          Bina tenant column ke dataset embed hi nahi hota.
  0:17.1   3.6s          Step three: tumhara server ek short-lived signed token banata hai.
  0:20.7   4.0s  MID     Browser sirf token bhejta hai. Tenant id URL mein nahi hota.
  0:24.7   5.1s          Embed token verify karta hai, aur har query mein filter server pe lagata hai.
                         ^ 5.1s on one beat
  0:29.8   4.4s          Values bound parameters mein jaati hain. String jod ke SQL kabhi nahi.
                         ^ 4.4s on one beat
  0:34.2   3.3s          Upar se timeout, row cap, caching aur audit log.
  0:37.5   4.7s  CTA     Agla episode: ek clinic chain ka dashboard. Filter ab frontend ka kaam nahi.
                         ^ 4.7s on one beat
------------------------------------------------------------------------
  - Beat 1 has no number and no name in it. Hooks without something checkable are the ones that get scrolled.
  - Beat(s) 3, 8, 9, 11 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 4-6 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "filter, frontend, ka" from the hook. Second watches are free reach.
  - Length is on target (42.2s against 45.0s).
```
