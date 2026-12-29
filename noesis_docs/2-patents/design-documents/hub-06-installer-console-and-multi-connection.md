# Hub Mode: Installer, GitQL Console & Multi-Connection Workspace

> **Question:** How does someone actually get hub mode running? Specifically:
> 1. An **installer** that asks which database engine(s) to set up for, and provisions the hub (a restricted database, logins and permissions) on the chosen server.
> 2. **One interface** (GUI + CLI) to manage connections, history, branches and merges after installation.
> 3. **One executable** that can hold **many connections across engines** (one project on MySQL, another on SQL Server, several SQL Server instances, many databases under one SQL Server hub) and lets the user **switch the active connection**.
>
> **Answer:** Yes. `gitql.exe` already contains every engine adapter (Phases 07–09) and an embedded web UI (Phase 10), so no new product is needed. This doc adds four pieces on top of the hub core (docs 01–05):
> - a **Connection Registry**: a per-machine catalog of servers, credentials and projects
> - a **Provisioner** port: per-engine install of the hub, roles, logins and grants
> - a **multi-hub agent**: one service that runs many hubs on many engines
> - the **GitQL Console**: the Phase 10 UI in local mode, with a connection switcher

---

## 1. What Changes Compared with Docs 01–05

| Before (docs 01–05) | Now (this doc) |
|---|---|
| `gitql hub install --server <dsn>`: one DSN at a time, typed on the CLI | A **wizard** (GUI or `gitql setup`) per engine, with preflight checks, a permission preview and a script-only mode |
| One `gitql agent --hub` process per hub | **One agent service per machine** supervising N hubs on any mix of engines |
| Connections live in each project's `gitql.yaml` (one `engine` per project) | A **machine-level Connection Registry** shared by the CLI, Console and agent. `gitql.yaml` can point at a registry entry by name. |
| GUI only through the team server (Phase 10) | **GitQL Console**: the same embedded UI running locally (`gitql console`), with no team server required |
| Engine choice made at build time (build tags) | One full `gitql.exe`. The **installer chooses which engines to configure**, not which to compile. |

---

## 2. Concepts and Vocabulary

```
Workspace (one per machine or user: %ProgramData%\GitQL or ~/.gitql)
├─ Connection  "sql-prod-01"   engine=mssql    host=SQLPROD01\MAIN   auth=windows
│   ├─ Hub     GitQL (installed, store v3, mode=hybrid, primary=git)
│   ├─ Tracked database  Sales    → repo db/Sales   attached: refs/heads/main
│   ├─ Tracked database  HR       → repo db/HR      attached: refs/heads/main
│   └─ Tracked database  Billing  → repo db/Billing attached: refs/heads/release/2026.11
├─ Connection  "sql-dev-02"    engine=mssql    host=SQLDEV02         auth=sql (vault: cred/sql-dev-02)
│   └─ Hub     GitQL ...       (dev hub, primary=hub)
├─ Connection  "shop-mysql"    engine=mysql    host=mysql.internal:3306
│   └─ Hub     gitql_hub ...   tracked: shop, inventory
├─ Connection  "legacy-pg"     engine=postgres host=pg-legacy    hub=LOCAL (no rights to create a DB on that server)
│   └─ Hub     (local store in the workspace)  tracked: crm
└─ Project     "Webshop"       = { shop-mysql/shop, shop-mysql/inventory, anchor: github.com/acme/webshop-db }
   Project     "Finance"       = { sql-prod-01/Billing, sql-dev-02/Billing, anchor: ado/finance-db }
```

