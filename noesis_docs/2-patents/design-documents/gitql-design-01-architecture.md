# Design 01: System Architecture

| | |
|---|---|
| **Plan ref** | `plan.md` §2, §5; `comparisonTech.md` §7, §9 |
| **Used by phases** | All. Phase 00 sets up the package layout, and Phases 01–06 fill it in. |
| **Related designs** | [02 Object Model](design-02-object-model-ir.md) · [03 Repo Format](design-03-repo-format.md) · [04 State Store](design-04-state-store-schema.md) · [05 Team Server](design-05-team-server-schema.md) · [06 Case Studies](design-06-case-studies-edge-cases.md) |

This document defines **how GitQL is built**: its layers, components, contracts, data flows, consistency guarantees, error model and deployment topologies. `plan.md` §5 gives the overview; this document is the detailed version that code reviews should be checked against.

---

## 1. Architecture Decisions (ADR Log)

| ADR | Decision | Status | Rationale |
|---|---|---|---|
| ADR-01 | Go with `CGO_ENABLED=0`, a single static binary | Accepted | `comparisonTech.md` §9 |
| ADR-02 | **Introspection-first**: the catalog is the source of truth, and SQL is parsed only to enrich | Accepted | `plan.md` §2, `comparisonTech.md` §7.1 |
| ADR-03 | **State-based model** plus hand-written migration scripts as an escape hatch | Accepted | `plan.md` §2 |
| ADR-04 | **Use the system `git` CLI behind a `RepoStore` port.** `go-git` is an optional fallback adapter. | **Proposed** (replaces the `go-git` choice in `plan.md` §3.1) | `comparisonTech.md` §7.3. `plan.md` still lists `go-git`, so update it once this is accepted. |
| ADR-05 | **Semantic 3-way merge runs as a Git custom merge driver** (`gitql merge-driver`) | Proposed | It works with every Git host and GUI client, and Git calls GitQL only when needed. |
| ADR-06 | Runtime state lives **inside each target** (`_gitql` namespace); see Design 04 | Accepted | The state travels with backups and restores, and needs no extra infrastructure. |
| ADR-07 | **Read-only commands never write to a target** (`status`, `diff`, `drift`, `plan`, `report`) | Accepted | It is safe to point them at prod with a read-only login. |
| ADR-08 | Engine adapters are split into **capability interfaces**, not one large interface | Proposed | An engine without clone or capture support shouldn't have to stub them (see §4). |
| ADR-09 | **Pure domain core.** `model`, `canonical`, `diff`, `merge`, `plan`, `risk` and `version` do no I/O. | Accepted | Deterministic, fast tests; it also keeps the later Rust/WASM option open (`comparisonTech.md` §6). |
| ADR-10 | Every artifact (snapshot, plan, deployment) is **content-addressed with SHA-256** | Accepted | Enables optimistic concurrency, plan pinning and approval locking. |

---

## 2. Layered Architecture

