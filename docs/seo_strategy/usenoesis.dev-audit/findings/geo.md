# GEO findings: usenoesis.dev (tested 2026-12-09, recheck 2027-01-08)
Heuristic checklist scores, not predicted citation rates. AI Search Readiness 51/100; Citability 55/100.
Dimensions: Citability 55, Structural 65, Multi-modal 35, Authority/Brand 35, Technical 60.

## AI crawler access
robots.txt: `User-agent: *  Allow: /`, no AI-specific rules. OAI-SearchBot (ChatGPT Search), Claude-SearchBot, PerplexityBot: allowed. Training crawlers GPTBot, ClaudeBot, CCBot, Google-Extended (Gemini training/grounding), Applebot-Extended (Apple Intelligence training only): allowed by default; decide policy deliberately. Sitemap line points to apex host which redirects (308) to www. Content is server-rendered (is_spa false). No hidden or AI-directive text detected (crawler ai_directive_pages empty).

## llms.txt
Missing (404). Draft: fixes/03-llms.txt (facts from site only; no Google ranking effect).

## Citability
Homepage has clear definitional lines ("Noesis is a product studio building focused software...", Lineage "Open source under Apache-2.0", concrete plan limits and INR prices) that are quotable. Weaknesses: 13+ of 23 pages under 300 words (about, families, legal, case-study, changelog), duplicate H1 on home/about, headings are slogans rather than questions, no named authors/team, no dates or sources, no stated limits/benchmarks for Lineage, single minimal Organization JSON-LD (no logo, sameAs, products).

## Search & Entity Grounding Check (WebSearch Proxy)
Point-in-time; AI and search answers vary by model, session and location; directional only. Not a Live Assistant Visibility Snapshot.
| # | query | type | appeared | domain_cited | sources_cited | factual_errors |
|1|"Noesis" "Lineage by Noesis"|Brand|No|No|wikiwand Noesis (software), noesis.pt, siemens.com Noesis Solutions, rainbird.ai, dealroom.co|Namesakes returned|
|2|Noesis studio usenoesis.dev|Brand|No|No|noesisengine.com, cal.com/noesisstudio, noesis.co.nl, clutch.co|Confused with Noesis Studio XAML editor / agency|
|3|open source SQL Server lineage CLI column-level lineage viewer|Category|No|No|PyPI InfoTracker, lineagex, flowscope-cli, sqllineage|None observed|
|4|multi-tenant embedded dashboards for SaaS tool|Category|No|No|metabase.com, aws.amazon.com, sisense.com, embeddable.com|None observed|
|5|how to map SQL Server stored procedure lineage with sqlglot|Use-Case|No|No|docs.datahub.com, sql-code-graph, dpriver.com, dataedo|None observed|
|6|Atlas by Noesis real estate market maps|Brand|No|No|atlas.co, saundersrealestate.com, greenstreet.com|Atlas namesakes; no Noesis product found|
Result: 0/6 appearances. Re-run the same six queries on 2027-01-08.

## Off-Site Entity Matrix
| platform | url | links_to_site | name_match | facts_status | notes |
|GitHub repo|github.com/Rushilsalian/Noesis|No|Partial (personal account)|Conflict|homepage = noesis-nextjs-host.vercel.app; no description; no license detected vs Apache-2.0 claim; README table matches site|
|GitHub owner|github.com/Rushilsalian|No|n/a|Unrelated|bio/blog link to personal portfolio|
|PyPI noesis-lineage|pypi.org/project/noesis-lineage/|Unverified|Unverified|Unverified|JSON API 404, HTML bot-challenged|
|LinkedIn/X/YouTube/Product Hunt/Crunchbase/Wikidata|-|-|-|Not found|no sameAs in JSON-LD|
fact_contradictions: license claim vs GitHub; stale GitHub homepage; apex/www split; namesake entities dominate brand searches (Noesis Technologies, Noesis Solutions, Noesis Portugal, philosophy term).

## Platform readiness (qualitative; no paid measurement)
Google AIO: crawlable, eligible, weak depth. ChatGPT/Perplexity/Copilot: crawlable but no entity footprint, so brand queries resolve to namesakes. Bing Copilot: submit www host to Bing Webmaster after canonical fix.

## Top 5
1. Unify canonical host (www) across canonicals, sitemap, robots, JSON-LD [Codebase/CMS, 1h]
2. Rich Organization + SoftwareApplication JSON-LD with sameAs and disambiguation [Codebase/CMS, 3h]
3. Fix GitHub homepage/description/license; verify PyPI metadata [Off-Site Accounts, 1h]
4. Deepen thin pages with question-led self-contained answers, limits, dates, team [Codebase/CMS, 1-2d]
5. Build consistent off-site profiles and a real Lineage demo video [Off-Site Accounts, 1-2d]
Fix drafts: fixes/03-llms.txt, fixes/05-copy-and-offsite.md. Render sandbox: not reported false.
