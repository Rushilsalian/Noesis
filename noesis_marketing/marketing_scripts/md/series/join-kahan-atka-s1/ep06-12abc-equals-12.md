# EP 06 · MySQL says '12abc' = 12 (our case)

**Season 2: humare apne cases** · **Database:** MySQL · **Target:** 50s · **CTA:** Follow for EP 07
**Source:** `packages/query-engine/src/compiler/dialects.ts` → `tenantPredicate()` (the MySQL integer branch and its comment)

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **63 OK** ✅ | #3 Nobody Tells You | MySQL mein '12abc' = 12. Not a joke. | '12abc' = 12 → TRUE |
| 44 WEAK | #8 Insider Leak | Humare tenant filter mein 1 line extra kyun hai? Ye bug. | WHY 1 EXTRA LINE? |
| 30 WEAK | #14 The Callout | MySQL wale, VARCHAR ko integer se compare karna band karo. | MYSQL DEVS: STOP |

## Script

```script
MySQL mein '12abc' = 12. Not a joke.
VARCHAR ko integer se compare karo, MySQL string ko number bana deta hai.
'12abc' ban jaata hai 12. Match.
Humare liye ye serious tha. Embed har query pe tenant filter lagata hai.
Tenant column VARCHAR, value integer? Tenant 12 ki query mein '12abc' ki rows aa sakti thi.
Yaani ek customer ko doosre ka data. Worst case.
Isliye filter ke do hisse hain.
Pehla: normal equality, index ke liye.
Doosra: binary cast, byte by byte. '12abc' aur 12 ab match nahi.
JOIN pe bhi same lesson: key ka type dono taraf same.
Aur string ko number banaya, toh EP 01 wala index bhi gaya.
Agla case: 'acme' aur 'ACME '. Tab tak, '12abc' yaad rakhna.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SCR]` MySQL prompt: `SELECT '12abc' = 12;` → `1` | **'12abc' = 12 → TRUE** |
| sting | `[TXT]` | JOIN KAHAN ATKA? · S2 EP 06 |
| 2 | `[OTS]` | STRING → NUMBER |
| 3 | `[TXT]` '12abc' morphing into 12 | '12abc' → 12 |
| 4 | `[OTS]` | EVERY EMBED QUERY: TENANT FILTER |
| 5 | `[TXT]` tenant 12's dashboard showing a row from '12abc' (mock) | WRONG TENANT ROW 😱 |
| 6 | `[SIL]` | CROSS-TENANT = WORST CASE |
| 7 | `[SCR]` `dialects.ts` (only the predicate lines, zoomed) | 2-PART FILTER |
| 8 | `[ZM]` on first term | PART 1: INDEX |
| 9 | `[ZM]` on `cast(... as binary)` | PART 2: EXACT BYTES |
| 10 | `[OTS]` | JOIN KEYS: SAME TYPE |
| 11 | `[TXT]` "EP 01" callback card | INDEX GONE TOO |
| 12 | `[SIL]` | NEXT: 'acme' = 'ACME '? |

## Demo setup (MySQL 8)

```sql
SELECT '12abc' = 12;                          -- 1 (with a truncation warning)
CREATE TABLE t (tenant varchar(20), v int, INDEX (tenant));
INSERT INTO t VALUES ('12', 1), ('12abc', 2);
SELECT * FROM t WHERE tenant = 12;            -- both rows
SELECT * FROM t WHERE tenant = 12 AND CAST(tenant AS binary) = CAST(12 AS binary);  -- only '12'
EXPLAIN SELECT * FROM t WHERE tenant = 12;    -- index not used for the comparison
```

## Accuracy notes

- Say "aa **sakti thi**" (could have), not "aayi thi". The code comment documents the MySQL behaviour and the guard. There is no record of a real cross-tenant leak, and the script must not imply one.
- Show only the few lines of `tenantPredicate()`. Fine to show: the repo is public and the guard is the point. Don't show connection code or env names.
- The binary cast comparison is about correctness (fail closed). The index point (string-to-number conversion disables the index) is general MySQL behaviour, linked back to EP 01.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  122 words  ·  ~44.4s at 165 wpm  ·  target 50.0s
========================================================================
  0:00.0   2.5s  HOOK    MySQL mein '12abc' = 12. Not a joke.
  0:02.5   4.7s          VARCHAR ko integer se compare karo, MySQL string ko number bana deta hai.
                         ^ 4.7s on one beat
  0:07.3   2.2s          '12abc' ban jaata hai 12. Match.
  0:09.4   4.7s          Humare liye ye serious tha. Embed har query pe tenant filter lagata hai.
                         ^ 4.7s on one beat
  0:14.2   5.8s          Tenant column VARCHAR, value integer? Tenant 12 ki query mein '12abc' ki rows aa sakti thi.
                         ^ 5.8s on one beat
  0:20.0   3.3s  MID     Yaani ek customer ko doosre ka data. Worst case.
  0:23.3   2.2s          Isliye filter ke do hisse hain.
  0:25.4   2.2s          Pehla: normal equality, index ke liye.
  0:27.6   4.4s          Doosra: binary cast, byte by byte. '12abc' aur 12 ab match nahi.
                         ^ 4.4s on one beat
  0:32.0   4.0s          JOIN pe bhi same lesson: key ka type dono taraf same.
  0:36.0   4.4s          Aur string ko number banaya, toh EP 01 wala index bhi gaya.
                         ^ 4.4s on one beat
  0:40.4   4.0s  CTA     Agla case: 'acme' aur 'ACME '. Tab tak, '12abc' yaad rakhna.
------------------------------------------------------------------------
  - Beat(s) 2, 4, 5, 9, 11 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "'12abc'" from the hook. Second watches are free reach.
  - 5.6s under target. Either add 15 words or shoot it short. Short is usually right.
```