```
┌──────────────────────────────── 1. Entry points ─────────────────────────────────┐
│  CLI (cobra)   ·   merge-driver   ·   agent (Phase 10)   ·   HTTP API (Phase 10)  │
└──────────────────────────────────────┬───────────────────────────────────────────┘
                                       │ calls use-cases only (no SQL, no git here)
┌──────────────────────────────────────▼───────────────────────────────────────────┐
│ 2. Application services (internal/app)                                            │
│  SnapshotSvc · StatusSvc · DiffSvc · PlanSvc · ApplySvc · MergeSvc · DriftSvc ·   │
│  CaptureSvc · VersionSvc · ReportSvc · BranchDBSvc · LintSvc                       │
│  (orchestration, transactions, progress events, policy checks)                    │
└───────────────┬───────────────────────────────────────────────┬──────────────────┘
                │ pure function calls                            │ via ports (interfaces)
┌───────────────▼───────────────────────┐   ┌──────────────────────▼──────────────────┐
│ 3. Domain core (pure, no I/O)         │   │ 4. Ports                                 │
│  model     – IR types + ObjectID      │   │  engine.Introspector  engine.DDLWriter   │
│  canonical – normalize + serialize    │   │  engine.Executor      engine.StateStore  │
│  diff      – IR × IR → ChangeSet      │   │  engine.Locker        engine.Capturer    │
│  merge     – base × ours × theirs     │   │  engine.Cloner        RepoStore (git)    │
│  graph     – dependency DAG, toposort │   │  Workspace (files)    SecretResolver     │
│  plan      – ChangeSet → Plan (steps) │   │  Clock · Notifier · ProgressSink         │
│  risk      – lock/rewrite/data-loss   │   └──────────────────────┬──────────────────┘
│  version   – semver classification    │                          │ implemented by
│  lint      – rule engine              │   ┌──────────────────────▼──────────────────┐
└───────────────────────────────────────┘   │ 5. Adapters                              │
                                            │  engine/postgres · mysql · mssql · oracle│
                                            │  repo/gitcli (default) · repo/gogit      │
                                            │  fs/workspace · secrets/env|vault|akv    │
                                            │  notify/slack|teams|webhook              │
                                            └──────────────────────────────────────────┘
```

**Dependency rule:** layers depend only downward or on ports. `internal/model` imports nothing from GitQL. Enforce this with `depguard` in `.golangci.yml`:
- `model`, `canonical`, `diff`, `merge`, `graph`, `plan`, `risk`, `version` and `lint` must not import `database/sql`, `os/exec`, `net`, or any `engine/*` or `repo/*` package.
- An engine adapter may import the domain core but never another engine adapter.

### 2.1 Target package layout (it extends `plan.md` §5.2)

```
internal/
├─ model/        IR types, ObjectID, Kind registry           (Design 02)
├─ canonical/    normalization rules, YAML/SQL serializers    (Design 03)
├─ diff/         ChangeSet, field-level differ, rename hints
├─ merge/        3-way object merge, conflict model
├─ graph/        dependency DAG, cycle breaking, toposort
├─ plan/         Plan/Step model, planner, plan hashing
├─ risk/         lock & rewrite estimation, data-loss rules
├─ version/      semver classification
├─ lint/         rules + rule registry
├─ app/          application services (use-cases)
├─ engine/       port interfaces + registry + shared helpers
│  ├─ postgres/  introspect/ ddl/ exec/ state/ capture/ clone/
│  ├─ mysql/ mssql/ oracle/
├─ repo/         RepoStore port
│  ├─ gitcli/    default: shells out to `git`
│  └─ gogit/     optional fallback (build tag `gogit`)
├─ workspace/    path encoding, file reader/writer, .gitqlignore
├─ config/       gitql.yaml + overlays + env + secrets resolution
├─ secrets/      env, file, vault, azure key vault, aws sm
├─ report/       md/html/json renderers
└─ server/       Phase 10 only (API, jobs, agent protocol)
```

> **Gap in the current code:** `internal/engine/engine.go` defines one monolithic `Engine` interface, and `internal/diff/diff.go` imports `model` correctly but holds whole objects instead of field-level changes. See Design 02 §6 for the target change model and §4 below for the interface split.

---

## 3. Core Data Artifacts

Every flow moves the same five artifacts between components:

| Artifact | Produced by | Shape | Identity |
|---|---|---|---|
| **Catalog** | `Introspector` or `Workspace.Read` | `model.Catalog`, a map of `ObjectID` to `Object` | **State fingerprint** = SHA-256 over the sorted `(ObjectID, sha256(canonical bytes))` pairs |
| **ChangeSet** | `diff.Compute(from, to, hints)` | ordered `[]ObjectChange` with field-level `[]FieldChange` | hash of the canonical JSON |
| **Plan** | `plan.Build(changeSet, catalogs, caps)` | header plus `[]Step` in groups (Design 02 §7) | **Plan hash** = SHA-256 of the canonical plan JSON (steps, base/target commit, pre-fingerprint, engine version, plan-format version) |
| **Deployment** | `ApplySvc` | ledger row plus step rows (Design 04) | `deployment_id` plus the plan hash |
| **Commit** | `RepoStore` | Git commit of the workspace files | Git SHA (SHA-1 or SHA-256 repos) |

