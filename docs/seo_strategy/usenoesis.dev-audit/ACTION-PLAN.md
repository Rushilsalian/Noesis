# Action Plan — usenoesis.dev (from audit 2026-12-09)

The strategy, keyword map and AEO playbook are in [`../SEO-GEO-AEO-MASTER-PLAN.md`](../SEO-GEO-AEO-MASTER-PLAN.md). This file is the execution tracker.

**Surface key:** `Code` = Codebase/CMS (`apps/main-site`). `Off-site` = Off-Site Accounts. `Host` = Hosting/DNS (Vercel and registrar).

## Quick Wins (Days 1–7)

| # | Task | Priority | Surface | Effort | Unblocks / Depends on | Verify / Falsify | Leading indicator |
|---|---|---|---|---|---|---|---|
| Q1 | Unify host to `https://www.usenoesis.dev`. **Code done (uncommitted):** `DEFAULT_SITE_URL` (`lib/site-config.ts:4`), `DEFAULT_STUDIO_URL` (`packages/ui`) and tests. **Still to do:** set/confirm Vercel env `NEXT_PUBLIC_SITE_URL=https://www.usenoesis.dev` on `noesis-site` (an old apex value would override the default), then deploy. | Critical | Code + Host | Low | Unblocks Q3, Q5, all schema and sitemap work | Canonical, sitemap `<loc>`, robots Sitemap line and og:url all show www | GSC "Google-selected canonical" = www for every URL |
| Q2 | Verify one GSC **Domain** property (DNS TXT covers www, app and atlas). Submit **three sitemaps**: `www/sitemap.xml`, `app/sitemap.xml`, `atlas/sitemap.xml`. Import into Bing Webmaster Tools. | Critical | Host + Off-site | Low | Unblocks all measurement and the keyword refresh | Sitemap shows "Success" with 23 discovered | Pages indexed count |
| Q3 | Install analytics tags you provide (see master plan §7) | Critical | Code | Low | Depends on your measurement IDs. Unblocks KPI tracking. | Realtime view shows your own visit and `cta_click` | Organic sessions/week |
| Q4 | Remove the /about founder placeholder (`app/about/page.tsx:62-68`) and give /about its own H1 | High | Code | Low | None | Page no longer contains "awaiting" | None |
| Q5 | Deploy the Organization + WebSite `@graph` (`fixes/01`) and SoftwareApplication + Breadcrumb on all 7 product pages (`fixes/02`) | High | Code | Low | Depends on Q1 and TO CONFIRM (logo, sameAs) | validator.schema.org passes with 0 errors. Rich Results Test detects Breadcrumb. | GSC Enhancements → Breadcrumbs valid count |
| Q6 | Apply keyword-led titles and descriptions (`fixes/04`), aligned to the focus map | High | Code | Low | None | Every product title contains its focus keyword. Total ≤ 60 characters. | Impressions for focus queries in GSC |
| Q7 | GitHub repo: set the website to www.usenoesis.dev, add a description and topics, add a LICENSE (Apache-2.0 as the site claims). Confirm PyPI `project_urls`. | High | Off-site | Low | Unblocks `sameAs` and entity grounding | GitHub API `license` is non-null and `homepage` = www | Referral sessions from github.com |
| Q8 | Restore og:image on inner pages (`components/seo.ts` `pageMetadata()`) | Medium | Code | Low | None | `/pricing` HTML contains og:image | Social CTR |
| Q9 | Ship `/llms.txt` (`fixes/03`). Decide the Content-Signal policy. | Medium | Code | Low | Decision: allow AI training? | `/llms.txt` returns 200 | AI-referrer sessions |
| Q10 | Add `lastModified` to `app/sitemap.ts` | Medium | Code | Low | Q1 | Sitemap shows `<lastmod>` | Crawl frequency in GSC crawl stats |

| Q11 | **Per-host SEO config for app and atlas.** **Code done (uncommitted):** `metadataBase`, `robots.ts`, `sitemap.ts`, `lib/site.ts` origins, canonicals on the duplicated `/case-study` and `/contact` pages (→ www), `X-Robots-Tag: noindex` on `/sign-in`, `/auth/*` and `/cli/*`, and tests. **Still to do:** confirm each Vercel project's domain (`noesis-web` → app, `noesis-atlas` → atlas) and that `VERCEL_ENV=production` is the live deployment. | High | Code + Host | Low | Q1 | `curl -s https://app.usenoesis.dev/robots.txt` and the atlas one show Sitemap lines on their own host. `/case-study` canonical → www. | Pages indexed per host in GSC |

