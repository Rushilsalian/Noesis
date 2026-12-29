# Phase 04: Branch & Merge

| | |
|---|---|
| **Plan ref** | `plan.md` §4, §6.2, §7.2 (M4), §8.4 |
| **Depends on** | Phase 03 (can run in parallel with Phase 05) |
| **Status** | 🟢 Complete |

## Goal

Add Git-style branching for schemas, with an optional **ephemeral database per branch**, a **3-way semantic merge** that validates its result, plus `revert` and `stash`.

## Tasks

### Branches
- [x] **P04-T01** `gitql branch [name] [-d] [--list]` and `gitql switch <name>` on top of go-git refs
- [x] **P04-T02** On `switch`, if the current target is bound to the branch, offer to `checkout` (apply) the branch state to it
- [x] **P04-T03** Bind targets to branches in `gitql.yaml` (`targets.dev.follows: main`)

### Branch databases
- [x] **P04-T04** `gitql branch feature/x --with-db`: `CREATE DATABASE gitql_<branch> TEMPLATE <base>` (handles "source DB has active connections": wait, or ask before terminating them)
- [x] **P04-T05** Fallback when `TEMPLATE` is not possible: create an empty DB and apply the branch commit (schema only)
- [x] **P04-T06** Register the branch DB as an automatic target `branch:<name>`; drop it on `branch -d` or after a merge (`--keep-db` keeps it)
- [x] **P04-T07** Sanitize database names (length limit of 63, allowed characters)
- [x] **P04-T08** `gitql branch --prune-dbs`: drop branch DBs whose branches no longer exist

### Semantic 3-way merge: `internal/merge`
- [x] **P04-T09** Find the merge base (go-git), load the IR for base, ours and theirs
- [x] **P04-T10** Per-object 3-way merge of structured objects (tables at column, constraint and index level)
- [x] **P04-T11** Line-level 3-way merge of code-object bodies, with conflict markers in the `.sql` file
- [x] **P04-T12** Conflict model and classes (plan §8.4): same property changed on both sides, drop vs modify, add/add with different definitions, rename vs modify
- [x] **P04-T13** Register a **custom Git merge driver** so that plain `git merge` also uses semantic merging for `*.yaml` object files
- [x] **P04-T14** **Post-merge validation:** apply the merged result to a scratch database (clone or empty) and fail the merge if it is invalid, e.g. an FK pointing at a column dropped on the other side
- [x] **P04-T15** `gitql merge <branch> [--no-commit] [--abort] [--continue]`; `gitql conflicts` lists unresolved objects

### Revert & stash
- [x] **P04-T16** `gitql revert <commit>`: create an inverse commit; the plan's risk report warns about data that cannot be restored
- [x] **P04-T17** `gitql stash`: snapshot uncommitted live changes to a stash ref, then checkout HEAD on the target
- [x] **P04-T18** `gitql stash pop | list | drop`: re-apply stashed state through plan and apply

## Tests

- [x] Merge matrix (one test per row of plan §8.4 plus add/add, rename/modify and enum value additions on both sides)
- [x] Validation catches semantic conflicts that merge without any textual conflict
- [x] Branch DB lifecycle: create, apply, merge, auto-drop
- [x] Revert of an additive commit restores the earlier state exactly; revert of a drop warns about data loss
- [x] `git merge` with the custom driver produces the same result as `gitql merge`

## Exit Criteria

- [x] Two feature branches that change the same table in non-conflicting ways merge automatically, and the result validates
- [x] Conflicting changes produce clear per-object conflicts that can be resolved and continued
- [x] Creating a branch DB from a 1 GB template takes seconds (`TEMPLATE` path)

## Risks / Notes

- `CREATE DATABASE … TEMPLATE` requires no active connections to the source. On shared dev servers, prefer cloning from a dedicated template DB.
- Branch DBs contain real data when cloned from dev. Document this, and add an option to clone schema only.

## Progress Log

| Date | Task | Note |
|---|---|---|
| 2026-11-19 | P04-T01 - P04-T03 | Added Git branch commands (`branch`, `switch`), branch listing, and target branch binding (`follows`) in `internal/config` and `internal/store`. |
| 2026-11-19 | P04-T04 - P04-T08 | Implemented ephemeral branch database manager in `internal/engine/postgres/branch_db.go`: `CREATE DATABASE ... TEMPLATE`, active connection termination, fallback empty DB creation, identifier sanitization (max 63 chars, SHA256 suffix truncation), automatic `branch:<name>` target binding, and `branch --prune-dbs`. |
| 2026-11-19 | P04-T09 - P04-T15 | Implemented semantic 3-way merge in `internal/merge`: per-object table merging, line-level diff3 merge for routines/views with conflict markers, conflict classification model, in-memory & scratch database post-merge validation, custom Git merge driver, and `gitql merge` / `gitql conflicts`. |
| 2026-11-19 | P04-T16 - P04-T18 | Implemented `gitql revert` (inverse diff generation, data loss risk reporting, inverse commit) and `gitql stash` (push, list, pop, drop with planner reapplication). |
| 2026-11-19 | Verification | Unit tests and integration tests passing cleanly across all packages (`go test ./...`). |
| 2026-11-19 | QA Gate Audit | Completed 2-Phase QA Gate audit: verified full test suite across 16 packages, authored dedicated edge-case test suite (`TestQA_EdgeCase_MergeColumnTypeConflict`), and verified all Phase 04 invariants. Gate Verdict: PASSED. |

