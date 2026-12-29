# 04. Draft provisional specification: Hub mode

> **CONFIDENTIAL AND UNFILED.** Draft for review by a registered patent agent. Remove this box, the drafting notes and all `[FILL]` markers before filing. Product names are left out on purpose.

---

**FORM 2**
THE PATENTS ACT, 1970 (39 of 1970) & THE PATENTS RULES, 2003
**PROVISIONAL SPECIFICATION**
(See section 10 and rule 13)

**1. TITLE:** METHOD AND SYSTEM FOR STATE-DERIVED VERSIONING OF DATABASE SCHEMA CHANGES WITH FAULT-ISOLATED CAPTURE

**2. APPLICANT(S)**

| Name | Nationality | Address |
|---|---|---|
| Adnan Mangaonkar | `[FILL]` | `[FILL]` |
| Rushil Salian `[only if joint filing is confirmed]` | `[FILL]` | `[FILL]` |

**3. PREAMBLE:** The following specification describes the invention.

## 4. DESCRIPTION

### Field

The invention relates to database management systems, and in particular to recording, attributing and verifying changes to the schema of one or more live databases.

### Background

Database schemas are often altered directly on a server by several users and tools. Known approaches have technical drawbacks:

- **Statement logging** records the text of data definition language (DDL) statements. The log can depart from the actual schema, because statements may be rolled back, may have no net effect, or may run while logging is unavailable.
- **Server-side triggers** execute within the user's own transaction. A failure of the logging store, such as being offline, locked or out of transaction-log space, can delay or abort the user's operation.
- **Periodic snapshots** describe actual state, but lose the identity, time and origin of each change, and re-read the whole catalog each time.
- **Audit tables** on the same server can be altered by a sufficiently privileged administrator.

There is a need for a history that matches actual database state, keeps attribution, does not impair the monitored database, and recovers from gaps in capture.

### Summary

In one aspect, change events are treated only as **hints** identifying objects that may have changed. The content of each recorded version is derived by re-reading the live catalog. A version is recorded only when the derived content differs from the preceding version. Independently, a full snapshot is periodically compared with the latest version, and any difference is recorded as a distinct reconciliation version.

Because completeness is restored by reconciliation, the capture component is permitted to fail without affecting the user's operation. In a further aspect, a monitoring agent disables the capture component when transaction-log usage of the repository approaches capacity.

### Brief description of drawings

- **Fig. 1:** system overview.
- **Fig. 2:** capture component operating within a user transaction.
- **Fig. 3:** grouping, re-reading and version creation.
- **Fig. 4:** reconciliation.
- **Fig. 5:** circuit breaker.
- **Fig. 6:** verification.

### Detailed description

#### A. System (Fig. 1)

A database server (100) hosts monitored databases (110) and a repository (120). The repository holds an event queue (121), content-addressed objects (122), references (123) and a reference log (124). An agent (130) runs as a service and is the only writer of versions. An optional external anchor (140) holds a copy of the version history outside the server.

Content-addressed objects comprise blobs holding canonical definitions of schema objects, trees mapping paths to blobs, and commits identifying a tree, parents, author, committer, time and message. In one embodiment they are byte-identical to Git objects, so they can be exchanged with a standard Git repository without conversion.

#### B. Fault-isolated capture (Fig. 2)

In an embodiment for a server supporting server-scoped DDL triggers, one trigger (150) covers all databases on the server. It performs the following within the user's transaction:

1. sets the session options needed for its own operation, so that client settings cannot cause failure;
2. sets a bounded lock wait, for example 500 milliseconds;
3. checks repository state, and returns without accessing the repository if it is missing, offline, read-only, in single-user mode or on a secondary replica;
4. extracts database, schema, object, object type, event type and login;
5. omits statement text for event types that may contain secrets, such as those concerning logins, credentials or keys;
6. accesses repository tables only within a **nested execution level**, so that name-resolution and compilation errors arising there can be caught by the trigger;
7. inserts one row in the event queue, marking events produced by the system's own deployments by means of session context; and
8. suppresses catchable errors, leaving recovery to reconciliation.

The trigger does not parse the schema, compute hashes or write versions.

In other embodiments the event source is a per-database event trigger writing to a local table drained by the agent, a reader of the server's binary log, or a system trigger. An event source exposes lease, acknowledge and checkpoint operations, and its capabilities are described to the agent, so that the steps below do not depend on the database engine. In a further embodiment there is no trigger and only section E operates.

#### C. Grouping (Fig. 3)

The agent leases events and places each in a group keyed by database and originating login. A group is released when either:

- no further event has arrived for a quiet window, for example 5 minutes; or
- a maximum wait since the group's first event has elapsed, for example 30 minutes.

Windows may be set per database. When a released group shares an affected object with a pending group of another login, the pending group may be released with it and one version recorded, attributed to both. Events marked as produced by the system's own deployments are acknowledged without creating a version.

