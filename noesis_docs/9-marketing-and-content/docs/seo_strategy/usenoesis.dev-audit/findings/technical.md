# Technical SEO findings - www.usenoesis.dev (score 72/100)
Critical/High: canonical, og:url, sitemap locs, robots Sitemap all point to apex https://usenoesis.dev, which 308s to www (lib/site-config.ts:4 DEFAULT_SITE_URL; consumed by components/seo.ts, app/robots.ts:9, app/sitemap.ts:6). Fix: set DEFAULT_SITE_URL / NEXT_PUBLIC_SITE_URL to https://www.usenoesis.dev (or make apex primary in Vercel).
Medium: sitemap has no lastmod (app/sitemap.ts:6); CSP lacks script-src/object-src/base-uri; apex cert SAN lacks apex (only www) - apex HTTPS serves via redirect; http apex -> https apex -> www (2 hops); duplicate H1 on / and /about; title 24 chars.
Low: /llms.txt 404; 258KB homepage HTML.
Pass: HSTS on www is max-age=63072000; includeSubDomains; preload (earlier observation was wrong; apex HSTS lacks the directives); TLS1.3; 404 returns real 404; SSR/prerendered (X-Nextjs-Prerender); viewport present; 23/23 crawled 200; JSON-LD valid; no noindex.