**Determinism contract:** for the same live state, tool version and config, `Catalog`, its fingerprint, and the workspace files must be **byte-identical** on Windows, Linux and macOS. Nothing that varies between runs may appear in canonical output. That rules out timestamps, OIDs, `object_id`s, `reltuples`, sequence `last_value`, statistics and server PIDs.

> ⚠️ The current `model.Catalog.CreatedAt` breaks this contract if it is serialized. Keep it as runtime metadata and tag it out of canonical output (`yaml:"-"`).

---

## 4. Engine Port: Capability Interfaces (ADR-08)

```go
package engine

// Required for every engine.
type Introspector interface {
    Info(ctx context.Context) (ServerInfo, error)        // version, edition, identifier-case rules, collation
    Introspect(ctx context.Context, s Scope) (*model.Catalog, error)
}

type DDLWriter interface {
    // Pure: no DB access. Takes engine capabilities and server version into account.
    Steps(ch diff.ObjectChange, ctx plan.BuildContext) ([]plan.Step, error)
    Quote(id model.Ident) string
}

type Executor interface {
    Exec(ctx context.Context, g plan.Group, hooks ExecHooks) error   // runs one group of steps
    Fingerprint(ctx context.Context, s Scope) (string, error)        // cheap re-introspect + hash
}

type StateStore interface {                         // Design 04
    Install(ctx context.Context) error              // create or upgrade the _gitql objects
    SchemaVersion(ctx context.Context) (int, error)
    ReadState(ctx context.Context, key StateKey) (*State, error)
    BeginDeployment(ctx context.Context, d DeploymentStart) (DeploymentID, error)
    RecordStep(ctx context.Context, id DeploymentID, s StepResult) error
    FinishDeployment(ctx context.Context, id DeploymentID, r DeploymentEnd) error
    ScriptLedger(ctx context.Context, key StateKey) (map[string]ScriptRecord, error)
}

type Locker interface {
    TryLock(ctx context.Context, key StateKey, holder Holder) (Unlock, error)  // returns ErrLockHeld
}

// Optional: the service checks for support with a type assertion and Capabilities().
type Capturer interface { InstallCapture(ctx context.Context, opts CaptureOptions) error; UninstallCapture(ctx context.Context) error; Events(ctx context.Context, f EventFilter) ([]model.DDLEvent, error) }
type Cloner   interface { Clone(ctx context.Context, src, dst string, mode CloneMode) error; DropClone(ctx context.Context, name string) error }

type Engine interface { Introspector; DDLWriter; Executor; StateStore; Locker; Capabilities() Capabilities; Close() error }
```

### 4.1 Capability matrix (it drives planner and service behaviour)

