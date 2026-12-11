# EP 11 · Every query fast, page still slow (our case, unfinished)

**Season 2 finale** · **Database:** Supabase Postgres from Vercel · **Target:** 45s · **CTA:** Follow for the fix episode
**Source:** `docs/handoffs/phase-4.5-handoff.md`: "Signed-in TTFB about 1 s (Supabase round trips, unchanged from baseline) | Low | `apps/web` signed-in routes | Phase 5 perf pass".

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **56 OK** ✅ | #22 Contrarian Flip | Every query fast. Page still slow. | FAST QUERIES. SLOW PAGE. |
| 47 WEAK | #6 The Receipt | Humare console ka page: ~1 second. Aur koi query slow nahi. | ~1 SEC. NO SLOW QUERY. |
| 44 WEAK | #22 Contrarian Flip | Kabhi problem JOIN ka atakna nahi, JOIN ka na hona hai. | NO JOIN = THE PROBLEM |

## Script

```script
Every query fast. Page still slow.
Humare console ka signed-in page pehla byte bhejne mein lagbhag 1 second leta hai.
Koi query villain nahi. Problem round trips ki hai.
Server database se baat karta hai, jawab aata hai, phir agli baat. Kai baar.
Har trip chhota. Par network ka safar har baar.
Total time trips ka sum hai.
Is case mein JOIN atka nahi. JOIN tha hi nahi.
Fix options: jo data saath chahiye, ek JOIN mein laao.
Independent hai toh parallel. Same hai toh cache.
Honest update: ye abhi fix nahi hua. Phase 5 perf list mein hai.
Fix hone pe before-after numbers aayenge. Tab tak, page slow hai toh trips gino.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **FAST QUERIES. SLOW PAGE.** |
| sting | `[TXT]` | JOIN KAHAN ATKA? · S2 EP 11 |
| 2 | `[SCR]` browser devtools: TTFB ~1 s on a signed-in page (dev account, no data visible) | TTFB ≈ 1 SEC |
| 3 | `[OTS]` | NO VILLAIN QUERY |
| 4 | `[TXT]` ping-pong animation server ↔ database | ROUND TRIPS |
| 5 | `[TXT]` each trip labelled "network" | NETWORK × N |
| 6 | `[ZM]` | SUM OF TRIPS |
| 7 | `[SIL]` | NO JOIN = THE PROBLEM |
| 8 | `[TXT]` 3 trips merged into 1 JOIN | FIX 1: JOIN IT |
| 9 | `[TXT]` sequential → parallel; cache icon | FIX 2: PARALLEL. FIX 3: CACHE. |
| 10 | `[OTS]` | NOT FIXED YET |
| 11 | `[SIL]` | FIX EPISODE COMING |

## Accuracy notes

- The handoff says "about 1 s" and "Supabase round trips". It does not list which queries run or how many. Don't put a trip count or per-query timings on screen; measure first if you want them (server timing logs on a preview).
- This is the honest cliffhanger of the season. When the Phase 5 perf pass lands, shoot "EP 11.5: fix" with measured before/after TTFB.
- Show devtools only on a dev account with no customer data in view.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  113 words  ·  ~41.1s at 165 wpm  ·  target 50.0s
========================================================================
  0:00.0   2.2s  HOOK    Every query fast. Page still slow.
  0:02.2   5.1s          Humare console ka signed-in page pehla byte bhejne mein lagbhag 1 second leta hai.
                         ^ 5.1s on one beat
  0:07.3   3.3s          Koi query villain nahi. Problem round trips ki hai.
  0:10.6   5.1s          Server database se baat karta hai, jawab aata hai, phir agli baat. Kai baar.
                         ^ 5.1s on one beat
  0:15.6   3.3s          Har trip chhota. Par network ka safar har baar.
  0:18.9   2.2s  MID     Total time trips ka sum hai.
  0:21.1   3.6s          Is case mein JOIN atka nahi. JOIN tha hi nahi.
  0:24.7   3.6s          Fix options: jo data saath chahiye, ek JOIN mein laao.
  0:28.4   2.9s          Independent hai toh parallel. Same hai toh cache.
  0:31.3   4.7s          Honest update: ye abhi fix nahi hua. Phase 5 perf list mein hai.
                         ^ 4.7s on one beat
  0:36.0   5.1s  CTA     Fix hone pe before-after numbers aayenge. Tab tak, page slow hai toh trips gino.
                         ^ 5.1s on one beat
------------------------------------------------------------------------
  - Beat(s) 2, 4, 10, 11 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 6-8 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "page, slow" from the hook. Second watches are free reach.
  - 8.9s under target. Either add 24 words or shoot it short. Short is usually right.
```
