# 15 · Claude se poocho: ye column hataun toh kya tootega? (Lineage MCP)

**Product:** Lineage MCP server (`noesis-lineage-mcp`) · **Type:** Explainer / demo · **Target:** 40s · **CTA:** Follow
**Status gate:** ⚠️ Not merged to `main`, not on PyPI. Shoot as "coming soon / building it". Don't post until the install command in the README has been verified (see `manual_attention.md`).

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| 55 OK | #18 Cold Open Demo | Maine Claude se poocha: ye column delete karun toh kya tootega? | "WHAT BREAKS IF I DROP THIS?" |
| 47 WEAK | #24 The Reveal | Lineage ab Claude ke andar bhi. 1 MCP server. | LINEAGE INSIDE CLAUDE |
| **80 STRONG** ✅ | #2 Negative Command | Stop grepping stored procedures. Claude se poocho. | STOP GREPPING PROCS |

## Script

```script
Stop grepping stored procedures. Claude se poocho.
Maine poocha: ye column delete karun toh kya tootega? Jawab graph se aaya.
Ye hai noesis-lineage-mcp. Lineage ka MCP server.
Tumhara lineage.json padhta hai, Claude ko tools deta hai.
Summary, object search, ek procedure ki poori detail.
Aur impact: column ya table badlo, downstream kya hilega.
Ya ulta: ye value aayi kahan se.
Sab local. Upload nahi. Share ka tool hi nahi.
Database scan default mein band. Tum on karoge, tabhi.
Abhi testing chal rahi hai. Jaldi aa raha hai.
Follow karo. Stored procedures grep mat karo, Claude se poocho.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **STOP GREPPING PROCS** |
| 2 | `[SCR]` prompt typed live, then `lineage_impact` expanding | "WHAT BREAKS IF I DROP THIS?" |
| 3 | `[OTS]` | noesis-lineage-mcp |
| 4 | `[TXT]` lineage.json → MCP → Claude | YOUR FILE → CLAUDE |
| 5 | `[SCR]` `lineage_summary`, `lineage_find`, `lineage_node` | SUMMARY. FIND. NODE. |
| 6 | `[SCR]` impact result listing procedures/views | DOWNSTREAM IMPACT |
| 7 | `[SCR]` upstream provenance result | WHERE DID THIS COME FROM? |
| 8 | `[HND]` | LOCAL. NO UPLOAD. NO SHARE TOOL. |
| 9 | `[SCR]` `NOESIS_LINEAGE_MCP_ALLOW_SCAN` unset | SCAN: OFF BY DEFAULT |
| 10 | `[OTS]` | TESTING NOW |
| 11 | `[SIL]` | COMING SOON |

**Loop:** "grep" echoes the hook.

**Fact check:** tools (`lineage_summary`, `lineage_find`, `lineage_node`, `lineage_impact` with column- or object-level, upstream or downstream, `lineage_render`, `lineage_scan`), no `share` tool, scan off unless `NOESIS_LINEAGE_MCP_ALLOW_SCAN=1`. All from `tools/lineage-mcp/README.md`. Record the demo on a dummy database's `lineage.json`.

**Caption seed:** Lineage as an MCP server: ask Claude what breaks if you drop a column, and the answer comes from your lineage graph. Local only. Coming soon.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  98 words  ·  ~35.6s at 165 wpm  ·  target 40.0s
========================================================================
  0:00.0   2.5s  HOOK    Stop grepping stored procedures. Claude se poocho.
  0:02.5   4.7s          Maine poocha: ye column delete karun toh kya tootega? Jawab graph se aaya.
                         ^ 4.7s on one beat
  0:07.3   2.5s          Ye hai noesis-lineage-mcp. Lineage ka MCP server.
  0:09.8   3.6s          Tumhara lineage.json padhta hai, Claude ko tools deta hai.
  0:13.4   2.9s          Summary, object search, ek procedure ki poori detail.
  0:16.4   3.3s  MID     Aur impact: column ya table badlo, downstream kya hilega.
  0:19.6   2.5s          Ya ulta: ye value aayi kahan se.
  0:22.2   3.3s          Sab local. Upload nahi. Share ka tool hi nahi.
  0:25.4   3.3s          Database scan default mein band. Tum on karoge, tabhi.
  0:28.7   3.3s          Abhi testing chal rahi hai. Jaldi aa raha hai.
  0:32.0   3.6s  CTA     Follow karo. Stored procedures grep mat karo, Claude se poocho.
------------------------------------------------------------------------
  - Beat(s) 2 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 5-7 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "claude, poocho, procedures" from the hook. Second watches are free reach.
  - 4.4s under target. Either add 12 words or shoot it short. Short is usually right.
```
