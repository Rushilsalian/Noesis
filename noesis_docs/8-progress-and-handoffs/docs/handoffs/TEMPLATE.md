# <Phase> handoff — <phase name>

- **Date:** YYYY-MM-DD
- **Status:** COMPLETE | PARTIAL | BLOCKED
- **Branch / last commit:** `<branch>` @ `<short sha>`
- **Vercel:** preview `<url>` · production `<url or n/a>`
- **Latest migration applied:** `<file name or none>`

## 1. Summary
2–4 sentences: what this phase delivered and whether the exit gate passed.

## 2. Exit gate results
| Criterion (from the phase prompt) | Result | Evidence (command → output) |
|---|---|---|
| | PASS / FAIL / NOT RUN | |

## 3. What was built
| Area | Files / paths | Notes |
|---|---|---|

## 4. Database changes
| Object (`noesis_…`) | Type | RLS / policies |
|---|---|---|

## 5. Decisions made
| Decision | Why | Alternatives rejected |
|---|---|---|

## 6. Deviations from spec or architecture
| Deviation | Reason | Doc updated? |
|---|---|---|

## 7. Tests and reviews
- Unit: `<command>` → `<counts>`
- E2E: `<command>` → `<counts>`
- RLS / security tests: `<counts>`
- code-reviewer: `<verdict>` · security-reviewer: `<verdict or n/a>`

## 8. Environment variables
Names only (never values), where set (local / preview / production).

## 9. Open issues and known bugs
| Issue | Severity | Location | Suggested fix |
|---|---|---|---|

## 10. How to run
```bash
# exact commands to run and verify this phase locally
```

## 11. Start here (next session)
1. Read `CLAUDE.md`, this file, then `prompts/<next phase>.md`.
2. First task: …
3. Watch out for: …
