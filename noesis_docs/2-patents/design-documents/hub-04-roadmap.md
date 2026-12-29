# Hub Mode: Roadmap & Open Questions

> **Branching update (2026-12-03):** V2 is its own product on `GitQL_V2`; see [branch plan](../../branch_planning.md). The rule of no per-engine branches still holds; the single-trunk and merge-to-`main` instructions below are superseded.

**Prerequisites from the main plan:** Phase 01 (snapshot and canonical files), Phase 02 (diff), Phase 03 (plan and apply), Phase 05 (capture patterns), and Phase 08 (SQL Server engine), at least introspection. Hub mode is planned **SQL Server first** because it is the best fit (doc 03 §2.1).

### Delivery structure: one shared core track and parallel engine tracks (doc 05)

All of this work happens on **`main`**, using short-lived feature branches and the `GITQL_EXPERIMENTAL=hub` flag. There are **no per-engine branches**.

```
Workspace & Console track (internal/workspace/**, internal/setup/**, console; doc 06)
  W0 ─────────────► W1 ─► W2 ─────► W3 ─► W4 ─► W5
  (registry,        (provision  (multi-hub  (Console (installers) (projects,
   vault, ctx)       port)       agent)      UI)                   local hub)
         │              ▲           ▲          ▲
Core track (engine-neutral, internal/hub/**)
  C0 ─► C1 ─► C2 ─► C3 ─► C4
         │      │
         ▼      ▼
Engine tracks (internal/engine/<x>/hub/**), each one gated by the same conformance suite
  SQL Server:  E-MS1 ─► E-MS2 ─► E-MS3 ────────────────► GA
  PostgreSQL:          E-PG1 ─► E-PG2 ─► E-PG3 ─────────► Beta → GA
  MySQL:                       E-MY1 ─► E-MY2 ─► E-MY3 ─► Experimental → Beta
  Oracle:                              E-OR1 ─► E-OR2 ──► Experimental
```

Each engine phase now also delivers that engine's **`Provisioner`** (doc 06 §4): `E-MS1`, `E-PG1`, `E-MY1` and `E-OR1` add preflight + plan + apply + verify, and the conformance suite checks plan → apply → verify → re-apply (no-op) → uninstall.

### Core track (shared by every engine)

