# Schema Findings - usenoesis.dev

Score: 38/100

## Detected
- Organization (JSON-LD, all 23 pages): name, url=https://usenoesis.dev, description only. Valid but minimal.
- SoftwareApplication on atlas, embed, lineage: name, applicationCategory, operatingSystem, description, url, publisher (inline, no @id). No offers, no sameAs.
- Patchwire, Terra, Tandem, Nook pages: no product schema.
- Absent: WebSite, WebPage, BreadcrumbList, logo, sameAs, @id linking.

## Validation
- Organization: pass (no rich-result requirements; weak entity signals).
- SoftwareApplication: valid syntax; not rich-result eligible (offers missing; aggregateRating/review absent).
- Generator: apps/main-site/components/seo.ts (organizationJsonLd, softwareApplicationJsonLd) - separate blocks, no @graph, publisher duplicated inline.
- Host mismatch: crawl at www.usenoesis.dev returns 200, canonical and schema use apex. Confirm redirect/canonical strategy.

## Opportunities
1. Organization with @id + sameAs (GitHub) + WebSite node (fix 01).
2. SoftwareApplication for all 7 products with @id, plus BreadcrumbList and WebPage (fix 02).
3. BreadcrumbList on legal/families/case-study pages via same pattern.
4. Lineage: downloadUrl (PyPI), isAccessibleForFree (open source).
5. Case study pages: Article/WebPage if content warrants.
No new FAQPage (no SERP benefit since May 2026) and no HowTo.

## TO CONFIRM
- Organization logo URL (ImageObject, min 112x112 px)
- Social profiles beyond GitHub (LinkedIn, X, etc.) for sameAs
- Prices / free tier per product (Offer) - required for SoftwareApplication rich results
- operatingSystem for Nook, Patchwire, Terra, Tandem (and whether Lineage CLI should list Windows/Linux/macOS)
- Exact product page URL paths (assumed /products/<slug>) and whether /products index exists
- Canonical host: pages served at www.usenoesis.dev but canonical/schema use apex usenoesis.dev; confirm redirect
- Whether GitHub repo Rushilsalian/Noesis is the studio's official org presence
- Contact email/contactPoint (do not add personal details)
- Public AggregateRating/reviews: none exist, do not add

## Implementation notes
- Emit fix 01 site-wide (layout); fix 02 per-product page, one product's 3 nodes each (file contains all 7 for reference, split by page).
- Refactor seo.ts to return @graph with @id refs instead of inline publisher.
- Escape `<` as \u003c when serialising to script tag.