## Strategic Investments (Weeks 2–8)

| # | Task | Priority | Surface | Effort | Unblocks / Depends on | Verify / Falsify | Leading indicator |
|---|---|---|---|---|---|---|---|
| S1 | Rebuild the 7 product pages on the **answer-first template** (master plan §5): keyword H1, 40–60-word definition block, "How it works", question-led H2s, limits, install/quickstart, real screenshots, CTA. Target 800–1,200 words each. | High | Code | High | Q6. Lineage, Patchwire and Tandem first. | Word count ≥ 800. Focus keyword in H1, the first 100 words and one H2. | Impressions and average position for the focus keyword |
| S2 | Build out the four family pages as **pillar hubs** (1,500+ words, linking every spoke) | High | Code | Medium | S1 | Each pillar links ≥ 4 spokes and each spoke links back | Internal-link crawl depth ≤ 2 |
| S3 | Add `/guides/*` and `/compare/*` routes to the registry, sitemap and `generateMetadata` (Article + BreadcrumbList schema, author, dates) | High | Code | Medium | Unblocks S4 | New routes in sitemap with lastmod | Indexed pages count |
| S4 | Publish spokes in master-plan order (§4): 2 per week for 6 weeks | High | Code | High | S3 | Each spoke indexed within 14 days | Non-brand clicks |
| S5 | E-E-A-T: named founder and team on /about (Person schema), bylines on guides, expand the case study to 1,000+ words with numbers | High | Code | Medium | TO CONFIRM: names you'll publish | Person entity in JSON-LD | Brand + person query impressions |
| S6 | Launch distribution: Show HN (Lineage), Product Hunt (Lineage, then Embed), awesome-lists, AlternativeTo, StackShare, DevHunt, Console.dev, dev.to cross-posts with canonical | High | Off-site | Medium | S1 (pages must be ready first) | ≥ 10 referring domains by week 8 (Bing WMT or Moz) | Referring domains |
| S7 | Off-site entity set: LinkedIn company page, X handle, Product Hunt maker profile, all with the same name and one-liner. Then add them to `sameAs`. | Medium | Off-site | Low | Q5 | Profiles link to www.usenoesis.dev | Brand-query grounding (recheck) |
| S8 | Trim the homepage RSC payload to under 100 KB raw (fewer client-component props, lazy-load the graph mock) | Medium | Code | Medium | None | Lighthouse mobile home ≥ 85 | CrUX INP/LCP once field data exists |
| S9 | Atlas indexable city and micro-market trend pages (MMR, Bengaluru) built from licensed sources only (rule 11, `noesis_atlas_sources`). Start with ≤ 10 pages, 60%+ unique content each. | Medium | Code | High | Licence check per source | Each page has unique data and a cited source | Atlas impressions |
| S10 | Harden CSP (script-src etc.), allowing the analytics hosts from Q3 | Medium | Code | Medium | Q3 | transport_check passes CSP | None |
| S12 | Emit the shared `@id` Organization reference on app and atlas, and add keyword-anchored links between hosts: product page ↔ docs ↔ app | Medium | Code | Low | Q5, Q11 | Rich Results Test on `app/docs/embed` shows `publisher` → www `#organization` | Docs-page impressions |
| S11 | Confirm the Supabase region, then align the Vercel function region in `vercel.json` | Low | Host | Low | DB region | Cache-miss TTFB < 300 ms from India | TTFB |

## 30-Day Recheck Protocol — **2027-01-08**

1. Re-run the 6 grounding queries (see FULL-AUDIT-REPORT §6). **Success:** at least 2 of 6 cite usenoesis.dev, and the brand query returns us on page 1.
2. GSC: all 23+ URLs indexed with a www canonical. Breadcrumb enhancement is valid. Impressions are recorded for at least 5 focus keywords.
3. Rich Results Test and validator.schema.org: 0 errors on /, /products/lineage and /pricing.
4. `curl` checks from `fixes/README.md`: all pass.
5. Lighthouse mobile home ≥ 80.
6. `/seo drift baseline https://www.usenoesis.dev/` right after Q1–Q8 ship, then `/seo drift compare` at the recheck.

**Falsify:** if impressions for focus keywords are still 0 after 30 days of being indexed, the page or keyword pairing is wrong. Re-map the keywords using GSC query data before writing more spokes.
