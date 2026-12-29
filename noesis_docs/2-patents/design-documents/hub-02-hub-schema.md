# Hub Mode: Hub Database Schema

**Reference implementation:** SQL Server, in a database named `GitQL` with schema `gitql`. Doc 03 gives the mappings for the other engines.

## 1. Design Rules

| # | Rule |
|---|---|
| H1 | **The Git object model, stored as rows.** `objects` holds blob, tree, commit and tag objects whose SHA is computed exactly as Git does (`sha1("<type> <len>\0" + content)`, or SHA-256 for SHA-256 repos). Export to real Git is lossless and the SHAs match. |
| H2 | **Append-only history.** `objects` and `ref_log` rows are never updated or deleted, except by `gc` (§6) under an explicit session flag. |
| H3 | **Refs change only by compare-and-swap** through `gitql.cas_ref`. Every change writes a hash-chained `ref_log` row. |
| H4 | **Single writer.** Only the `gitql_agent` role can execute write procedures. No role, including the agent, has direct `INSERT`/`UPDATE`/`DELETE` on the base tables; writes go through procedures owned by `dbo` (ownership chaining). |
| H5 | **"Read-only" means:** users get `SELECT` on **views** (not base tables), filtered by row-level security to the databases they can see (§5). They submit changes as **requests**, which the agent validates and executes. |
| H6 | **Query-friendly projections:** `commits`, `path_changes` and `head_files` are derived from the objects so DBAs can query history in plain SQL. They can always be rebuilt from `objects`. |
| H7 | **The capture queue never blocks user DDL**: no FKs, no CHECKs on the insert path, and the trigger checks the hub's state first (§4). |

## 2. Entity Overview

```
repos 1─* refs 1─* ref_log (chain)            tracked_databases *─1 repos
repos 1─* objects                             branch_databases  *─1 repos
repos 1─* commits 1─* path_changes            head_files (repo, ref, path → blob)
event_queue (capture, no FKs)                 requests (user → agent)
identity_map · settings · agents
```

## 3. DDL (SQL Server 2017+)

