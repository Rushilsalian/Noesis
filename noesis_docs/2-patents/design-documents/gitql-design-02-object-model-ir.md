# Design 02: Object Model (IR), Change Model & Plan Model

| | |
|---|---|
| **Plan ref** | `plan.md` §5.1, §5.2, §8.1, §9.1, §9.5 |
| **Used by phases** | 01 (IR + identity), 02 (change model), 03 (plan model), 04 (merge), 07–09 (engine extensions) |
| **Code** | `internal/model`, `internal/diff`, `internal/plan` |

The IR is the **engine-neutral schema of a database**. Everything else (diff, merge, planner, files) works on it, so getting it right early is the most important design decision after canonicalization.

---

## 1. Design Principles

1. **Identity is separate from content.** Every object has a stable `ObjectID`. Renames, reordering and regenerated system names must not change identity unless the logical object really changed.
2. **One shared core plus typed engine extensions.** Shared fields cover about 80% of cases. Engine-specific fields live in a typed `Ext` struct per engine, not in `map[string]any`, so they can be diffed and type-checked.
3. **Every field has a significance class** (§4). The differ, fingerprint and serializer all read that class.
4. **Lossless round trip.** `files → IR → files` and `IR → DDL → live → IR` must both be identity operations. Unknown attributes go into `Ext.Unknown` (sorted key/value pairs) so nothing is silently dropped.
5. **Children are part of their parent.** Columns, constraints, indexes and table triggers are stored in the table's file and diffed as part of it, but they have their own sub-IDs so changes can be addressed at a fine level.

---

## 2. Object Identity

### 2.1 `ObjectID`

```go
type Kind string // "table", "view", "function", … (see §3)

type ObjectID struct {
    Kind      Kind
    Database  string   // logical database (from gitql.yaml); empty if the repo has only one
    Schema    string   // PG/MSSQL schema; MySQL database; Oracle owner. Empty for server-level objects (roles, logins)
    Name      string   // exact catalog spelling (see §2.2)
    Signature string   // routines only: canonical argument type list, e.g. "integer,numeric"
    Parent    *ObjectID // children only (column, index, constraint, trigger on a table)
}
```

**String form** (used in CLI, files, ledger and `--object` filters):

```
table:public.orders
function:public.calc_total(integer,numeric)
column:public.orders/status
index:public.orders/ix_orders_customer
constraint:public.orders/{pk}            ← system-named PK addressed by role (see §2.3)
role:app_reader
package_body:HR.PAYROLL_PKG              (Oracle)
table_type:dbo.OrderLineTVP              (SQL Server TVP)
```

Names containing `.`, `/`, `:`, `(`, `)`, `,`, whitespace or quotes are written in double quotes in the string form, with `""` used to escape a quote (`table:public."order.items"`).

### 2.2 Identifier case rules (record them per catalog, never assume)

| Engine | Unquoted folding | Comparison rule | Stored in `ServerInfo.IdentCase` |
|---|---|---|---|
| PostgreSQL | lower-case | case-**sensitive** on the stored value (`"Orders"` ≠ `orders`) | `sensitive` |
| Oracle | UPPER-case | case-sensitive on the stored value | `sensitive` |
| SQL Server | none (kept as written) | depends on the **database collation**, usually case-insensitive (`Orders` = `orders`) | `insensitive:<collation>` |
| MySQL | none | table and database names depend on **`lower_case_table_names` (0/1/2)**, which follows the OS default; columns and routines are always case-insensitive | `mysql:lctn=<n>` |

`ObjectID` equality uses the catalog's comparison rule. `model.Catalog` stores `IdentCase`, and `Catalog.Lookup(id)` applies it. **Never use `==` on names outside `model`.**

### 2.3 System-generated names

Names such as PG `orders_pkey`/`orders_customer_id_fkey`, SQL Server `PK__orders__3213E83F…`/`DF__orders__status__4BAC3F29`, Oracle `SYS_C0012345`/`SYS_IL…` and MySQL `orders_ibfk_1` vary between environments.

