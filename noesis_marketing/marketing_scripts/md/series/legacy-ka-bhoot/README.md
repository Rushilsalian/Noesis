# Series: "Legacy ka Bhoot" (The ghost in your legacy database)

Every company has a ghost in its database: stored procedures nobody understands, written by someone who left. This series tells that horror story in 7 episodes and ends with Lineage turning the ghost into a map.

Same anonymous founder and back-of-head framing as the launch reels (shot codes in `../../README.md`). Unlike **JOIN kahan atka?**, this is a story series: it is allowed to sell, but it earns that by spending three episodes on the problem first.

## The arc

| # | File | Arc | Episode | Hook score | Length |
|---|---|---|---|---|---|
| 01 | [ep01-har-database-mein-bhoot.md](ep01-har-database-mein-bhoot.md) | Intro | Har database mein ek bhoot hai | 80 | 35.6 s |
| 02 | [ep02-kisne-likha-kyun-likha.md](ep02-kisne-likha-kyun-likha.md) | Problem statement | Kisne likha? Kyun likha? | 51 | 38.5 s |
| 03 | [ep03-ek-rename-teen-reports.md](ep03-ek-rename-teen-reports.md) | Problem: the cost | Ek rename, teen reports dead | 55 | 44.0 s |
| 04 | [ep04-bhoot-ka-naksha.md](ep04-bhoot-ka-naksha.md) | Lineage resolving | Bhoot ka naksha (Lineage enters) | 52 | 45.5 s |
| 05 | [ep05-rename-se-pehle-impact.md](ep05-rename-se-pehle-impact.md) | Use case: safe change | Rename se pehle impact (use case 1) | 86 | 40.4 s |
| 06 | [ep06-pehla-din-zero-panic.md](ep06-pehla-din-zero-panic.md) | Use cases: onboarding, audit, migration | Pehla din, zero panic (use case 2) | 51 | 38.2 s |
| 07 | [ep07-bhoot-dikhta-hai.md](ep07-bhoot-dikhta-hai.md) | Ending | Bhoot jaata nahi, dikhta hai (finale) | 52 | 37.8 s |

## Recurring format

| Part | Time | What happens |
|---|---|---|
| Hook | 0–3 s | One claim, card up from frame 1. |
| Sting | after beat 1 | 0.5 s title card **LEGACY KA BHOOT · EP 0X**, same sound every episode. |
| Story | ~3–40 s | One idea per beat, frame changes every beat. |
| Tease | last beat | "Agla episode: …" plus an echo of the hook (the loop). |

**Length:** every script times at 34–46 s at 165 wpm (target 45 s). Hooks were scored with `hookscore.py`; the scorer is English-keyword based and under-scores Hinglish, so a 50–60 here reads stronger on camera than the number says.

## Posting

- Post the 7 episodes over 3–4 weeks, 2 a week, in order. Each episode teases the next, so if you change the order, change the tease.
- Episodes 01–03 contain no product demo on purpose. Don't cut them: they are the reason 04–07 feel earned.
- Pin episode 01 to the series highlight and use one cover template for all 7 (series name, EP number, one-word theme).
- Run it after or alongside **Ek WHERE Clause Door**; the two finales point at each other.

## Rules

- Every scene with a company, customer or incident is constructed. Never say "humare customer ke saath hua".
- Record against dummy demo databases and the demo workspace only. Blur keys, tokens, hostnames and workspace ids.
- Each episode has *Accuracy notes*. Re-read them on shoot day; some depend on things that may change (install method, MCP status, pricing).
