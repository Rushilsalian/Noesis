# GitQL Server-Based Vision: the "Hub" Database

> **Status:** Vision / proposal, intended to be developed on its own branch (for example `vision/server-hub`).
> **Relationship to the main plan:** an **additional storage and operating mode**, not a replacement. See §5 for how it fits `plan.md` and the design docs D01–D06.

## 1. The Idea in One Paragraph

GitQL installs **one dedicated, restricted database per database server**: a `GitQL` hub database on a SQL Server instance (the server you manage with SSMS), `gitql_hub` on a PostgreSQL cluster or MySQL instance, and a `GITQL_HUB` schema in an Oracle PDB. The hub holds **the version-control history, branches, tags and audit trail for every database on that server**. Changes made by anyone, from SSMS, a script or an application deployment, are captured automatically and committed to that database's branch. Users can **read** history with ordinary SQL, but can't change it. Only the GitQL service writes to it. The hub stores data in **Git's own object format**, so it can be pushed to or pulled from GitHub/GitLab/Azure DevOps at any time without conversion.

## 2. Why This Is Worth Doing (Analysis)

### 2.1 The gap in the current plan

The current plan (`plan.md`, D01) is **Git-first**: a developer runs `gitql commit` from a working copy, and CI applies changes. That works for teams that already practice schema-as-code. Most SQL Server and Oracle shops don't work that way:

| Reality in DBA-heavy shops | Effect on Git-first GitQL |
|---|---|
| Changes are made **directly in SSMS** or SQL Developer, often on shared dev servers | Nobody runs `gitql commit`, so history has gaps and drift becomes the normal state |
| One instance hosts **10–200 databases** | One repo per database means 200 repos and 200 CI configurations |
| DBAs don't use Git; auditors want **"who changed what, when"** answerable in SQL | The CLI and a Git host are a barrier |
| Air-gapped or regulated servers can't reach GitHub | The Git-first workflow can't run at all |

### 2.2 What the hub adds

1. **Zero-ceremony history:** every DDL change on the server becomes a commit attributed to the real login. Nothing to remember.
2. **One place per server:** all databases, plus server-level objects (logins, Agent jobs, linked servers, server settings).
3. **SQL-native access:** `SELECT * FROM gitql.object_history WHERE object = 'dbo.Orders'` from SSMS, with no CLI needed for questions.
4. **Works offline / air-gapped:** history lives on the server and syncs to Git when allowed.
5. **The existing core is reused:** diff, merge, plan and apply are unchanged. The hub is a new `RepoStore` adapter plus a capture pipeline (§5).

### 2.3 Honest risks, and the decisions that address them

| Risk | Why it matters | Decision |
|---|---|---|
| **Same failure domain:** history stored on the server it describes | If the server is lost, the history is lost too | The hub is backed up with the server, **and** periodically pushed to an external Git remote (an "anchor"). D-03 |
| **"Read-only" can't be absolute.** `sysadmin` / superuser / `SYS` can modify any table | A DBA could rewrite history | Make history **tamper-evident** instead: content-addressed objects plus a hash-chained ref log, and the external Git anchor detects any rewrite. D-04 |
| **Information leak:** the hub contains the definitions of *all* databases | A user with access to DB A could read DB B's procedures through the hub | **Row-level security** in the hub: you only see history for databases you can `VIEW DEFINITION` on. D-05 |
| **A live database can only be in one state**, but there are many branches | "Switching branch" on a production database is dangerous | Each live database is **attached** to exactly one branch (its working tree). Other branches stay unmaterialized or become **branch databases** (clones). D-06 |
| **Commit spam:** every `ALTER` becomes a commit | History becomes noise | **Debounced auto-commits** per database and login (a quiet window, default 5 min), plus `gitql squash` on branches. D-07 |
| **Heavy work must not run inside DDL triggers** | It would slow DDL and risk blocking it | The trigger only **enqueues** an event. A **GitQL agent service** on or near the server does the snapshot, canonicalization and commit. D-08 |
| Installing triggers on production needs change approval | Adoption friction | **Observer mode:** no triggers, the agent polls (drift-based commits). D-09 |
| Two sources of truth (the hub and GitHub) | Divergence | The hub is **just another Git remote**, so normal fetch/push/merge rules apply. One side is designated *primary* per repo. D-10 |

### 2.4 Verdict

**Build it as a second operating mode ("Hub mode") on top of the same core.** It turns GitQL from a developer tool into something DBAs and auditors can use as well, which is the biggest market for a multi-engine database VCS. **SQL Server comes first**: it has server-wide DDL triggers, one instance with many databases, SSMS-centric users and the clearest pain. The other engines follow, and each needs a different capture method (doc 03).

## 3. Decision Log for This Vision