```sql
CREATE DATABASE [GitQL];   -- dedicated volume recommended; RECOVERY FULL; owner = a disabled SQL login
ALTER DATABASE [GitQL] SET READ_COMMITTED_SNAPSHOT ON;   -- readers never block the agent
ALTER DATABASE [GitQL] SET TRUSTWORTHY OFF;              -- explicit: no cross-database privilege escalation
GO
USE [GitQL];
GO
CREATE SCHEMA [gitql] AUTHORIZATION [dbo];
GO

-- ── Repositories ──────────────────────────────────────────────────────────
CREATE TABLE gitql.repos (
  repo_id        int IDENTITY PRIMARY KEY,
  name           nvarchar(300) NOT NULL UNIQUE,     -- 'server', 'db/Sales', 'manifest'
  kind           varchar(10)   NOT NULL CHECK (kind IN ('server','database','manifest')),
  source_db      sysname       NULL,                -- for kind='database'; used by the RLS predicate
  primary_side   varchar(4)    NOT NULL DEFAULT 'hub' CHECK (primary_side IN ('hub','git')),
  hash_algo      varchar(6)    NOT NULL DEFAULT 'sha1' CHECK (hash_algo IN ('sha1','sha256')),
  anchor_url     nvarchar(1000) NULL,               -- external Git remote (credential held by the agent, never here)
  created_at     datetime2(3)  NOT NULL DEFAULT SYSUTCDATETIME(),
  CHECK ((kind = 'database') = (source_db IS NOT NULL))
);

-- ── Git object store (H1, H2) ─────────────────────────────────────────────
CREATE TABLE gitql.objects (
  repo_id     int            NOT NULL REFERENCES gitql.repos(repo_id),
  sha         varbinary(32)  NOT NULL,              -- 20 bytes (sha1) or 32 bytes (sha256)
  obj_type    tinyint        NOT NULL CHECK (obj_type IN (1,2,3,4)),  -- 1 commit 2 tree 3 blob 4 tag (git numbering)
  size        int            NOT NULL,              -- uncompressed content length
  content     varbinary(max) NOT NULL,              -- COMPRESS()-ed (gzip): readable with DECOMPRESS() in views
  created_at  datetime2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT PK_objects PRIMARY KEY (repo_id, sha)
) WITH (DATA_COMPRESSION = PAGE);
-- Objects are per repo (not shared across repos): dedup is per repo, but repo-level RLS stays simple and exact.

-- ── Refs & hash-chained ref log (H3) ──────────────────────────────────────
CREATE TABLE gitql.refs (
  repo_id     int           NOT NULL REFERENCES gitql.repos(repo_id),
  name        nvarchar(400) NOT NULL,               -- 'refs/heads/main', 'refs/tags/v1.4.0', 'refs/drift/…'
  sha         varbinary(32) NOT NULL,
  updated_at  datetime2(3)  NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT PK_refs PRIMARY KEY (repo_id, name)
);

CREATE TABLE gitql.ref_log (
  id          bigint IDENTITY PRIMARY KEY,
  repo_id     int           NOT NULL,
  ref_name    nvarchar(400) NOT NULL,
  old_sha     varbinary(32) NULL,                   -- NULL = ref created
  new_sha     varbinary(32) NULL,                   -- NULL = ref deleted
  reason      varchar(12)   NOT NULL CHECK (reason IN
                ('capture','reconcile','merge','apply','push','fetch','branch','tag','delete','manual','import')),
  actor       nvarchar(256) NOT NULL,               -- the login that caused it (captured author or requester)
  request_id  bigint        NULL,
  at          datetime2(3)  NOT NULL DEFAULT SYSUTCDATETIME(),
  prev_hash   binary(32)    NOT NULL,               -- entry_hash of the previous row for this repo (zeros for the first)
  entry_hash  binary(32)    NOT NULL                -- SHA2_256(prev_hash + canonical fields), computed in cas_ref
);
CREATE INDEX IX_ref_log_repo ON gitql.ref_log (repo_id, id);

-- ── Query projections (H6) ────────────────────────────────────────────────
CREATE TABLE gitql.commits (
  repo_id       int           NOT NULL,
  sha           varbinary(32) NOT NULL,
  parent1       varbinary(32) NULL,
  parent2       varbinary(32) NULL,                 -- merges (octopus merges are not produced by GitQL)
  author_name   nvarchar(256) NOT NULL,
  author_email  nvarchar(256) NULL,
  author_login  sysname       NULL,                 -- from the GitQL-Login trailer
  authored_at   datetimeoffset(0) NOT NULL,
  committed_at  datetimeoffset(0) NOT NULL,
  subject       nvarchar(500) NOT NULL,
  origin        varchar(12)   NOT NULL,             -- capture | reconcile | merge | apply | import | manual
  CONSTRAINT PK_commits PRIMARY KEY (repo_id, sha)
);
CREATE INDEX IX_commits_time ON gitql.commits (repo_id, committed_at DESC);

CREATE TABLE gitql.path_changes (                   -- one row per changed file per commit (vs first parent)
  repo_id     int           NOT NULL,
  commit_sha  varbinary(32) NOT NULL,
  path        nvarchar(1000) NOT NULL,              -- D03 path: 'schema/dbo/procedures/usp_GetOrders.sql'
  object_id   nvarchar(1000) NOT NULL,              -- D02 id: 'procedure:dbo.usp_GetOrders'
  change      char(1)       NOT NULL CHECK (change IN ('A','M','D','R')),
  old_blob    varbinary(32) NULL,
  new_blob    varbinary(32) NULL,
  CONSTRAINT PK_path_changes PRIMARY KEY (repo_id, commit_sha, path)
);
CREATE INDEX IX_path_changes_object ON gitql.path_changes (repo_id, object_id) INCLUDE (commit_sha, change);

CREATE TABLE gitql.head_files (                     -- current tree of attached/tracked refs only
  repo_id   int            NOT NULL,
  ref_name  nvarchar(400)  NOT NULL,
  path      nvarchar(1000) NOT NULL,
  object_id nvarchar(1000) NOT NULL,
  blob_sha  varbinary(32)  NOT NULL,
  CONSTRAINT PK_head_files PRIMARY KEY (repo_id, ref_name, path)
);

-- ── Tracked databases & branch databases ─────────────────────────────────
CREATE TABLE gitql.tracked_databases (
  database_name    sysname       NOT NULL PRIMARY KEY,
  database_guid    uniqueidentifier NULL,           -- sys.database_recovery_status.database_guid: detects restore-over / replacement
  repo_id          int           NOT NULL UNIQUE REFERENCES gitql.repos(repo_id),
  attached_ref     nvarchar(400) NOT NULL DEFAULT N'refs/heads/main',
  capture_level    varchar(8)    NOT NULL DEFAULT 'hybrid' CHECK (capture_level IN ('observe','trigger','hybrid')),
  debounce_sec     int           NOT NULL DEFAULT 300 CHECK (debounce_sec BETWEEN 0 AND 86400),
  max_wait_sec     int           NOT NULL DEFAULT 1800,
  reconcile_every  int           NOT NULL DEFAULT 3600,  -- seconds
  enabled          bit           NOT NULL DEFAULT 1,
  last_commit_at   datetime2(3)  NULL,
  last_reconcile_at datetime2(3) NULL
);

CREATE TABLE gitql.branch_databases (
  database_name sysname       NOT NULL PRIMARY KEY, -- 'Sales__feature_tax'
  repo_id       int           NOT NULL REFERENCES gitql.repos(repo_id),
  ref_name      nvarchar(400) NOT NULL,
  clone_method  varchar(16)   NOT NULL CHECK (clone_method IN ('schema_only','backup_restore','snapshot')),
  created_by    sysname       NOT NULL,
  created_at    datetime2(3)  NOT NULL DEFAULT SYSUTCDATETIME(),
  expires_at    datetime2(3)  NULL,                 -- auto-drop of abandoned branch DBs
  drop_on_merge bit           NOT NULL DEFAULT 1,
  UNIQUE (repo_id, ref_name)
);

-- ── Capture queue (H7) ────────────────────────────────────────────────────
CREATE TABLE gitql.event_queue (
  id            bigint IDENTITY PRIMARY KEY,
  ts            datetime2(3)  NOT NULL DEFAULT SYSUTCDATETIME(),
  database_name sysname       NULL,
  schema_name   sysname       NULL,
  object_name   sysname       NULL,
  object_type   nvarchar(64)  NULL,
  event_type    nvarchar(64)  NOT NULL,             -- ALTER_PROCEDURE, CREATE_TABLE, GRANT_DATABASE…
  login_name    sysname       NULL,
  original_login sysname      NULL,
  host_name     nvarchar(128) NULL,
  program_name  nvarchar(256) NULL,
  spid          int           NULL,
  sql_text      nvarchar(max) NULL,                 -- NULL for redacted event types (§4)
  is_gitql      bit           NOT NULL DEFAULT 0,   -- SESSION_CONTEXT(N'gitql.apply') = 1
  status        tinyint       NOT NULL DEFAULT 0,   -- 0 new, 1 leased, 2 committed, 3 ignored
  leased_until  datetime2(3)  NULL,
  repo_id       int           NULL,                 -- filled by the agent
  commit_sha    varbinary(32) NULL
);
CREATE INDEX IX_event_queue_new ON gitql.event_queue (id) WHERE status = 0;

-- ── Requests: the only way users ask for changes (H5) ────────────────────
CREATE TABLE gitql.requests (
  id           bigint IDENTITY PRIMARY KEY,
  repo_id      int           NOT NULL REFERENCES gitql.repos(repo_id),
  kind         varchar(12)   NOT NULL CHECK (kind IN
                 ('branch','delete_ref','merge','tag','checkout','push','fetch','export','reconcile','branch_db')),
  payload      nvarchar(max) NOT NULL CHECK (ISJSON(payload) = 1),
  requested_by sysname       NOT NULL DEFAULT ORIGINAL_LOGIN(),
  requested_at datetime2(3)  NOT NULL DEFAULT SYSUTCDATETIME(),
  status       varchar(10)   NOT NULL DEFAULT 'queued'
                 CHECK (status IN ('queued','running','done','failed','rejected','awaiting')),
  result       nvarchar(max) NULL,                 -- JSON: produced plan id, conflicts, new sha…
  finished_at  datetime2(3)  NULL
);

-- ── Misc ──────────────────────────────────────────────────────────────────
CREATE TABLE gitql.identity_map (login sysname PRIMARY KEY, display_name nvarchar(256) NOT NULL, email nvarchar(256) NULL);
CREATE TABLE gitql.settings     ([key] varchar(64) PRIMARY KEY, value nvarchar(4000) NOT NULL);  -- store_version, mode…
CREATE TABLE gitql.agents       (agent_id uniqueidentifier PRIMARY KEY, host nvarchar(256) NOT NULL,
                                 version varchar(32) NOT NULL, last_seen datetime2(3) NOT NULL);
```