#### D. State-derived version creation (Fig. 3)

For each released group, the agent:

1. reads the reference attached to the database, and its commit and tree;
2. where the events identify specific objects, re-reads those objects from the live catalog and overlays the results on the parent's content, removing objects that no longer exist; otherwise takes a full snapshot;
3. converts definitions to a canonical form and builds a new tree;
4. **compares the new tree identifier with the parent's. If equal, acknowledges the events and creates no version.** A rolled-back or ineffective statement therefore creates no false history;
5. otherwise creates a commit whose author is derived from the login through an identity map, and whose message includes event identifiers, host and application;
6. updates the reference by **compare-and-swap** against the identifier read in step 1; and
7. on failure of the compare-and-swap, repeats from step 1 against the new reference, up to a retry limit.

#### E. Reconciliation (Fig. 4)

Periodically, and on agent start, the agent takes a full snapshot of each database, builds its tree and compares it with the attached reference. If they differ, it records a commit marked as a **reconciliation** version, distinguishable from captured versions. This recovers changes made while the trigger was disabled, the repository unavailable or the agent stopped. Configuration that raises no DDL event, such as scheduled jobs or server settings, may be polled in the same cycle.

#### F. Circuit breaker (Fig. 5)

The agent periodically reads transaction-log usage of the repository. Above a trip threshold, for example 85 percent, it disables the trigger, so that a log-full error is not raised inside a user's transaction. When usage falls below a lower reset threshold, for example 70 percent, it re-enables the trigger, but **only if the same agent instance disabled it**, so that a manual disablement by an administrator is respected. In one embodiment the agent has no general right to alter triggers and acts through a signed stored procedure. Changes made while disabled are recovered under section E.

#### G. Verification (Fig. 6)

Each reference update appends a log entry containing a hash of the previous entry's hash, reference name, old and new identifiers, reason, actor and time. A verifier:

1. recomputes the identifier of each stored object;
2. confirms that every object reachable from a reference exists;
3. validates the chain and replays it against current references; and
4. compares references with the external anchor, detecting a rewritten history even where the local chain has been rebuilt consistently.

#### H. Operating modes

A repository may be designated *repository-primary*, where captured changes advance the attached reference; *external-primary*, where captured changes are placed on a separate drift reference and raise an alert; or *observe-only*. A manifest repository may record one commit identifier per database, identifying a consistent state of the server.

### Technical effects

- History corresponds to actual catalog state, not to statements attempted.
- User operations are protected from failures of the monitoring store that the capture component can detect or catch.
- Bulk changes yield one version and fewer catalog reads and repository writes.
- Gaps in capture are detected and repaired.
- Alteration of stored history is detectable.

### Example

A user runs a script of many statements on database *Sales*; some are rolled back. Events are queued and grouped. After the quiet window, the agent re-reads the affected objects, finds two definitions changed, and records one version attributed to that user. A separate statement that was fully reversed yields an identical tree and no version. While the repository is later offline, another user alters a table. The alteration succeeds, and the next reconciliation records it as a reconciliation version.

The embodiments are illustrative. Values, engines and storage formats may be varied.

**Dated:** `[FILL]`  **Signature(s) of applicant(s) or agent:** `[FILL]`

---

## Drafting notes (remove before filing)

**Drawing flow, to redraw on A4 under rule 15**

```
Fig 1  [110 databases] -> [150 trigger] -> [121 queue] -> [130 agent] -> [122/123/124] -> [140 anchor]
Fig 2  DDL -> store available? -no-> return
                              -yes-> nested insert -> error? -yes-> suppress -> user DDL continues
                                                              -no-> queued  -> user DDL continues
Fig 3  lease -> group -> quiet OR max wait? -> re-read objects -> build tree -> same as parent?
              yes -> acknowledge only | no -> commit -> compare-and-swap -> fail? retry
Fig 4  full snapshot -> tree differs from ref? -> reconciliation version
Fig 5  log above trip -> disable, mark own | below reset AND own mark -> enable
Fig 6  hash objects -> reachability -> chain replay -> anchor compare -> report
```

**Code basis**

| Section | Source in GitQL V2 (commit `5c459a7`) | Status |
|---|---|---|
| B | `internal/engine/mssql/hub/trigger.go` | Read in code |
| C, D | `internal/hub/capture/debounce.go`, `builder.go` | Read in code |
| E | `internal/hub/capture/reconcile.go` | Read in code; the hourly schedule is from the design docs |
| F | `internal/engine/mssql/hub/logguard.go` | Read in code (85% trip, 70% reset) |
| G | `internal/hub/verify/verify.go`, `localstore/store.go` | Read in code |
| H and other engines | Design docs; adapter files exist | **Confirm with the inventor** |

**Inventor to add:** measured figures (trigger overhead, reads avoided, bulk-change results), alternatives considered, and any variant a competitor might use. **Anything left out does not get this filing date.** No benchmark was run for this draft.
