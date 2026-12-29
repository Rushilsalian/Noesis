# EP 06 · Pehla din, zero panic (use case 2)

**Series:** Legacy ka Bhoot · **Arc:** Use cases: onboarding, audit, migration · **Product:** Lineage · **Target:** 45s · **CTA:** Follow for EP 07

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **51 OK** ✅ | #23 The Statistic | 300 procedures. Pehla din. Zero panic. | 300 PROCS · DAY 1 · 0 PANIC |
| 30 WEAK | #14 The Callout | Naye developers, consultants, tech leads: ye tumhare liye. | 3 PEOPLE, 1 MAP |
| 51 OK | #3 Nobody Tells You | Nobody tells you: audit ka pehla hafta naksha banane mein jaata hai. | WEEK 1 = DRAWING MAPS |

## Script

```script
300 procedures. Pehla din. Zero panic.
Teen log, ek hi naksha.
Pehla: naya developer. Senior se 50 sawaal ki jagah, map kholo.
Billing kahan hai? Search karo, cluster dekho, procedure pe click.
Doosra: consultant, jo audit ya migration ke liye aaya hai.
Scan client ke network mein chalta hai. Unka data bahar nahi jaata.
Deliverable? Ek HTML report, ek file. Client ke paas reh jaati hai.
Teesra: tech lead, jo migration plan kar raha hai.
Kaun se procedures kis table pe tike hain, wahi migration ka order hai.
Ek tool, teen kaam. Aur free.
Agla episode, finale: bhoot gaya ya nahi? Pehla din, zero panic.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **300 PROCS · DAY 1 · 0 PANIC** |
| sting | `[TXT]` | LEGACY KA BHOOT · EP 06 |
| 2 | `[TXT]` three silhouettes | 3 PEOPLE, 1 MAP |
| 3 | `[OTS]` | NEW DEV |
| 4 | `[SCR]` search "billing" → cluster → procedure | FIND BILLING |
| 5 | `[OTS]` | CONSULTANT |
| 6 | `[TXT]` building icon, data stays inside | DATA STAYS IN |
| 7 | `[SCR]` HTML report | 1-FILE DELIVERABLE |
| 8 | `[OTS]` | TECH LEAD |
| 9 | `[SCR]` dependency path for one table | DEPENDENCIES = ORDER |
| 10 | `[TXT]` | 1 TOOL · 3 JOBS · FREE |
| 11 | `[SIL]` | NEXT: FINALE |

## Accuracy notes

- The three audiences match lineage.mdx: developers, data engineers and IT teams on SQL Server, and consultants doing audits and migrations.
- "Migration order from dependencies" is advice, not a feature. Don't say Lineage generates a migration plan.

**Caption seed:** New developer, auditor, migration lead: same problem, same map. Lineage turns 300 procedures into something you can read on day one.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  105 words  ·  ~38.2s at 165 wpm  ·  target 45.0s
========================================================================
  0:00.0   2.2s  HOOK    300 procedures. Pehla din. Zero panic.
  0:02.2   1.8s          Teen log, ek hi naksha.
  0:04.0   4.0s          Pehla: naya developer. Senior se 50 sawaal ki jagah, map kholo.
  0:08.0   3.6s          Billing kahan hai? Search karo, cluster dekho, procedure pe click.
  0:11.6   3.6s          Doosra: consultant, jo audit ya migration ke liye aaya hai.
  0:15.3   4.4s  MID     Scan client ke network mein chalta hai. Unka data bahar nahi jaata.
                         ^ 4.4s on one beat
  0:19.6   4.4s          Deliverable? Ek HTML report, ek file. Client ke paas reh jaati hai.
                         ^ 4.4s on one beat
  0:24.0   3.3s          Teesra: tech lead, jo migration plan kar raha hai.
  0:27.3   4.7s          Kaun se procedures kis table pe tike hain, wahi migration ka order hai.
                         ^ 4.7s on one beat
  0:32.0   2.2s          Ek tool, teen kaam. Aur free.
  0:34.2   4.0s  CTA     Agla episode, finale: bhoot gaya ya nahi? Pehla din, zero panic.
------------------------------------------------------------------------
  - Beat(s) 6, 7, 9 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "din, panic, pehla" from the hook. Second watches are free reach.
  - 6.8s under target. Either add 18 words or shoot it short. Short is usually right.
```