- **Detecting them:** each engine provides a pattern list plus catalog flags where available (`sys.default_constraints.is_system_named`, Oracle `GENERATED = 'GENERATED NAME'`). PG has no flag, so compare against the name PG *would* generate (`<table>_pkey`, `<table>_<cols>_fkey`, and so on).
- **Identity:** a system-named constraint gets a **role-based ID**: `{pk}`, `{fk:<cols>-><reftable>(<refcols>)}`, `{uq:<cols>}`, `{ck:<sha8 of normalized expr>}`, `{df:<column>}`.
- **Storage:** the generated name is stored with `significance=env` (§4), so it is shown but never diffed. If a user later names the constraint explicitly, the role ID still matches, and the diff is a *rename* of the constraint, not a drop+add.

### 2.4 Routine signatures

- PG: input argument types only (`IN`, `INOUT`, `VARIADIC`), canonical type names (`int4` → `integer`), and schema-qualified only when the type is outside `pg_catalog`.
- SQL Server: no overloading, so the signature is empty. Parameters are content.
- Oracle: standalone routines can't be overloaded, so the signature is empty. **Package members are not separate objects**: the package spec and body are the units.
- MySQL: no overloading, so the signature is empty.
- **A signature change means a different object** (drop + create), and this is classified as **breaking**.

---

## 3. Kind Registry

Each kind is registered once with: shared fields, the engines that support it, its file format (`yaml` or `sql`), its differ, its dependency extractor and its DDL rules.

| Kind | PG | MySQL | MSSQL | Oracle | File | Notes |
|---|---|---|---|---|---|---|
| `schema` | ✅ | (= database) | ✅ | (= user) | yaml | owner, comment, default collation (MySQL) |
| `table` | ✅ | ✅ | ✅ | ✅ | yaml | columns, constraints, indexes, partitioning, storage ext |
| `view` | ✅ | ✅ | ✅ | ✅ | sql | check option, security barrier/invoker, schemabinding |
| `materialized_view` | ✅ | ❌ | (indexed view = view + index) | ✅ | sql | refresh mode (Oracle), indexes |
| `function` | ✅ | ✅ | ✅ (scalar, inline TVF, multi-statement TVF) | ✅ | sql | |
| `procedure` | ✅ | ✅ | ✅ | ✅ | sql | |
| `aggregate` | ✅ | ❌ | (CLR) | (user-defined aggregates) | sql | |
| `package` / `package_body` | ❌ | ❌ | ❌ | ✅ | sql | two separate objects; the body depends on the spec |
| `trigger` | ✅ | ✅ | ✅ (DML; DDL triggers are separate) | ✅ | sql | child of a table, except database/server-level triggers |
| `event_trigger` / `ddl_trigger` | ✅ | ❌ | ✅ | ✅ (system trigger) | sql | **GitQL's own capture triggers are excluded** |
| `sequence` | ✅ | ❌ | ✅ | ✅ | yaml | definition only; the current value is volatile |
| `enum_type` | ✅ | (column-level `ENUM`) | ❌ | ❌ | yaml | |
| `composite_type` | ✅ | ❌ | ❌ | ✅ (object type) | yaml | |
| `domain` | ✅ | ❌ | (alias type) | ❌ | yaml | |
| `range_type` | ✅ | ❌ | ❌ | ❌ | yaml | |
| `table_type` (TVP) | ❌ | ❌ | ✅ | ❌ | yaml | **cannot be altered**: drop and recreate, with all dependent routines rebuilt (case study CS-08) |
| `alias_type` | ❌ | ❌ | ✅ | ❌ | yaml | |
| `synonym` | ❌ | ❌ | ✅ | ✅ | yaml | the target may be external (§5) |
| `extension` | ✅ | ❌ | ❌ | ❌ | yaml | objects owned by an extension are excluded |
| `role` / `user` / `login` | ✅ | ✅ | ✅ (login = server, user = database) | ✅ | yaml | passwords are **never** stored |
| `grant` | ✅ | ✅ | ✅ | ✅ | yaml | stored on the **grantee object's** file (§5.3) |
| `default_privilege` | ✅ | ❌ | ❌ | ❌ | yaml | |
| `policy` (RLS) | ✅ | ❌ | ✅ (security policy) | (VPD) | yaml | |
| `setting` | ✅ | ✅ | ✅ | ✅ | yaml | scope: server / database / role |
| `job` | (pg_cron) | `event` | SQL Agent job | `DBMS_SCHEDULER` | yaml | opt-in |
| `linked_server` / `db_link` / `fdw_server` | ✅ | ❌ | ✅ | ✅ | yaml | credentials masked |
| `partition_scheme` / `partition_function` | ❌ | ❌ | ✅ | ❌ | yaml | |
| `fulltext_index`, `xml_schema_collection`, `assembly` | | | ✅ | | yaml | Phase 08 stretch |

