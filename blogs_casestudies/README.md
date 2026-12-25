# Noesis blogs and case studies

Ready-to-edit drafts for usenoesis.dev, Medium, LinkedIn and dev.to. Built from the product copy (`apps/main-site/content/products/*.mdx`), the specs, `tools/*/README.md` and the reel/series scripts in `noesis_marketing/`.

- `blogs/` 18 articles (technical explainers, product guides, build-in-public)
- `case-studies/` 6 case studies
- `linkedin-summaries.md` a short LinkedIn version of each blog

At 1-2 posts a week this is roughly 12-16 weeks of content. Blogs 15-18 are not in the calendar below: slot them into weeks 11-14 (15, 16, 17, 18 in order) or swap them in for any week you want more Lineage-only content.

## Published

All blogs except 14 are live as guides in `apps/main-site/content/guides/` (2026-12-22), corrected against CLI 0.2.1 and retitled for measured keywords. **Edit the guide, not the draft here.** Blog 14 waits for founder approval. The case studies stay unpublished: 02 to 06 are illustrative scenarios, not customer stories.

## Rules these drafts follow (from CLAUDE.md and the site compliance test)

1. **No invented customers, quotes, metrics or percentages.** Case studies 02-06 are **illustrative scenarios** and say so in the first lines. Only `cs-01` is based on a real write-up already on the site (`apps/main-site/content/case-studies.ts`). When you have a real user, replace a scenario with their story (with permission) and delete the "illustrative" label.
2. **Claims match the repo.** Anything that depends on state that changes is marked `VERIFY BEFORE PUBLISH` in the front matter (pricing, install commands, MCP/npm status, GitQL beta scope).
3. **Lineage never uploads unless the user runs `share`.** Atlas is a Lab research preview and never sold. GitQL is Beta and free during the beta.
4. **Don't name competitors** in a negative way. The GitQL post compares tool categories (Flyway/Liquibase are named once, factually, as in `gitql.mdx`).
5. Performance numbers are never quoted. Each technical post tells readers to measure on their own data.

## Publishing calendar (suggested)

Alternate Teach (SEO + saves) with Sell (product) so the feed does not read as an ad.

| Week | Tue | Fri |
|---|---|---|
| 1 | blogs/01 implicit type conversion | blogs/08 map a legacy SQL Server database |
| 2 | blogs/02 NOT IN and NULL | case-studies/01 cross-database dependency |
| 3 | blogs/03 join fan-out | blogs/06 seven multi-tenant mistakes |
| 4 | blogs/04 stale statistics | blogs/07 embedded analytics build vs buy |
| 5 | blogs/05 blocked, not slow | case-studies/02 clinic software dashboards |
| 6 | blogs/09 safe column rename | blogs/10 local-first lineage |
| 7 | blogs/13 lakh/crore formatting | case-studies/03 inherited database audit |
| 8 | blogs/11 giving AI agents a database map | case-studies/04 rename without the panic |
| 9 | blogs/12 schema drift and Git for databases | case-studies/05 tenant isolation review |
| 10 | blogs/14 manual UPI billing build log | case-studies/06 drift caught in CI |

## Distribution per post

- Publish the full version on usenoesis.dev first (canonical), then Medium with canonical link, LinkedIn as a 250-word summary, X as a thread of the 5 key points.
- Every technical post has a reel/series counterpart in `noesis_marketing/`. Cross-link them, and use `/ig-carousel` for the carousel version.
- Each file ends with a CTA block. Use the one in the file; do not add a second.

## File front matter

`status: draft` until someone has run the demo SQL or checked the `VERIFY` items. SQL snippets in the posts are standard and safe to run on a throwaway local database, never on production.