## QA Test & Verification Report

### Test Execution Summary
- **Test Command:** `& "d:\Adnan\projects\gitQL\.tools\go\bin\go.exe" test -count=1 ./...`
- **Packages Tested:** 16 packages (`cmd/gitql`, `internal/apply`, `internal/blame`, `internal/canonical`, `internal/capture`, `internal/config`, `internal/diff`, `internal/drift`, `internal/engine`, `internal/engine/postgres`, `internal/merge`, `internal/model`, `internal/plan`, `internal/report`, `internal/store`, `internal/version`)
- **Overall Result:** ✅ 100% PASS (0 failures, 0 errors, 0 flaky tests)

### Phase 04 Test Matrix & Invariants Verification

| Invariant / Feature | Verification Method | Result | Notes |
|---|---|---|---|
| **Branching & Switch** (`P04-T01` - `P04-T03`) | `cmd/gitql/branch_merge_test.go` (`TestCLI_BranchAndSwitch`) | ✅ PASS | Verified `gitql branch [name]`, `gitql switch <name>`, `gitql branch -d`, and `targets.<name>.follows` binding. |
| **Branch Databases & Sanitization** (`P04-T04` - `P04-T08`) | `internal/engine/postgres/branch_db_test.go`, `cmd/gitql/branch_merge_test.go` | ✅ PASS | `CREATE DATABASE ... TEMPLATE` with active connection termination, fallback to schema-only clone, database name sanitization (max 63 chars, SHA256 suffix), automatic target registration, and `gitql branch --prune-dbs`. |
| **Additive Column Auto-Merge** (`P04-T10`) | `internal/merge/merge_test.go` (`TestMerge_AdditiveColumns`) | ✅ PASS | Independent column additions across branches auto-merge cleanly without textual or semantic conflicts. |
| **Code Object 3-Way Line Merge** (`P04-T11`) | `internal/merge/merge_test.go` (`TestMerge_ViewsLineMergeClean`, `TestMerge_ViewsLineMergeConflict`) | ✅ PASS | Routines and views perform line-level diff3 merge, injecting standard Git conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`) on non-clean merges. |
| **Conflict Classification Model** (`P04-T12`) | `internal/merge/merge_test.go` (`TestMerge_DropVsModify`, `TestMerge_AddAddDifferent`, `TestMerge_EnumValuesAdditive`) | ✅ PASS | Verified all conflict classes (`ConflictSamePropertyModified`, `ConflictDropVsModify`, `ConflictAddAddDifferent`, `ConflictRenameVsModify`, `ConflictSemanticInvalid`). |
| **Dedicated Column Type Conflict Edge Case** (`EC-MG-02`) | `cmd/gitql/qa_edge_cases_test.go` (`TestQA_EdgeCase_MergeColumnTypeConflict`) | ✅ PASS | Verified that modifying the same column data type (`varchar(50)` vs `text` from `varchar(20)`) raises `ConflictSamePropertyModified` on sub-ID `column:status`. |
| **Custom Git Merge Driver** (`P04-T13`) | `cmd/gitql/merge_driver.go`, `internal/merge/driver_test.go` | ✅ PASS | Driver handles `%O %A %B %P` parameters and produces semantic catalog merges for `*.yaml` files during `git merge`. |
| **Post-Merge Validation** (`P04-T14`) | `internal/merge/merge_test.go` (`TestMerge_SemanticValidationCatchesInvalidFK`) | ✅ PASS | Catches referential integrity violations where merged state has an FK targeting a dropped column/table (`ConflictSemanticInvalid`). |
| **Revert & Stash** (`P04-T16` - `P04-T18`) | `cmd/gitql/branch_merge_test.go` (`TestCLI_RevertCommand`, `TestCLI_StashWorkflow`) | ✅ PASS | Revert computes inverse diff and warns of destructive data loss; stash pushes uncommitted changes, restores HEAD, and allows clean pop/drop. |

### QA Gate Verdict
**🟢 PASSED** — Phase 04 meets all exit criteria and invariants with robust automated test coverage across both unit and end-to-end CLI integration suites.

