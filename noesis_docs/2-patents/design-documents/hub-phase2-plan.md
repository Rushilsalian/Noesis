# GitQL Phase 2 Plan: Server-Based "Hub" Mode (Summary)

> **Branching update (2026-12-03):** V2 is its own product on `GitQL_V2`; see [branch plan](../branch_planning.md). The rule of no per-engine branches still holds; the single-trunk and merge-to-`main` instructions below are superseded.

> Condensed from `md_files/server_based_git/` (README + docs 01–06).
> Phase 1 (phases 00–11, tracked in `md_files/phaseWiseProgress/`) is complete. Phase 2 builds on it.
> **Status:** vision/proposal. An **additional operating mode** on top of the existing core (phases 00–11), not a replacement.

---

## 1. Idea in One Paragraph

Install **one restricted "hub" database per database server** (`GitQL` on SQL Server, `gitql_hub` on PostgreSQL/MySQL, `GITQL_HUB` schema per Oracle PDB). The hub stores **version history, branches, tags and the audit trail for every database on that server**. DDL changes made by anyone (SSMS, scripts, app deployments) are **captured automatically** and committed to that database's branch, attributed to the real login. History is **readable with plain SQL** but writable only by the GitQL agent. Data is stored in **Git's native object format**, so it can be pushed to or pulled from GitHub/GitLab/Azure DevOps with no conversion.

## 2. Why

Phase 1 is *Git-first* (developer runs `gitql commit`, CI applies). DBA-heavy shops don't work that way:

| Reality | Problem for Git-first |
|---|---|
| Changes made directly in SSMS / SQL Developer | Nobody commits → history gaps, permanent drift |
| 10–200 databases per instance | 200 repos + 200 CI configs |
| DBAs/auditors don't use Git, want "who changed what, when" in SQL | CLI + Git host is a barrier |
| Air-gapped / regulated servers | Can't reach GitHub |

**Hub adds:** zero-ceremony history, one place per server (incl. logins, jobs, linked servers), SQL-native queries (`SELECT * FROM gitql.v_object_history …`), offline operation with later sync, and full reuse of the existing diff/merge/plan/apply core.

## 3. Key Decisions

| ID | Decision |
|---|---|
| D-01 | One hub per server (per PDB on Oracle): **one repo per tracked database + a `server` repo + a `manifest` repo** pinning a consistent set of commits for server-wide tags |
| D-02 | Store **byte-identical Git objects** (SHAs equal `git hash-object`); export/import is lossless |
| D-03 | Strongly recommend an **external Git anchor** (scheduled/per-commit push) – history shouldn't live only on the server it describes |
| D-04 | **Tamper-evident**, not absolute read-only: append-only via procedures, refs by compare-and-swap, **hash-chained ref log**, anchor detects rewrites |
| D-05 | **Per-database visibility** via row-level security (you see history only for DBs you can `VIEW DEFINITION` on) |
| D-06 | **Attached-branch model**: a live DB = working tree of exactly one branch; switching = plan + apply, never automatic; other branches may be materialized as *branch databases* |
| D-07 | **Debounced auto-commit** (default 5 min quiet window, 30 min max) per (database, login) |
| D-08 | **Thin trigger, smart agent**: trigger only enqueues; the `gitql agent --hub` service (same binary) does the heavy work |
| D-09 | Capture levels: **Trigger** (real-time) · **Observer** (polling, no triggers) · **Hybrid** (trigger + periodic reconcile, default) |
| D-10 | Each repo has a **primary**: `hub` (DBA shops) or `git` (dev-first); the other side is a mirror, writes go through merge |
| D-11/12 | **One trunk, no per-engine branches.** Engines are packages behind shared ports; "supported" = passes the shared **conformance suite** |
| D-13 | `vision/server-hub` is a short-lived spike; merge to `main` behind `GITQL_EXPERIMENTAL=hub` once C0 passes |
| D-14 | **One binary, all engines**; the installer picks which engines to *configure*, not compile |
| D-15 | **Connection Registry** per machine (`workspace.db` + OS vault); many connections across engines/servers; switch the **active connection** like a `kubectl` context |
| D-16 | **One agent service supervises many hubs** (e.g. 2× SQL Server + 1 MySQL), each isolated |
| D-17 | **Provisioner port** per engine: preflight → reviewable SQL plan → apply → verify; **script-only** install for change-controlled prod |
| D-18 | **Least privilege:** users get read-only views; agent gets read-only *metadata* rights on tracked DBs; deploy rights are a separate opt-in login |
| D-19 | **Local hub** (embedded SQLite) for servers that can't host a hub DB; migratable to remote with identical SHAs |
| D-20 | **GitQL Console** = the Phase 10 web UI in local mode (localhost, optional WebView2 window) |
| D-21 | **Projects** group DBs across connections/engines; project manifests tag them together |

