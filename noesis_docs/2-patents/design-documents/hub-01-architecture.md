# Hub Mode: Architecture

## 1. Components

```
┌──────────────────────────── Database server (e.g. SQL Server instance) ────────────────────────────┐
│                                                                                                     │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐        ┌────────────────────── GitQL hub DB ─────────────┐ │
│  │ Sales    │ │ HR       │ │ Billing  │  DDL   │ event_queue  ◄── thin server DDL trigger         │ │
│  │ (live)   │ │ (live)   │ │ (live)   │───────►│ objects (git blobs/trees/commits, compressed)    │ │
│  └──────────┘ └──────────┘ └──────────┘        │ refs + ref_log (hash-chained)                    │ │
│       ▲  attached to refs/heads/main …         │ repos · tracked_databases · branch_databases     │ │
│       │                                        │ path_index (query views for SSMS)                │ │
│       │                                        └───────────────▲───────────────┬──────────────────┘ │
└───────┼────────────────────────────────────────────────────────┼───────────────┼────────────────────┘
        │ introspect / apply (normal GitQL engine adapter)        │ dequeue,       │ SELECT only
        │                                                         │ write objects  │
┌───────┴─────────────────────────────────────────────────────────┴──┐     ┌──────┴───────────┐
│ gitql agent --hub   (Windows service / systemd; same binary)        │     │ DBAs in SSMS,    │
│  • capture worker: events → debounce → snapshot changed objects     │     │ auditors, reports│
│      → canonical files → tree → commit → CAS ref update             │     └──────────────────┘
│  • reconcile worker: periodic full snapshot (catches missed events) │
│  • sync worker: push/fetch to the external Git anchor (optional)    │──► GitHub / GitLab / ADO
│  • job worker: plan/apply/branch-DB clone requests from CLI/server  │
└─────────────────────────────────────────────────────────────────────┘
        ▲
        │ `gitql --hub mssql://server/GitQL …`  (CLI talks to the hub like a remote)
   developers / CI
