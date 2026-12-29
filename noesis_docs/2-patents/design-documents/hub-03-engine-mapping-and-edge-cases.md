# Hub Mode: Engine Mapping & Edge Cases

The hub concept is the same on every engine. **How a "server" is defined, how DDL is captured, and how visibility is enforced** differ a lot between them. This document is the honest per-engine picture.

## 1. Engine Mapping

| Concern | SQL Server | PostgreSQL | MySQL 8 | Oracle 19c+ |
|---|---|---|---|---|
| What "server" means | Instance | Cluster | Instance | **One PDB** (or a non-CDB). A CDB-wide hub is out of scope. |
| Hub location | Database `GitQL` | Database `gitql_hub` | Database (schema) `gitql_hub` | Schema `GITQL_HUB` in each PDB |
| Tracked units | Databases | Databases | Databases | **Schemas** (users) |
| Server-wide capture | ✅ **one** `ON ALL SERVER` DDL trigger | ❌ event triggers are per database, so install in **each** tracked database **and `template1`** (new databases inherit it) | ❌ no DDL triggers at all | ✅ `AFTER DDL ON DATABASE` (per PDB) |
| Capture writes to | Hub directly (three-part name) | **Local** `_gitql.ddl_events` in each database (PG can't write across databases without `dblink`, which is avoided); the agent drains them to the hub | Agent reads the **binary log** (§2.3) | Hub schema directly (same PDB) |
| Visibility (RLS) | `SECURITY POLICY` + `HAS_PERMS_BY_NAME(db,'DATABASE','VIEW DEFINITION')` | RLS policy + `has_database_privilege(source_db, 'CONNECT')` | No RLS: **per-database views** `v_history__<db>` with grants that mirror the source database's grants (synced by the agent) | VPD (`DBMS_RLS`) + a check of the user's privileges on the tracked schema |
| Blob compression | `COMPRESS()`/`DECOMPRESS()` (gzip, built in) | Plain `bytea` with TOAST `lz4` (PG14+), transparent | `COMPRESS()`/`UNCOMPRESS()` (zlib) | `UTL_COMPRESS` (no extra licence). **Avoid SecureFile compression**, which needs the Advanced Compression licence. |
| Non-DDL changes to poll | SQL Agent jobs (`msdb` procedures fire no DDL events), `sp_configure`, Database Mail, linked-server logins | `ALTER SYSTEM`, roles (shared objects never fire event triggers), `pg_hba.conf` (out of scope) | Everything (polling plus the binary log) | `DBMS_SCHEDULER` jobs, `ALTER SYSTEM`, grants made through roles |
| Branch database clone | Restore a COPY_ONLY backup, or build schema-only from the branch | `CREATE DATABASE … TEMPLATE` (source needs **no active connections**) or build from the branch | Build from the branch, or the `CLONE` plugin (whole instance; not suitable) | Build from the branch into a new schema, or a PDB snapshot clone (licence-dependent) |
| Engine track (doc 04) | **E-MS1–3** (first; GA target) | E-PG1–3 | E-MY1–3 | E-OR1–2 |
| Hub maturity target | GA | Beta → GA | Experimental → Beta | Experimental |

## 2. Engine-Specific Notes

### 2.1 SQL Server: the best fit
- One server trigger covers every database, including databases created later, plus server events (logins, endpoints, server roles). There is no per-database installation.
- **DDL triggers don't fire for local or global temporary tables or procedures**, so tempdb noise isn't a concern.
- **Azure SQL Database** has no server triggers and no cross-database writes, so it runs in **observe mode** (polling). Azure SQL **Managed Instance** supports the full design.
- **Availability Groups:** server triggers live in `master` and are **not replicated**. The hub database must be in the same AG as the tracked databases, and `gitql hub install` must install the trigger **on every replica**. The agent connects through the **listener**. `gitql hub status` flags a replica that is missing the trigger.

### 2.2 PostgreSQL: per-database capture plus a drain
- Install `_gitql` capture (D04 §3.1) in every tracked database and in `template1`. The agent polls `pg_database` for **new databases** and reports or installs on them according to policy.
- The agent drains the local `ddl_events` into the hub (`DELETE … RETURNING` in batches), so the local tables stay small.
- Roles and tablespaces are cluster-wide and never fire event triggers. They go into the **server repo** by polling every reconciliation cycle.

### 2.3 MySQL: the binary log is the capture source
- The binary log records every DDL statement as a `QUERY_EVENT` (even with `binlog_format=ROW`), with the default schema and thread ID. That makes it a **reliable, ordered and complete** capture source that needs **no triggers or plugins**. A pure-Go reader is `go-mysql-org/go-mysql` (replication client).
- The binary log **doesn't record the login**. The login comes from `performance_schema.threads` (thread ID → user and host) while the thread is alive, or from an audit plugin if one is installed. Otherwise the author is `unknown@<thread>`. This limit is documented.
- The agent needs `REPLICATION SLAVE` and `REPLICATION CLIENT` (named `REPLICATION REPLICA` on newer versions), and the binary log must be enabled (it is by default on 8.0).
- **Binary log retention:** if the agent is offline longer than `binlog_expire_logs_seconds`, events are lost, and the reconciliation snapshot covers that gap.

### 2.4 Oracle: one hub per PDB
- The tracked unit is a **schema**, so a repo holds a schema, not a database.
- The capture trigger (D04 §6 pattern) writes into `GITQL_HUB` with an **autonomous transaction**.
- A CDB-wide hub would need common users and cross-container writes. It's complex and fragile, so it's **out of scope**.
- **Wrapped PL/SQL:** only the existence and a metadata hash are versioned (D03 §4).

## 3. Hub-Specific Edge Cases

| ID | Edge case | Handling |
|---|---|---|
| HB-01 | **Hub offline, restoring, read-only or single-user** while users run DDL | The trigger checks the hub's state first and skips the insert (H7). The reconciliation snapshot creates a `reconcile` commit later. |
| HB-02 | **Hub transaction log full** (error 9002): the trigger insert fails inside the user's DDL transaction | ⚠️ **Highest-impact risk.** Put the hub on its own volume, keep the queue small (fast drain and purge), and alert on log usage (the agent monitors it). Test in H1: fill the log and confirm user DDL is still not blocked. If it can't be made safe, set the trigger's `is_disabled` circuit breaker from the agent above 85% log use. |
| HB-03 | Database **renamed** (`ALTER DATABASE … MODIFY NAME`) | The `ALTER_DATABASE` event is captured. The agent matches the `database_guid`, updates `tracked_databases` and `repos.source_db`, and the history continues. |
| HB-04 | Database **restored over** (same name, different content) | The `database_guid` changes, so the agent creates a `reconcile` commit with reason `restore` and alerts. It never silently merges. |
| HB-05 | Database **dropped** | The repo is kept (`enabled=0`) and the last commit is tagged `dropped/<timestamp>`. History is never deleted automatically. |
| HB-06 | **New database created** | It is reported in `gitql hub status`. It is auto-tracked only if `settings.auto_track` matches the name pattern. |
| HB-07 | A DDL statement that is **rolled back** | The trigger's insert rolls back with it, so no event is recorded. Even if an event existed, commits are built from introspection (doc 01 §5), so no false history is possible. |
| HB-08 | **Bulk deployment** (10,000 DDL statements from a DACPAC or script) | The debounce merges them into one commit. `max_events_per_commit` keeps memory bounded, and the agent introspects the whole database once instead of 10,000 objects. |
| HB-09 | Two logins changing the **same object** in one window | One commit with both authors (`Co-authored-by:`) (doc 01 §5). |
| HB-10 | GitQL's **own applies** | Session context `gitql.apply=1` sets `is_gitql`. Those events are ignored for capture commits because the apply moved the ref itself. |
| HB-11 | Changes **without DDL events** (Agent jobs, `sp_configure`, MySQL in general, PG roles) | Polled during reconciliation. They are attributed to "unknown" unless an audit source is configured. |
| HB-12 | **Cross-database references** (3-part names, synonyms) | `ExternalRef` (D02 §5.2) to the other repo. The **manifest** pins consistent sets. A `gitql hub tag` warns if a referenced repo has uncommitted reconciliation drift. |
| HB-13 | Someone with sysadmin **edits hub tables** (disables the guard trigger) | `gitql hub verify` recomputes the object SHAs and the `ref_log` chain and compares them with the anchor. Any mismatch is a security alert. |
| HB-14 | **External Git and the hub diverge** (someone pushed to GitHub on a hub-primary repo) | Fetch into `refs/remotes/anchor/*`, then a merge request. Never force (doc 01 §6). |
| HB-15 | **Branch database left behind** | `expires_at` plus `gitql hub gc` drops expired branch databases after a warning. They are never dropped while connections exist. |
| HB-16 | Agent runs **two instances** by mistake (failover misconfiguration) | Agents take a lease in `gitql.agents`, and capture work uses `READPAST`/`UPDLOCK` leasing. `cas_ref` makes a double commit impossible: the second one fails CAS and rebases. |
| HB-17 | Login → person mapping (`DOMAIN\alice` → "Alice <alice@corp>") | `identity_map` table, optionally synced from AD/LDAP. Unmapped logins appear as `login@server`. |
| HB-18 | **Secrets** in captured SQL (`CREATE LOGIN … PASSWORD`, credentials) | Redacted by event type in the trigger (doc 02 §4), plus `mask_sql` in the agent for everything else. |
| HB-19 | Encrypted modules (`WITH ENCRYPTION`) | Existence and metadata hash only (D03 §4). The commit message says "body encrypted". |
| HB-20 | Clock skew between the agent host and the database server | All timestamps are taken from the **database server** (`SYSUTCDATETIME()`); the agent's clock is never used for history. |