**Risks addressed:** same failure domain (anchor), sysadmin can edit tables (hash chain + anchor), info leak across DBs (RLS), commit spam (debounce + squash), DDL slowdown (thin trigger), prod trigger approval friction (observer mode), two sources of truth (hub = another Git remote with a designated primary).

## 4. Architecture

```
Live DBs ──DDL──► thin server trigger ─► hub.event_queue
                                          │
 gitql agent --hub  (Windows service / systemd; only writer to hub)
   ├ capture worker : lease events → debounce → re-introspect affected objects
   │                  → canonical files → tree → commit → CAS ref update → ref_log
   ├ reconcile worker: periodic full snapshot; mismatch → "reconcile" commit (catches missed events)
   ├ sync worker    : push/fetch to external Git anchor (optional smart-HTTP serve)
   └ job worker     : plan/apply/branch-DB clone requests from CLI/server

 DBAs/auditors: SELECT-only on views (RLS-filtered)      CLI: `gitql hub …` submits requests
```

**Rules**
- Agent is the **only writer**; the CLI submits *requests* that the agent validates and executes.
- If the agent is down, capture continues (trigger is pure SQL); commits catch up later.
- **Events are hints, not truth:** commit content always comes from introspection, so rolled-back DDL or missed events can't create false history.
- Author = original login mapped via `identity_map` (fallback `login@server`); committer = `gitql-agent`; trailers carry event IDs, host, app. GitQL's own applies (`gitql.apply=1` session context) don't produce capture commits.

**Operating modes per repo:** *Hub-primary* (anyone in SSMS, captured) · *Git-primary* (changes only via PR → CI → apply; hub capture = **drift alarm**) · *Observe-only* (read-only history, first adoption step). Typical: dev hubs hub-primary, prod hubs git-primary.

**Topology**
```
hub: repo server | repo db/Sales | db/HR | db/Billing | repo manifest ({Sales:<sha>, HR:<sha>, …})
```
Repo-per-DB (not monorepo) → independent versions/tags, easy DB moves, repo = security boundary, scales to 200 DBs; manifest handles cross-DB consistency.

**Anchor sync:** hub-primary → fast-forward push only (divergence → fetch into `refs/remotes/anchor/*` + merge request, never force). Git-primary → fetch; hub-captured changes go to `refs/drift/<db>/<ts>`. Promotion dev → test → prod always goes **by ref through the anchor**.

## 5. Hub Schema (SQL Server reference, `gitql` schema)

| Table / object | Purpose |
|---|---|
| `repos` | name, kind (server/database/manifest), source_db, primary_side, hash_algo, anchor_url |
| `objects` | Git blob/tree/commit/tag rows (compressed), PK (repo_id, sha); append-only |
| `refs`, `ref_log` | refs updated only via `cas_ref`; ref_log hash-chained (`prev_hash`, `entry_hash`) |
| `commits`, `path_changes`, `head_files` | query projections (rebuildable from objects) |
| `tracked_databases` | attached_ref, capture_level, debounce/max_wait/reconcile settings, `database_guid` |
| `branch_databases` | clone method, expiry, drop_on_merge |
| `event_queue` | capture queue (no FKs/CHECKs on insert path; sensitive SQL redacted by event type) |
| `requests` | the only way users ask for changes (branch/merge/tag/checkout/push/fetch/export/reconcile/branch_db) |
| `identity_map`, `settings`, `agents` | login → person, store_version, agent leases |

**Design rules H1–H7:** Git object model as rows · append-only (immutability trigger; gc only with session flag) · refs by CAS only · single writer (`gitql_agent`; no direct DML on base tables) · users read **views** under RLS · rebuildable projections · **capture queue never blocks user DDL** (trigger checks hub state, swallows errors).

**Security roles:** `gitql_reader` (views) · `gitql_requester` (+ request procs) · `gitql_agent` (write procs) · `gitql_admin`. RLS predicate = admin/agent, or `VIEW DEFINITION` on source DB.