| Capability | PostgreSQL | MySQL 8 | SQL Server | Oracle 19c+ |
|---|---|---|---|---|
| Transactional DDL | ✅ (most statements) | ❌ (each DDL commits implicitly) | ✅ (most DDL; not `CREATE/ALTER DATABASE`, full-text) | ❌ (DDL commits before and after) |
| Consistent catalog snapshot | `REPEATABLE READ` + `pg_export_snapshot()` | `WITH CONSISTENT SNAPSHOT` is not reliable for the data dictionary: use a before/after fingerprint and retry | `SNAPSHOT` isolation if enabled, otherwise before/after fingerprint | `SET TRANSACTION READ ONLY` / `AS OF SCN` |
| Native DDL capture | Event triggers (superuser) | ❌ (audit plugin or general log only) | Database and server DDL triggers | System triggers `AFTER DDL ON SCHEMA/DATABASE` |
| Advisory lock | `pg_try_advisory_lock` | `GET_LOCK(name, 0)` | `sp_getapplock` | `DBMS_LOCK.REQUEST` (needs a grant) |
| Fast branch clone | `CREATE DATABASE … TEMPLATE` (source must have no connections) | `CLONE` plugin or dump/restore | Snapshot or backup/restore | PDB clone or Data Pump |
| Online index build | `CONCURRENTLY` | `ALGORITHM=INPLACE, LOCK=NONE` | `ONLINE=ON` (Enterprise only) | `ONLINE` |
| Namespace for `_gitql` | schema `_gitql` | tables `_gitql_*` in the tracked DB | schema `_gitql` | user/schema `GITQL$META` (an identifier can't start with `_` unquoted) |

The planner reads `Capabilities()` and **never branches on the engine name**. For example, `TransactionalDDL=false` makes every step its own group with its own ledger record.

---

## 5. Key Data Flows

### 5.1 `gitql snapshot` / `commit`

```
CLI ─► SnapshotSvc
        1. config.Resolve(target)  → DSN (secret resolved at run time and never logged)
        2. eng.Info()              → ServerInfo (version, identifier case)
        3. eng.Introspect(scope)   → Catalog
             PG: BEGIN REPEATABLE READ READ ONLY; pg_export_snapshot();
                 N worker conns run SET TRANSACTION SNAPSHOT '<id>' so every worker sees the same instant
             others: fp1 := Fingerprint(); introspect; fp2 := Fingerprint(); retry up to 3× if fp1≠fp2
        4. canonical.Normalize(catalog, serverInfo)       (pure)
        5. workspace.Write(catalog)                       → write changed files, delete removed ones
             (atomic: write to a temp file, then rename; never truncate in place)
        6. [commit] repo.Add(paths) + repo.Commit(msg, trailers)
             trailers: GitQL-Target, GitQL-Engine-Version, GitQL-Fingerprint, GitQL-Tool-Version
```

### 5.2 `gitql status` / `diff`

```
left  := workspace.Read(HEAD tree via repo.Show)  or Introspect(target)
right := workspace.Read(working tree)              or Introspect(target)
cs    := diff.Compute(left, right, hints(from migrations/ + .gitql/renames.yaml))
render(cs)    exit code 0 = no changes, 2 = changes (like `git diff --exit-code`)
```

### 5.3 `gitql plan` → `gitql apply` (the critical path)

```
PLAN (read-only, ADR-07)
 1. st   := eng.ReadState(key)                      → deployed commit B, fingerprint Fb
 2. live := Introspect(target); Fl := fingerprint(live)
 3. if Fl ≠ Fb → DRIFT. Policy: refuse (default) | --plan-from-live | --adopt-drift
 4. want := workspace.Read(<ref>)                   → desired catalog, target commit T
 5. cs   := diff.Compute(live, want, hints)
 6. scripts := migrations/ not yet in the script ledger, ordered by header constraints
 7. p    := plan.Build(cs, scripts, caps)           → graph → toposort → groups → risk
 8. lint(p); classify(p) → semver bump
 9. emit plan.json {base:B, target:T, pre_fp:Fl, hash:H, steps…}; exit 0

APPLY
 1. load plan.json (or re-plan); verify its hash
 2. unlock := eng.TryLock(key)                       → ErrLockHeld = exit 4
 3. re-read state:  st.commit == p.base  AND  Fingerprint(target) == p.pre_fp
                                                     otherwise ErrStalePlan = exit 5
 4. id := BeginDeployment(status=running)            (recorded before any DDL)
 5. for each group g:
      g.Transactional && caps.TransactionalDDL:
          BEGIN; SET lock_timeout, statement_timeout; steps…;
          RecordStep(all)   ← in the SAME transaction (PG/MSSQL), so ledger and schema commit together
          COMMIT
      otherwise, per step:
          RecordStep(running) → exec → RecordStep(done|failed)   (separate commits)
      lock timeout → retry the group with backoff (only for groups that are safe to retry)
 6. post := Fingerprint(target); verify post == fingerprint(want ⊕ env overlay)
                                                     mismatch = deployment `succeeded_with_divergence`, alert
 7. FinishDeployment(succeeded, post_fp); update state(commit=T, fp=post)
 8. unlock(); notify()
```

Failure handling depends on where the apply stops:

| Failure point | PG / MSSQL (transactional) | MySQL / Oracle (non-transactional) |
|---|---|---|
| Inside a transactional group | The group rolls back. Deployment = `failed`; earlier groups stay applied, so status is `partially_applied` if any group committed. | n/a |
| Inside a non-transactional step | The step state is unknown. `--resume` re-checks the step's **postcondition** before re-running it. | The same. Every step carries a postcondition probe (Design 02 §7). |
| Client dies (CI killed) | The lock is released when the session ends. The deployment row stays `running`, and the next apply reports it as **abandoned** and requires `--resume` or `--force-abandon`. | The same |

### 5.4 Merge (Git-native, ADR-05)

```
git merge feature/x
  └─ for each conflicting path matching .gitattributes `merge=gitql`:
       gitql merge-driver %O %A %B %P
         1. parse base/ours/theirs files → objects (same ObjectID required)
         2. merge.Object(base, ours, theirs) → merged | []Conflict
         3. write the merged object to %A (canonical); exit 0
            or write a conflict-marked canonical file plus .gitql/conflicts/<id>.yaml; exit 1
  └─ git finishes the merge commit or stops for the user
gitql merge --validate   (CI step that runs after every merge)
  └─ whole-catalog checks that per-file merging can't see:
       dangling FKs, a dropped column still used by a view, duplicate index names → apply to a scratch DB
```

The merge driver only sees **one file at a time**, so catalog-level validation is required. It runs in CI and in `gitql merge` (a wrapper around `git merge` followed by `--validate`).

### 5.5 Drift

```
fp_live vs state.fingerprint  → equal: no drift (cheap path: a hash comparison only)
otherwise: full diff(deployed-commit catalog ⊕ overlay, live) → drift items
           attribute each item to captured DDL events (object identity + time window)
           output: table | json; exit 2 if drift found
```

---

## 6. Configuration Resolution

Precedence, from highest to lowest:
1. CLI flags
2. `GITQL_*` environment variables (`GITQL_TARGETS_PROD_URL`)
3. `gitql.local.yaml` (git-ignored, per developer)
4. `gitql.yaml` (committed)
5. built-in defaults

**Secrets:** committed config may only contain *references* (`${env:PROD_DB_URL}`, `${vault:kv/data/db#url}`, `${akv:vault/secret}`, `${file:~/.pgpass}`). `config.Validate` **rejects** a committed `gitql.yaml` that contains a literal password or a DSN with a password, unless the target is marked `local: true`.

> ⚠️ The current `TargetConfig.Password` field allows plaintext. Keep the field, but enforce the reference-only rule in `Validate`.

---

## 7. Error Model & Exit Codes

| Exit | Meaning | Typical command |
|---|---|---|
| 0 | Success; no changes, drift or conflicts | all |
| 1 | Unexpected error (I/O, connection, bug) | all |
| 2 | Differences found (diff, status, drift) | `diff --exit-code`, `drift` |
| 3 | Merge conflict | `merge`, `merge-driver` |
| 4 | Lock held by another apply | `apply` |
| 5 | Stale plan or base-commit mismatch (optimistic concurrency failed) | `apply` |
| 6 | Refused: data loss without `--allow-data-loss`, or a lint error | `plan`, `apply` |
| 7 | Intent required: a rename, an unsafe type change, or a missing migration script | `plan` |
| 8 | Partial apply: resume needed | `apply` |
| 9 | Unsupported by this engine or capability | any |

Errors are typed (`errors.As`) with a stable `code` field, so `--json` output is machine-readable: `{"error":{"code":"STALE_PLAN","exit":5,"detail":…}}`.

---

## 8. Concurrency & Performance

- **Introspection:** use one catalog query **per object kind** (never one per object), run in parallel with `errgroup` and a bounded connection pool (default 4). Respect `max_connections` and managed-service limits.
- **Diff/plan:** single-threaded and deterministic. Parallelism isn't needed below 100k objects.
- **Memory:** the Catalog for 10k objects should stay under about 200 MB. Stream routine bodies into the hasher, and don't keep both raw and normalized bodies.
- **Targets (from `plan.md` §10.2):** a snapshot of 10k objects in under 10 s, and `status` with no changes in under 2 s using the fingerprint fast path.
- **Fleet operations** (Phase 10): cap per-target concurrency, and run waves with a stop-on-failure threshold.

---

## 9. Security Model

| Concern | Design |
|---|---|
| Least privilege | Three roles per engine: **reader** (introspect only, used by status, diff, drift and plan), **deployer** (DDL plus `_gitql` read/write), **capture-admin** (install triggers once). Design 04 §6 gives the grants. |
| Secrets | Resolved at run time, never written to disk, logs, plan files or `_gitql` tables. DSNs are masked in every error message. |
| Captured SQL | Masked before insert (`PASSWORD '…'`, `IDENTIFIED BY …`, `SECRET`, connection strings). Access to `ddl_events` is restricted to the deployer and auditor roles. |
| Plan integrity | The plan hash covers SQL text. Phase 10 approvals pin the hash, so a changed plan voids its approvals. Optional Ed25519 signing of `plan.json` for regulated environments. |
| Tool provenance | `goreleaser` checksums, SBOM and cosign signatures. The deployment row records the tool version and commit. |
| Injection | Identifiers are always quoted through `DDLWriter.Quote`. Catalog values are never interpolated into SQL without quoting or literal escaping. |

---

## 10. Deployment Topologies

```
A. Developer laptop                B. CI runner                       C. Team server (Phase 10)
┌─────────────┐                    ┌──────────────────┐               ┌─────────────┐   HTTPS (outbound only)
│ gitql CLI   │──► local/dev DB    │ gitql CLI        │──► ephemeral  │ gitql server│◄──────────────┐
│ git (system)│                    │ (GitHub Action)  │    DB (docker)│ + Postgres  │               │
└─────────────┘                    │ secrets: CI vault│──► staging    └─────────────┘        ┌──────┴──────┐
                                   └──────────────────┘    /prod      UI · approvals · fleet │ gitql agent │──► prod DBs
                                                                                              │ (private    │    (in network)
                                                                                              │  network)   │
                                                                                              └─────────────┘
```

The same binary runs in all three topologies: `gitql`, `gitql server` and `gitql agent`. Agents **only make outbound connections**. They pull jobs and push results, so production databases are never reachable from the server.

---

## 11. Extension Points

- **New engine:** implement the required interfaces, register it with `engine.Register`, and add a capability row, a fixture schema and golden files. The core code doesn't change.
- **New object kind:** add it to the Kind registry (Design 02 §3) with a serializer, differ, DDL rules and a dependency extractor.
- **Lint rules:** add a `lint.Rule` to the registry with an ID and severity, configurable in `gitql.yaml`.
- **Hooks:** `pre-plan`, `pre-apply`, `post-apply` and `post-commit` executables receive JSON on stdin; a non-zero exit aborts.
- **Parsers** (`comparisonTech.md` §7.2): `DialectParser` is an optional enricher per engine, used for dependency extraction from routine bodies and for lint.

---

## 12. Open Questions

1. ADR-04/05: confirm the switch from `go-git` to `git` CLI, then update `plan.md` §2, §3.1 and §5 and Phase 01 tasks P01-T26 and P01-T27.
2. Should `plan.json` be committed (reviewable in PRs) or only attached as a CI artifact? The recommendation is a CI artifact plus a PR comment, with the plan pinned by hash.
3. Fingerprint scope when env overlays apply: compute it on the **post-overlay** catalog (what is really deployed). Design 03 §6 has the details.