| Phase | Scope | Exit criteria | Status |
|---|---|---|---|
| **C0: Spike** (on `vision/server-hub`) | Git object encoding in Go, an in-memory `HubStore`, export with `git` | Exported SHAs equal `git hash-object`; `git fsck` passes. **Then merge to `main` behind the flag.** | **COMPLETED** (Audited & signed off; byte-identical SHAs, `git fsck` passes, security & tamper evidence verified) |
| **C1: Ports + conformance suite** | `HubStore`, `CaptureSource`, `HubCapabilities` (doc 05 §2.1); `internal/hub/hubtest` with an in-memory reference implementation | The reference implementation passes the whole suite; the "no engine names in `internal/hub`" check passes | Pending |
| **C2: Capture → commit engine** | Debounce, grouping, targeted re-introspection, commit builder, CAS retry, reconciliation | With a fake `CaptureSource`, 1,000 random events produce commits whose trees equal a fresh snapshot |
| **C3: Requests, branches, merge, tags, manifest** | Request processing, attached-branch rules, branch DB orchestration (via the engine's `Cloner`) | A merge into an attached ref produces a plan and never auto-applies |
| **C4: Anchor sync + verify + gc** | Push/fetch packfiles, smart HTTP, divergence handling, `hub verify`, `hub gc` | Round trip hub → GitHub → a fresh hub keeps identical SHAs; tampering is detected |

### Engine tracks (each one runs in parallel once C1 and C2 are done)

| Engine | Phase | Scope | Exit criteria |
|---|---|---|---|
| SQL Server | **E-MS1** | Doc 02 DDL as `bootstrap/0001.sql`, `HubStore`, server-trigger `CaptureSource` | Conformance suite passes; **hub failure never blocks user DDL** (HB-01, HB-02 matrix) |
| | **E-MS2** | RLS plus SSMS views; AG install on all replicas; Agent job and `sp_configure` polling | A user without `VIEW DEFINITION` on DB B sees zero rows of B |
| | **E-MS3** | MSI agent installer; trigger overhead benchmark; 200-database performance test | Under 2 ms per DDL; queue lag under 1 min at 50 DDL/s → **GA** |
| PostgreSQL | **E-PG1** | `HubStore` (bytea/TOAST), per-database event trigger plus drain `CaptureSource`, `template1` install | Conformance suite passes |
| | **E-PG2** | RLS via `has_database_privilege`; new-database detection; role polling | Visibility test passes → **Beta** |
| | **E-PG3** | Performance test; branch DBs via `TEMPLATE` | → **GA** |
| MySQL | **E-MY1** | `HubStore`, binary-log `CaptureSource` with checkpoint | Conformance suite passes (the author-attribution test is marked "limited") → **Experimental** |
| | **E-MY2** | Per-database views for visibility; `performance_schema` and audit-plugin author enrichment | Visibility test passes → **Beta** |
| | **E-MY3** | Gap detection when the binary log expires; performance test | → **GA** |
| Oracle | **E-OR1** | PDB `GITQL_HUB` schema, system-trigger `CaptureSource`, `UTL_COMPRESS` | Conformance suite passes → **Experimental** |
| | **E-OR2** | VPD visibility; packages and wrapped code; scheduler-job polling | Visibility test passes → **Beta** |

### Workspace & Console track (installer, single interface, multi-connection; doc 06)

| Phase | Scope | Depends on | Exit criteria |
|---|---|---|---|
| **W0: Connection Registry** | `internal/workspace` (SQLite catalog via `modernc.org/sqlite`, no cgo), credential vault (WinCred/DPAPI, libsecret, encrypted file, `${env:}`/external resolvers), server fingerprints, active context; `gitql conn add/list/test/use/rm/export/import`, global `--conn`; `gitql.yaml` targets may use `connection:` | — (can start now; no hub needed) | One `gitql.exe` holds MSSQL + MySQL + PG connections; `conn use` switches context per user; no secret appears in `workspace.db`, logs or exports; alias duplicates detected |
| **W1: Provisioner port + setup wizard core** | `hub.Provisioner` (Preflight/Plan/Apply/Verify/Uninstall), `internal/setup` state machine, TUI wizard (`gitql setup`), `--script-only`, `--answers`, adopt existing hub | C1; per engine with its E-xx1 | SQL Server: wizard installs hub + `gitql_agent` login with read-only metadata rights; script-only output, when run by a DBA, passes `Verify`; re-run is a no-op |
| **W2: Multi-hub agent** | `internal/hub/supervisor`: one service runs N hub runtimes (any engine mix), per-runtime backoff/health, lease handling, `gitql agent --service install/start/stop` (Windows service + systemd) | C2, W0 | 3 hubs (2× MSSQL + 1 MySQL) in one service; killing one server's network leaves the other two committing; second agent on the same hub becomes client-only |
| **W3: GitQL Console** | Phase 10 SPA in local mode (`gitql console`, localhost + one-time token, optional `--window` WebView2), `server/store` adapter over the workspace; screens: Connections + switcher, Explorer tree, setup wizard (GUI), History/Blame/Diff on hub repos, Branches & Merges, Drift & Alerts, Agent, Permissions | W0–W2, C3 | A DBA installs a hub, tracks DBs, browses history, creates a branch and merge request (→ plan) **entirely from the Console** without touching the CLI |
| **W4: Installers** | WiX MSI with feature tree (Core / Console / Agent service / engines to configure / team-server enrolment), silent install with answer file, upgrade-in-place; nfpm deb/rpm with systemd unit; container image; portable zip | W1–W3 | Clean Windows VM: MSI → wizard → SQL Server hub capturing within 5 minutes; silent install reproduces it; uninstall with `--keep-history` exports to Git |
| **W5: Projects + local hub** | `project create/add/tag/status`, project manifests across hubs, promotion matrix in the Console; `internal/hub/localstore` (SQLite `HubStore`, observe mode) + `hub migrate --to remote` | C3, C4, W3 | A project spanning MySQL + SQL Server gets one tag pinning both; local hub passes `hubtest` and migrates to remote with identical SHAs |

**Suggested order:** C0 → C1 → (C2 ‖ E-MS1 ‖ **W0**) → (C3/C4 ‖ E-MS2/3 ‖ **W1 → W2**) → **W3 → W4** (first shippable SQL Server release: MSI + Console + one-service multi-hub) → E-PG (+ PG provisioner) → E-MY → **W5** → E-OR. Engine tracks can be staffed in parallel by different people, because they only touch their own `internal/engine/<x>/hub/` directory. The W track is engine-neutral apart from each engine's `provision.go`.

**First release cut ("Hub 1.0, SQL Server"):** C0–C4, E-MS1–3, W0–W4. That is the minimum for "install from MSI, pick SQL Server, provision, manage everything from one Console, and connect to several SQL Server instances at once". MySQL/PostgreSQL connections can already be *registered* and used for Phase 1 (Git-first) operations in that release; their hubs follow with E-PG/E-MY.

## Value-Added Recommendations

1. **Treat the hub as a Git remote, not a new VCS.** Making objects byte-compatible with Git (D-02) is the most important decision: it keeps the hub honest, portable and replaceable, and means push, clone and fsck work for free.
2. **Make events a hint, not the truth.** Commits are always built from introspection, and events only say what to re-read. That removes a whole class of bugs: rolled-back DDL, missed events, out-of-order delivery.
3. **Sell it as "observe first".** Observe mode needs no triggers, so it is easy to approve for production. It shows value (history, blame, drift) before anyone has to agree to triggers or workflow changes.
4. **Keep dev and prod hubs different on purpose.** Dev hubs record freely (hub-primary). Prod hubs only receive promoted releases and alert on anything else (git-primary). Mixing these roles is how teams lose control of production.
5. **Lead with the SQL views in the pitch.** For DBAs, `SELECT * FROM gitql.v_object_history WHERE object_id LIKE '%usp_GetOrders%'` in SSMS is the feature, more than the CLI.
6. **Measure the trigger's overhead and publish the numbers.** DBAs will ask. Target: under 2 ms added per DDL statement, measured in H1.

## Open Questions

1. Should the hub support **data versioning for reference tables** (D03 `data/`) through capture? It can't use DDL events; it would need CDC or Change Tracking. The proposal is to defer it.
2. **Licensing and packaging:** is the agent a Windows service installed by an MSI next to SQL Server, or a container? Both, probably; an MSI matters most for SSMS shops.
3. Is there an **SSMS extension** (an "Object history" item in the Object Explorer context menu) after H3? SSMS 21+ extension support needs to be checked.
4. Can the Phase 10 team server **aggregate many hubs** (a fleet view across servers), or do hubs replace the team server for single-server shops? The working assumption is that hubs report to it and work without it.
5. Branch naming across many databases: one global branch `feature/x` touching Sales and HR together, or per-repo branches tied together by a manifest branch? The proposal is a **manifest branch**, consistent with doc 01 §3.
6. **Console window:** browser tab only, or a WebView2 window by default? The proposal is browser by default with `--window` opt-in, and to revisit after W3 user testing. A native desktop framework (e.g. Wails) is only worth it if WebView2 limits appear.
7. **Shared Console on a server** (several DBAs use one install over the network): local accounts vs Windows auth only? The proposal is Windows auth first (fits SSMS shops); otherwise point teams at the Phase 10 team server.
8. **Agent identity on Windows:** a gMSA (no password to rotate) recommended over a SQL login when the agent host is domain-joined. Should the wizard *require* it for prod-tagged connections?
9. **Workspace scope:** one machine-wide workspace (service + all users) plus per-user overlays, or strictly per-user? The proposal is machine-wide for connections the service runs, and per-user for personal Console-only connections.
10. **Code signing:** the MSI and `gitql.exe` must be Authenticode-signed for enterprise installs. A certificate and signing step in the release pipeline are needed before W4.