---

## 4. Field Significance

| Class | Diffed? | In fingerprint? | Serialized? | Examples |
|---|---|---|---|---|
| `identity` | (part of the ID) | ✅ | ✅ | name, signature |
| `semantic` | ✅ | ✅ | ✅ | column type, nullability, default, routine body, FK action |
| `cosmetic` | only with `--strict` | ✅ | ✅ | comments, column order (PG: configurable), formatting inside bodies after normalization |
| `env` | ❌ (shown as "env" in diffs) | ❌ | ✅ (as an overlay param, Design 03 §6) | owner, tablespace, filegroup, system-generated names, collation if it is the DB default, role name mappings |
| `volatile` | ❌ | ❌ | ❌ | OIDs, `object_id`, statistics, sequence last value, `reltuples`, created/modified dates, compiled/valid status |

Each field is marked with a struct tag (`gitql:"semantic"`) and read by reflection-free generated code (`go generate ./internal/model`).

---

## 5. Core Types (Go sketch)

```go
package model

type Object interface {
    ID() ObjectID
    Kind() Kind
    Deps() []Dependency // computed at introspection time, not serialized
    sealed()            // marker: only types in this package implement Object
}

type Base struct {
    Schema  string `yaml:"schema"  gitql:"identity"`
    Name    string `yaml:"name"    gitql:"identity"`
    Owner   string `yaml:"owner,omitempty"   gitql:"env"`
    Comment string `yaml:"comment,omitempty" gitql:"cosmetic"`
}

type TypeRef struct {               // structured, not a free string
    Schema    string   `yaml:"schema,omitempty"` // only when not built-in
    Name      string   `yaml:"name"`             // canonical: integer, varchar, numeric, nvarchar, NUMBER
    Args      []string `yaml:"args,omitempty"`   // ["10","2"], ["max"], ["255"]
    ArrayDims int      `yaml:"array,omitempty"`  // PG
    Raw       string   `yaml:"-"`                // as the catalog printed it (diagnostics only)
}

type Column struct {
    Name      string       `gitql:"identity"`
    Position  int          `gitql:"cosmetic"`      // see the column-order rule
    Type      TypeRef      `gitql:"semantic"`
    Nullable  bool         `gitql:"semantic"`
    Default   *Expr        `gitql:"semantic"`      // nil = no default
    Identity  *IdentitySpec `gitql:"semantic"`     // ALWAYS/BY DEFAULT, seed/start, increment
    Generated *Generated   `gitql:"semantic"`      // expression + STORED/VIRTUAL
    Collation string       `gitql:"semantic"`      // empty if it equals the database default (then it is env)
    Comment   string       `gitql:"cosmetic"`
    Ext       ColumnExt    // PG: storage/compression/attoptions; MSSQL: sparse, rowguidcol, masked
                           // MySQL: on update CURRENT_TIMESTAMP, unsigned, zerofill, charset; Oracle: invisible, virtual
}

type Expr struct {
    Normalized string `yaml:"expr"`          // after canonical.NormalizeExpr (e.g. '0'::integer → 0)
    Raw        string `yaml:"raw,omitempty"` // only when it differs, for explanations
}

type Table struct {
    Base
    Columns      []Column     // order kept on disk; compared by name
    PrimaryKey   *Key
    Uniques      []Key
    ForeignKeys  []ForeignKey // name or role ID, cols, ref table+cols, on delete/update, deferrable, match, NOT VALID/NOCHECK state
    Checks       []Check
    Excludes     []Exclude    // PG
    Indexes      []Index      // key parts (expr|col, asc/desc, nulls first/last, opclass), include cols, predicate, method, unique, clustered (MSSQL)
    Triggers     []ObjectID   // references; the triggers live in their own files
    Partitioning *Partitioning // strategy, key, partitions (bounds), default partition
    Kind_        TableKind    // regular | unlogged | temporary(never tracked) | foreign | partition-child
    Ext          TableExt
}

type Routine struct {
    Base
    RoutineKind RoutineKind // function | procedure | aggregate | tvf_inline | tvf_multi
    Args        []Arg       // name, mode, type, default
    Returns     *ReturnSpec // scalar type | SETOF | TABLE(cols) | void
    Language    string      // sql, plpgsql, tsql, plsql, sql/psm
    Body        Body        // normalized text + sha256; Encrypted bool; Wrapped bool
    Attrs       RoutineAttrs // volatility, strict, security definer/invoker, parallel, deterministic, execute as, schemabinding
}

type Body struct {
    Text      string // canonical (Design 03 §4)
    Encrypted bool   // MSSQL WITH ENCRYPTION / Oracle wrapped: Text = "", hash from catalog metadata
    Hash      string // sha256(Text), or a metadata hash when encrypted
}

type Catalog struct {
    Engine     string
    ServerInfo ServerInfo        // version, edition, IdentCase, default collation, lctn
    Objects    map[string]Object // key = ObjectID.Key() under the catalog's case rule
    Externals  []ExternalRef     // cross-database / linked-server / dblink targets (not managed)
    // runtime only, never serialized:
    TakenAt time.Time `yaml:"-"`
}
```

