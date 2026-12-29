# Prior-art findings

> From web searches and result extracts only. The patents were **not** read in full, and owners were not confirmed.

| Reference | What the results showed | Closest to |
|---|---|---|
| [US 8,195,621](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/8195621) | Checks a new DDL command against others on the same object and rewrites conflicts | P1, P5 |
| [US 11,531,653](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11531653), [11,669,504](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11669504), [12,072,853](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/12072853) | Schema branching with three-way merge | P5 |
| [US 9,557,989](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/9557989) | Three-way comparison of chip-design databases | P5 |
| [US 7,983,421](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/7983421) | Hashing audit records for a period | P3 |
| [CA 3,072,719](https://brevets-patents.ic.gc.ca/opic-cipo/cpd/eng/patent/3072719/summary.html) | Tamper-evident data repository | P3 |
| [US 11,086,751](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11086751), [12,499,120](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/12499120) | Data lineage, including dynamic SQL and stored procedures | L1 |
| [Redgate, database version drift](https://www.red-gate.com/simple-talk/blogs/tackling-the-problem-of-database-version-drift/) | Detecting changes with DDL triggers, traces and events | P1, P2 |
| [ApexSQL, tamper-evident design](https://blog.apexsql.com/?p=65) | Row hashes chained to the previous row | P3 |
| [Liquibase Secure](https://www.liquibase.com/blog/introducing-liquibase-secure-the-only-platform-for-velocity-with-confidence-in-database-change) | Tamper-evident trails and out-of-process change detection | P1, P3 |
| [Git4Data](https://arxiv.org/pdf/2609.02106) | Version control inside a database (paper; not read) | P1 |
| [LineageX](https://arxiv.org/pdf/2505.23133) | Column lineage from SQL parsing | L1 |

**Result:** nothing found combined event hints, re-reading live state, no-change suppression, reconciliation and fault-isolated capture. That is encouraging, not proof of novelty.

**For a professional search:** class G06F 16; terms "schema change", "DDL trigger", "catalog snapshot", "reconcile", "circuit breaker", "content-addressed"; owners Redgate, Quest/ApexSQL, DBmaestro, Liquibase, Bytebase, PlanetScale.
