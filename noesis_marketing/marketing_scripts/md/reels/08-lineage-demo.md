# 08 · 1 command, poora map (Lineage explainer demo)

**Product:** Lineage · **Type:** Explainer / cold-open demo · **Target:** 40s · **CTA:** Link in bio

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **80 STRONG** ✅ | #2 Negative Command | Stop reading procedures line by line. 1 command. | STOP READING PROCS. MAP THEM. |
| 46 WEAK | #9 The Steal | Steal this command. Tumhara legacy DB samajh aa jayega. | STEAL THIS COMMAND |
| 42 WEAK | #18 Cold Open Demo | Ek command. Poore database ka map. Dekho. | 1 COMMAND → FULL MAP |

## Script

```script
Stop reading procedures line by line. 1 command.
Poora map. Dekho, terminal khola.
noesis-lineage scan, apne SQL Server ke against.
Ye local chal raha hai. Kuch upload nahi ho raha.
Ab jo file bani, usse viewer mein kholo.
Boom. Tables, views, procedures, sab ek graph mein.
Ye procedure select kiya.
Yahan dikh raha hai ye kya padhta hai, aur kya likhta hai.
Aur ye raha andar ka business logic. Filters, joins, aggregations.
Jo kaam pehle procedure padh padh ke hota tha, ab ek click hai.
Install GitHub se hota hai, uv ke through. PyPI pe abhi nahi hai.
Link bio mein. Ek command, poora map.
```

## Shots and on-screen text

This one is mostly `[SCR]`. Cut back to `[OTS]` every 2 to 3 beats so the founder stays in the story.

| Beat | Shot | Card |
|---|---|---|
| 1 | `[OTS]` founder already typing | **STOP READING PROCS. MAP THEM.** |
| 2 | `[SCR]` terminal | (no card) |
| 3 | `[SCR]` `noesis-lineage scan ...` running (dummy DB, no real server name) | 1 COMMAND |
| 4 | `[OTS]` | LOCAL ONLY |
| 5 | `[SCR]` drag file into viewer | OPEN IN VIEWER |
| 6 | `[SCR]` graph renders, zoom out | 💥 FULL MAP |
| 7 | `[HND]` click | SELECT A PROC |
| 8 | `[SCR]` reads / writes panel | READS + WRITES |
| 9 | `[SCR]` business rules panel | FILTERS. JOINS. AGGREGATES. |
| 10 | `[OTS]` | HOURS → 1 CLICK |
| 11 | `[SCR]` GitHub README install section | INSTALL: GITHUB + uv |
| 12 | `[SIL]` | LINK IN BIO |

**Loop:** "Ek command, poora map" echoes the hook.

**Fact check:**
- Install is "from GitHub with uv (it is not on PyPI yet)" per lineage.mdx. Update beat 11 when it ships to PyPI.
- Before recording, run `uv run noesis-lineage scan --help` and use the exact flags shown, so the on-screen command is real.
- Card 10 says "HOURS → 1 CLICK" as a general claim, not a measured number. Drop it if you'd rather not claim a time saving.

**Caption seed:** One command against your SQL Server, one interactive map of every table, view and procedure. Runs locally. Open source.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  105 words  ·  ~38.2s at 165 wpm  ·  target 40.0s
========================================================================
  0:00.0   2.9s  HOOK    Stop reading procedures line by line. 1 command.
  0:02.9   1.8s          Poora map. Dekho, terminal khola.
  0:04.7   2.5s          noesis-lineage scan, apne SQL Server ke against.
  0:07.3   3.6s          Ye local chal raha hai. Kuch upload nahi ho raha.
  0:10.9   2.9s          Ab jo file bani, usse viewer mein kholo.
  0:13.8   2.9s          Boom. Tables, views, procedures, sab ek graph mein.
  0:16.7   1.4s          Ye procedure select kiya.
  0:18.2   4.4s  MID     Yahan dikh raha hai ye kya padhta hai, aur kya likhta hai.
                         ^ 4.4s on one beat
  0:22.6   3.6s          Aur ye raha andar ka business logic. Filters, joins, aggregations.
  0:26.2   4.7s          Jo kaam pehle procedure padh padh ke hota tha, ab ek click hai.
                         ^ 4.7s on one beat
  0:30.9   4.7s          Install GitHub se hota hai, uv ke through. PyPI pe abhi nahi hai.
                         ^ 4.7s on one beat
  0:35.6   2.5s  CTA     Link bio mein. Ek command, poora map.
------------------------------------------------------------------------
  - Beat(s) 8, 10, 11 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 10-12 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "command" from the hook. Second watches are free reach.
  - Length is on target (38.2s against 40.0s).
```