### 5.1 Dependencies

```go
type Dependency struct {
    From, To ObjectID
    Kind     DepKind // hard (blocks drop: FK, view→table, column type→type)
                     // soft (code reference; breaks only at run time: proc→table in T-SQL deferred name resolution)
                     // ordering (grants after objects, comments after objects)
    Source   DepSource // catalog | parser | heuristic
}
```

Sources, from most to least reliable: catalog (`pg_depend`, `sys.sql_expression_dependencies`, `ALL_DEPENDENCIES`, `information_schema.VIEW_TABLE_USAGE`) → parser enricher → heuristic name scan. A heuristic dependency is **ordering-only**, never a reason to drop something.

### 5.2 External references

Objects referenced but not managed (another database, a linked server, a dblink, a table excluded via `.gitqlignore`) become `ExternalRef{ID, Via}`. The planner checks that they exist at apply time (a precondition step) but never creates or drops them.

### 5.3 Grants placement

A grant is stored on the **object being granted** (`table:public.orders` has a `grants:` list), not on the role. The reason: a PR that changes a table should show who loses access to it. Server- and database-level grants (`CREATE`, `CONNECT`, `ALTER ANY …`) live in `roles/<role>.yaml`.

---

## 6. Change Model (target for `internal/diff`)

```go
type Op string // create | drop | alter | replace | rename

type ObjectChange struct {
    ID       ObjectID
    Op       Op
    RenameOf *ObjectID      // Op=rename only (from a hint, never guessed)
    Fields   []FieldChange  // Op=alter only
    Old, New Object         // nil when there is nothing on that side
    Class    ChangeClass    // breaking | additive | internal  → semver (plan §6.1)
    Reasons  []string       // human-readable explanation, e.g. "type narrowed varchar(200)→varchar(100)"
}

type FieldChange struct {
    Path     string // "columns[status].type", "indexes[ix_orders_customer].predicate", "body"
    Old, New any
    Sig      Significance
}
```