| ID | Decision |
|---|---|
| D-01 | One **hub per server instance** (per PDB on Oracle) holding **one repository per tracked database**, plus one **server repository**, plus a **manifest** that pins the commit of every repository for server-wide tags (doc 01 §3). |
| D-02 | The hub stores **Git-compatible objects** (blob, tree, commit and tag bytes exactly as Git hashes them), so the SHAs are identical to `git hash-object`. Export and import are lossless. |
| D-03 | An **external Git anchor** is strongly recommended: the agent pushes on a schedule or on each commit. |
| D-04 | History tables are **append-only through signed procedures**. Refs change only by compare-and-swap. The ref log is hash-chained. |
| D-05 | **Per-database visibility** through row-level security in the hub. |
| D-06 | **Attached-branch model**: a live database equals the working tree of its attached branch. Feature branches can be materialized as clones. |
| D-07 | **Debounced auto-commit** with one commit per (database, login, quiet window); a message is generated from the captured events. |
| D-08 | **Thin trigger, smart agent.** The trigger is pure SQL and only enqueues. The agent is the same `gitql` binary in `agent --hub` mode. |
| D-09 | Three capture levels: **Trigger** (real-time), **Observer** (polling), **Hybrid** (trigger plus a periodic reconciliation snapshot, the default). |
| D-10 | Each repository has a **primary**: `hub` (DBA shops) or `git` (dev-first shops). The non-primary side is a mirror, and writes to it go through merge. |
| D-11 | **No long-lived branch per database engine.** One trunk; each engine is a package behind the `HubStore` and `CaptureSource` ports, with its own maturity level (GA/Beta/Experimental), its own store version and optional per-engine packaging. Doc 05. |
| D-12 | **An engine is supported when it passes the shared hub conformance suite.** That replaces "a separate version per engine". Doc 05 §2.2. |
| D-13 | `vision/server-hub` is a **short-lived** spike branch. It merges to `main` behind `GITQL_EXPERIMENTAL=hub` once H1 passes. |
| D-14 | **One binary, all engines, run-time selection.** The installer chooses which engines to *configure*, not which to compile. Doc 06 §3. |
| D-15 | **Machine-level Connection Registry** (`workspace.db` + OS credential vault) shared by the CLI, Console and agent; connections identified by server fingerprint. Users switch the **active connection** like a `kubectl` context. Doc 06 §5–6. |
| D-16 | **One agent service supervises many hubs** across engines and servers (e.g. two SQL Server instances + one MySQL), each hub isolated (failures, leases, backoff). Doc 06 §5.1. |
| D-17 | **Provisioner port** per engine: preflight → plan (reviewable SQL) → apply → verify; **script-only** install is a first-class path for change-controlled production. Doc 06 §4. |
| D-18 | **Least privilege by default:** hub is read-only to users, the agent has read-only *metadata* rights on tracked DBs, and **deploy rights are a separate opt-in principal**. Doc 06 §4. |
| D-19 | **Local hub placement** (embedded SQLite `HubStore`) for servers that can't host a hub database; same Git objects, migratable to a remote hub. Doc 06 §5.3. |
| D-20 | **GitQL Console = the Phase 10 web UI in local mode** (localhost, optional WebView2 window), not a separate desktop codebase. Doc 06 §8. |
| D-21 | **Projects** group tracked databases across connections and engines; project manifests extend D-01 manifests across hubs. Doc 06 §7. |

## 4. Documents in This Folder

| File | Contents |
|---|---|
| [01-architecture.md](01-architecture.md) | Components, repo topology (repo per DB, server repo, manifest), attached branches, capture → commit pipeline, sync with external Git, multi-server promotion |
| [02-hub-schema.md](02-hub-schema.md) | Full hub DDL (SQL Server reference), the Git-compatible object store, refs and ref log, event queue, query views, security model |
| [03-engine-mapping-and-edge-cases.md](03-engine-mapping-and-edge-cases.md) | How each of SQL Server, PostgreSQL, MySQL and Oracle implements the hub, and the hub-specific edge cases |
| [04-roadmap.md](04-roadmap.md) | Phased plan with a shared core track and parallel engine tracks, exit criteria, and open questions |
| [05-engine-variants-and-branching.md](05-engine-variants-and-branching.md) | How each engine's hub differs without separate branches: ports, capabilities, maturity levels, conformance suite, branching, CI, versioning |
| [06-installer-console-and-multi-connection.md](06-installer-console-and-multi-connection.md) | Installer with per-engine setup wizard, hub/login/permission provisioning, one executable with many connections across engines, active-connection switching, local hubs, projects, and the GitQL Console GUI |

## 5. How This Fits the Existing Plan

| Existing piece | In Hub mode |
|---|---|
| D01 `RepoStore` port (ADR-04) | New adapter **`repo/sqlhub`**. The core (diff, merge, plan, apply) is **unchanged**. This confirms the port design. |
| D03 repo format | **Identical.** The trees in the hub contain exactly the files of D03, so a clone from the hub is a normal GitQL repo. |
| D04 `_gitql` in-target store | Still used for **deployments, locks and the script ledger** in each target. `ddl_events` moves to the hub's event queue on SQL Server; the other engines keep it local and the agent drains it (doc 03). |
| D05 team server | The team server can **register hubs as sources**: fleet view across servers, approvals. Hub mode works **without** the team server. |
| Phase 10 web UI | Reused as the **GitQL Console** in local mode (`gitql console`), backed by the workspace catalog instead of the central PostgreSQL store (doc 06 §8). |
| `internal/config` (`gitql.yaml`, one `engine` per project) | Unchanged and still supported. A target can now reference a registry connection by name (`connection: sql-prod-01`) instead of a DSN (doc 06 §5.2). |
| Phases 00–06 | Prerequisites. Hub mode starts after Phase 03 (apply) and Phase 05 (capture). |