**Capture trigger (SQL Server):** one `ON ALL SERVER FOR DDL_EVENTS` trigger, `EXECUTE AS` a low-privilege login, skips if hub offline/read-only/single-user, ignores `GitQL`/`tempdb` and untracked DBs, redacts login/credential/key events.

**User-facing views:** e.g. `gitql.v_object_history` (who changed `dbo.Orders`, when, with definition after).

## 6. Engine Mapping

| Concern | SQL Server | PostgreSQL | MySQL 8 | Oracle 19c+ |
|---|---|---|---|---|
| "Server" | Instance | Cluster | Instance | One PDB |
| Hub | DB `GitQL` | DB `gitql_hub` | DB `gitql_hub` | Schema `GITQL_HUB` |
| Tracked unit | Databases | Databases | Databases | **Schemas** |
| Capture | **One** server DDL trigger → hub | Event trigger per DB (+ `template1`) → local `_gitql.ddl_events` → agent drains | **Binary log** reader (no triggers); login via `performance_schema` | `AFTER DDL ON DATABASE` trigger (autonomous txn) |
| Visibility | RLS + `VIEW DEFINITION` | RLS + `has_database_privilege` | Per-database views, grants mirrored by agent | VPD (`DBMS_RLS`) |
| Compression | `COMPRESS()` | TOAST lz4 | `COMPRESS()` | `UTL_COMPRESS` (avoid SecureFile – licence) |
| Branch DB clone | COPY_ONLY restore or build from branch | `CREATE DATABASE … TEMPLATE` | Build from branch | Build from branch / PDB clone |
| Maturity target | **GA** | Beta → GA | Experimental → Beta | Experimental |

**Notes:** SQL Server is the best fit (Azure SQL DB → observe mode only; Availability Groups need the trigger on every replica). PostgreSQL roles/tablespaces are polled into the `server` repo. MySQL binlog lacks the login (documented limit) and loses events if the agent is offline past `binlog_expire_logs_seconds` (reconcile covers). Oracle CDB-wide hub is out of scope; wrapped PL/SQL = existence + hash only.

## 7. Key Edge Cases (HB-01 … HB-20)

- **Hub offline / restoring / read-only** → trigger skips; reconcile commit later (HB-01).
- **Hub transaction log full** → highest-impact risk (HB-02): dedicated volume, small queue, log-usage alerts, test that user DDL is still never blocked; fallback = auto-disable trigger.
- **DB renamed / restored over / dropped / created** → matched by `database_guid`; restore → reconcile commit + alert; drop → repo kept, tagged `dropped/<ts>`; new DB → reported, auto-tracked only by pattern (HB-03..06).
- **Rolled-back DDL** → no false history (HB-07). **Bulk deploy (10k statements)** → one commit via debounce (HB-08).
- **Two logins, same object** → one commit with `Co-authored-by` (HB-09). **GitQL's own applies** ignored (HB-10).
- **Non-DDL changes** (Agent jobs, `sp_configure`, PG roles) → polled at reconcile (HB-11).
- **Cross-DB references** → `ExternalRef` + manifest; tagging warns on uncommitted drift (HB-12).
- **Sysadmin tampering** → `gitql hub verify` recomputes SHAs + chain vs anchor (HB-13). **Hub/GitHub divergence** → fetch + merge request, never force (HB-14).
- **Abandoned branch DBs** → `expires_at` + `hub gc` (HB-15). **Duplicate agents** → leases + `READPAST/UPDLOCK` + CAS (HB-16).
- **Identity mapping** (AD/LDAP), **secrets in SQL** (redaction + `mask_sql`), **encrypted modules** (hash only), **clock skew** (always use DB-server time) (HB-17..20).

## 7a. Installer, Single Interface & Multi-Connection (doc 06)

**Install flow** (MSI on Windows, deb/rpm, container, or portable zip; all run the same Go wizard):

```
MSI features: [Core] [Console] [Agent service] engines to configure: [SQL Server] [PostgreSQL] [MySQL] [Oracle]
      │
      ▼
gitql setup (GUI or TUI): role → engine + connection form → test → one-time admin credential → preflight
   → hub placement (remote GitQL DB | local) → capture level + primary → pick databases
   → PERMISSION PLAN (show every SQL statement: Run now | Save script for DBA) → apply → anchor → initial snapshot
   → open GitQL Console
```

