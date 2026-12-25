# EP 02 · Do hafte ka dashboard

**Series:** Ek WHERE Clause Door · **Arc:** Problem statement · **Product:** Embed · **Target:** 45s · **CTA:** Follow for EP 03

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **80 STRONG** ✅ | #2 Negative Command | Stop estimating dashboards in two weeks. | NOT 2 WEEKS |
| 39 WEAK | #7 Wrong Way, Right Way | Dashboard banana easy hai. Product banana nahi. | CHART ≠ PRODUCT |
| 40 WEAK | #21 Mid-Sentence Start | ...aur sprint planning mein kisi ne bola, bas 4 charts. | "BAS 4 CHARTS" |

## Script

```script
Stop estimating dashboards in two weeks.
Sprint planning: "bas 4 charts, 2 hafte." Sab haan bolte hain.
Phir list aati hai. Date filter. Excel export.
Har customer ki branding. Mobile pe bhi chalna chahiye.
Numbers lakh aur crore mein, million mein nahi.
Phir slow queries. Caching. Kisne kya dekha, uska audit log.
Aur har query mein tenant filter, ek bhi miss kiye bina.
Do hafte, do mahine ban jaate hain. Core product ruk jaata hai.
Tools hain, par pricing dollars mein, badi companies ke liye.
Toh chhoti team ke paas do option: khud banao, ya customer ko wait karao.
Agla episode: sabse dangerous line of code. Two weeks yaad rakhna.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **NOT 2 WEEKS** |
| sting | `[TXT]` | EK WHERE CLAUSE DOOR · EP 02 |
| 2 | `[TXT]` sticky note "Dashboards: 2 weeks" | "4 CHARTS, 2 WEEKS" |
| 3 | `[TXT]` checklist growing | + FILTERS + EXPORT |
| 4 | `[TXT]` | + BRANDING + MOBILE |
| 5 | `[TXT]` 12,40,000 vs 1.24M | + LAKH/CRORE |
| 6 | `[TXT]` | + CACHE + AUDIT LOG |
| 7 | `[ZM]` checklist item turns red | + TENANT FILTER. ALWAYS. |
| 8 | `[OTS]` | 2 WEEKS → MONTHS |
| 9 | `[TXT]` $ price tag | PRICED IN $ |
| 10 | `[TXT]` two doors | BUILD OR WAIT |
| 11 | `[SIL]` | NEXT: THE DANGEROUS LINE |

## Accuracy notes

- "Building them takes months, and embedded-analytics tools are usually priced for large companies" is the problem statement on embed.mdx. The 2-weeks-to-2-months line is satire, not a measured figure.
- Don't name competitors or quote their prices.

**Caption seed:** "Just four charts, two weeks." The real list: filters, export, branding, lakh/crore, caching, audit logs and a tenant filter on every query.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  110 words  ·  ~40.0s at 165 wpm  ·  target 45.0s
========================================================================
  0:00.0   2.2s  HOOK    Stop estimating dashboards in two weeks.
  0:02.2   4.0s          Sprint planning: "bas 4 charts, 2 hafte." Sab haan bolte hain.
  0:06.2   2.9s          Phir list aati hai. Date filter. Excel export.
  0:09.1   3.3s          Har customer ki branding. Mobile pe bhi chalna chahiye.
  0:12.4   2.9s          Numbers lakh aur crore mein, million mein nahi.
  0:15.3   3.6s          Phir slow queries. Caching. Kisne kya dekha, uska audit log.
  0:18.9   4.0s  MID     Aur har query mein tenant filter, ek bhi miss kiye bina.
  0:22.9   4.4s          Do hafte, do mahine ban jaate hain. Core product ruk jaata hai.
                         ^ 4.4s on one beat
  0:27.3   3.6s          Tools hain, par pricing dollars mein, badi companies ke liye.
  0:30.9   5.1s          Toh chhoti team ke paas do option: khud banao, ya customer ko wait karao.
                         ^ 5.1s on one beat
  0:36.0   4.0s  CTA     Agla episode: sabse dangerous line of code. Two weeks yaad rakhna.
------------------------------------------------------------------------
  - Beat 1 has no number and no name in it. Hooks without something checkable are the ones that get scrolled.
  - Beat(s) 8, 10 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "two, weeks" from the hook. Second watches are free reach.
  - 5.0s under target. Either add 13 words or shoot it short. Short is usually right.
```
