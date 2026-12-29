# Ready-to-Paste Fix Kit — usenoesis.dev (2026-12-09)

All files use the canonical host **https://www.usenoesis.dev** (the host Vercel currently serves; apex 308-redirects to it). Deploy fix #0 first or every other fix inherits the wrong host.

| # | File | Where it goes | Ready? |
|---|---|---|---|
| 0 | (code change) | `apps/main-site/lib/site-config.ts:4` → `DEFAULT_SITE_URL = 'https://www.usenoesis.dev'`; set Vercel env `NEXT_PUBLIC_SITE_URL=https://www.usenoesis.dev` on `noesis-site`; update expected URLs in `app/robots-sitemap.test.ts` | Yes |
| 1 | `01-organization-schema.jsonld` | Replace `organizationJsonLd()` in `apps/main-site/components/seo.ts` (root layout) | After TO CONFIRM (logo, sameAs) |
| 2 | `02-software-schema.jsonld` | Split per product; emit from `softwareApplicationJsonLd()` for all 7 `/products/*` pages | After TO CONFIRM (offers, OS) |
| 3 | `03-llms.txt` | `apps/main-site/public/llms.txt` (use this one; `agentic-llms.txt` is an alternate draft) | Yes |
| 4 | `04-titles-and-descriptions.csv` | Product frontmatter in `apps/main-site/content/products/*` and `pageMetadata()` calls. Note the `%s \| Noesis` template appends the brand — drop "Noesis" from proposed titles that already contain it, keep ≤ 60 chars total | Yes, review wording |
| 5 | `05-copy-and-offsite.md` | About/product copy + GitHub/PyPI profile edits | Partly (owner decisions) |
| 6 | `agentic-robots.txt` | `app/robots.ts` — **policy decision**: it sets `ai-train=no`. Keep or flip per your preference | Decision needed |

Also in code (no file): in `components/seo.ts` `pageMetadata()`, the `openGraph`/`twitter` objects override the root ones and drop `images` — add `images: ['/opengraph-image']` (or per-route `opengraph-image.tsx`) so `/products`, `/pricing` etc. keep a share image.

## TO CONFIRM (never invent these)
- Logo URL (a stable PNG/SVG ≥ 112px) for `Organization.logo`
- Social profiles beyond GitHub for `sameAs` (LinkedIn, X, Product Hunt — only once they exist)
- Prices per product for `Offer` (pricing page lists Embed Starter ₹2,999, Growth ₹9,999, Atlas MMR ₹4,999, Suite ₹12,999 — confirm monthly vs annual and which product each applies to)
- Whether `noesis-lineage` is live on PyPI (automated check was blocked) and whether `noesis-embed` is on npm
- Founder/team names you are willing to publish (E-E-A-T)
- AI-training preference for `Content-Signal`
- Supabase project region before changing `vercel.json` `regions` from `syd1`

## Verify after deploy
```bash
curl -s https://www.usenoesis.dev/ | grep -o '<link rel="canonical"[^>]*>'   # → www
curl -s https://www.usenoesis.dev/sitemap.xml | grep -c 'https://www.usenoesis.dev'   # → 23+
curl -s https://www.usenoesis.dev/robots.txt                                   # Sitemap: https://www...
curl -sI https://www.usenoesis.dev/llms.txt | head -1                          # 200
curl -s https://www.usenoesis.dev/pricing | grep -o 'og:image'                 # present
```
Then validate JSON-LD at validator.schema.org and Google Rich Results Test, and request indexing of the homepage in Search Console.
