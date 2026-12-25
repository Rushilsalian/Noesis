# EP 07 · 'acme' = 'ACME ' (collations, our case)

**Season 2: humare apne cases** · **Database:** SQL Server, MySQL, PostgreSQL · **Target:** 50s · **CTA:** Follow for EP 08
**Source:** `packages/query-engine/src/compiler/dialects.ts` → `tenantPredicate()` (string branch and its doc comment)

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| 39 WEAK | #22 Contrarian Flip | 'acme' aur 'ACME ' alag hain. Database bolta hai: same. | 'acme' = 'ACME ' ✅?! |
| **52 OK** ✅ | #3 Nobody Tells You | Nobody tells you: tumhara JOIN case-insensitive hai. | YOUR JOIN IGNORES CASE |
| 44 WEAK | #8 Insider Leak | Humara string tenant filter 2 checks kyun karta hai? | WHY 2 CHECKS? |

## Script

```script
Nobody tells you: tumhara JOIN case-insensitive hai.
'acme' aur 'ACME '. Database ke liye dono same. Kyunki a aur A barabar.
Aur SQL Server equals mein peeche ke spaces ignore karta hai.
JOIN mein matlab: galat matches, duplicates, galat totals.
Tenant filter mein matlab: kisi aur company ka data.
SQL Server aur MySQL ke defaults case-insensitive hain. Rare nahi hai.
Isliye Embed ka string tenant filter do checks karta hai.
Pehla: normal equals, index ke liye.
Doosra: exact bytes. Postgres mein collate C, baaki mein binary cast.
Match tabhi, jab byte by byte same.
Apne JOIN keys ke liye decide karo: case-insensitive ya exact.
Agla case: tenant-first index. Tab tak, apna JOIN check karo.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **YOUR JOIN IGNORES CASE** |
| sting | `[TXT]` | JOIN KAHAN ATKA? · S2 EP 07 |
| 2 | `[SCR]` SQL Server: `SELECT IIF('acme' = 'ACME ', 1, 0)` → 1 | 'acme' = 'ACME ' ✅?! |
| 3 | `[TXT]` 'ACME␣' with the space highlighted | TRAILING SPACE IGNORED |
| 4 | `[SCR]` join result with duplicate customer rows | DUPLICATES + WRONG TOTALS |
| 5 | `[SIL]` | WRONG TENANT DATA |
| 6 | `[SCR]` `SELECT SERVERPROPERTY('Collation')` → `..._CI_AS` | CI = DEFAULT |
| 7 | `[OTS]` | 2 CHECKS IN EMBED |
| 8 | `[ZM]` | 1: INDEX-FRIENDLY |
| 9 | `[SCR]` the three dialect lines from `tenantPredicate()` | 2: EXACT BYTES |
| 10 | `[HND]` | BYTE = BYTE |
| 11 | `[OTS]` | DECIDE. DON'T DEFAULT. |
| 12 | `[SIL]` | NEXT: TENANT-FIRST INDEX |

## Demo setup

```sql
-- SQL Server (default CI collation)
SELECT IIF('acme' = 'ACME ', 1, 0);                                   -- 1
SELECT IIF(CAST(N'acme' AS varbinary(100)) = CAST(N'ACME ' AS varbinary(100)), 1, 0);   -- 0
-- MySQL 8: default utf8mb4_0900_ai_ci
SELECT 'acme' = 'ACME';                                               -- 1
-- PostgreSQL: 'acme' = 'ACME' is false by default; collate "C" makes byte comparison explicit
```

## Accuracy notes

- **Trailing spaces:** SQL Server ignores trailing spaces in `=` for all collations (ANSI padding). MySQL 8's default `utf8mb4_0900_ai_ci` is **NO PAD**, but older `*_general_ci` collations are PAD SPACE. So beat 3 names SQL Server only.
- **Case:** SQL Server's usual install default (`SQL_Latin1_General_CP1_CI_AS`) and MySQL 8's default are case-insensitive. PostgreSQL's default `text` comparison is case-sensitive. Beat 6 says "SQL Server aur MySQL" for that reason.
- The two-check design and its reason (`'acme' = 'ACME '`) are written in the code comment. Say "isliye" (that's why), not "humare saath hua" (it happened to us). There is no record of an incident.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  114 words  ·  ~41.5s at 165 wpm  ·  target 50.0s
========================================================================
  0:00.0   2.5s  HOOK    Nobody tells you: tumhara JOIN case-insensitive hai.
  0:02.5   5.1s          'acme' aur 'ACME '. Database ke liye dono same. Kyunki a aur A barabar.
                         ^ 5.1s on one beat
  0:07.6   4.0s          Aur SQL Server equals mein peeche ke spaces ignore karta hai.
  0:11.6   2.9s          JOIN mein matlab: galat matches, duplicates, galat totals.
  0:14.6   3.3s          Tenant filter mein matlab: kisi aur company ka data.
  0:17.8   4.0s  MID     SQL Server aur MySQL ke defaults case-insensitive hain. Rare nahi hai.
  0:21.8   3.6s          Isliye Embed ka string tenant filter do checks karta hai.
  0:25.4   2.2s          Pehla: normal equals, index ke liye.
  0:27.6   4.0s          Doosra: exact bytes. Postgres mein collate C, baaki mein binary cast.
  0:31.6   2.5s          Match tabhi, jab byte by byte same.
  0:34.2   3.6s          Apne JOIN keys ke liye decide karo: case-insensitive ya exact.
  0:37.8   3.6s  CTA     Agla case: tenant-first index. Tab tak, apna JOIN check karo.
------------------------------------------------------------------------
  - Beat 1 has no number and no name in it. Hooks without something checkable are the ones that get scrolled.
  - Beat(s) 2 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "join" from the hook. Second watches are free reach.
  - 8.5s under target. Either add 23 words or shoot it short. Short is usually right.
```
