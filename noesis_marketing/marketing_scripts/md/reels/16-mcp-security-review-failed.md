# 16 · Security review ne humara MCP fail kar diya (build in public)

**Product:** Lineage MCP · **Type:** Build in public / trust · **Target:** 45s · **CTA:** Follow
**Status gate:** true story, fine to post before launch. The fixes are committed (`2134df6`). The second review pass has not been done yet, and the script says so.

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **63 OK** ✅ | #15 The Flop Record | Security review: failed. 2 blockers. Humara hi tool. | SECURITY REVIEW: FAILED ❌ |
| 29 WEAK | #8 Insider Leak | AI agent ko database password dena? Ye galti humne almost ki. | ALMOST GAVE AI THE PASSWORD |
| 51 OK | #2 Negative Command | Never let the model choose the database host. | NEVER LET AI PICK THE HOST |

## Script

```script
Security review: failed. 2 blockers. Humara hi tool.
Lineage ka MCP server. Claude isse database scan karwa sakta hai.
Blocker 1: scan kis server pe hoga, model decide kar sakta tha.
Ek prompt injection, aur password kisi aur ke server pe.
Blocker 2: UNC network paths allowed the. Data bahar ja sakta tha.
Fix: connection details sirf environment se.
Model bas output file, schemas, aur SQL include karna hai ya nahi, ye chunta hai.
Paths root folder ke andar. UNC, drives, dot folders refuse.
Graph ka text untrusted data hai, instructions nahi.
Doosra review baaki hai. Pass hoga, tab ship.
AI tools banana easy hai. Review pass karna, wahi asli kaam hai.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **SECURITY REVIEW: FAILED ❌** |
| 2 | `[OTS]` | LINEAGE MCP |
| 3 | `[TXT]` model → "host: ???" | BLOCKER 1: MODEL PICKS HOST |
| 4 | `[TXT]` injected prompt → password → attacker server (diagram) | PROMPT INJECTION → LEAK |
| 5 | `[TXT]` `\\server\share` path | BLOCKER 2: UNC PATHS |
| 6 | `[SCR]` env var table from README (names only, no values) | CONFIG: ENV ONLY |
| 7 | `[TXT]` model allowed: file, schemas, include SQL | MODEL CHOOSES 3 THINGS |
| 8 | `[SCR]` refused path error | PATHS INSIDE ROOT |
| 9 | `[TXT]` "untrusted data" label | GRAPH TEXT = DATA |
| 10 | `[OTS]` | 2ND REVIEW PENDING |
| 11 | `[SIL]` | SAFE > EASY |

**Fact check:** from `manual_attention.md` ("Its first pass failed on two blockers in `lineage-mcp`: model-chosen scan host, and UNC paths reaching the network. Both are fixed in `2134df6`… A second review pass hasn't been done.") and `tools/lineage-mcp/README.md` (env-only config; model chooses output file, schemas, include SQL; root folder; untrusted-data labelling). Update beat 10 once the second pass is done.

**Caption seed:** Our own security review failed our MCP server: the model could pick the scan host, and UNC paths could reach the network. Here's what we changed.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  112 words  ·  ~40.7s at 165 wpm  ·  target 40.0s
========================================================================
  0:00.0   2.9s  HOOK    Security review: failed. 2 blockers. Humara hi tool.
  0:02.9   4.0s          Lineage ka MCP server. Claude isse database scan karwa sakta hai.
  0:06.9   4.4s          Blocker 1: scan kis server pe hoga, model decide kar sakta tha.
                         ^ 4.4s on one beat
  0:11.3   3.6s          Ek prompt injection, aur password kisi aur ke server pe.
  0:14.9   4.4s          Blocker 2: UNC network paths allowed the. Data bahar ja sakta tha.
                         ^ 4.4s on one beat
  0:19.3   2.2s  MID     Fix: connection details sirf environment se.
  0:21.4   5.5s          Model bas output file, schemas, aur SQL include karna hai ya nahi, ye chunta hai.
                         ^ 5.5s on one beat
  0:26.9   3.6s          Paths root folder ke andar. UNC, drives, dot folders refuse.
  0:30.6   2.9s          Graph ka text untrusted data hai, instructions nahi.
  0:33.5   2.9s          Doosra review baaki hai. Pass hoga, tab ship.
  0:36.4   4.4s  CTA     AI tools banana easy hai. Review pass karna, wahi asli kaam hai.
                         ^ 4.4s on one beat
------------------------------------------------------------------------
  - Beat(s) 3, 5, 7, 11 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 6-8 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "review" from the hook. Second watches are free reach.
  - Length is on target (40.7s against 40.0s).
```
