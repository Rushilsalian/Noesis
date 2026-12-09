# Technical SEO & AI Visibility Audit

This document outlines all Search Engine Optimization (SEO) and Artificial Intelligence (AI) visibility implementations currently active in the Adnan Mangaonkar Business Portfolio. 

## 1. Global SEO Architecture (`src/app/layout.tsx`)

The root layout is heavily optimized using Next.js 15+ native Metadata API. 
- **Dynamic Titles**: Uses a title template (`%s | Adnan Mangaonkar`) which guarantees perfectly branded titles across every page.
- **Meta Description**: A highly targeted 155-character description targeting "scalable enterprise software" and "high-performance web applications".
- **Keywords**: An array of high-value industry terms (e.g., *enterprise software solutions*, *software engineer Mumbai*).
- **Canonical URLs**: Explicitly defined to prevent duplicate content penalties from Google.
- **Favicons & Manifest**: fully implemented for PWA (Progressive Web App) compliance and mobile home-screen rendering.

## 2. OpenGraph & Social SEO (`src/app/layout.tsx`)

When links are shared on LinkedIn, Twitter, or Discord, they render with rich cards:
- **OpenGraph Protocol**: Fully configured (`type: website`, `locale: en_US`, `siteName: Adnan Mangaonkar Consulting`).
- **Dynamic Previews**: A custom-generated, high-resolution sci-fi tech cover image is placed in `src/app/opengraph-image.png` and `src/app/twitter-image.png`, guaranteeing stunning visual unfurls on social media.

## 3. Crawler Indexing & Directives

- **`robots.ts`**: Automatically generates a dynamic `/robots.txt`. It explicitly allows all web crawlers (`userAgent: *`) to index the entire site while safely disallowing access to the `/admin/` dashboard to protect private data.
- **`sitemap.ts`**: Automatically generates an XML sitemap (`/sitemap.xml`) natively. It defines a highly structured hierarchy of URL priorities (e.g., Homepage = 1.0, Solutions = 0.9, Blog = 0.8) and signals update frequencies to Googlebot.
- **Meta Robots**: The layout explicitly tells Googlebot to index, follow, and allow large image previews (`'max-image-preview': 'large'`).

## 4. AI Visibility & LLM Indexing

This portfolio is uniquely engineered to be "readable" by Large Language Models (like ChatGPT, Perplexity, and Claude) to secure placement in AI Search tools.
- **`/llms.txt`**: A dedicated Markdown file sitting in the `public` directory. When an AI crawler hits `adnan-mangaonkar.com/llms.txt`, it immediately reads a clean, structured text document explaining who Adnan is, what his services are, his tech stack, and links to all key pages. This is the **gold standard** for modern AI SEO.
- **RAG Architecture**: The Supabase migration to vector embeddings (`pgvector`) prepares the site to act as its own semantic search engine.

## 5. Dynamic Slug-Wise SEO (Pages & Posts)

All of the dynamic pages (e.g., individual Case Studies, Projects, Blogs, and Research Papers) use the Next.js `generateMetadata` function to programmatically generate highly specific SEO attributes on the server before the page loads.

For example, when a user navigates to `/blog/distributed-microservices`, the server hits Supabase, fetches the post, and automatically injects:
- **Exact Titles:** `<title>Distributed Microservices | Blog | Adnan Mangaonkar</title>`
- **Targeted Descriptions:** Uses the specific `summary` or `abstract` from your database.
- **Dynamic Keywords:** Automatically pulls the `seo_keywords` array straight from your database rows.
- **Article OpenGraph:** Specifically tags these routes as `type: 'article'` and injects `publishedTime` timestamps, which is critical for Google News and search ranking freshness.
- **Dynamic Social Images:** For projects with a `cover_image_url`, it automatically sets that exact image as the `og:image` so the link preview shows the specific project's cover!

## 6. Semantic HTML & Accessibility

- **Font Optimization**: Uses `next/font` for Inter and Outfit, which eliminates layout shifts (Cumulative Layout Shift) — a major ranking factor in Google's Core Web Vitals.
- **Script Loading**: Google Analytics (`G-F50MKNR5J8`) is loaded using `strategy="afterInteractive"`, ensuring tracking doesn't block the main thread or hurt page load speed scores.
- **JSON-LD Schema**: The root layout dynamically generates `application/ld+json` structured data. It explicitly classifies Adnan Mangaonkar as a `Person` and a `Software Engineer`, significantly boosting chances of rendering Rich Snippets and Knowledge Panels on Google Search.