**What gets provisioned (per engine, by `Provisioner`):**

| Principal | Rights |
|---|---|
| Hub DB (`GitQL` / `gitql_hub` / `GITQL_HUB`) | **Read-only for users** (views + RLS); writable only through agent procedures |
| `gitql_agent` login | Hub write procs + **read-only metadata** on tracked DBs (`VIEW ANY DEFINITION` / catalog roles / `SHOW VIEW`, `REPLICATION CLIENT`…); **no data, no DDL** |
| `gitql_deployer` (opt-in) | DDL rights for `apply` / branch DBs, used only when a request needs it |
| Users | `gitql_reader` / `gitql_requester` / `gitql_admin` roles in the hub |

**One exe, many connections:**

```
Workspace (workspace.db + vault)
├─ sql-prod-01 (mssql)  → hub GitQL → Sales, HR, Billing
├─ sql-dev-02  (mssql)  → hub GitQL → Billing
├─ shop-mysql  (mysql)  → hub gitql_hub → shop, inventory
├─ legacy-pg   (postgres) → LOCAL hub → crm
└─ Projects: Webshop = {shop-mysql/shop, shop-mysql/inventory}; Finance = {sql-prod-01/Billing, sql-dev-02/Billing}
```

- **CLI:** `gitql conn add|list|test|use <name> [--db X]`, one-off `--conn <name>`, `GITQL_CONN`. `gitql.yaml` targets may say `connection: sql-prod-01`.
- **Console:** connection switcher + Object-Explorer tree (Connection → Hub → DB → Branches/Tags/History), several connections open in tabs.
- **Agent:** one service, one runtime per connection; one failing server never stops the others; leases prevent two agents from running the same hub.
- **Safety:** connections identified by **server fingerprint** (detects aliases and "wrong server behind the same name"); jobs are bound to a connection ID, not to the current UI selection.

## 8. Code Structure (one trunk, ports + adapters)

```
internal/
├─ hub/                      engine-NEUTRAL (~70%)
│  ├─ objects/ capture/ refs/ sync/ requests/ gc/ hubtest/ (conformance suite)
│  └─ port.go                HubStore + CaptureSource interfaces, HubCapabilities
├─ engine/{mssql,postgres,mysql,oracle}/hub/   engine-SPECIFIC (~30%): bootstrap/NNNN.sql (go:embed),
│                            capture trigger/source, store.go
└─ repo/sqlhub/              RepoStore adapter over any HubStore
internal/workspace/ (+ vault/)   connection registry, credentials, active context        (doc 06)
internal/hub/{provision.go, supervisor/, localstore/}   Provisioner port, multi-hub agent, SQLite hub
internal/engine/<x>/hub/provision.go (+ provision/*.sql)   per-engine grants/install
internal/setup/                  wizard state machine (TUI + GUI)
deploy/installer/                WiX MSI, nfpm deb/rpm, service units
```

- **Ports:** `HubStore` (Install, PutObjects, GetObjects, CASRef, Refs, WriteProjections, Requests, Capabilities), `CaptureSource` (Start, Lease, Ack, Checkpoint) and `Provisioner` (Preflight, Plan, Apply, Verify, Uninstall).
- Shared code branches on **capabilities, never engine names** (enforced by a grep test in CI).
- **Maturity registry** (GA / Beta / Experimental) with `GITQL_EXPERIMENTAL=<engine>-hub` gating; promotion = one-line PR with checklist.
- **Per-engine store versions** (`bootstrap/NNNN.sql`); newer tool upgrades older stores, older tool refuses newer. One SemVer for the binary; generated `docs/compatibility.md`.
- **Build tags** (`no_oracle`, `no_mysql`) and per-engine installers (e.g. MSI for SQL Server) from the same commit.

## 9. Branching & CI

- **Trunk `main`** always releasable; short-lived `feat/<phase>-<engine?>-<topic>` (≤ 1–2 weeks); `vision/server-hub` only until C0 lands; `release/vX.Y` for maintenance (fixes land on main first, then cherry-pick). **No per-engine branches** (4 branches → missed cherry-picks, drifting formats, no cross-engine features).
- **Path-filtered CI:** changes to `internal/hub|model|canonical|diff|merge|plan` → full conformance matrix on all engines; engine dir changes → that engine's matrix (MSSQL 2019/2022/Azure SQL Edge, PG 13–17, MySQL 8.0/8.4, Oracle 23ai Free nightly). Nightly: everything + 200-database performance test.