### 3.1 Immutability guard (H2)

```sql
CREATE TRIGGER gitql.trg_objects_immutable ON gitql.objects INSTEAD OF UPDATE, DELETE AS
BEGIN
  IF CAST(SESSION_CONTEXT(N'gitql.gc') AS int) = 1 AND IS_MEMBER('gitql_agent') = 1
  BEGIN
     DELETE o FROM gitql.objects o JOIN deleted d ON d.repo_id = o.repo_id AND d.sha = o.sha;  -- gc only; never UPDATE
     RETURN;
  END
  THROW 51000, 'gitql.objects is append-only', 1;
END;
-- The same pattern applies to ref_log (no exception at all), commits and path_changes.
-- sysadmin can still disable a trigger, which is why tamper evidence (ref_log chain + external anchor) is the real control.
```

### 3.2 Compare-and-swap ref update (H3)

```sql
CREATE PROCEDURE gitql.cas_ref
  @repo_id int, @ref nvarchar(400), @old varbinary(32), @new varbinary(32),
  @reason varchar(12), @actor nvarchar(256), @request_id bigint = NULL
AS
BEGIN
  SET XACT_ABORT ON;
  BEGIN TRAN;
    IF @new IS NOT NULL AND NOT EXISTS (SELECT 1 FROM gitql.objects WHERE repo_id=@repo_id AND sha=@new AND obj_type IN (1,4))
      THROW 51001, 'target object missing or not a commit/tag', 1;

    IF @old IS NULL
      INSERT gitql.refs(repo_id, name, sha) VALUES (@repo_id, @ref, @new);       -- PK violation = someone created it first
    ELSE IF @new IS NULL
      DELETE gitql.refs WHERE repo_id=@repo_id AND name=@ref AND sha=@old;
    ELSE
      UPDATE gitql.refs SET sha=@new, updated_at=SYSUTCDATETIME()
      WHERE repo_id=@repo_id AND name=@ref AND sha=@old;

    IF @old IS NOT NULL AND @@ROWCOUNT = 0 THROW 51002, 'ref moved (CAS failed)', 1;

    DECLARE @prev binary(32) = ISNULL((SELECT TOP 1 entry_hash FROM gitql.ref_log WITH (UPDLOCK, HOLDLOCK)
                                       WHERE repo_id=@repo_id ORDER BY id DESC), 0x00);
    INSERT gitql.ref_log(repo_id, ref_name, old_sha, new_sha, reason, actor, request_id, prev_hash, entry_hash)
    VALUES (@repo_id, @ref, @old, @new, @reason, @actor, @request_id, @prev,
            HASHBYTES('SHA2_256', @prev + CAST(@ref AS varbinary(800)) + ISNULL(@old,0x) + ISNULL(@new,0x)
                                  + CAST(@reason AS varbinary(12)) + CAST(@actor AS varbinary(512))));
  COMMIT;
END;
```

