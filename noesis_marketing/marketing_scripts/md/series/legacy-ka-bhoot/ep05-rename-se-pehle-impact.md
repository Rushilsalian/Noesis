# EP 05 · Rename se pehle impact (use case 1)

**Series:** Legacy ka Bhoot · **Arc:** Use case: safe change · **Product:** Lineage · **Target:** 45s · **CTA:** Follow for EP 06

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **86 STRONG** ✅ | #2 Negative Command | Stop guessing what breaks. Check impact first. | CHECK IMPACT FIRST |
| 51 OK | #23 The Statistic | Ek column. 3 dependents. Rename se pehle. | 1 COLUMN · 3 DEPENDENTS |
| 39 WEAK | #7 Wrong Way, Right Way | Galat tareeka: rename, phir pray. Sahi tareeka: ye. | RENAME + PRAY ✗ |

## Script

```script
Stop guessing what breaks. Check impact first.
Wahi episode 3 wala scene. cust_nm ko rename karna hai.
Is baar pehle Lineage. Customers table kholo.
Column ka impact dekho. Kaun usko padhta hai.
Ek procedure. Ek view. Aur view ke aage, nightly job wala procedure.
Teen naam. Teen jagah fix. Ab rename safe hai.
Har column ka data type aur nullable flag bhi dikhta hai.
Toh type change karna ho, toh bhi plan saath mein ban jaata hai.
Ye list pull request mein daal do. Reviewer ko bhi pata, kya toot sakta tha.
Pehle: kuch tootega? Ab: ye teen tootenge, fixed.
Agla episode: naya developer, purana database. Pehle impact, phir rename.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **CHECK IMPACT FIRST** |
| sting | `[TXT]` | LEGACY KA BHOOT · EP 05 |
| 2 | `[TXT]` EP 03 thumbnail | SAME RENAME |
| 3 | `[SCR]` search "customers" on the map | OPEN THE TABLE |
| 4 | `[SCR]` column-level impact list | WHO READS cust_nm? |
| 5 | `[SCR]` impact path highlighted | 3 DEPENDENTS |
| 6 | `[OTS]` | 3 FIXES → SAFE |
| 7 | `[SCR]` column details | TYPE + NULLABLE |
| 8 | `[OTS]` | TYPE CHANGE TOO |
| 9 | `[SCR]` PR description with the list | PASTE INTO THE PR |
| 10 | `[ZM]` | GUESS → LIST |
| 11 | `[SIL]` | NEXT: DAY ONE |

## Accuracy notes

- **Check before recording:** column-level impact and per-column data type / nullable are in the Lineage graph (`tools/lineage-cli` graph.py) and exposed by the MCP `impact` tool and the skill. Confirm which surface shows column impact (viewer or MCP) and record from that one; if it is only the MCP, re-shoot beats 3–5 as a Claude chat and post after the MCP packages are published.
- Don't put a time on the check ("10 seconds") unless you timed it on the demo.

**Caption seed:** Before renaming a column, ask what reads it. Lineage shows the procedures, views and jobs that depend on it.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  111 words  ·  ~40.4s at 165 wpm  ·  target 45.0s
========================================================================
  0:00.0   2.5s  HOOK    Stop guessing what breaks. Check impact first.
  0:02.5   4.0s          Wahi episode 3 wala scene. cust_nm ko rename karna hai.
  0:06.5   2.5s          Is baar pehle Lineage. Customers table kholo.
  0:09.1   2.9s          Column ka impact dekho. Kaun usko padhta hai.
  0:12.0   4.4s          Ek procedure. Ek view. Aur view ke aage, nightly job wala procedure.
                         ^ 4.4s on one beat
  0:16.4   3.3s          Teen naam. Teen jagah fix. Ab rename safe hai.
  0:19.6   4.0s  MID     Har column ka data type aur nullable flag bhi dikhta hai.
  0:23.6   4.7s          Toh type change karna ho, toh bhi plan saath mein ban jaata hai.
                         ^ 4.7s on one beat
  0:28.4   5.5s          Ye list pull request mein daal do. Reviewer ko bhi pata, kya toot sakta tha.
                         ^ 5.5s on one beat
  0:33.8   2.9s          Pehle: kuch tootega? Ab: ye teen tootenge, fixed.
  0:36.7   3.6s  CTA     Agla episode: naya developer, purana database. Pehle impact, phir rename.
------------------------------------------------------------------------
  - Beat(s) 5, 8, 9 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "impact" from the hook. Second watches are free reach.
  - 4.6s under target. Either add 12 words or shoot it short. Short is usually right.
```