```

**Rules:**
- **The agent is the only writer** to the hub. The CLI never writes to hub tables directly; it submits requests (`hub.requests`) that the agent executes. One writer means one place that enforces the rules.
- If the agent is down, **capture keeps working** because the trigger is pure SQL and only enqueues. Commits catch up when the agent comes back, and the next reconciliation snapshot closes any gaps.
- The agent reuses **all existing core packages**. The only new code is the hub `RepoStore`, the capture worker and the sync worker.
- **One agent, many hubs:** the diagram shows one server, but a single `gitql agent --service` supervises one runtime like this **per registered connection** (any mix of engines and servers), and the GitQL Console manages them all from one interface. Installation, provisioning, the connection registry and the Console are covered in [doc 06](06-installer-console-and-multi-connection.md).

## 2. Operating Modes per Repository

| Mode | Primary history | Who changes the schema | Typical user |
|---|---|---|---|
| **Hub-primary** | the hub | anyone in SSMS (captured), plus GitQL applies | DBA-centric shops, shared dev servers |
| **Git-primary** | external Git | only through PR → CI → `gitql apply`; hub capture = **drift alarm**, not commits | dev-first shops, production servers |
| **Observe-only** | the hub (read-only history) | anyone; GitQL only records | first adoption step, audits |

A typical setup combines them: **dev server hubs are hub-primary**, and **production server hubs are git-primary**, receiving only promoted releases. Captured prod changes raise drift, which is the same as CS-02 in D06.

## 3. Repository Topology on One Server

```
hub
├─ repo: server            → logins, server roles, linked servers, Agent jobs, server config, endpoints
├─ repo: db/Sales          → D03 layout for the Sales database
├─ repo: db/HR
├─ repo: db/Billing
└─ repo: manifest          → one file per release: { Sales: <sha>, HR: <sha>, Billing: <sha>, server: <sha> }
```

**Why one repo per database, not one monorepo per server:**

| Concern | Repo per DB (+ manifest) ✅ | Monorepo per server |
|---|---|---|
| Databases released at different speeds | Each has its own tags and version line | One version for everything; tags become meaningless |
| Moving a database to another server | Move or push one repo | Split history out |
| Permissions (D-05) | Repository = security boundary | Needs path-level filtering |
| Cross-database consistency (3-part names, synonyms) | The **manifest** pins a consistent set, like Android `repo` manifests or Git submodules | Atomic by default |
| Scale (200 databases) | 200 small repos, fast operations | One huge tree per commit |

The **manifest repo** answers "what did the whole server look like at release R?". `gitql hub tag server-2026.11` writes a manifest commit pinning the current head of every repo.

## 4. Attached Branches & Branch Databases

```
refs/heads/main            ◄── attached: live database "Sales"
refs/heads/feature/tax     ◄── attached: branch database "Sales__feature_tax" (optional clone)
refs/heads/hotfix/42       ◄── not materialized (exists only as history)
```

- **Attached branch:** `tracked_databases.attached_ref`. Captured changes on database X commit to X's attached ref, and only there.
- **Switching** the attached branch of a live database means **planning and applying** the diff (the normal `gitql checkout` path in D01 §5.3). This is **never automatic**. Production databases reject it unless the repo is git-primary and the change comes from a promoted tag.
- **Branch databases:** `gitql branch feature/tax --with-db` clones the database on the same server (`Sales__feature_tax`), registers it in `branch_databases`, and attaches it to the new branch. SQL Server clone methods: `DBCC CLONEDATABASE` (schema-only, fast, **but read-only and not supported for production use**), backup/restore with `COPY_ONLY`, or a database snapshot (read-only). The **recommended default is to restore from a COPY_ONLY backup**, or create an empty database with the schema built by GitQL from the branch (faster, and no data copied).
- **Merge** happens in the hub (doc 02 `requests` → agent runs the D01 §5.4 merge logic). The result is committed to the target branch. If that branch is attached to a live database, the merge produces a **plan**, which is applied only after confirmation.

## 5. Capture → Commit Pipeline

```
DDL in SSMS ─► server DDL trigger ─► INSERT hub.event_queue (db, object, event, login, host, app, sql, xact time)
                                              │   (S6 rule: never fails the user's DDL)
agent capture worker (every 2 s):             ▼
  1. lease a batch:  UPDATE … OUTPUT … WHERE status='new' (READPAST, UPDLOCK)
  2. group by (database, login); wait until the group has been quiet for `debounce` (default 5 min) or `max_wait` (30 min)
  3. introspect ONLY the affected objects (+ their dependents for views/TVPs)
  4. canonicalize → blobs → new trees (only the changed paths are rewritten) → commit
       author    = ORIGINAL_LOGIN mapped via hub.identity_map (login → "Name <email>"), fallback "login@server"
       committer = gitql-agent
       message   = generated: "ALTER PROCEDURE dbo.usp_GetOrders; CREATE INDEX IX_Orders_Status (3 events)"
       trailers  = GitQL-Events: 1841-1843, GitQL-Host: WS-ALICE, GitQL-App: Microsoft SQL Server Management Studio
  5. CAS the ref: UPDATE refs SET sha=@new WHERE repo=@r AND name=@ref AND sha=@old  (0 rows → rebase or retry)
  6. append to ref_log (hash-chained), mark events committed (commit_sha)
reconcile worker (hourly, plus at agent start):
  full snapshot per database → if it differs from the attached head → "reconcile" commit (author "unknown/drift"),
  flagged in ref_log.reason = 'reconcile' (these are the events the trigger missed)
```

**Correctness notes:**
- **Commits describe state, not statements.** Events only tell the worker *which objects to re-read*. The commit content always comes from introspection, so a failed or rolled-back DDL (whose trigger insert rolls back too) can't create a false commit.
- **Interleaved logins:** if Alice and Bob change the same database in one window, there are two groups and two commits, applied in order of the last event. If both touched the same object, one commit with both authors (`Co-authored-by:` trailer).
- **Changes made by GitQL itself** (applies) are tagged with session context. They don't create capture commits, because the apply already moved the ref.

## 6. Sync With External Git (the anchor)

- The hub exposes the standard Git operations through the agent: `gitql hub push <remote>` and `gitql hub fetch <remote>`. Optionally, `gitql agent --serve-git :9418` serves **Git smart HTTP** directly, so `git clone https://hubhost/Sales.git` works.
- The objects are byte-identical Git objects (D-02), so push and fetch only **compute the missing objects and write packfiles**. No conversion step can lose information.
- **Primary rules (D-10):**
  - **Hub-primary:** the agent pushes, with fast-forward only. If the remote has new commits (someone pushed to GitHub), the agent fetches them into `refs/remotes/anchor/*` and opens a **merge request in the hub**; it never force-pushes.
  - **Git-primary:** the agent fetches. Hub-captured changes go to `refs/drift/<db>/<timestamp>` and are never merged automatically.

## 7. Multiple Servers (dev → test → prod)

```
DEV server hub (hub-primary) ──push──► GitHub (anchor, the shared source of truth) ──fetch──► PROD server hub (git-primary)
                                              │                                                      │
                                              └── PR review, CI plan ─────────────────────────────────► gitql apply (agent on prod)
```

Promotion is always **by ref through the anchor**, never hub-to-hub copying of databases (the same principle as `plan.md` §6.2). If a site has no Git host, a hub can act as the anchor for the others (`gitql hub push hub://dev-server/GitQL`).

## 8. CLI Surface (additions)

```
gitql hub install --server mssql://SQLPROD01 [--mode observe|trigger|hybrid]
gitql hub track Sales HR Billing [--primary hub|git] [--branch main]
gitql hub status                       # queue depth, last commit per DB, agent health, anchor lag
gitql hub log --db Sales [--object dbo.Orders]
gitql hub blame --db Sales dbo.usp_GetOrders
gitql hub branch --db Sales feature/tax [--with-db]
gitql hub merge  --db Sales feature/tax --into main      # produces a plan if main is attached to a live DB
gitql hub tag server-2026.11                             # manifest commit
gitql hub push|fetch [anchor]
gitql hub export --db Sales ./sales-repo                 # plain git clone (D03 layout)
gitql hub verify                                         # recompute hashes, check the ref-log chain against the anchor
gitql hub uninstall [--keep-history]
```