## 4. Server-Wide Capture Trigger (SQL Server)

```sql
USE [master];
GO
CREATE TRIGGER [gitql_capture] ON ALL SERVER
WITH EXECUTE AS 'gitql_capture'                -- a login whose user in GitQL has INSERT on event_queue only
FOR DDL_EVENTS                                 -- server-level and database-level DDL events on every database
AS
BEGIN
  SET NOCOUNT ON;
  SET XACT_ABORT OFF;
  -- H7: if the hub is offline, restoring, read-only or in single-user mode, skip (reconcile will catch up)
  IF DATABASEPROPERTYEX(N'GitQL', 'Status') <> N'ONLINE'
     OR DATABASEPROPERTYEX(N'GitQL', 'Updateability') <> N'READ_WRITE'
     OR DATABASEPROPERTYEX(N'GitQL', 'UserAccess') <> N'MULTI_USER' RETURN;
  BEGIN TRY
    DECLARE @e xml = EVENTDATA();
    DECLARE @db sysname = @e.value('(/EVENT_INSTANCE/DatabaseName)[1]', 'sysname');
    DECLARE @et nvarchar(64) = @e.value('(/EVENT_INSTANCE/EventType)[1]', 'nvarchar(64)');
    IF @db IN (N'GitQL', N'tempdb') RETURN;
    IF @db IS NOT NULL AND NOT EXISTS (SELECT 1 FROM [GitQL].gitql.tracked_databases WHERE database_name = @db AND enabled = 1)
       AND @db NOT LIKE N'%[_][_]%' RETURN;           -- untracked user DB (branch DBs use the "__" naming)
    INSERT [GitQL].gitql.event_queue (database_name, schema_name, object_name, object_type, event_type,
                                      login_name, original_login, host_name, program_name, spid, sql_text, is_gitql)
    VALUES (@db,
            @e.value('(/EVENT_INSTANCE/SchemaName)[1]', 'sysname'),
            @e.value('(/EVENT_INSTANCE/ObjectName)[1]', 'sysname'),
            @e.value('(/EVENT_INSTANCE/ObjectType)[1]', 'nvarchar(64)'),
            @et,
            @e.value('(/EVENT_INSTANCE/LoginName)[1]', 'sysname'),
            ORIGINAL_LOGIN(), HOST_NAME(), PROGRAM_NAME(), @@SPID,
            CASE WHEN @et IN (N'CREATE_LOGIN', N'ALTER_LOGIN', N'CREATE_USER', N'ALTER_USER',
                              N'CREATE_CREDENTIAL', N'ALTER_CREDENTIAL',
                              N'CREATE_DATABASE_SCOPED_CREDENTIAL', N'ALTER_DATABASE_SCOPED_CREDENTIAL',
                              N'CREATE_MASTER_KEY', N'ALTER_MASTER_KEY', N'CREATE_SYMMETRIC_KEY',
                              N'CREATE_CERTIFICATE', N'CREATE_APPLICATION_ROLE', N'ALTER_APPLICATION_ROLE')
                 THEN NULL                             -- redact by event type: cheap and reliable, unlike regex masking
                 ELSE @e.value('(/EVENT_INSTANCE/TSQLCommand/CommandText)[1]', 'nvarchar(max)') END,
            ISNULL(CAST(SESSION_CONTEXT(N'gitql.apply') AS bit), 0));
  END TRY
  BEGIN CATCH
  END CATCH
END;
```