## 10. CLI Additions

```
gitql hub install --server <dsn> [--mode observe|trigger|hybrid]
gitql hub track <db...> [--primary hub|git] [--branch main]
gitql hub status | log --db X [--object …] | blame --db X <object>
gitql hub branch --db X <name> [--with-db] | merge --db X <src> --into <dst>
gitql hub tag server-2026.11          # manifest commit
gitql hub push|fetch [anchor] | export --db X <dir>
gitql hub verify | gc | uninstall [--keep-history]
gitql agent --hub …                   # the service

# doc 06 additions
gitql setup [--engine e] [--gui|--tui] [--answers f.yaml] [--script-only --out f.sql]
gitql conn add|list|show|test|use|rm|export|import …      gitql --conn <name> <cmd>
gitql hub provision --conn X [--plan|--apply] [--placement remote|local] | upgrade | migrate --to remote
gitql project create|add|tag|status …
gitql console [--window] [--listen addr --auth windows|local]
gitql agent --service install|uninstall|start|stop     # one service, all hubs
```

## 11. Roadmap

**Prerequisites:** phases 01 (snapshot), 02 (diff), 03 (plan/apply), 05 (capture), 08 (SQL Server introspection) – all done.

### Core track (engine-neutral)

| Phase | Scope | Exit criteria | Status |
|---|---|---|---|
| **C0 Spike** | Git object encoding in Go, in-memory `HubStore`, export via `git` | SHAs equal `git hash-object`; `git fsck` passes → merge to `main` behind flag | **COMPLETED** (Audited & signed off) |
| **C1 Ports + conformance** | `HubStore`, `CaptureSource`, `HubCapabilities`, `hubtest` + in-memory reference impl | Reference impl passes suite; no engine names in `internal/hub` | Pending |
| **C2 Capture→commit engine** | Debounce, grouping, targeted re-introspection, commit builder, CAS retry, reconcile | 1,000 random events → trees equal fresh snapshot |
| **C3 Requests/branches/merge/tags/manifest** | Request processing, attached-branch rules, branch-DB orchestration | Merge into attached ref yields a plan, never auto-applies |
| **C4 Anchor sync/verify/gc** | Push/fetch packfiles, smart HTTP, divergence handling, `verify`, `gc` | Hub → GitHub → fresh hub keeps identical SHAs; tampering detected |

### Engine tracks (parallel after C1 + C2; each gated by the conformance suite)

| Engine | Steps | Outcome |
|---|---|---|
| **SQL Server** (first) | **E-MS1** DDL bootstrap + store + server trigger source; hub failure never blocks DDL · **E-MS2** RLS + SSMS views, AG install, Agent job/`sp_configure` polling · **E-MS3** MSI installer, trigger benchmark (<2 ms/DDL, <1 min lag at 50 DDL/s, 200-DB test) | **GA** |
| **PostgreSQL** | **E-PG1** store + per-DB event trigger/drain + `template1` · **E-PG2** RLS, new-DB detection, role polling · **E-PG3** perf test, `TEMPLATE` branch DBs | Beta → **GA** |
| **MySQL** | **E-MY1** store + binlog source w/ checkpoint (author test "limited") · **E-MY2** per-DB views, author enrichment · **E-MY3** binlog-gap detection, perf | Experimental → Beta → GA |
| **Oracle** | **E-OR1** PDB hub schema, system-trigger source, `UTL_COMPRESS` · **E-OR2** VPD, packages/wrapped code, scheduler polling | Experimental → Beta |

Each engine's first step (E-MS1, E-PG1, E-MY1, E-OR1) also delivers its **`Provisioner`**.

### Workspace & Console track (doc 06)

