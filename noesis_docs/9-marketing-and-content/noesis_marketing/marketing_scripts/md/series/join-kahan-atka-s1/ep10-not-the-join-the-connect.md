# EP 10 · It wasn't the JOIN, it was the connect (our case)

**Season 2: humare apne cases** · **Database:** PostgreSQL (serverless) · **Target:** 45s · **CTA:** Follow for EP 11
**Source:** `docs/handoffs/phase-4.5-handoff.md`: "embed-build-dashboard e2e fails: 5 s pg connect timeout | Medium (pre-existing) | `packages/query-engine/src/connectors/postgres.ts` (`connectionTimeoutMillis: 5_000`)". The value is still `5_000` in the code today.

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **51 OK** ✅ | #15 The Flop Record | Timeout aaya. Par 0 queries chali. | TIMEOUT. 0 QUERIES RAN. |
| 80 STRONG | #2 Negative Command | Stop blaming the JOIN. Pehle dekho timeout kahan hua. | WHICH TIMEOUT? |
| 81 STRONG | #3 Nobody Tells You | Nobody tells you: timeout ke 2 type hote hain. | 2 KINDS OF TIMEOUT |

## Script

```script
Timeout aaya. Par 0 queries chali.
Humara apna end-to-end test. Dashboard banao, chart dekho. Fail.
Pehla shak? JOIN slow hai. Index missing. Classic.
Error dhyan se padha. Timeout query ka nahi, connection ka tha.
Connect hone ke liye 5 second the. Connection bana hi nahi.
Query timeout aur connect timeout, alag cheezein.
Ek bolta hai query lambi chal rahi. Doosra bolta hai darwaza hi nahi khula.
Serverless pe common: cold start, naya connection, TLS, network.
Lesson: dono alag log karo, warna galat cheez optimise karoge.
Humare engine mein alag codes hain: query_timeout aur datasource_unreachable. Test abhi open hai.
Agla case: fast queries, slow page. Har timeout JOIN nahi hota.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SCR]` red test run (Playwright report, no secrets) | **TIMEOUT. 0 QUERIES RAN.** |
| sting | `[TXT]` | JOIN KAHAN ATKA? · S2 EP 10 |
| 2 | `[OTS]` | OUR OWN E2E TEST |
| 3 | `[SIL]` | "JOIN SLOW HOGA" |
| 4 | `[ZM]` on the error message: connect timeout | NOT QUERY. CONNECT. |
| 5 | `[SCR]` `connectionTimeoutMillis: 5_000` | 5 SEC TO CONNECT |
| 6 | `[TXT]` two clocks: CONNECT / QUERY | 2 DIFFERENT TIMEOUTS |
| 7 | `[TXT]` closed door vs long queue | DOOR vs QUEUE |
| 8 | `[TXT]` cold start → connect → TLS → query | BEFORE THE 1ST QUERY |
| 9 | `[HND]` | LOG THEM SEPARATELY |
| 10 | `[OTS]` | STILL OPEN. TRACKING IT. |
| 11 | `[SIL]` | NEXT: FAST QUERIES, SLOW PAGE |

## Accuracy notes

- The handoff records the failure and the 5 s connect timeout. It does **not** record the root cause (cold start vs network vs pool). Beat 8 lists *possible* causes on serverless. Don't say which one it was.
- Beat 10 says the item is still open. Check `docs/handoffs/` before recording; if it has been fixed, change the line and say what fixed it.
- Verified: `connectors/errors.ts` maps query cancellation/timeouts to `query_timeout` (Postgres `57014`, MySQL `ER_QUERY_TIMEOUT`, SQL Server `RequestError` `ETIMEOUT`) and connection failures to `datasource_unreachable`. The connect limit is `connectionTimeoutMillis` and the query limit is the per-transaction `statement_timeout`, both in `postgres.ts`.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  111 words  ·  ~40.4s at 165 wpm  ·  target 50.0s
========================================================================
  0:00.0   2.2s  HOOK    Timeout aaya. Par 0 queries chali.
  0:02.2   3.3s          Humara apna end-to-end test. Dashboard banao, chart dekho. Fail.
  0:05.5   2.9s          Pehla shak? JOIN slow hai. Index missing. Classic.
  0:08.4   4.0s          Error dhyan se padha. Timeout query ka nahi, connection ka tha.
  0:12.4   4.0s          Connect hone ke liye 5 second the. Connection bana hi nahi.
  0:16.4   2.5s          Query timeout aur connect timeout, alag cheezein.
  0:18.9   5.1s  MID     Ek bolta hai query lambi chal rahi. Doosra bolta hai darwaza hi nahi khula.
                         ^ 5.1s on one beat
  0:24.0   3.3s          Serverless pe common: cold start, naya connection, TLS, network.
  0:27.3   3.6s          Lesson: dono alag log karo, warna galat cheez optimise karoge.
  0:30.9   5.5s          Humare engine mein alag codes hain: query_timeout aur datasource_unreachable. Test abhi open hai.
                         ^ 5.5s on one beat
  0:36.4   4.0s  CTA     Agla case: fast queries, slow page. Har timeout JOIN nahi hota.
------------------------------------------------------------------------
  - Beat(s) 7, 10 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "queries, timeout" from the hook. Second watches are free reach.
  - 9.6s under target. Either add 26 words or shoot it short. Short is usually right.
```
