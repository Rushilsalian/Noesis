# 02. Patent candidates

> CONFIDENTIAL. The prior-art notes come from a few web searches, not a professional search. "Verdict" is a working view for the agent to test.

## 1. The two hurdles

1. **Novelty and inventive step:** new, undisclosed, and not obvious to a skilled database engineer.
2. **Section 3(k):** "a mathematical or business method or a computer programme *per se* or algorithms" is not an invention. The Patent Office's 2025 guidelines on computer-related inventions look for a **technical effect**. Describe improvements to how the database system works, not user convenience.

## 2. Ranking

| # | Candidate | Product | Public? | Verdict |
|---|---|---|---|---|
| **P1** | State-derived schema history from event hints, with reconciliation | GitQL Hub | Only one broad sentence | **File** |
| **P2** | Fault-isolated change capture with log-pressure circuit breaker | GitQL Hub | No | **File, inside the P1 provisional** |
| **P3** | Tamper verification of in-database history against an external anchor | GitQL Hub | "Tamper-evident" only | Include in P1 as a supporting feature |
| P4 | Stable identity for system-named constraints across environments | GitQL | No | Hold. The full scheme is designed; only definition matching was found in code |
| P5 | Semantic three-way schema merge with scratch-database validation | GitQL | Feature named publicly | Weak: close prior patents |
| P6 | Plan pinned to live-state fingerprint before apply | GitQL | Partly | Weak: resembles common plan/apply tools |
| P7 | Cross-engine schema conversion with loss report | GitQL | No | Weak: mapping tables, s.3(k) risk |
| L1 | Column lineage through variables and procedure parameters | Lineage | **Yes** | Barred in India |
| L2 | Deterministic lineage diff, merge and unused analysis | Lineage | **Yes** | Barred in India |
| E1 | Tenant filter injected from a signed token | Embed | **Yes** | Barred, and close to known practice |
| A1 | Licence-gated data ingestion | Atlas / Terra | **Yes** | Barred, and close to a business method |
| X1 | Verified patches for vendor API changes | Patchwire | **PRD public** | Barred as described |
| X2 | Driver hand-off in shared agent sessions | Tandem | **PRD public** | Barred as described |
| X3 | Manifest-provisioned isolated micro-apps | Nook | **PRD public** | Barred as described |

"Barred" applies to what was published. A **new, unpublished technical improvement** to any of these can still be filed. The Lab PRDs were identified as public by file listing; their contents were not reviewed line by line.

## 3. P1: state-derived history from event hints

- **Problem:** logging DDL statements creates false history (rollbacks, failed scripts), misses changes when the logger is down, and floods the log during bulk deployments. Snapshot-only tools lose who, when and why.
- **Solution:**
  1. A change event only identifies *which object may have changed*.
  2. Events are grouped per database and login until a quiet window or a maximum wait expires.
  3. The agent re-reads those objects from the live catalog and builds a content-addressed tree.
  4. If the new tree hash equals the parent's, the events are acknowledged and **no commit is created**.
  5. Otherwise a commit is added by compare-and-swap, with attribution from the events.
  6. Periodic full snapshots add a separately marked "reconcile" commit for anything missed.
- **Technical effect to stress:** no false versions, fewer catalog reads and writes in bulk changes, recovery after capture outages.
- **Code:** `internal/hub/capture/{debounce,builder,reconcile}.go`, first committed 2026-11-25.

## 4. P2: fault-isolated capture

- **Problem:** a server DDL trigger runs inside the user's transaction. If the audit store is offline, locked or out of log space, the user's change can fail.
- **Solution:** check store state before touching it; run store access at a nested execution level so compile and name errors are catchable; cap lock waits; swallow failures; have an agent watch log usage and disable the trigger near full; re-enable only a trigger **this instance** disabled; let P1 reconciliation fill the gap.
- **Technical effect to stress:** availability of the monitored database is preserved, with eventual completeness of history.
- **Known limits, to state honestly:** a transaction-dooming error is not catchable, and a log that fills between two checks is not covered.
- **Code:** `internal/engine/mssql/hub/{trigger,logguard}.go`.

P1 and P2 together are the strongest story: **capture is allowed to fail safely because history is derived from state and later reconciled.**

## 5. P3: verification against an anchor

Recompute object hashes, check that every object reachable from a ref exists, verify and replay a SHA-256 chained ref log, and compare refs with an external Git copy. This detects history rewritten by a database administrator, including a rewrite the local chain cannot see. Hash-chained audit logs are well known, so this is unlikely to stand alone.

## 6. Prior art to give the agent

| Reference | Relevance |
|---|---|
| US 8,195,621, Database schema management system | Tracks DDL and resolves conflicts between developers' commands |
| US 11,531,653 / 11,669,504 / 12,072,853, Database schema branching workflow | Schema branches with three-way merge. Closest to P5 |
| US 7,983,421, Methods to defend against tampering of audit records | Hashing audit records. Closest to P3 |
| US 11,086,751 and US 12,499,120, data lineage | Close to L1 |
| Redgate article on database version drift | DDL triggers for detecting change |
| ApexSQL Audit blog on tamper-evident design | Chained row hashes |
| Liquibase Secure | Tamper-evident trails, out-of-process change detection |

**Main risk for P1:** an examiner may say it combines known parts (DDL triggers, debouncing, Git storage, periodic resync). The answer must be the *interaction* between them. Commission a search before the complete specification; it is optional before the provisional.

## 7. Claim directions for the complete specification

These are pointers, not final claims.

1. **Method:** receive change events from a capture component in a database server; group by database and originating login; on a quiet-window or maximum-wait condition, re-read identified objects from the catalog; generate a content-addressed tree; suppress a version when the tree identifier matches the parent's; otherwise append a version atomically with attribution; periodically compare a full snapshot and append a distinct reconciliation version.
2. **Dependent:** nested execution, bounded lock wait and swallowed capture errors.
3. **Dependent:** circuit breaker on transaction-log usage with ownership-aware re-enable.
4. **Dependent:** overlapping logins on one object merged into one co-attributed version.
5. **Dependent:** verification against an external anchor.
6. **System:** database server, repository and agent configured to do the above.

Avoid claiming "a computer program" or "software product" as such.
