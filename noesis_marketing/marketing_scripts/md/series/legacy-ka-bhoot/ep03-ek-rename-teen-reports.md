# EP 03 · Ek rename, teen reports dead

**Series:** Legacy ka Bhoot · **Arc:** Problem: the cost · **Product:** Lineage · **Target:** 45s · **CTA:** Follow for EP 04

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| 39 WEAK | #23 The Statistic | Ek column rename. Teen reports dead. | 1 RENAME = 3 DEAD REPORTS |
| **55 OK** ✅ | #2 Negative Command | Stop renaming columns without checking this first. | DON'T RENAME YET |
| 30 WEAK | #21 Mid-Sentence Start | ...aur month-end report subah khaali thi. | MONTH-END: EMPTY |

## Script

```script
Stop renaming columns without checking this first.
Ek rename. Teen reports dead. Scene samjho.
cust_nm ko customer_name karna hai. Clean code, achhi baat.
App ka code search kiya. Sab theek. Deploy.
Agli subah: month-end report khaali.
Kyunki ek procedure us column ko padhta tha. Ek view usko join karta tha.
Aur ek nightly job us view se Excel banati thi.
Error aaya, par raat 2 baje, ek job log mein jo koi nahi padhta.
Ye bhoot ka favourite trick hai: chupchaap todna.
App ka search database ke andar ki chain nahi dekhta.
Sawaal ye nahi ki kisne toda. Sawaal ye hai, pehle kaise pata chale?
Agla episode: bhoot ka naksha. Tab tak, bina check kiye columns rename mat karo.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **DON'T RENAME YET** |
| sting | `[TXT]` | LEGACY KA BHOOT · EP 03 |
| 2 | `[OTS]` | 1 RENAME = 3 DEAD REPORTS |
| 3 | `[SCR]` column in table designer (dummy DB) | cust_nm → customer_name |
| 4 | `[HND]` Ctrl+Shift+F, then deploy button | SEARCHED. SHIPPED. |
| 5 | `[SCR]` empty report | MONTH-END: EMPTY |
| 6 | `[TXT]` hidden dependency arrows | 1 PROC · 1 VIEW |
| 7 | `[TXT]` moon + spreadsheet icon | + NIGHTLY JOB |
| 8 | `[SCR]` job history with a red row | ERROR AT 2 AM. UNREAD. |
| 9 | `[ZM]` | BREAKS QUIETLY |
| 10 | `[OTS]` | SEARCH ≠ DEPENDENCIES |
| 11 | `[SIL]` | KNOW BEFORE, NOT AFTER |
| 12 | `[SIL]` | NEXT: THE MAP |

## Accuracy notes

- SQL Server's sp_rename does not update procedures or views that reference the column. They fail when they next run or recompile, so "error in a job log at 2 AM" is the accurate version. Don't say "no error".
- This is a constructed scene, not a customer incident.

**Caption seed:** Renaming one column can quietly break the procedures, views and jobs that depend on it. Episode 3 of Legacy ka Bhoot.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  121 words  ·  ~44.0s at 165 wpm  ·  target 45.0s
========================================================================
  0:00.0   2.5s  HOOK    Stop renaming columns without checking this first.
  0:02.5   2.5s          Ek rename. Teen reports dead. Scene samjho.
  0:05.1   4.0s          cust_nm ko customer_name karna hai. Clean code, achhi baat.
  0:09.1   2.9s          App ka code search kiya. Sab theek. Deploy.
  0:12.0   1.8s          Agli subah: month-end report khaali.
  0:13.8   5.1s          Kyunki ek procedure us column ko padhta tha. Ek view usko join karta tha.
                         ^ 5.1s on one beat
  0:18.9   3.6s  MID     Aur ek nightly job us view se Excel banati thi.
  0:22.6   5.1s          Error aaya, par raat 2 baje, ek job log mein jo koi nahi padhta.
                         ^ 5.1s on one beat
  0:27.6   2.9s          Ye bhoot ka favourite trick hai: chupchaap todna.
  0:30.6   3.6s          App ka search database ke andar ki chain nahi dekhta.
  0:34.2   4.7s          Sawaal ye nahi ki kisne toda. Sawaal ye hai, pehle kaise pata chale?
                         ^ 4.7s on one beat
  0:38.9   5.1s  CTA     Agla episode: bhoot ka naksha. Tab tak, bina check kiye columns rename mat karo.
                         ^ 5.1s on one beat
------------------------------------------------------------------------
  - Beat 1 has no number and no name in it. Hooks without something checkable are the ones that get scrolled.
  - Beat(s) 6, 8, 11, 12 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "columns" from the hook. Second watches are free reach.
  - Length is on target (44.0s against 45.0s).
```