| Phase | Scope | Exit criteria |
|---|---|---|
| **W0 Connection Registry** | `workspace.db` (pure-Go SQLite), vault, fingerprints, active context, `gitql conn …`, `connection:` in `gitql.yaml` | One exe holds MSSQL + MySQL + PG connections and switches between them; no secrets leak |
| **W1 Provisioner + wizard core** | Provisioner port, TUI `gitql setup`, script-only, answer files, adopt existing hub | SQL Server hub + least-privilege agent login installed; DBA-run script passes `Verify`; re-run is a no-op |
| **W2 Multi-hub agent** | Supervisor: one service, N runtimes, isolation, Windows service/systemd | 2× MSSQL + 1 MySQL in one service; one server down → others keep committing |
| **W3 GitQL Console** | Phase 10 UI in local mode, switcher, Explorer tree, GUI wizard, history/branches/merges/drift/permissions screens | A DBA installs, tracks, browses, branches and merges (→ plan) entirely in the Console |
| **W4 Installers** | WiX MSI (feature tree, silent install, upgrade), deb/rpm, container, portable zip | Clean VM: MSI → SQL Server hub capturing in < 5 min |
| **W5 Projects + local hub** | Cross-hub projects/manifests/promotion matrix; SQLite `HubStore` + migrate to remote | Project tag pins MySQL + MSSQL DBs; local hub passes `hubtest` |

**Suggested order:** C0 → C1 → (C2 ‖ E-MS1 ‖ W0) → (C3/C4 ‖ E-MS2/3 ‖ W1 → W2) → W3 → W4 → E-PG → E-MY → W5 → E-OR.

**First release ("Hub 1.0, SQL Server")** = C0–C4 + E-MS1–3 + W0–W4: install from MSI, pick SQL Server, provision, manage everything from one Console, many SQL Server instances at once. MySQL/PG connections can already be registered and used for Git-first (Phase 1) operations; their hubs follow.

## 12. Recommendations

1. Treat the hub as a **Git remote**, not a new VCS (byte-compatible objects keep it portable).
2. **Events are hints**; commits always come from introspection.
3. **Sell "observe first"** – no triggers needed, easy production approval.
4. Keep **dev and prod hubs deliberately different** (hub-primary vs git-primary).
5. **Lead with the SQL views** in the pitch (`v_object_history` in SSMS).
6. **Measure and publish trigger overhead** (target < 2 ms per DDL).

## 13. Open Questions

1. Data versioning for reference tables (needs CDC/Change Tracking) – proposed: defer.
2. Agent packaging: Windows service/MSI vs container – likely both; MSI matters most for SSMS shops.
3. SSMS extension ("Object history" context menu) – check SSMS 21+ support.
4. Team server aggregating many hubs (fleet view) – assumption: hubs report to it but work without it.
5. Branch naming across many DBs – proposal: a **manifest branch** tying per-repo branches together.
6. Console: browser tab by default, `--window` (WebView2) opt-in? Native framework (Wails) only if WebView2 falls short.
7. Shared Console on a server: Windows auth first; larger teams → Phase 10 team server.
8. Require a gMSA agent identity for prod-tagged SQL Server connections?
9. Workspace scope: machine-wide for service connections + per-user for personal ones (proposal).
10. Authenticode code-signing certificate needed before W4.

## 14. Relationship to Existing Code

| Existing piece | In Hub mode |
|---|---|
| `RepoStore` port (ADR-04) | New adapter `repo/sqlhub`; core diff/merge/plan/apply **unchanged** |
| D03 repo format | Identical – a clone from the hub is a normal GitQL repo |
| D04 `_gitql` in-target store | Still used for deployments, locks, script ledger; `ddl_events` queue moves to hub on SQL Server, other engines drain locally |
| D05 team server | Can register hubs as sources (fleet view/approvals); hub works without it |
| Phases 00–06 | Prerequisites (hub starts after 03 apply and 05 capture) |
| Phase 10 web UI (`internal/server/ui`) | Reused as the **GitQL Console** in local mode, with a workspace-backed store adapter |
| `internal/config` (`gitql.yaml`, one engine per project) | Unchanged; targets may reference a registry connection by name instead of a DSN |
| `engine.Get(ctx, engine, dsn)` registry (Phases 07–09) | Already lets one binary drive all engines; the agent picks the adapter per connection at run time |

**New edge cases HB-21…HB-33** (doc 06 §11): missing admin rights → preflight + script; duplicate/alias servers; different server behind a known name; expired agent credential; revoked grants (permission drift); two machines on one hub; switching context during a job; newer workspace version; portable mode without service; uninstall with history export; lost local-hub machine.

**Source docs:** `md_files/server_based_git/{README,01-architecture,02-hub-schema,03-engine-mapping-and-edge-cases,04-roadmap,05-engine-variants-and-branching,06-installer-console-and-multi-connection}.md`
