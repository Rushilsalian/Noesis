# EP 05 · Excel band, dashboard chalu (use case 1)

**Series:** Ek WHERE Clause Door · **Arc:** Use case: clinic software · **Product:** Embed · **Target:** 45s · **CTA:** Follow for EP 06

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **80 STRONG** ✅ | #2 Negative Command | Stop emailing Excel reports to clinic owners. | STOP EMAILING EXCEL |
| 30 WEAK | #14 The Callout | Clinic software banane walon, ye tumhare liye. | CLINIC SOFTWARE? |
| 51 OK | #23 The Statistic | 40 clinics. 1 dashboard. Har clinic ka apna data. | 40 CLINICS · 1 DASHBOARD |

## Script

```script
Stop emailing Excel reports to clinic owners.
Maan lo tumhara clinic management software hai. 40 clinics use karte hain.
Har mahine owner ka message: is mahine kitne patients aaye?
Tumhari team Excel banati hai, email karti hai. 40 baar.
Embed ke saath, dashboard ek baar banao.
Appointments, revenue, no-shows, doctor-wise split.
Har clinic login karke sirf apna data dekhta hai. Token mein uska tenant.
Revenue dikhega 12.4 lakh. 1.24M nahi.
Tumhare product ke andar, tumhare colours mein. Paid plans pe white-label.
Owner khush, support kam, Excel band.
Agla episode: developer ka din. Excel reports email karna band.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **STOP EMAILING EXCEL** |
| sting | `[TXT]` | EK WHERE CLAUSE DOOR · EP 05 |
| 2 | `[TXT]` 40 small clinic icons | 40 CLINICS (EXAMPLE) |
| 3 | `[HND]` chat notification (fake names) | "KITNE PATIENTS?" |
| 4 | `[TXT]` counter to 40 | × 40 EVERY MONTH |
| 5 | `[SCR]` dashboard builder (demo data) | BUILD ONCE |
| 6 | `[SCR]` four tiles | 4 METRICS |
| 7 | `[SCR]` switch tenant A → B, numbers change | EACH CLINIC: OWN DATA |
| 8 | `[ZM]` revenue tile | ₹12.4 LAKH |
| 9 | `[SCR]` themed embed in a host app | YOUR BRAND |
| 10 | `[OTS]` | FEWER TICKETS |
| 11 | `[SIL]` | NEXT: DEVELOPER DAY |

## Accuracy notes

- 40 clinics is a hypothetical example (the card says EXAMPLE). There is no clinic customer to name.
- Lakh/crore formatting, theming with CSS custom properties and white-label on paid plans are on embed.mdx.
- Health data: show aggregate counts only, from a demo dataset you built. Never patient names, even fake ones that look real.

**Caption seed:** Clinic software with 40 clinics should not mean 40 Excel files a month. One embedded dashboard, each clinic sees only its own numbers, in lakh and crore.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  99 words  ·  ~36.0s at 165 wpm  ·  target 45.0s
========================================================================
  0:00.0   2.5s  HOOK    Stop emailing Excel reports to clinic owners.
  0:02.5   4.4s          Maan lo tumhara clinic management software hai. 40 clinics use karte hain.
                         ^ 4.4s on one beat
  0:06.9   3.6s          Har mahine owner ka message: is mahine kitne patients aaye?
  0:10.6   3.6s          Tumhari team Excel banati hai, email karti hai. 40 baar.
  0:14.2   2.5s          Embed ke saath, dashboard ek baar banao.
  0:16.7   1.8s  MID     Appointments, revenue, no-shows, doctor-wise split.
  0:18.6   4.7s          Har clinic login karke sirf apna data dekhta hai. Token mein uska tenant.
                         ^ 4.7s on one beat
  0:23.3   2.9s          Revenue dikhega 12.4 lakh. 1.24M nahi.
  0:26.2   4.0s          Tumhare product ke andar, tumhare colours mein. Paid plans pe white-label.
  0:30.2   2.2s          Owner khush, support kam, Excel band.
  0:32.4   3.6s  CTA     Agla episode: developer ka din. Excel reports email karna band.
------------------------------------------------------------------------
  - Beat(s) 2, 7 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "excel, reports" from the hook. Second watches are free reach.
  - 9.0s under target. Either add 24 words or shoot it short. Short is usually right.
```
