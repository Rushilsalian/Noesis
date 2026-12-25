# 06 · Ek column rename, finance report broken (Lineage impact analysis)

**Product:** Lineage · **Type:** Real use case: impact analysis before a change · **Target:** 40s · **CTA:** Follow

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **63 OK** ✅ | #1 Cost Confession | 1 column rename. Monday ko finance report broken. | 1 RENAME = BROKEN REPORT |
| 80 STRONG | #2 Negative Command | Stop guessing what breaks. Pehle trace karo. | STOP GUESSING. TRACE IT. |
| 39 WEAK | #16 Verbatim Question | Is table ko kaun kaun padhta hai? Sach mein pata hai? | WHO READS THIS TABLE? |

Picked the 63 over the 80 on purpose. The rename story is concrete and makes a better opening scene; "Stop guessing what breaks" is used as the turn at beat 5. Swap them if you want the higher score.

## Script

```script
1 column rename. Monday ko finance report broken.
Friday shaam, chhota sa change. CustName ko CustomerName kar diya. Clean code vibes.
Monday 10 baje, finance ka call. Report blank hai.
Kyunki 3 stored procedures us table ko padh rahe the. Aur kisi ko pata nahi tha.
Ye code ka problem nahi, visibility ka problem hai. Stop guessing what breaks.
Lineage mein us table pe click karo.
Dikhega kaunse procedures isko read karte hain, kaun write karta hai, kaun kisko call karta hai.
Foreign keys bhi, sab ek map pe.
Change se pehle impact dekho. Baad mein nahi.
Migration ya audit karne wale consultants ke liye bhi same.
Follow karo, aur agli baar column rename se pehle map dekh lena.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` founder freezes mid-sip of chai | **1 RENAME = BROKEN REPORT** |
| 2 | `[SCR]` dummy ALTER / rename in editor | FRIDAY 6PM: "SMALL CHANGE" |
| 3 | `[TXT]` phone ringing animation | MONDAY 10AM 📞 |
| 4 | `[SCR]` 3 procedure names highlighted red | 3 PROCS. 0 IDEA. |
| 5 | `[OTS]` | STOP GUESSING WHAT BREAKS |
| 6 | `[SCR]` click table node in Lineage | CLICK THE TABLE |
| 7 | `[SCR]` edges light up: reads / writes / calls | READS. WRITES. CALLS. |
| 8 | `[SCR]` FK edges | + FOREIGN KEYS |
| 9 | `[ZM]` | IMPACT FIRST |
| 10 | `[OTS]` | MIGRATIONS + AUDITS |
| 11 | `[SIL]` | CHECK THE MAP FIRST |

**Fact check:** Lineage traces reads, writes, calls and foreign keys between tables, views, functions and procedures, and the CLI/MCP also do **column-level** impact (`tools/lineage-mcp/README.md`: "trace column- or object-level impact"; `noesis-lineage` skill: "what breaks if a column or table changes"). So the script could go further: click the column itself. Check that the viewer UI shows column-level impact before showing it on screen; if only the CLI/MCP does, keep the table-level demo here and use reel 15 for the column version.

**Caption seed:** Renamed one column on Friday. Monday the finance report was empty. Lineage shows every procedure that reads or writes a table before you touch it.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  119 words  ·  ~43.3s at 165 wpm  ·  target 40.0s
========================================================================
  0:00.0   2.9s  HOOK    1 column rename. Monday ko finance report broken.
  0:02.9   4.7s          Friday shaam, chhota sa change. CustName ko CustomerName kar diya. Clean code vibes.
                         ^ 4.7s on one beat
  0:07.6   3.3s          Monday 10 baje, finance ka call. Report blank hai.
  0:10.9   5.8s          Kyunki 3 stored procedures us table ko padh rahe the. Aur kisi ko pata nahi tha.
                         ^ 5.8s on one beat
  0:16.7   4.7s          Ye code ka problem nahi, visibility ka problem hai. Stop guessing what breaks.
                         ^ 4.7s on one beat
  0:21.4   2.5s  MID     Lineage mein us table pe click karo.
  0:24.0   5.8s          Dikhega kaunse procedures isko read karte hain, kaun write karta hai, kaun kisko call karta hai.
                         ^ 5.8s on one beat
  0:29.8   2.5s          Foreign keys bhi, sab ek map pe.
  0:32.4   2.9s          Change se pehle impact dekho. Baad mein nahi.
  0:35.3   3.6s          Migration ya audit karne wale consultants ke liye bhi same.
  0:38.9   4.4s  CTA     Follow karo, aur agli baar column rename se pehle map dekh lena.
                         ^ 4.4s on one beat
------------------------------------------------------------------------
  - Beat(s) 2, 4, 5, 7, 11 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 6-8 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "column, rename" from the hook. Second watches are free reach.
  - Length is on target (43.3s against 40.0s).
```
