---
title: "Lakhs and crores in dashboards: formatting numbers for Indian users"
slug: indian-number-format-lakh-crore-dashboards
type: blog
product: Embed
keyword: indian number format lakh crore javascript dashboard
meta_description: Why 1,234,567 confuses Indian finance users, how Indian digit grouping works, how to format with Intl, and how to support both notations in SaaS dashboards.
related_content: reels/11-embed-lakh-crore
status: draft
---

# Lakhs and crores in dashboards: formatting numbers for Indian users

A dashboard that shows `12,345,678` makes an Indian finance reader pause and mentally regroup. They read `1,23,45,678`: one crore, twenty-three lakh... The data is right. The format costs trust and time.

## How Indian grouping works

The last three digits form one group; every two digits after that form another.

| International | Indian |
|---|---|
| 1,000 | 1,000 |
| 100,000 | 1,00,000 (1 lakh) |
| 10,000,000 | 1,00,00,000 (1 crore) |

Compact forms: **K** (thousand), **L** (lakh), **Cr** (crore).

## Doing it in JavaScript

```js
new Intl.NumberFormat('en-IN').format(12345678);
// "1,23,45,678"

new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
  .format(12345678);
// "₹1,23,45,678"
```

`Intl` handles grouping. It does **not** give you "L" and "Cr" compact notation in every environment, so write a small formatter for axis labels and KPI tiles:

```js
function compactInr(n) {
  const abs = Math.abs(n);
  if (abs >= 1e7) return (n / 1e7).toFixed(2).replace(/\.?0+$/, '') + ' Cr';
  if (abs >= 1e5) return (n / 1e5).toFixed(2).replace(/\.?0+$/, '') + ' L';
  if (abs >= 1e3) return (n / 1e3).toFixed(1).replace(/\.?0+$/, '') + ' K';
  return String(n);
}
```

## Design decisions

- **Make it a setting, not a hard-code.** Your customers are not all Indian. Let the tenant or user choose Indian or international notation.
- **Format at the edge.** Keep numbers numeric through the pipeline and format only at display time. Formatting early breaks sorting and exports.
- **Be consistent** across charts, tables and tooltips. Mixed notation on one screen is worse than either.
- **Say the unit** in axis titles (`₹ in Cr`) so a bare `4.2` is never ambiguous.
- **Currency and rounding** are product decisions. Finance users may need exact paise in tables and compact values in tiles.

## In Embed

Embed by Noesis formats in lakh/crore alongside standard international notation, and the contract defaults to INR with Indian grouping. If you build dashboards yourself, put this formatter in one shared module and test it with 0, negatives, and values just below each threshold.

---

*Embed by Noesis: dashboards inside your product, with Indian number formatting built in. [Start free](https://app.usenoesis.dev/app)*
