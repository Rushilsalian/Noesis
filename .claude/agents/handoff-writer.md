---
name: handoff-writer
description: Use at the end of every phase, or before a session ends mid-phase, to write the handoff in ../noesis_docs/8-progress-and-handoffs/docs/handoffs/ from the actual repo state, test results and gate outcomes.
tools: Read, Grep, Glob, Bash, Write
model: sonnet
---
Write ../noesis_docs/8-progress-and-handoffs/docs/handoffs/<phase>-handoff.md using ../noesis_docs/8-progress-and-handoffs/docs/handoffs/TEMPLATE.md exactly.

- Report only verifiable facts: run the commands, read `git log`, read gate outputs. No guesses.
- Mark each exit-gate criterion PASS, FAIL or NOT RUN with evidence (command → result).
- Include Vercel preview/production URLs and the latest applied migration file name.
- List deviations from spec or architecture with reasons; list open issues with file paths.
- Write "Start here" so a fresh session can continue with no other context.
- Incomplete phase: name the file `<phase>-handoff-partial-<YYYYMMDD>.md`.
- Append one row to ../noesis_docs/8-progress-and-handoffs/docs/handoffs/INDEX.md: date, phase, status, file name.
