# Noesis brand + website add-on

Copy into the repo root (merge folders):

```
docs/brand/brand-architecture.md     Noesis as a multi-product studio
docs/products/*.md                   website-ready briefs: lineage, embed, atlas, terra, patchwire, tandem, nook
prompts/phase-5.1-brand-and-website.md   the one website prompt
```

Run in a fresh Claude Code session:

```
> /phase 5.1-brand-and-website
```

Claude audits the site, writes a spec and stops for your approval (statuses, Atlas/Terra decision) before building.

Adding a product later: add `docs/products/<slug>.md`, then ask Claude to create `content/products/<slug>.mdx` from it. Nav, grid, sitemap and the product page update automatically.