## 5. Security Model (H4, H5)

```sql
USE [GitQL];
CREATE ROLE gitql_reader;     -- SELECT on views only
CREATE ROLE gitql_requester;  -- reader + EXEC gitql.request_* procedures
CREATE ROLE gitql_agent;      -- EXEC on write procedures (put_objects, cas_ref, lease_events, …)
CREATE ROLE gitql_admin;      -- sees all repos; manages tracking

-- Row-level security: you see a repo's history only if you could see its definitions in the source database.
CREATE FUNCTION gitql.fn_repo_visible(@repo_id int)
RETURNS TABLE WITH SCHEMABINDING AS RETURN
  SELECT 1 AS ok FROM gitql.repos r
  WHERE r.repo_id = @repo_id
    AND (   IS_MEMBER('gitql_admin') = 1 OR IS_MEMBER('gitql_agent') = 1
         OR (r.kind = 'database' AND HAS_PERMS_BY_NAME(r.source_db, 'DATABASE', 'VIEW DEFINITION') = 1)
         OR (r.kind IN ('server','manifest') AND HAS_PERMS_BY_NAME(NULL, NULL, 'VIEW ANY DEFINITION') = 1));

CREATE SECURITY POLICY gitql.repo_visibility
  ADD FILTER PREDICATE gitql.fn_repo_visible(repo_id) ON gitql.objects,
  ADD FILTER PREDICATE gitql.fn_repo_visible(repo_id) ON gitql.refs,
  ADD FILTER PREDICATE gitql.fn_repo_visible(repo_id) ON gitql.commits,
  ADD FILTER PREDICATE gitql.fn_repo_visible(repo_id) ON gitql.path_changes,
  ADD FILTER PREDICATE gitql.fn_repo_visible(repo_id) ON gitql.head_files
  WITH (STATE = ON);
-- event_queue: filtered by database_name with an equivalent predicate.
```

