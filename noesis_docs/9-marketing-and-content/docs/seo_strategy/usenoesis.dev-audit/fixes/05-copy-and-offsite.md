# Copy and off-site suggestions (usenoesis.dev)

Surface tags: [Codebase/CMS] or [Off-Site Accounts]. Use only facts already on the site; no AI-directed text.

## Codebase/CMS
1. Resolve host conflict: pick one canonical host (www, since apex 308s to www) and make canonicals, sitemap `<loc>` (currently apex), robots Sitemap line and JSON-LD `url` all use it.
2. Organization JSON-LD: add `alternateName` ("Noesis studio"), `logo`, `sameAs` (GitHub repo/owner, PyPI project once verified), `slogan` "Clarity, built.", and a `disambiguatingDescription`: "Software product studio at usenoesis.dev; not Noesis Technologies (Noesis GUI) or Noesis Solutions."
3. Add SoftwareApplication JSON-LD per product page (name "Lineage by Noesis", applicationCategory, license Apache-2.0 for Lineage, offers from the pricing page).
4. About page: give a self-contained opening passage (about 50-60 words): "Noesis is a product studio building focused software across four families: Data, Geo, Developer & AI, and Cloud. Live products are Lineage, Embed and Atlas; Terra, Patchwire, Tandem and Nook are in early access. The name comes from the Greek noesis, meaning understanding." Add team/author, location and founding date if the owner wants them public (not currently on site; do not invent).
5. Differentiate About H1 from homepage H1 (currently duplicate "Clarity, built.").
6. Product pages: add question-style H2s, e.g. "How does Lineage by Noesis map SQL Server stored procedures?", answered in 40-60 words, with a limits note (what T-SQL constructs are not resolved) and a sample output image.
7. Add llms.txt from fixes/03-llms.txt at /llms.txt (optional; no Google ranking effect).
8. Verify "Apache-2.0" claims: GitHub API shows no detected license for Rushilsalian/Noesis; add a LICENSE file (or per-package licenses) so the claim is verifiable.

## Off-Site Accounts
- GitHub repo Rushilsalian/Noesis: set description to "Noesis: multi-product studio monorepo (Lineage, Embed, Atlas, Terra, Patchwire, Tandem, Nook)"; set Website to https://www.usenoesis.dev (currently https://noesis-nextjs-host.vercel.app); add topics (data-lineage, sql-server, sqlglot, embedded-analytics); add LICENSE. Consider a GitHub organization "usenoesis" with a studio-branded profile instead of a personal account, and a dedicated repo for the lineage CLI.
- PyPI noesis-lineage: confirm published (PyPI blocked automated check); set Homepage = https://www.usenoesis.dev/products/lineage, Source = GitHub, license Apache-2.0, summary matching the site wording.
- Create (if desired and accurate): LinkedIn company page, X/YouTube handle, Product Hunt listings per product, all with the same name "Noesis" + one-line description and website link. Create a Wikidata item only if notability criteria are met; otherwise skip.
- Use one naming form everywhere: "Lineage by Noesis" (not "Noesis Lineage" or "noesis-lineage" in prose; the package id stays noesis-lineage).
- Add a Reddit/dev community post or short YouTube demo of Lineage scanning a sample SQL Server database (real content, no promotion claims).

## Fact contradictions to reconcile
- Site says Lineage is Apache-2.0; GitHub reports no license.
- GitHub homepage field points to noesis-nextjs-host.vercel.app, not usenoesis.dev.
- Sitemap/robots point to apex, crawl resolves to www.
