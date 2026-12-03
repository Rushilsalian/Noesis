# MahaRERA recon (Phase 4, task 4.4 step 1)

> Date: 2026-12-03 · Author: data-engineer · Status: **BLOCKED, ingestion must not be built until a human clears it** (see §1).
> Scope: spec `docs/specs/atlas.md` §2 access rules. Read-only, 4 requests in total (limit was 15), each >= 4 s apart, single connection, `User-Agent: NoesisAtlas/0.1 (+https://noesis-site.vercel.app/atlas-data)`. No raw responses stored in the repo.

## 1. Blocking findings

| # | Finding | Evidence |
|---|---|---|
| B1 | **`robots.txt` cannot be read.** Both `https://maharera.maharashtra.gov.in/robots.txt` and `https://www.maharera.maharashtra.gov.in/robots.txt` return `HTTP 403 Forbidden` (Apache/2.4.62, HTML body "You don't have permission to access this resource"). There is nothing to quote. | requests 1 and 3 |
| B2 | The spec rule is "honour robots.txt (checked at run start; disallow -> stop)" and "on 403 ... run status `blocked`". A 403 on robots.txt therefore stops the module as specified, even though the same server serves the home page with HTTP 200 to the same User-Agent. I did not retry with another User-Agent or any workaround. | requests 2 and 4 |
| B3 | **The project data is probably on another host.** The home page (200, 65 KB, `www.` host) links the public project search as `/projects-search-result` and `/map-projects-search-result` (Drupal pages on the allow-listed host), but also links `https://maharerait.mahaonline.gov.in/searchSourceInfo/searchSourceInfo?MenuID=1100`, which is the legacy registration portal on `mahaonline.gov.in`. If the project list / detail data is served from that host, it is outside the spec's host allow-list (`maharera.maharashtra.gov.in` only, no off-host redirects) and its terms are not recorded. Not verified (I did not fetch either page: with B1 unresolved, further fetching was not justified). | home page link list |
| B4 | Host variants: `maharera.maharashtra.gov.in` answers `301` to `www.maharera.maharashtra.gov.in`. The allow-list must include the `www.` host explicitly or the redirect is treated as off-host. | request 2 |

Request log (all `GET`, ~4 s apart): (1) `/robots.txt` apex -> 403; (2) `/` apex -> 301 to www; (3) `www/robots.txt` -> 403; (4) `www/` -> 200 (text/html, Drupal, `lang=en`, 65313 bytes). I made no request to any search, list or detail URL, so everything in §2 about those pages is **unverified**.

### What a human needs to decide (pick one)
1. Ask MahaRERA (contact form / email on the site) whether automated read access to the public project list is allowed and what robots.txt policy applies; record the reply in `noesis_atlas_sources.approval_note`. Preferred.
2. Amend the spec rule to treat a 403 on robots.txt as "no restrictions published", with an explicit user sign-off (RFC 9309 s2.3.1.3 allows crawlers to proceed on 4xx "unavailable" responses; however a 403 may also be a deliberate block, so this is a policy call, not a technical one).
3. Use a different, approved source, or have a person manually export the data MahaRERA publishes for download.
4. If the data is on `maharerait.mahaonline.gov.in`, record that host's terms and add it to the allow-list through a reviewed change before anything is fetched.

Until one of these is done: the `maharera` source status should stay as is in the DB, no fetcher should be written beyond the guard, and the backfill/cron must not run. I have not touched the database.

## 2. Expected shape (UNVERIFIED, from link names only; confirm in the next recon once unblocked)

| Item | What is known | What is not known |
|---|---|---|
| Search page | `https://www.maharera.maharashtra.gov.in/projects-search-result` (Drupal path) | Whether results are server-rendered HTML or JSON XHR; parameter names; pagination; district / registration date filters; CAPTCHA or login |
| Map search | `/map-projects-search-result` | Whether it exposes lat/lon (would help the `point` match) |
| Other lists seen | `/list_of_projects_deregistered`, `/list-projects-suspended-abeyance-deregistered`, `/projects-registration-revoked-initio-void`, `/nclt-projects`, `/project-complaint-report` | Not needed; do not fetch (complaints/deregistered lists are outside the allow-listed field set) |
| Detail page | Not identified | URL pattern; which allow-listed fields (registration no., project name, promoter type/name, district, taluka, village, locality, pincode, status, registration date, original/revised completion, units, lat/lon) appear on list vs detail |
| CAPTCHA / login | None seen on the home page (no `captcha` string found in the home HTML) | Search pages untested |

## 3. Backfill request estimate (formula; real numbers need §2 answers)
Rate is >= 3 s per request, one connection. With a page size P (unknown) and N new registrations, plus D detail fetches if the list lacks fields:

- requests = ceil(N / P) + (D if details are required, else 0)
- time = requests x 3 s (plus overhead).

Illustrative only (assumed figures, not measured): if MMR registers ~7,000 projects per 23 months (2024-01-01 onward) and P = 10, list requests ~700 = 35 min; if each project also needs a detail fetch, ~7,700 requests = ~6.4 h at 3 s, i.e. a multi-session local backfill (`pnpm atlas:backfill` with resumable cursor), not a cron job. Cron's 20 requests/run suffices for a daily increment only if the list is sortable/filterable by registration date or district; otherwise the daily job cannot find new rows efficiently. **This is the key unknown to settle in the next recon.**

## 4. HTML parser recommendation (conditional)
Only needed if results are server-rendered HTML. Recommend **`node-html-parser`** (MIT, small, no dependencies, fast, works in the Vercel Node runtime), pinned to an exact version at install time (check the current release then; I did not install anything). `cheerio` (MIT) is the alternative if CSS selector coverage is not enough, at a larger footprint. If results are JSON XHR, no parser dependency is required, only Zod.

## 5. Next step
Blocked on B1-B4. After a human decision, one more recon (<= 15 requests) will verify: robots.txt policy text (quoted), search request/response format, pagination, filters, CAPTCHA, detail fields, and then replace §2 and §3 with measured values.

## Decision (user, 2026-12-03)
Option 1 chosen: the user will ask MahaRERA whether low-rate automated read access is permitted and record the reply. Until a permitting reply is recorded (licence/approval note in a reviewed migration), the MahaRERA fetcher stays disabled: ingestion code, normaliser, cron and backfill are built and tested against fixtures only, and no request is made to MahaRERA search or detail pages.
