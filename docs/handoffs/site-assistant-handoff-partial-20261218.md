# Site assistant handoff — Ask Noesis (P1 + P2 + search-coverage follow-up)

- **Date:** 2026-12-18
- **Status:** PARTIAL (P1 and P2 merged and deployed with the flag off; coverage follow-up on PR #21 not merged; production enable blocked on founder decisions Q5 and Q6)
- **Branch / last commit:** `feat/assistant-coverage` @ `4105bb7` (working tree clean when written; this handoff is uncommitted)
- **Vercel:** preview n/a (not looked up this session) · production `https://www.usenoesis.dev` (noesis-site; built from `usenoesis/Noesis` main, remote `noesis-org`). `git ls-remote noesis-org main` → `c4454bf` (P2), so P1 and P2 are on the deploy remote. Not re-verified in a browser; flag is off in production per the coordinator.
- **Latest migration applied:** none (this work has no database changes; latest migration in repo not touched)

## 1. Summary
Ask Noesis is a browser-only retrieval assistant on the marketing site (FAQ, chunk search with source links, install helper, docs guide, nudge). P1 (BM25) and P2 (MiniLM semantic search in a worker) are merged and deployed with `NEXT_PUBLIC_ASSISTANT` off. A coverage and matching follow-up is on open PR #21 (5 commits). Gate state: eval tests pass; budgets pass with one warning (model+runtime over the 35 MB target). The assistant is not enabled in production.

## 2. Exit gate results
| Criterion | Result | Evidence (command → output) |
|---|---|---|
| Eval suite with semantic required | PASS | `ASSISTANT_REQUIRE_SEMANTIC=1 pnpm exec vitest run apps/main-site/lib/assistant/eval --disable-console-intercept` → 4 files passed, 1 skipped (`flag-off.test.ts`, runs only on a flag-off build); 39 passed, 1 skipped |
| Original eval, BM25 recall@3 (floor 0.75) | PASS | `[eval] BM25 recall@3 = 0.880 (44/50)` |
| Original eval, semantic | NOT RUN (not printed) | The semantic original figure is not printed by the current test. Commit 303ae24 message reports 1.0; unverified here |
| Held-out 1 (dev set), BM25 | report only | `0.375 (15/40)` |
| Held-out 1, semantic (floor `MIN_SEMANTIC = 0.9`) | PASS | `0.900 (36/40)`; this is at the floor |
| Held-out 2 (no longer blind), BM25 | report only | `0.429 (21/49)`; by group lineage 6/12, embed 4/12, gitql 1/8, pricing 4/8, open-source 3/4, lab 3/5 |
| Held-out 2, semantic (floor 36/49) | PASS | `0.735 (36/49)`; by group lineage 10/12, embed 9/12, gitql 7/8, pricing 6/8, open-source 2/4, lab 2/5; at the floor |
| Budgets (`pnpm -F main-site check:assistant-budget`) | PASS with warning | Run in `apps/main-site` against the existing `.next` (BUILD_ID file dated 12:26 on 2026-12-18, four minutes before HEAD was committed, so it may not contain the review-fix commit): launcher 1.5 KB gz (limit 6), panel 13.4 KB gz (35), index.json 173.0 KB gz (200), model+runtime 36.2 MB (hard cap 45; warn: over 35 MB target) → "assistant budgets ok" |
| Flag-off build ships no assistant | NOT RUN | `flag-off.test.ts` skipped (needs a flag-off build); no flag-off build made this session |
| lint / typecheck / full `pnpm test` / e2e | NOT RUN | Not run this session |
| code-reviewer (PR #21) | Round 1 CHANGES (3 blockers), round 2 MERGE | Round 1: Lab-below-core against spec §4, install-intent regressions, held-out 2 mislabelled blind; all fixed in 4105bb7. Round 2 should-fix (python version numbers, Embed-preselect on third-party SDK/401/login-token questions) fixed in the following commit. P2 security review (PR #20): PASS. No security-sensitive area changed in #21 |

## 3. What was built
| Area | Files / paths | Notes |
|---|---|---|
| Spec | `docs/specs/site-assistant.md` | Approved 2026-12-17; precondition main @ `4759735` |
| P1 | merged `3a30ee8` (PR #18) | BM25 chat, install helper, docs guide, nudge |
| CI fix | merged `ad831d9` (PR #19) | billing guard exception, catalog SQL markers |
| P2 | merged `c4454bf` (PR #20) | Semantic search, worker, self-hosted model |
| mssql hotfix | `e6f0070` | Adds mssql extra to Lineage SQL Server commands (Q1 of the spec) |
| Model | `apps/main-site/content/assistant/model.lock.json` | `Xenova/all-MiniLM-L6-v2`, dtype q8, 384 dims, revision `751bff37182d3f1213fa05d7196b954e230abad9`, onnxruntime-web `1.31.0-dev.20260914-8d85527a0`, sha256 per file; asset version `cd76be8c` (`public/assistant/cd76be8c`) |
| Build | `apps/main-site/package.json`, `apps/main-site/turbo.json` | `@huggingface/transformers` `4.3.2` exact; `prebuild` runs `fetch-assistant-model.mjs --if-enabled` (fetches only when the flag is 1); turbo build outputs `public/assistant/*/**`, env includes `NEXT_PUBLIC_ASSISTANT` |
| Constants | `apps/main-site/lib/assistant/config.ts` | Final: B_FAQ 6, B_MIN 3, B_MIN_COVERAGE 0.6, B_FAQ_RATIO 0.6, LAB_PENALTY 0.8, T_FAQ 0.8, T_MIN 0.35, LAB_PENALTY_SEMANTIC 0.08, T_FAQ_SOFT 0.5, FAQ_CHUNK_BOOST 0.1, PRODUCT_CONTEXT_BONUS 0.05, PRODUCT_CONTEXT_GATE 0.33, PRODUCT_CONTEXT_SHARE 0.6, MODEL_READY_TIMEOUT_MS 20000, EMBED_RECIPE `v2`, TOP_K 3, MAX_QUERY_CHARS 300, DEBOUNCE_MS 150, BM25 k1 1.2 / b 0.75. T_MIN deliberately not lowered (off-topic best top-1 seen 0.27-0.32) |
| Coverage + matching (PR #21) | commits below | See below |

PR #21 commits (messages read from `git log`):
- `63f4366` blind held-out set 2 (baseline 0.62 semantic, 0.38 BM25), written before any retrieval run.
- `0592d42` FAQ coverage: 3 new FAQ entries (free-options, embed-branding, nook-what-is) and phrasings on 21 others; index regenerated. Dev set 0.625 → 0.825, original 0.94 → 0.98, held-out 2 unchanged.
- `d0c759b` held-out 2 corrections (founder-approved, logged in FIXES): two payment questions accept `/pricing#pricing-title`; payment-screenshot retention moved to out-of-scope; privacy target dropped from the training-data question since `/legal/*` is not indexed. Blind semantic after corrections 0.673 (33/49).
- `303ae24` matching: soft FAQ boost, chunks embedded as "Product: title. text" (EMBED_RECIPE v2), product-context bonus, Lab chunks after core, install-intent rule. Held-out 2 0.673 → 0.816 (40/49) per message; the later fix commit reports 36/49.
- `4105bb7` review fixes: spec §4 Lab rule restored in semantic search (`LAB_SHOW_MIN` removed), install-intent for product-less troubleshooting, product bonus only reorders chunks above T_MIN, source hash includes chunk product, FAQ chunks render as FAQ answers, held-out 2 relabelled no longer blind. Message reports dev 0.90 (36/40), original 1.0, held-out 2 36/49. Dev and held-out 2 figures match my run; 40/49 in `303ae24` was before these fixes.

## 4. Database changes
None.

## 5. Decisions made
| Decision | Why | Alternatives rejected |
|---|---|---|
| Retrieval only, install helper for three core products, transformers.js, model and runtime self-hosted | Founder, fixed in spec | Generated answers (possible later phase) |
| Held-out 1 bar lowered 0.85 → measured level, then floor raised to 0.9 after matching work | Founder decision 2026-12-18 (comment in `heldout.test.ts`); it is a regression floor because the set was tuned on | Keeping 0.85 |
| Held-out 2 corrections applied | Founder-approved, logged in FIXES | n/a |
| Do not lower T_MIN | 0.30-0.33 flipped no dev question and leaves off-topic only 0.03 margin | Lower T_MIN; FAQ answer rows; relative-score cut; larger boosts (logged in PR #21 per `303ae24`) |

## 6. Deviations from spec or architecture
| Deviation | Reason | Doc updated? |
|---|---|---|
| Held-out 1 floor below the original 0.85 bar | Founder decision (above) | Comment in `heldout.test.ts` records the history: 0.625 founder floor, then 0.95, then 0.90 after review fixes |
| Held-out 2 relabelled "no longer blind" | FAQ phrasings added later overlap it | In `heldout2.ts` / commit message |
| Model + runtime 36.2 MB vs 35 MB target | Under the 45 MB hard cap | Warning from budget script; spec not updated (not checked) |

## 7. Tests and reviews
- Unit/eval: `ASSISTANT_REQUIRE_SEMANTIC=1 pnpm exec vitest run apps/main-site/lib/assistant/eval --disable-console-intercept` → 39 passed, 1 skipped.
- Budget: see section 2.
- E2E, lint, typecheck: NOT RUN this session.
- Held-out 2 is no longer unseen, so 0.735 measures fit, not generalisation. Held-out 1 was tuned on.
- code-reviewer: round 1 CHANGES, round 2 MERGE (see gates table). Held-out 2 Lab group 2/5 is the expected cost of the spec §4 Lab rule; do not loosen the rule to raise it.

## 8. Environment variables
- `NEXT_PUBLIC_ASSISTANT` (flag; `1` enables the model fetch at prebuild and the widget). Off in production per the coordinator; set in no environment I could verify.
- `ASSISTANT_REQUIRE_SEMANTIC=1` (local test only, makes semantic evals required).

## 9. Open issues and known bugs
| Issue | Severity | Location | Suggested fix |
|---|---|---|---|
| No unseen held-out set; generalisation unmeasured | High | `apps/main-site/lib/assistant/eval/` | Write held-out set 3 from site sources before any retrieval run, as with set 2 |
| Founder decision Q5 (GTM container confirmation, privacy sentence) | Blocks prod enable | `docs/specs/site-assistant.md` | Founder answers |
| Founder decision Q6 (Lineage pricing copy) | Blocks prod enable | `docs/specs/site-assistant.md` | Founder answers |
| Content gaps: payment methods beyond UPI, commercial use, licences of Claude skills / Embed MCP server / VS Code extension, hosted Lineage app licence, Lineage free-tier limits on the site | Medium | `apps/main-site/content/` (FAQ in `content/assistant/faq.ts`) | Add site copy first, then FAQ entries |
| Remaining misses in my run: GitQL drift question routes to Lineage; "free tier", "multi tenant production app", "train on customer data", "is the code on github", Atlas questions (try map, cities, data source) mis-ranked or no-match; held-out 2 open-source 2/4, lab 2/5 | Medium | `heldout2.ts` run output | Content, then ranking |
| Model + runtime 36.2 MB, over 35 MB target | Low | `check:assistant-budget` | Trim |
| About 27 MB of unused ORT files emitted by Turbopack | Low | `apps/main-site/.next` / `public/assistant` | Exclude from output (figure from the coordinator, not measured by me) |
| SQL checker follow-up: broad no-string-sql markers added in PR #19 | Low | catalog SQL checker (from `ad831d9`) | Narrow the markers |
| Budget run may predate HEAD | Low | `apps/main-site/.next` | Rebuild with flag 1, rerun budget |
| Original-eval semantic recall not printed by any test | Low | `eval/eval.test.ts` | Add a semantic block |

## 10. How to run
```bash
pnpm install
pnpm -F main-site gen:assistant          # regenerate index; check:assistant verifies it
NEXT_PUBLIC_ASSISTANT=1 pnpm -F main-site build   # prebuild fetches the model
pnpm -F main-site check:assistant-budget
ASSISTANT_REQUIRE_SEMANTIC=1 pnpm exec vitest run apps/main-site/lib/assistant/eval --disable-console-intercept
```

## 11. Start here (next session)
1. Read `CLAUDE.md`, this file, `docs/specs/site-assistant.md`, and the PR #21 description.
2. First task: decide PR #21 (open, not merged). Then, to deploy, the founder must run `git push noesis-org origin/main:main` after merging to main (Vercel builds from `usenoesis/Noesis` main; `origin/main` and `noesis-org/main` are both `c4454bf` now).
3. Next: get Q5 and Q6 answered, fill the content gaps, write held-out set 3, then enable `NEXT_PUBLIC_ASSISTANT=1` in production and redeploy.
4. Watch out for: the eval sets are tuned (held-out 1, 2), so do not read their scores as generalisation; floors sit exactly at current scores so any ranking change will fail them; the flag-off test needs a flag-off build.