**Views for SSMS users** (granted to `gitql_reader`):

```sql
CREATE VIEW gitql.v_object_history AS          -- "who changed dbo.Orders, when, and what did it look like?"
SELECT r.source_db AS database_name, pc.object_id, pc.change, c.committed_at, c.author_name, c.author_login,
       c.subject, CONVERT(varchar(64), c.sha, 2) AS commit_sha,
       CAST(DECOMPRESS(o.content) AS nvarchar(max)) AS definition_after  -- NULL for deletes
FROM gitql.path_changes pc
JOIN gitql.commits c ON c.repo_id = pc.repo_id AND c.sha = pc.commit_sha
JOIN gitql.repos   r ON r.repo_id = pc.repo_id
LEFT JOIN gitql.objects o ON o.repo_id = pc.repo_id AND o.sha = pc.new_blob;
-- Note: blob content is UTF-8. Convert it in the view with a UTF-8 collation (SQL 2019+) or with a CLR-free helper.

-- Also: gitql.v_current_definition, gitql.v_recent_changes (last 7 days, all DBs),
--       gitql.v_pending_events (queue lag), gitql.v_branches, gitql.v_drift (reconcile commits).
```

## 6. Garbage Collection, Size & Retention

- **Unreachable objects** (from deleted branches) are removed by `gitql hub gc --prune=30d`, which runs under the `gitql.gc` session flag. Reachability is computed from all refs, the ref log within the grace period, and the anchor's refs.
- **Size estimate:** 5,000 objects × 4 KB average ≈ 20 MB for the first snapshot. After that each commit stores only the changed blobs plus the rewritten trees along changed paths (about 1–3 KB). **200 databases × 50 commits a day ≈ 0.5–1 GB a year** before page compression.
- **Event queue:** committed and ignored rows are purged after 30 days (configurable). The commit trailers keep the link to events.
