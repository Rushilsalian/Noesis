# What more we can do

A plan beyond the 19 launch reels and the 11-episode "JOIN kahan atka?" series. Ordered by what moves the needle first.

## 1. Run three tracks, not one

| Track | Job | What's in it | Cadence (suggested) |
|---|---|---|---|
| **Sell** | Explain Noesis, Lineage, Embed | `reels/01–14` | 1 / week |
| **Teach** | Earn follows and saves from devs/data folks | `series/join-kahan-atka-s1/` | 2 / week (Mon, Thu) |
| **Trust** | Build in public: what we built, what failed, why it isn't shipped | `reels/15–19` + future ones | 1 / week |

Teaching content gets saved and shared, which feeds the sell reels. Trust content is the reason an anonymous founder is believable. Stories (daily) re-share the week's reel plus one poll ("NOT IN ya NOT EXISTS?").

## 2. MCP and Claude skills: rollout plan

What exists today (from `manual_attention.md`, 2026-12-10), all on `uat_v1`:

| Package | Ecosystem | Status | What it is |
|---|---|---|---|
| `noesis-lineage` | PyPI | **Not published.** TestPyPI publisher not registered; name not reserved | Lineage CLI |
| `noesis-lineage-mcp` | PyPI / `uvx` from git | **Not published.** Installs from git only; `uv.lock` missing; real-DB scans not yet verified | 6 tools: summary, find, node, impact, render, scan (off by default) |
| `@noesis/embed-mcp` | npm | **`private: true`.** Runs from the repo; token minting not yet verified against a test workspace | 4 tools: snippet, mint test token, explain error, checklist |
| `noesis-lineage` skill | Claude skill (folder) | In repo, install by copying | Lineage questions offline on `lineage.json` |
| `noesis-embed` skill | Claude skill (folder) | In repo, install by copying | Embed integration + error debugging |

### Content tied to the gates

| When | Post | Why then |
|---|---|---|
| **Now** (true today) | `16` security review failed · `18` skill vs MCP · `19` why not shipped | Build-in-public stories that are already true and don't need a working install |
| **After** the second security review + `uv.lock` + PyPI name reserved | Update `19` with a "shipped" follow-up: "3 reasons, 3 ticks" | Closes the loop the audience saw open |
| **After** publish + real-DB verification | `15` Lineage MCP demo · `17` Embed MCP demo · carousel "Lineage MCP ke 6 tools" | Demos must show a command people can actually run |
| **Launch week** | One 60–90 s "Claude + Lineage live debug" (YouTube + LinkedIn), README GIFs, listing in MCP server directories | Distribution beyond Instagram, where the dev audience searches |

### Packaging decisions to make (yours, not mine)

1. **Bundle name.** Ship the 2 MCP servers + 2 skills under one name in content, for example "Noesis for Claude", so reels can point at one page/README section. They're open source and free. Don't attach a price unless one is decided.
2. **Publish `@noesis/embed-mcp` to npm or not** (open decision in `manual_attention.md`). Reel 17's CTA depends on it.
3. **Skill distribution:** besides "copy the folder", attach zipped skills to a GitHub release so claude.ai users can upload them (*Settings → Capabilities → Skills*).
4. **Fix the repo URL before any install command goes on screen.** `tools/lineage-mcp/README.md` uses `github.com/Rushilsalian/Noesis`, while `lineage.mdx` links `github.com/usenoesis/Noesis`. Pick one.

## 3. More series (episode seeds)

**"Legacy DB ka postmortem"** (Lineage, teach + sell)
- Trigger jo kisi ko yaad nahi (hidden writes)
- Dynamic SQL: jahan static lineage bhi andha ho jaata hai. An honest episode: Lineage lists modules that failed to parse
- Cursor ke andar cursor
- Orphan tables: koi padhta nahi, koi delete nahi karta
- Cross-database / linked server references

**"Multi-tenant galtiyan"** (Embed, teach + sell)
- Tenant id frontend se (reel 10 extended)
- Cache key mein tenant bhoolna
- CSV export endpoint without the tenant filter
- Long-lived embed tokens
- Admin "login as customer" without an audit log

**"SQL red flag, 10 second mein"** (Shorts, high volume): `SELECT *` in views, `NOLOCK` everywhere, function on a column in WHERE, `DISTINCT` to hide duplicates, `OR` inside `ON`, `ORDER BY` in a view.

**"JOIN kahan atka?" Season 3 candidates:** parameter sniffing (SQL Server), the NVARCHAR-parameter case from our own engine (**verify first**, see the series README), `OR` in JOIN conditions, join on computed columns, `LIKE '%x'` joins.

**"Desi SaaS build log"** (trust): lakh/crore formatting, manual UPI QR + UTR billing (`noesis_payment_requests`, a real design choice for an Indian studio), email-code login instead of passwords, building on a shared database with a `noesis_` prefix rule.

## 4. Repurpose every episode five ways

| Format | From a JOIN episode |
|---|---|
| Reel / Short | the script |
| Carousel (1080×1350) | slide 1 the mystery, 2–4 bad SQL → plan → fixed SQL, 5 the rule. Use `/ig-carousel` |
| LinkedIn post | same story in English, with the demo SQL |
| Blog / docs page on usenoesis.dev | long version with the SQL and plans. Good SEO ("sql server implicit conversion join slow") and helps the backlink gap the SEO report flagged |
| GitHub repo `join-kahan-atka` | all demo setup scripts. The CTA becomes "comment JOIN, repo link DM karunga" (needs DM automation via `/ig-dm`) |

## 5. Engagement mechanics

- **Pinned 3:** reel 01 (who we are), EP 01 (best teaching hook), reel 04 (best product problem).
- **Series cover template:** same title card, episode number, one-word symptom. The grid should read as a show.
- **Comment prompts that produce content:** "apna slowest JOIN comment karo" turns into future episodes (with permission, anonymised).
- **Reply videos** to the best technical comments, especially corrections. Devs love being right, and it signals that a human is behind the anonymous account.

## 6. Proof to collect (replaces satire over time)

Right now every story is satire or comes from our own code. Next level:
- Real Lineage users: GitHub stars/issues, a consultant who used it in an audit (with permission).
- Measured before/after numbers from our own perf work (EP 11 fix episode).
- Embed demo tenants shown side by side (already exists as demo data: 3 tenants, 60,000 orders).

## 7. Production guardrails

- **Anonymity:** check monitor and window reflections, voice consistency, and no personal accounts, emails or notifications visible on screen.
- **Demo databases:** run them on your own machine (SQL Server Developer Edition, PostgreSQL, MySQL installers). Repo rule 1 bans Docker in the project; keep demos out of the repo and away from the shared Supabase project.
- **Never on screen:** real customer data, API keys, tokens, hostnames, workspace ids. Blur even dummy secrets.
- **Status gates:** every file in `reels/15–19` and Season 2 has a "check before recording" note. Re-read it on shoot day; these facts change.