| Term | Meaning |
|---|---|
| **Workspace** | The local catalog (`workspace.db`) plus the credential vault. One per machine for the service, optionally one per user for the Console. |
| **Connection** | One server endpoint: engine, host/port/instance, auth method, credential reference, TLS settings, tags (`env=prod`). **Identity** is the server's own fingerprint (§6.3), not the hostname, so duplicates are detected. |
| **Hub** | The hub store for that connection: **remote** (the `GitQL` DB on the server, docs 01–02) or **local** (a hub store kept in the workspace, for servers where you can't or may not create a database; §5.3). |
| **Tracked database** | One database (Oracle: one schema) under a connection, which becomes one hub repo (D-01). |
| **Project** | A **user-defined group of tracked databases across any connections and engines**, with an optional Git anchor. It drives the Console's default view and cross-hub tags (§7). |
| **Active context** | The connection (and optional project/database) that the CLI or Console currently points at, like a `kubectl` context. |

---

## 3. Installer

### 3.1 Packaging: one binary, several shells

| Artifact | Contents | Audience |
|---|---|---|
| `gitql-setup-x64.msi` (WiX) | `gitql.exe`, Windows service registration, Start-menu shortcut "GitQL Console", optional PATH entry | Windows / SSMS shops (primary) |
| `gitql_<ver>_amd64.deb` / `.rpm` | binary, `gitql-agent.service` systemd unit, `/etc/gitql/` | Linux DB hosts |
| `ghcr.io/…/gitql` container | binary; agent mode by default | Kubernetes / Docker |
| Plain `gitql.exe` (zip) | binary only; `gitql setup` runs the same wizard in a terminal | Portable, air-gapped, locked-down machines |

There is still **one SemVer and one binary** (doc 05 §5). Installers are thin wrappers that copy the binary, register the service and then launch **the same wizard** (`gitql setup --gui` or `--tui`). All provisioning logic lives in Go, so the MSI, deb and zip install behave the same way.

### 3.2 MSI feature tree (what the user picks)

```
[x] GitQL Core (gitql.exe, CLI on PATH)                 required
[x] GitQL Console (desktop shortcut, local UI)          default on
[x] GitQL Agent service (runs hubs, capture, sync)      default on; off for "client only" installs
    Engines to configure now:                            (all adapters are always in the binary;
      [x] SQL Server                                      this only selects which wizard pages run)
      [ ] PostgreSQL
      [ ] MySQL
      [ ] Oracle   (Experimental, shows the limits from doc 03)
[ ] Team-server registration (enrol with a Phase 10 server URL + token)
```

The **"engines to configure"** choices only pre-select the wizard's first connection pages. You can add more engines later from the Console or with `gitql conn add`, without reinstalling. Build-tag-trimmed binaries (`no_oracle`, doc 05 §3) stay available for licence-sensitive customers, but they aren't the default.

### 3.3 Setup wizard (GUI and TUI share the same steps)

| # | Step | What happens | Engine-specific? |
|---|---|---|---|
| 1 | **Install role** | *Client only* (Console + CLI, connects to hubs that already exist) · *Agent host* (runs the service) · *Both* (single DBA workstation or small shop) | No |
| 2 | **Engine & connection** | Pick an engine, then a form adapted to it: SQL Server (instance, Windows/SQL/Entra auth, encrypt, trust cert), PostgreSQL (host, port, sslmode, db), MySQL (host, port, TLS), Oracle (EZConnect/TNS, PDB service). **Test connection** button. | Form + DSN builder |
| 3 | **Admin credential (one-time)** | An elevated login used **only for provisioning** (`sysadmin` / superuser / `root` / `DBA`). Not stored unless the user ticks "keep for future upgrades" (then it goes into the vault, §6.2). | No |
| 4 | **Preflight** | Version and edition check, permission check, capture-capability detection (e.g. Azure SQL DB → observe only; MySQL `binlog_format=ROW` + `binlog_row_metadata=FULL`; PG `wal_level`/event-trigger rights; Oracle PDB vs CDB), disk/log space for the hub, AG/replica detection, existing hub detection (§6.4) | `Provisioner.Preflight` |
| 5 | **Hub placement** | *Remote hub* (create `GitQL` / `gitql_hub` / `GITQL_HUB` on that server, recommended) or *Local hub* (keep history in the workspace; no DB created on the server; §5.3) | No |
| 6 | **Capture level & primary** | Observe / Trigger / Hybrid (D-09), recommended per preflight result; primary = hub or git (D-10); debounce settings | Capabilities decide which options are enabled |
| 7 | **Databases to track** | A checklist of user databases (system DBs hidden), auto-track pattern (HB-06), default branch name | Tracked unit = DB or schema |
| 8 | **Permission plan (preview)** | Shows **every SQL statement** that will run: create hub, roles, logins, grants, trigger. Options: **Run now**, **Save script** (hand it to a DBA / change board), **Copy**. | `Provisioner.Plan` |
| 9 | **Apply** | Runs the plan in steps with progress, is idempotent and re-runnable, and rolls back the hub DB if a step fails before the trigger is enabled | `Provisioner.Apply` |
| 10 | **Anchor (optional)** | Git remote URL + token (vault), push schedule | No |
| 11 | **Initial snapshot** | Agent takes the first full snapshot of each tracked DB → commit `initial import` | No |
| 12 | **Done** | Opens the Console on the new connection | No |

**Script-only mode is important for production.** Many DBAs won't let an installer run as `sysadmin`. `gitql setup --script-only --engine mssql --out hub-install.sql` produces the reviewed script. After a DBA has run it, `gitql conn add … --adopt` verifies the result (§6.4) and registers the connection.

**Silent install:** `msiexec /i gitql-setup-x64.msi /qn ANSWERFILE=C:\gitql\answers.yaml`, or `gitql setup --answers answers.yaml`. The answer file contains no secrets, only vault references or `${env:VAR}` placeholders (same rule as `internal/config` `resolveSecrets`).

---

## 4. Provisioning: Hub, Logins and Permissions per Engine

"A read-only DB with the necessary permissions" breaks down into **three separate privileges**. They must stay separate:

| Principal | Purpose | Can write the hub? | Access to tracked DBs |
|---|---|---|---|
| **`gitql_agent` login** (service identity) | Captures, commits, syncs | ✅ only through the write procedures (H4) | **Read metadata only**: `VIEW DEFINITION`, catalog views. **No data access, no DDL.** |
| **`gitql_deployer` login** (optional, off by default) | Runs `apply` / branch-DB creation when a request asks for it | ❌ | DDL rights on the tracked DBs. Created only if the user enables "allow GitQL to apply changes". Can be a separate credential that is used only per request (§6.2). |
| **Users** (`gitql_reader`, `gitql_requester`, `gitql_admin` roles in the hub) | Read history in SSMS or the Console; submit requests | ❌ (requests only) | Their own existing rights; RLS filters the hub by them (D-05) |

From the users' point of view the hub **is the read-only database**: they get `SELECT` on views only. The agent is the single writer. The agent's own access to the live databases is **read-only metadata**, so installing hub mode never gives the service the power to change production. That power is a separate, explicit opt-in (`gitql_deployer`).

### 4.1 Grants per engine (generated by `Provisioner.Plan`)

| | SQL Server | PostgreSQL | MySQL 8 | Oracle 19c+ (per PDB) |
|---|---|---|---|---|
| Hub container | `CREATE DATABASE [GitQL]` (+ dedicated log file path option, HB-02) | `CREATE DATABASE gitql_hub` | `CREATE DATABASE gitql_hub` | `CREATE USER GITQL_HUB … QUOTA` (schema = hub) |
| Agent principal | Login `gitql_agent` (SQL or gMSA/Windows) | Role `gitql_agent LOGIN` | User `'gitql_agent'@'<agent-host>'` | User `GITQL_AGENT` |
| Read metadata of tracked units | `VIEW ANY DEFINITION`, `VIEW SERVER STATE`, `CONNECT ANY DATABASE` | `pg_read_all_settings`, `CONNECT` on each DB, `USAGE` on schemas, `pg_read_all_data` **not** granted (metadata comes from catalogs) | `SHOW VIEW`, `SHOW_ROUTINE` (8.0.20+), `TRIGGER`/`EVENT` read via `information_schema`, `PROCESS`; **no** `SELECT` on user tables | `SELECT_CATALOG_ROLE`, `SELECT ANY DICTIONARY` |
| Capture rights | Trigger created by admin, `EXECUTE AS` low-privilege login (doc 02 §4) | Event trigger needs superuser at install time; drain needs `SELECT, DELETE` on `_gitql.ddl_events` | `REPLICATION SLAVE`, `REPLICATION CLIENT` (binlog reader) | `ADMINISTER DATABASE TRIGGER` used by the installer only |
| Hub write | `gitql_agent` role in `GitQL` (EXEC on write procs) | owner of `gitql_hub` objects via role | `EXECUTE` on hub procedures | owns `GITQL_HUB` procedures via grants |
| Visibility | RLS predicate (doc 02 §5) | RLS + `has_database_privilege` | Per-DB views + grants mirrored by the agent | VPD |
| Deployer (opt-in) | `db_ddladmin` per tracked DB | `CREATE` on schemas / owner role | `ALTER, CREATE, DROP, INDEX…` per DB | Targeted `CREATE ANY …` or schema owner proxy |

Every row is code in `internal/engine/<x>/hub/provision.go` plus embedded `.sql` templates. The plan is **data** (a list of statements with a reason for each), so the wizard, the script export and the tests all use the same source.

### 4.2 The Provisioner port (new, beside `HubStore` and `CaptureSource`)

```go
package hub

type Provisioner interface {
    // Preflight inspects the server with whatever credential is supplied; it never changes anything.
    Preflight(ctx context.Context, conn ConnSpec) (PreflightReport, error)
    // Plan returns the ordered, idempotent statements needed for the chosen options.
    Plan(ctx context.Context, conn ConnSpec, opts ProvisionOptions) (ProvisionPlan, error)
    // Apply executes a plan step by step, reporting progress; safe to re-run.
    Apply(ctx context.Context, conn ConnSpec, plan ProvisionPlan, progress func(Step)) error
    // Verify checks an installed hub (installed by us or by a DBA from the script): objects, grants, trigger, store version.
    Verify(ctx context.Context, conn ConnSpec) (VerifyReport, error)
    // Uninstall: drop trigger/roles; keep or drop history (`--keep-history` exports to Git first).
    Uninstall(ctx context.Context, conn ConnSpec, keepHistory bool) (ProvisionPlan, error)
}

type ProvisionOptions struct {
    Placement    Placement     // Remote | Local
    CaptureLevel CaptureLevel  // Observe | Trigger | Hybrid
    Primary      PrimarySide   // Hub | Git
    Track        []string      // databases / schemas
    AgentAuth    AuthSpec      // SQL login, Windows/gMSA, Entra, cert…
    Deployer     *AuthSpec     // nil = no deploy rights
    HubFiles     *FilePlacement // MSSQL: data/log paths (HB-02)
}
```

`Provisioner` joins the **conformance suite** (doc 05 §2.2): plan → apply → verify → re-apply (no-op) → uninstall, on each engine container.

---

## 5. One Executable, Many Connections

### 5.1 Process model

```
                         gitql.exe (one binary)
          ┌────────────────────────┼─────────────────────────────┐
   gitql <cli cmd>          gitql console                gitql agent --service
   (uses active context)    (local UI, 127.0.0.1)        (Windows service / systemd)
          │                        │                              │
          └──────── Workspace: workspace.db + credential vault ───┘
                                                                   │  supervises N hub runtimes
                         ┌──────────────┬──────────────┬───────────┴──────┬──────────────┐
                         ▼              ▼              ▼                  ▼              ▼
                   sql-prod-01     sql-dev-02     shop-mysql          legacy-pg     (more…)
                   mssql HubStore  mssql HubStore mysql HubStore      LOCAL store
                   trigger source  trigger source binlog source       poll source
                   own workers,    own workers…   own checkpoint…     own workers…
                   own lease
```

- **One agent service per machine, N hub runtimes inside it.** Each runtime is a supervised goroutine group (capture, reconcile, sync, job workers from doc 01) with its **own** engine adapter, lease (HB-16), rate limits and backoff. A crash or an unreachable server in one runtime **never stops the others**; the supervisor restarts it with exponential backoff and shows the state in the Console.
- **Engines are selected per connection at run time** through the existing `engine.Get(ctx, engName, dsn)` registry and the hub `Capabilities()`. Nothing is compiled per engine.
- The CLI and Console **don't talk to databases for hub writes**. They submit requests to the hub (doc 01 rule) or, for local hubs, to the agent's local API. Read-only queries (log, blame, diff) can go straight to the hub views.
- **Scaling:** one agent comfortably covers dozens of servers. For hundreds, or for network isolation, run more agents and assign connections to them (`connections.agent_id`); leases stop two agents from running the same hub.

### 5.2 Switching the active connection

| Surface | How |
|---|---|
| CLI | `gitql conn list` · `gitql conn use sql-prod-01` · `gitql conn use shop-mysql --db shop` · one-off: `gitql --conn legacy-pg hub log --db crm` · env `GITQL_CONN` |
| Console | A **connection switcher** at the top (like SSMS "Connect" / VS Code remote picker) plus an **Object-Explorer-style tree**: Connections → Hub → Databases → Branches / Tags / History. Several connections can be open at once in tabs. |
| Project repo | `gitql.yaml` can say `targets.prod.connection: sql-prod-01` + `database: Billing` instead of a DSN. Existing DSN-based configs keep working unchanged. |

The context is stored per user (`~/.gitql/context`), so switching never affects the service or other users.

### 5.3 Local hub (a server where you can't create a database)

Some servers forbid new databases: managed cloud instances, vendor-owned servers, change freezes. For those the HubStore runs **inside the workspace** with a pure-Go embedded store (**SQLite via `modernc.org/sqlite`**, no cgo, so `gitql.exe` stays a single static file). The repo layout and Git objects are identical (D-02), capture runs in **observe mode** (polling), and the anchor/export works the same way. Later, `gitql hub migrate --to remote` moves it to a remote hub without changing any SHA.

Trade-offs, shown in the wizard: no SSMS views on the server, history lives on the agent host (so the anchor is strongly recommended), and capture can only be observe mode.

---

## 6. Workspace: Catalog, Vault, Identity

### 6.1 Catalog schema (`workspace.db`, SQLite)

| Table | Key columns |
|---|---|
| `connections` | `conn_id`, `name` (unique), `engine`, `host`, `port`, `instance`, `service`, `params_json`, `auth_kind`, `cred_ref`, `tags_json`, `server_fingerprint`, `agent_id`, `created_at` |
| `hubs` | `hub_id`, `conn_id`, `placement` (remote/local), `hub_db`, `store_version`, `capture_level`, `primary_side`, `status`, `last_seen_at` |
| `tracked_units` | `hub_id`, `unit_name`, `database_guid`, `repo_name`, `attached_ref` (cache of the hub's `tracked_databases`; the hub is the truth for remote hubs) |
| `projects` / `project_members` | `project_id`, `name`, `anchor_url`, `cred_ref` / `project_id`, `hub_id`, `unit_name`, `role` (dev/test/prod) |
| `agents` | `agent_id`, `host`, `version`, `heartbeat_at` |
| `ui_users` (optional) | For a shared Console on a server: local accounts or Windows auth mapping |
| `settings`, `schema_version` | Workspace format version (newer tool upgrades, older refuses: same rule as D04 §8) |

The catalog holds **only pointers and settings, never history**. Losing it means re-adding connections; `gitql conn import/export` (YAML, no secrets) makes that quick.

### 6.2 Credentials

| Platform | Store |
|---|---|
| Windows | **Windows Credential Manager** (user context) / **DPAPI machine scope** for the service account |
| Linux | Secret Service (libsecret) when available, otherwise a file encrypted with a key in `/etc/gitql/key` (0600, owned by the service user) |
| Any | External references: `${env:VAR}`, `vault://…`, `azkv://…`, `aws-sm://…` (pluggable resolvers) |
| Preferred where possible | **No password at all**: Windows integrated auth / gMSA (SQL Server), Entra managed identity (Azure SQL), PG `peer`/cert auth, Oracle wallet |

`cred_ref` in the catalog points into the vault. Secrets are never written to `workspace.db`, logs, request rows or answer files. Admin credentials from wizard step 3 are kept in memory and discarded unless the user chose to keep them.

### 6.3 Server identity (avoid duplicates and mix-ups)

| Engine | Fingerprint |
|---|---|
| SQL Server | `SERVERPROPERTY('MachineName')` + `InstanceName` + `service_broker_guid` of `master` |
| PostgreSQL | `pg_control_system().system_identifier` |
| MySQL | `@@server_uuid` |
| Oracle | `v$database.dbid` + PDB `con_uid` |

The same server added under two names or through a DNS alias is detected and merged. A **different** server answering on a known name (failover, DNS change, restore to new hardware) raises an alert instead of silently writing history into the wrong hub. AG/replica failovers are allowed because the fingerprint set covers all replicas (doc 03).

### 6.4 Adopting an existing hub

If preflight finds a `GitQL` hub already on the server (installed from a script by a DBA, or by an agent on another machine):
- It is **verified** (`Provisioner.Verify`: objects, store version, grants, trigger).
- If another agent holds an active lease, the new machine registers as **client only** for that connection (Console/CLI read + requests) and does not start a second runtime.
- If the store version is older, an upgrade is offered (bootstrap `NNNN.sql`). If it is newer, the connection is read-only until the tool is upgraded.

---

## 7. Projects Across Engines and Servers

A **project** ties together databases that belong to one application, even when they're on different engines or servers:

| Need | How |
|---|---|
| "Webshop" = 2 MySQL DBs; "Finance" = SQL Server Billing on dev + prod | `project_members` rows; the Console's default view shows project members across connections |
| Consistent release tag across several hubs | **Project manifest**: a small Git repo (in the project's anchor, or a local repo in the workspace) whose commit pins `{connection/db: sha}`. This extends D-01's per-server manifest across hubs. `gitql project tag webshop-2026.12` |
| Promotion dev → prod | Same as doc 01 §7 (by ref through the anchor). The project defines the dev/test/prod members so the Console can show "prod is 3 commits behind dev" across servers. |
| Cross-engine projects (MySQL dev, PostgreSQL prod) | Allowed. Diff and plan use the Phase 11 translation layer and are clearly marked "cross-engine". |
| Bridge to Phase 1 (Git-first) projects | A project can also reference a classic `gitql.yaml` repo folder. The Console then shows its targets and status next to the hubs. |

---

## 8. GitQL Console (the single interface)

### 8.1 Technology

**Reuse the Phase 10 SPA** (`internal/server/ui`, embedded with `//go:embed`). `gitql console` starts the same API in **local mode**:

| Item | Local mode |
|---|---|
| Bind | `127.0.0.1` on a random port; opens the default browser. Option `--window` uses a **WebView2 window** (Windows ships it; no browser chrome, feels like a desktop app). |
| Auth | A one-time token in the launch URL + an OS-user check. No JWT setup needed. For a shared Console on a server: `--listen 0.0.0.0 --auth windows|local`, which reuses Phase 10 RBAC. |
| Store | `workspace.db` (instead of the team server's central PostgreSQL) behind the same `server/store` interface (new adapter) |
| Job execution | Forwarded to the local agent service (or run in-process when no service is installed: "portable mode") |

One UI codebase serves three deployments (portable, workstation, team server), with features gated by capability rather than forked.

### 8.2 Screens (additions to the Phase 10 UI)

| Screen | Purpose |
|---|---|
| **Connections** | Add/edit/test, engine-specific forms, health (reachable, lease holder, queue lag, last commit, store version), switcher |
| **Setup wizard** | §3.3, reachable from "Add connection → Install hub" |
| **Explorer tree** | Connection → Hub → Databases → Branches/Tags; right-click: History, Blame, Branch, Compare with…, Create branch DB, Export to Git |
| **History / Blame / Diff** | Phase 10 views, pointed at hub repos; filter by login, object, time |
| **Branches & Merges** | Create branch, merge request (into attached ref → **plan**, never auto-apply; D-06), conflicts, approval when the repo is git-primary |
| **Drift & Alerts** | Reconcile commits, `refs/drift/*` on git-primary repos, fingerprint mismatches, revoked grants, queue lag, HB-02 log space |
| **Projects** | Members across connections, manifest tags, promotion status matrix (dev/test/prod × DB) |
| **Agent** | Runtimes, restart, logs, version, pending requests |
| **Permissions** | Re-run preflight/verify, show missing grants, generate a fix script |

---

## 9. CLI Additions

```
gitql setup [--engine mssql|postgres|mysql|oracle] [--gui|--tui] [--answers f.yaml] [--script-only --out f.sql]
gitql conn add <name> --engine <e> --host … [--auth windows|sql|entra|cert] [--adopt]
gitql conn list | show <name> | test <name> | rm <name> | rename <a> <b>
gitql conn use <name> [--db <unit>]       # set active context (per user)
gitql conn export|import <file.yaml>       # no secrets
gitql --conn <name> <any hub command>      # one-off context
gitql hub provision --conn <name> [--plan|--apply] [--placement remote|local]
gitql hub verify --conn <name> | upgrade --conn <name> | migrate --conn <name> --to remote
gitql project create <name> | add <name> <conn>/<db> [--role dev|test|prod] | tag <name> <tag> | status <name>
gitql console [--window] [--listen addr --auth windows|local]
gitql agent --service [install|uninstall|start|stop]   # one service, all hubs in the workspace
```

Existing `gitql hub …` commands from doc 01 §8 keep working. `--server <dsn>` becomes an alternative to `--conn <name>`.

---

## 10. Code Structure Additions

```
internal/
├─ workspace/            catalog (SQLite), migrations, context file, import/export
│  └─ vault/             credential stores: wincred, dpapi, libsecret, file, env, external resolvers
├─ hub/
│  ├─ provision.go       Provisioner port + ProvisionPlan types (engine-neutral)
│  ├─ supervisor/        multi-hub runtime supervisor (backoff, health, leases)
│  └─ localstore/        HubStore on embedded SQLite (local hub, §5.3); passes hubtest
├─ engine/<x>/hub/
│  ├─ provision.go       Preflight/Plan/Apply/Verify/Uninstall for the engine
│  └─ provision/*.sql    templates (go:embed)
├─ server/store/workspace/  server.Store adapter over workspace.db (Console local mode)
└─ setup/                wizard state machine shared by TUI (bubbletea) and GUI (API endpoints)
cmd/gitql/  setup.go · conn.go · project.go · console.go
deploy/installer/  wix/ (MSI), nfpm (deb/rpm), service units
```

Rules from doc 05 still apply: shared code branches on capabilities, never on engine names. The provisioning differences sit entirely in `engine/<x>/hub/provision.go`.

---

## 11. Edge Cases (continuing HB-xx)

| ID | Case | Handling |
|---|---|---|
| HB-21 | Admin creds lack a needed right (e.g. no `CONTROL SERVER` to create the server trigger, not superuser on PG for the event trigger) | Preflight lists exactly what's missing; offers observe mode or a script for a DBA |
| HB-22 | Same server registered twice / via alias | Fingerprint match (§6.3) → merge prompt |
| HB-23 | Hostname now points at a different server | Fingerprint mismatch → runtime paused, alert, no writes |
| HB-24 | Agent credential expired / password rotated | Runtime goes `auth_failed`; capture keeps queueing on the server (trigger); Console prompts to update the vault entry |
| HB-25 | Grants revoked after install | Periodic `Verify` → "permission drift" alert + fix script |
| HB-26 | Two machines both try to run the same hub | Hub lease (HB-16); the second registers as client only (§6.4) |
| HB-27 | User switches active connection while a job runs | Jobs are bound to a connection id at submit time, never to "the active context" |
| HB-28 | Workspace from a newer tool version | Older tool refuses writes, read-only mode (same rule as D04 §8) |
| HB-29 | Installer run on the DB server itself vs a separate host | Both supported; wizard recommends a separate agent host for prod (failure-domain separation, D-03) |
| HB-30 | Portable zip with no service | Console runs runtimes in-process while it is open; warns that capture only commits while it runs (trigger queue still fills) |
| HB-31 | One server hosts DBs belonging to different projects/teams | Repo per DB + RLS (D-05); projects are only a view, not a security boundary |
| HB-32 | Uninstall | Plan shows every drop; `--keep-history` exports all repos to Git (or pushes to the anchor) first; the trigger is dropped before the hub |
| HB-33 | Local hub machine lost | Anchor push is required by default for local hubs; the wizard warns if no anchor is configured |

---

## 12. Decisions Added by This Doc

| ID | Decision |
|---|---|
| D-14 | **One binary, all engines, run-time selection.** The installer chooses which engines to *configure*, not which to compile. Build-tag trims remain an option. |
| D-15 | **Machine-level Connection Registry** (`workspace.db` + OS vault) shared by CLI, Console and agent; connections identified by server fingerprint. |
| D-16 | **One agent service supervises many hubs** across engines and servers, with per-hub isolation (failures, leases, backoff). |
| D-17 | **Provisioner port** per engine: preflight → plan (reviewable SQL) → apply → verify; **script-only** install is a first-class path. Part of the conformance suite. |
| D-18 | **Least privilege by default:** the agent gets read-only metadata rights on tracked DBs and write rights only through hub procedures; **deploy rights are a separate opt-in principal**. |
| D-19 | **Local hub placement** (embedded SQLite HubStore) for servers that can't host a hub; same Git objects, migratable to remote. |
| D-20 | **GitQL Console = the Phase 10 UI in local mode** (localhost + optional WebView2 window), not a separate desktop codebase. |
| D-21 | **Projects** group tracked DBs across connections and engines; project manifests extend D-01 manifests across hubs. Projects are views, never security boundaries. |
