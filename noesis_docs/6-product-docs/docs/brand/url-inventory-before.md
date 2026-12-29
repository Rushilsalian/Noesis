# URL Inventory (Before Phase 5.1 Brand Restructure)

Captured: 2026-12-07
Marketing app: `apps/main-site` (package `main-site`)
Vercel project: `noesis-site` (`dpl_4GqQpbN2719RMhbGknLxvDMcEfDa`)
Production URL: `https://noesis-site.vercel.app` (no custom domain configured; `vercel domains ls` lists no Noesis domains)
Production aliases:
- `https://noesis-site.vercel.app`
- `https://noesis-site-rushil-salians-projects.vercel.app`
- `https://noesis-site-git-main-rushil-salians-projects.vercel.app`

## Analytics & Search Setup (Before)
- **Analytics:** None configured in `apps/main-site` (no third-party trackers, no `@vercel/analytics` package).
- **Search indexing (`robots.txt`):** `https://noesis-site.vercel.app/robots.txt` (HTTP 200) allows `/` when `VERCEL_ENV === 'production'` and blocks `/` in preview/development. Points to `Sitemap: https://noesis-site.vercel.app/sitemap.xml`.
- **Search Console / Verification:** None configured.
- **Vercel env vars (`noesis-site`):** None configured.

## Production Sitemap (`https://noesis-site.vercel.app/sitemap.xml`, HTTP 200)

```xml
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url>
<loc>https://noesis-site.vercel.app</loc>
</url>
<url>
<loc>https://noesis-site.vercel.app/lineage</loc>
</url>
<url>
<loc>https://noesis-site.vercel.app/embed</loc>
</url>
<url>
<loc>https://noesis-site.vercel.app/atlas</loc>
</url>
<url>
<loc>https://noesis-site.vercel.app/gitql</loc>
</url>
<url>
<loc>https://noesis-site.vercel.app/about</loc>
</url>
<url>
<loc>https://noesis-site.vercel.app/contact</loc>
</url>
<url>
<loc>https://noesis-site.vercel.app/legal/terms</loc>
</url>
<url>
<loc>https://noesis-site.vercel.app/legal/privacy</loc>
</url>
<url>
<loc>https://noesis-site.vercel.app/legal/acceptable-use</loc>
</url>
<url>
<loc>https://noesis-site.vercel.app/legal/atlas-data</loc>
</url>
</urlset>
```

## Public URLs Inventory (11 indexed pages + metadata routes)

| Path | Full URL | Current Role | Planned Action (Phase 5.1) |
|---|---|---|---|
| `/` | `https://noesis-site.vercel.app` | Studio/brand landing page | **200** — Rebuilt studio home page |
| `/lineage` | `https://noesis-site.vercel.app/lineage` | Noesis Lineage product page | **301** → `/products/lineage` |
| `/embed` | `https://noesis-site.vercel.app/embed` | Noesis Embed product page | **301** → `/products/embed` |
| `/atlas` | `https://noesis-site.vercel.app/atlas` | Noesis Atlas product page | **301** → `/products/atlas` |
| `/gitql` | `https://noesis-site.vercel.app/gitql` | GitQL product page | **301** → `/products` (pending user approval; see spec §6) |
| `/about` | `https://noesis-site.vercel.app/about` | About Noesis | **200** — Studio model, principles, founder note |
| `/contact` | `https://noesis-site.vercel.app/contact` | Contact page | **200** — Updated brand names |
| `/legal/terms` | `https://noesis-site.vercel.app/legal/terms` | Terms of Service | **200** — Updated brand names |
| `/legal/privacy` | `https://noesis-site.vercel.app/legal/privacy` | Privacy Policy (DPDP Act 2023) | **200** — Updated brand names + waitlist disclosure |
| `/legal/acceptable-use` | `https://noesis-site.vercel.app/legal/acceptable-use` | Acceptable Use Policy | **200** — Updated brand names |
| `/legal/atlas-data` | `https://noesis-site.vercel.app/legal/atlas-data` | Atlas Open-Data Attributions | **200** — Updated brand names |

### Non-sitemap public endpoints on `noesis-site`
- `/robots.txt`
- `/sitemap.xml`
- `/opengraph-image`, `/lineage/opengraph-image`, `/embed/opengraph-image`, `/atlas/opengraph-image`, `/gitql/opengraph-image`
- `/icon.svg`, `/apple-icon.png`, `/favicon.ico`

## Sibling Vercel Projects (for cross-app links & brand consistency)
- `noesis-web` — `https://noesis-web-six.vercel.app` / `https://noesis-web-rushil-salians-projects.vercel.app` (Embed console, `/lineage` viewer, `/docs/*`)
- `noesis-atlas` — `https://noesis-atlas-peach.vercel.app` / `https://noesis-atlas-rushil-salians-projects.vercel.app` (Atlas map app)
- `noesis-nextjs-host` — `https://noesis-nextjs-host.vercel.app` (Example SaaS host for Embed SDK)