**Rules:**
- An `alter` of a field that the engine cannot alter in place (PG view column removal, MSSQL TVP, PG enum value removal, a routine return-type change) becomes `replace` in the **planner**, not the differ. The differ reports facts; the planner decides the mechanics.
- **Rename candidates** (same kind, same parent, ≥ 90% field similarity, one dropped and one added) produce a `RenameSuggestion` and plan exit code **7** ("intent required") until the user confirms with `gitql mv` or adds a migration script. They are **never applied automatically**.
- Classification table (extends `plan.md` §6.1):

| Change | Class |
|---|---|
| drop table/column/view/routine/type, narrowing a type, nullable→NOT NULL without a default, signature change, removing an enum value, removing a grant | breaking |
| new object, new nullable column or one with a default, new index, widening a type, a new enum value **at the end**, adding a grant | additive |
| body change with the same signature, comment, index rebuild options, a change to an `env` field only | internal |
| new enum value **in the middle** (changes sort order) | additive, plus a lint warning |

---

## 7. Plan Model (target for `internal/plan`)

```go
type Plan struct {
    FormatVersion int
    Target        string
    Engine        string; EngineVersion string
    BaseCommit    string // deployed commit at plan time
    TargetCommit  string
    PreFingerprint  string // live state at plan time
    PostFingerprint string // expected after apply (from desired catalog ⊕ overlay)
    Groups        []Group
    Risk          RiskSummary
    VersionBump   string // major|minor|patch|none
    Hash          string // sha256 over everything above except Hash itself
}

type Group struct {
    ID            string
    Transactional bool // false for CONCURRENTLY, ALTER TYPE ADD VALUE (PG < 12 in a tx), every DDL on MySQL/Oracle
    Steps         []Step
}

type Step struct {
    ID           string      // stable: sha8(object id + op + sql)
    Object       ObjectID
    Op           Op
    SQL          string
    Pre          []Probe     // preconditions (e.g. "no NULLs in orders.status", "external dblink exists")
    Post         Probe       // postcondition used by --resume to decide whether the step already ran
    Lock         LockLevel   // none | share | row_exclusive | access_exclusive | schema_modification (MSSQL Sch-M)
    Rewrite      bool        // full table rewrite
    DataLoss     bool
    EstRows      int64       // from catalog stats (informational, not hashed)
    Source       string      // "generated" | "migrations/2026-11-19_rename.sql"
    Retryable    bool        // safe to retry on lock timeout
    Reverse      string      // best-effort inverse; empty if irreversible
}
```

**Ordering algorithm** (`internal/graph`):
1. Build a DAG from `Dependency` edges over the union of the old and new catalogs.
2. **Drops** use reverse topological order on the *old* catalog. **Creates and alters** use forward topological order on the *new* catalog. **Replaces** become drop (old graph) followed by create (new graph), and their dependents (computed transitively from hard dependencies) are dropped and recreated too.
3. **Cycles:** FK cycles are split into create table → add FK as separate steps. Routine cycles create stubs first, then the real body (`CREATE OR REPLACE`). Oracle packages: create all specs first, then all bodies, then recompile any invalid objects.
4. Steps within the same rank are sorted by `ObjectID.Key()` for determinism.
5. Migration scripts are inserted according to their header constraints (`before:`/`after:` object IDs) and get no other reordering.
6. Grouping: consecutive transactional steps are merged into one group; a non-transactional step always starts a new group.
