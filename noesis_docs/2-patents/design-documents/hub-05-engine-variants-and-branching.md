# Hub Mode: Engine Variants, Code Structure & Branching Strategy

> **Branching update (2026-12-03):** V2 is its own product on `GitQL_V2`; see [branch plan](../../branch_planning.md). The rule of no per-engine branches still holds; the single-trunk and merge-to-`main` instructions below are superseded.

> **Question:** SQL Server, PostgreSQL, MySQL and Oracle implement the hub very differently (capture, visibility, clone, compression; see doc 03). Should each engine be maintained as its own version or branch?
>
> **Answer:** Each engine gets its own **implementation and its own maturity level**, but **not its own branch**. Engines are **packages in one codebase on one trunk**, selected at run time by capability and optionally trimmed at build time. Branches are only for short-lived features and for release maintenance.

---

## 1. Why Not One Long-Lived Branch per Engine

What differs between engines and what stays the same:

| Part of hub mode | Shared across engines? | Share of the code |
|---|---|---|
| Git object model, tree/commit building, SHA computation | ✅ identical | ~25% |
| Debounce, grouping, commit messages, identity mapping | ✅ identical | ~15% |
| CAS ref protocol, ref-log hash chain, verify, gc logic | ✅ identical (SQL differs, logic doesn't) | ~15% |
| Anchor sync, push/fetch, smart HTTP | ✅ identical | ~15% |
| Diff, merge, plan, apply (the main GitQL core) | ✅ identical | (already shared) |
| Bootstrap DDL, capture mechanism, RLS, compression, clone | ❌ per engine | ~30% |

**About 70% of hub-mode code is engine-neutral.** With one long-lived branch per engine:

| Problem | Effect |
|---|---|
| A bug fix in the commit builder or the SHA code | Must be cherry-picked to 4 branches; one gets missed, and that engine silently produces wrong history |
| A canonical-format change (D03 §9) | Must be applied identically on 4 branches, or repos stop being portable between engines |
| CLI, config and docs | Four versions of `gitql hub …` with slightly different flags |
| Cross-engine features (Phase 11, a team-server fleet view across a mixed estate) | Impossible: no branch contains all the engines |
| Testing | Each branch tests only itself, so core regressions show up late |
| Release | Four version numbers and four compatibility tables. Users with SQL Server **and** PostgreSQL (common) would need two different tools. |

Branches drift apart: after about six months they are four products that share a name. Mature multi-database tools (Flyway, Liquibase, Atlas, Bytebase) all use **one trunk with per-engine modules**.

---

## 2. Recommended Code Structure

```
internal/
├─ hub/                          ← engine-NEUTRAL hub logic (the 70%)
│  ├─ objects/                   git object encode/decode, SHA-1/SHA-256, trees, commits
│  ├─ capture/                   event grouping, debounce, targeted re-introspection, commit builder
│  ├─ refs/                      CAS protocol, ref-log chain, verify
│  ├─ sync/                      anchor push/fetch, packfiles, smart HTTP server
│  ├─ requests/                  branch/merge/tag/checkout request handling
│  ├─ gc/
│  └─ port.go                    HubStore + CaptureSource interfaces (below)
├─ engine/
│  ├─ mssql/
│  │  ├─ (normal engine adapter: introspect, ddl, exec …)
│  │  └─ hub/                    ← engine-SPECIFIC hub adapter (the 30%)
│  │     ├─ bootstrap/0001.sql … NNNN.sql      (doc 02 DDL, embedded via go:embed)
│  │     ├─ capture_trigger.sql
│  │     ├─ store.go             implements HubStore
│  │     └─ source.go            CaptureSource = server trigger queue
│  ├─ postgres/hub/              CaptureSource = per-database event triggers + drain
│  ├─ mysql/hub/                 CaptureSource = binary log reader
│  └─ oracle/hub/                CaptureSource = PDB system trigger
└─ repo/
   └─ sqlhub/                    RepoStore adapter over any HubStore (from D01 ADR-04)
```

### 2.1 The two ports every engine implements

```go
package hub

// HubStore: persistence of the git object model and hub metadata in a database.
type HubStore interface {
    Install(ctx context.Context, opts InstallOptions) error          // runs bootstrap/NNNN.sql files up to the latest
    StoreVersion(ctx context.Context) (int, error)
    PutObjects(ctx context.Context, repo RepoID, objs []Object) error // idempotent (ON CONFLICT / MERGE … do nothing)
    GetObjects(ctx context.Context, repo RepoID, shas []SHA) ([]Object, error)
    CASRef(ctx context.Context, repo RepoID, ref string, old, new *SHA, meta RefLogMeta) error // ErrCASFailed
    Refs(ctx context.Context, repo RepoID, prefix string) ([]Ref, error)
    WriteProjections(ctx context.Context, repo RepoID, c CommitProjection) error // commits, path_changes, head_files
    Requests(ctx context.Context) RequestQueue
    Capabilities() HubCapabilities
}

// CaptureSource: where "something changed" hints come from. Commits are always built from introspection.
type CaptureSource interface {
    Start(ctx context.Context) error
    Lease(ctx context.Context, max int) ([]Event, error)   // trigger queue, drained local tables, binlog position…
    Ack(ctx context.Context, events []EventID, commit SHA) error
    Checkpoint() (string, error)                            // e.g. binlog file:pos, last drained id
}

type HubCapabilities struct {
    TrackedUnit       Unit   // Database | Schema
    ServerWideCapture bool   // one trigger covers all (MSSQL) vs per-unit install (PG)
    CaptureKinds      []CaptureKind // Trigger | Drain | Binlog | Poll
    AuthorFromCapture bool   // false for MySQL binlog without an audit plugin
    NativeRLS         bool   // false for MySQL → per-database views
    CloneMethods      []CloneMethod
    Compression       Compression // gzip (MSSQL), toast (PG), zlib (MySQL), utl_compress (Oracle)
}
```

A third port, **`Provisioner`** (preflight, plan, apply, verify, uninstall of the hub, logins and grants), is defined in [doc 06 §4.2](06-installer-console-and-multi-connection.md) and lives in `internal/engine/<x>/hub/provision.go`. It is also covered by the conformance suite.

**Rule (same as D01 ADR-08):** the shared hub code branches on `HubCapabilities`, **never on the engine name**. A test enforces it: `grep -R '"mssql"\|"postgres"\|"mysql"\|"oracle"' internal/hub/` must find nothing.

### 2.2 A shared conformance test suite

```
internal/hub/hubtest/            ← one test suite, run against every engine's HubStore + CaptureSource
  conformance_test.go            object round trip, SHA equality with `git hash-object`, CAS races,
                                 ref-log chain, RLS visibility, hub-offline-does-not-block-DDL,
                                 1,000-random-DDL → tree == fresh snapshot
```

Each engine package has a ten-line test that calls `hubtest.Run(t, newStore, newSource, newContainer)`. **An engine is "supported" when it passes the conformance suite.** That makes "different versions per engine" measurable instead of a separate branch.

---

## 3. How Engines Differ Without Separate Branches

| Need | Mechanism |
|---|---|
| Different implementation per engine | Per-engine `hub/` package behind the two ports (§2) |
| Different **maturity** per engine (SQL Server GA, PostgreSQL beta, MySQL experimental) | A **maturity registry** in code plus a feature flag: `experimental` engines require `--experimental` or `GITQL_EXPERIMENTAL=mysql-hub` |
| Different **schema versions** of the hub per engine | Each engine has its own `bootstrap/NNNN.sql` sequence and `store_version`. A compatibility table (§5) maps tool version to store version per engine. |
| Different **packaging** per engine (an MSI for SQL Server shops) | **The same commit, different artifacts**: goreleaser builds `gitql` (all engines) plus per-engine installers (`gitql-hub-mssql.msi`) |
| Smaller binary or licence-sensitive builds | Build tags: `go build -tags 'no_oracle no_mysql'`. Each engine registers itself in an `init()` in a file guarded by its tag. |
| An engine maintained by a different team | `CODEOWNERS` per `internal/engine/<x>/` directory, plus path-filtered CI (§4) |

### 3.1 Maturity registry

```go
// internal/hub/maturity.go
var Maturity = map[string]Level{
    "mssql":    GA,           // after H5
    "postgres": Beta,         // after H6
    "mysql":    Experimental, // H6: author attribution limited (binlog)
    "oracle":   Experimental, // H7
}
```

`gitql hub install` prints the level and its limits (from doc 03). Promoting an engine is a **one-line pull request with a checklist**: conformance suite green, performance target met, documentation of its limits written.

---

## 4. Branching Strategy

```
main ───●────●────●────●────●────●────●────●────►   (trunk; always releasable; hub behind a flag until GA)
         \  /      \  /      \       /
          ●         ●         ●─────●              short-lived feature branches (≤ 1–2 weeks)
   feat/H1-hub-core  feat/H2-mssql-capture  feat/H6-mysql-binlog

release/v1.4 ──●──●──►    maintenance only: cherry-pick fixes FROM main, never the reverse
release/v1.5 ──●──►
```

| Branch type | Naming | Lifetime | Rule |
|---|---|---|---|
| Trunk | `main` | forever | All engines live here. CI must be green for **every** engine that the change affects. |
| Feature | `feat/<phase>-<engine?>-<topic>` (e.g. `feat/H6-mysql-binlog`) | days to 2 weeks | Rebase on `main`. Merge behind a feature flag if it's incomplete. |
| Vision spike | `vision/server-hub` | **only until H1 lands** | H0/H1 exploration. Merge to `main` behind `GITQL_EXPERIMENTAL=hub` as soon as the H1 exit criteria pass. Don't keep a parallel product line. |
| Release | `release/vX.Y` | as long as that version is supported | Fixes land on `main` first, then are cherry-picked. Covers all engines. |
| ~~Per-engine~~ | ~~`mssql`, `postgres`…~~ | — | **Not used** (§1) |

### 4.1 CI layout (path-filtered matrix)

| Change touches | CI runs |
|---|---|
| `internal/hub/**`, `internal/model/**`, `internal/canonical/**`, `internal/diff|merge|plan/**` | Unit tests plus the **conformance suite on all engines** (full matrix) |
| `internal/engine/mssql/**` | Unit tests plus SQL Server conformance (2019, 2022, Azure SQL Edge) |
| `internal/engine/postgres/**` | Unit tests plus PG 13–17 conformance |
| `internal/engine/mysql/**` | Unit tests plus MySQL 8.0, 8.4 LTS conformance |
| `internal/engine/oracle/**` | Unit tests plus Oracle 23ai Free conformance (nightly if it's slow) |
| Nightly on `main` | Everything, plus the 200-database performance test (H7) |

### 4.2 When separate maintenance lines *are* justified

- **A customer LTS** (for example "v1.4 for a bank, supported 3 years"): use `release/v1.4`, which still covers all engines.
- **An engine dropped or frozen** (for example the oldest SQL Server version leaving support): freeze it in a release branch, and remove it from `main` after a deprecation notice.
- **Never** because of engine differences alone. Those are handled by the ports, capabilities and maturity levels.

---

## 5. Versioning

| What | Scheme | Example |
|---|---|---|
| Tool (`gitql` binary) | One SemVer for all engines | `gitql 1.6.0` |
| Repo format (D03) | Integer, shared by all engines | `format 2` |
| In-target store (D04) | Integer **per engine** | mssql `store 5`, postgres `store 4` |
| Hub store (doc 02) | Integer **per engine** | mssql `hub 3`, postgres `hub 1` |
| Engine maturity | GA / Beta / Experimental, **per engine per feature** | hub: mssql GA, mysql Experimental |

`docs/compatibility.md` (generated from code at release time):

```
gitql   | mssql store/hub | postgres store/hub | mysql store/hub | oracle store/hub | hub maturity
1.5.x   | 4 / 2           | 4 / —              | 3 / —           | 2 / —            | mssql beta
1.6.x   | 5 / 3           | 4 / 1              | 3 / 1           | 2 / —            | mssql GA, pg beta, mysql exp
```

A newer tool always upgrades older stores forward (D04 §8). An older tool refuses to write to a newer store. Engines don't have to move in lock-step.
