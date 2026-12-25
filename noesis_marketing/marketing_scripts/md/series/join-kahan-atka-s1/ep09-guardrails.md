# EP 09 · When your JOIN explodes on a customer's database (our case)

**Season 2: humare apne cases** · **Database:** PostgreSQL, SQL Server, MySQL · **Target:** 50s · **CTA:** Follow for EP 10
**Source:** `packages/query-engine/src/connectors/postgres.ts` (`BEGIN READ ONLY` + transaction-local `statement_timeout`), `connectors/mssql.ts` (`streamRequest`: cancel at `maxRows + 1` rows or the byte budget, plus a deadline that calls `req.cancel()`), CLAUDE.md rule 9.

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **55 OK** ✅ | #2 Negative Command | Never run dashboard queries without a timeout. | NO TIMEOUT = NO |
| 46 WEAK | #8 Insider Leak | Tumhara database humse connect hai. Humne 3 brakes lagaye hain. | 3 BRAKES |
| 29 WEAK | #21 Mid-Sentence Start | …aur ek dashboard ne customer ka production DB slow kar diya. | 1 DASHBOARD. PROD SLOW. |

## Script

```script
Never run dashboard queries without a timeout.
Embed customer ke database se read-only connect hota hai. EP 02 wala JOIN kahin bhi ho sakta hai.
4 million rows, har dashboard, har customer. Production DB ro dega.
Isliye teen brakes.
Brake 1: Postgres pe har query BEGIN READ ONLY mein. Write possible hi nahi.
Brake 2: har transaction ka apna statement_timeout.
Brake 3: row cap. SQL Server pe limit cross, request cancel.
Upar se ek deadline, agar driver khud na ruke.
Brakes database bachate hain. JOIN fix nahi karte.
Fix wahi: aggregate first, sahi index, sahi types.
Customer databases pe query chalate ho? Ye teen copy karo.
Agla case: ek timeout jo query tak pahuncha hi nahi.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **NO TIMEOUT = NO** |
| sting | `[TXT]` | JOIN KAHAN ATKA? · S2 EP 09 |
| 2 | `[OTS]` | READ-ONLY CONNECTION |
| 3 | `[TXT]` "EP 02" callback, 4,000,000 counter | 4M ROWS × EVERY CUSTOMER |
| 4 | `[OTS]` | 3 BRAKES |
| 5 | `[SCR]` `BEGIN READ ONLY` line from `postgres.ts` | 1: READ ONLY |
| 6 | `[SCR]` `set_config('statement_timeout', ..., true)` line | 2: TIMEOUT PER QUERY |
| 7 | `[SCR]` `streamRequest(req, q.sql, o.maxRows)` | 3: ROW CAP + CANCEL |
| 8 | `[ZM]` on `withDeadline(..., () => req.cancel())` | + DEADLINE |
| 9 | `[OTS]` | BRAKES ≠ FIX |
| 10 | `[TXT]` EP 01 / 02 / 08 thumbnails | FIX: TYPES, CTE, INDEX |
| 11 | `[HND]` | COPY THESE 3 |
| 12 | `[SIL]` | NEXT: NOT THE JOIN |

## Accuracy notes

- Every brake is in the code today: read-only transaction and transaction-local timeout (Postgres), streaming with a row/byte budget and cancel (SQL Server), MySQL streaming with `maxRows` (`mysql.ts`). Don't claim a specific timeout value on screen unless you read it from config at recording time.
- "Customer ka production DB slow kar diya" (hook 3) is hypothetical. Only use it as a question/what-if, never as something that happened.
- Show code lines only, no env names, hosts or secrets.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  117 words  ·  ~42.5s at 165 wpm  ·  target 50.0s
========================================================================
  0:00.0   2.5s  HOOK    Never run dashboard queries without a timeout.
  0:02.5   3.3s          Embed customer ke database se read-only connect hota hai.
  0:05.8   3.3s          EP 02 wala JOIN kahin bhi ho sakta hai.
  0:09.1   4.0s          4 million rows, har dashboard, har customer. Production DB ro dega.
  0:13.1   1.1s          Isliye teen brakes.
  0:14.2   5.1s          Brake 1: Postgres pe har query BEGIN READ ONLY mein. Write possible hi nahi.
                         ^ 5.1s on one beat
  0:19.3   2.9s  MID     Brake 2: har transaction ka apna statement_timeout.
  0:22.2   4.0s          Brake 3: row cap. SQL Server pe limit cross, request cancel.
  0:26.2   3.3s          Upar se ek deadline, agar driver khud na ruke.
  0:29.4   2.9s          Brakes database bachate hain. JOIN fix nahi karte.
  0:32.4   2.9s          Fix wahi: aggregate first, sahi index, sahi types.
  0:35.3   3.6s          Customer databases pe query chalate ho? Ye teen copy karo.
  0:38.9   3.6s  CTA     Agla case: ek timeout jo query tak pahuncha hi nahi.
------------------------------------------------------------------------
  - Beat 1 has no number and no name in it. Hooks without something checkable are the ones that get scrolled.
  - Beat(s) 6 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 9-11 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "timeout" from the hook. Second watches are free reach.
  - 7.5s under target. Either add 20 words or shoot it short. Short is usually right.
```
