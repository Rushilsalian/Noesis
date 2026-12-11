# EP 04 · Bhoot ka naksha (Lineage enters)

**Series:** Legacy ka Bhoot · **Arc:** Lineage resolving · **Product:** Lineage · **Target:** 45s · **CTA:** Follow for EP 05

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| 39 WEAK | #23 The Statistic | Ek command. Poore database ka naksha. | 1 COMMAND = FULL MAP |
| **52 OK** ✅ | #3 Nobody Tells You | Nobody tells you: database apna naksha rakhta hai. | YOUR DB HAS A MAP |
| 30 WEAK | #24 The Reveal | Bhoot pakadne ka tareeka, ek command mein. | HOW TO CATCH IT |

## Script

```script
Nobody tells you: database apna naksha rakhta hai.
Bas usko padhna padta hai. Ek command, poore database ka naksha.
Isliye Lineage banaya. Free aur open source.
Laptop pe install karo, SQL Server pe ek scan chalao.
Ye database ka catalog aur procedures ka code padhta hai. Read-only.
Sab tumhare laptop pe rehta hai. Upload zero, jab tak tum khud share na karo.
Output: ek map. Tables, views, procedures, functions.
Kaun kisko padhta hai, kaun kisme likhta hai, kaun kisko call karta hai.
Procedure pe click karo: andar ke WHERE filters, joins, aggregations.
Foreign keys bhi, aur schema clusters, taaki 800 tables mein kho na jao.
Report chahiye? Ek self-contained HTML file export karo.
Agla episode: rename se pehle impact check. Naksha ab haath mein hai.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **YOUR DB HAS A MAP** |
| sting | `[TXT]` | LEGACY KA BHOOT · EP 04 |
| 2 | `[OTS]` | 1 COMMAND = FULL MAP |
| 3 | `[TXT]` logo card | LINEAGE BY NOESIS |
| 4 | `[HND]` typing the scan command | 1 SCAN. LOCAL. |
| 5 | `[SCR]` scan progress output | READ-ONLY |
| 6 | `[TXT]` laptop icon, crossed-out cloud | 0 UPLOADS |
| 7 | `[SCR]` map zooming out | THE MAP |
| 8 | `[SCR]` edges highlighted | READS · WRITES · CALLS |
| 9 | `[SCR]` procedure detail panel | RULES INSIDE |
| 10 | `[SCR]` cluster view + search box | CLUSTERS + SEARCH |
| 11 | `[SCR]` HTML report opening | 1-FILE REPORT |
| 12 | `[SIL]` | NEXT: IMPACT CHECK |

## Accuracy notes

- Install is from GitHub with uv; Lineage is **not on PyPI yet** (lineage.mdx). Don't show `pip install`.
- "Nothing is uploaded unless you run an explicit share command" is CLAUDE.md rule 10 and a product trust point.
- Features named here (reads/writes/calls/FKs, WHERE/joins/aggregations per procedure, search, clustering, HTML export) are all listed on lineage.mdx. Record against the dummy demo DB.

**Caption seed:** Lineage scans your SQL Server locally and draws every table, view and procedure as one map. Free, open source, nothing uploaded.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  125 words  ·  ~45.5s at 165 wpm  ·  target 45.0s
========================================================================
  0:00.0   2.9s  HOOK    Nobody tells you: database apna naksha rakhta hai.
  0:02.9   4.0s          Bas usko padhna padta hai. Ek command, poore database ka naksha.
  0:06.9   2.5s          Isliye Lineage banaya. Free aur open source.
  0:09.4   3.6s          Laptop pe install karo, SQL Server pe ek scan chalao.
  0:13.1   4.0s          Ye database ka catalog aur procedures ka code padhta hai. Read-only.
  0:17.1   5.5s          Sab tumhare laptop pe rehta hai. Upload zero, jab tak tum khud share na karo.
                         ^ 5.5s on one beat
  0:22.6   2.5s  MID     Output: ek map. Tables, views, procedures, functions.
  0:25.1   4.7s          Kaun kisko padhta hai, kaun kisme likhta hai, kaun kisko call karta hai.
                         ^ 4.7s on one beat
  0:29.8   3.6s          Procedure pe click karo: andar ke WHERE filters, joins, aggregations.
  0:33.5   4.7s          Foreign keys bhi, aur schema clusters, taaki 800 tables mein kho na jao.
                         ^ 4.7s on one beat
  0:38.2   2.9s          Report chahiye? Ek self-contained HTML file export karo.
  0:41.1   4.4s  CTA     Agla episode: rename se pehle impact check. Naksha ab haath mein hai.
                         ^ 4.4s on one beat
------------------------------------------------------------------------
  - Beat 1 has no number and no name in it. Hooks without something checkable are the ones that get scrolled.
  - Beat(s) 6, 8, 10, 12 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "hai, naksha" from the hook. Second watches are free reach.
  - Length is on target (45.5s against 45.0s).
```
