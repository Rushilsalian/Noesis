# Series: "Ek WHERE Clause Door" (One WHERE clause away)

Every multi-tenant SaaS is one forgotten WHERE clause away from showing one customer another customer's data. This series follows a founder from "dashboard kab aayega?" to shipping customer dashboards safely, and ends with Embed.

Same anonymous founder and back-of-head framing as the launch reels (shot codes in `../../README.md`). Unlike **JOIN kahan atka?**, this is a story series: it is allowed to sell, but it earns that by spending three episodes on the problem first.

## The arc

| # | File | Arc | Episode | Hook score | Length |
|---|---|---|---|---|---|
| 01 | [ep01-woh-call.md](ep01-woh-call.md) | Intro | Woh call (intro) | 52 | 37.5 s |
| 02 | [ep02-do-hafte-ka-dashboard.md](ep02-do-hafte-ka-dashboard.md) | Problem statement | Do hafte ka dashboard | 80 | 40.0 s |
| 03 | [ep03-galat-tenant-galat-data.md](ep03-galat-tenant-galat-data.md) | Problem: the danger | Galat tenant, galat data | 52 | 43.6 s |
| 04 | [ep04-filter-server-lagayega.md](ep04-filter-server-lagayega.md) | Embed resolving | Filter server lagayega (Embed enters) | 52 | 42.2 s |
| 05 | [ep05-clinic-chain.md](ep05-clinic-chain.md) | Use case: clinic software | Excel band, dashboard chalu (use case 1) | 80 | 36.0 s |
| 06 | [ep06-developer-ka-din.md](ep06-developer-ka-din.md) | Use case: integration | Developer ka din (use case 2) | 51 | 38.2 s |
| 07 | [ep07-where-clause-ab-bhi-hai.md](ep07-where-clause-ab-bhi-hai.md) | Ending | WHERE clause ab bhi hai (finale) | 51 | 34.5 s |

## Recurring format

| Part | Time | What happens |
|---|---|---|
| Hook | 0–3 s | One claim, card up from frame 1. |
| Sting | after beat 1 | 0.5 s title card **EK WHERE CLAUSE DOOR · EP 0X**, same sound every episode. |
| Story | ~3–40 s | One idea per beat, frame changes every beat. |
| Tease | last beat | "Agla episode: …" plus an echo of the hook (the loop). |

**Length:** every script times at 34–46 s at 165 wpm (target 45 s). Hooks were scored with `hookscore.py`; the scorer is English-keyword based and under-scores Hinglish, so a 50–60 here reads stronger on camera than the number says.

## Posting

- Post the 7 episodes over 3–4 weeks, 2 a week, in order. Each episode teases the next, so if you change the order, change the tease.
- Episodes 01–03 contain no product demo on purpose. Don't cut them: they are the reason 04–07 feel earned.
- Pin episode 01 to the series highlight and use one cover template for all 7 (series name, EP number, one-word theme).
- Run it after or alongside **Legacy ka Bhoot**; the two finales point at each other.

## Rules

- Every scene with a company, customer or incident is constructed. Never say "humare customer ke saath hua".
- Record against dummy demo databases and the demo workspace only. Blur keys, tokens, hostnames and workspace ids.
- Each episode has *Accuracy notes*. Re-read them on shoot day; some depend on things that may change (install method, MCP status, pricing).
