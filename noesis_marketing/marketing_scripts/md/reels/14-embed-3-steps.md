# 14 · 3 steps, done (Embed explainer)

**Product:** Embed · **Type:** Explainer / how it works · **Target:** 40s · **CTA:** Link in bio

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **80 STRONG** ✅ | #2 Negative Command | Stop building dashboards from scratch. 3 steps, done. | 3 STEPS. DONE. |
| 39 WEAK | #11 Numbered | Teen steps. Tumhare SaaS mein customer dashboards. | 3 STEPS TO CUSTOMER DASHBOARDS |
| 39 WEAK | #18 Cold Open Demo | Read-only connect karo, dataset banao, SDK daalo. Done. | CONNECT. MODEL. EMBED. |

## Script

```script
Stop building dashboards from scratch. 3 steps, done.
Step 1. Apna Postgres, MySQL ya SQL Server connect karo, read-only user se.
Step 2. Dataset banao, aur batao kaunsa column tenant hai. Jaise clinic_id ya school_id.
Phir visual editor mein charts, filters aur metrics arrange karo.
Step 3. Apne app mein noesis-embed SDK daalo. React component ya web component.
Tumhara server token mint karta hai, dashboard render ho jaata hai.
Har customer ko sirf uska data. Server pe enforced.
Theme chahiye? CSS variables se apne brand jaisa.
Caching, row limits, audit logs pehle se.
Months ka project nahi. Kuch ghanton ka kaam.
Docs link bio mein. 3 steps, bas.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` founder cracks knuckles | **3 STEPS. DONE.** |
| 2 | `[SCR]` connect datasource form (dummy host, blurred password) | 1. CONNECT READ-ONLY |
| 3 | `[SCR]` dataset with tenant column dropdown | 2. PICK TENANT COLUMN |
| 4 | `[SCR]` editor arranging charts | BUILD VISUALLY |
| 5 | `[SCR]` code editor with SDK component | 3. DROP IN SDK |
| 6 | `[HND]` | SERVER MINTS TOKEN |
| 7 | `[SCR]` same dashboard, two tenants | OWN DATA ONLY |
| 8 | `[SCR]` CSS custom properties changing theme | YOUR THEME |
| 9 | `[OTS]` | CACHE. LIMITS. AUDIT LOGS. |
| 10 | `[ZM]` | HOURS, NOT MONTHS |
| 11 | `[SIL]` | DOCS: LINK IN BIO |

**Loop:** "3 steps" echoes the hook.

**Fact check:** the 3 steps, tenant column, token minting, React + web component SDK, CSS custom property theming, caching, row limits and audit logs are all in embed.mdx. "Kuch ghanton ka kaam" matches the site's "ship customer-facing analytics in hours". Check the real component name in `packages/embed-sdk` before showing code.

**Caption seed:** Connect read-only, model a dataset with a tenant column, drop in the SDK. Customer-facing dashboards in your SaaS, in hours.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  110 words  ·  ~40.0s at 165 wpm  ·  target 40.0s
========================================================================
  0:00.0   2.9s  HOOK    Stop building dashboards from scratch. 3 steps, done.
  0:02.9   4.7s          Step 1. Apna Postgres, MySQL ya SQL Server connect karo, read-only user se.
                         ^ 4.7s on one beat
  0:07.6   5.8s          Step 2. Dataset banao, aur batao kaunsa column tenant hai. Jaise clinic_id ya school_id.
                         ^ 5.8s on one beat
  0:13.4   3.6s          Phir visual editor mein charts, filters aur metrics arrange karo.
  0:17.1   4.7s  MID     Step 3. Apne app mein noesis-embed SDK daalo. React component ya web component.
                         ^ 4.7s on one beat
  0:21.8   4.0s          Tumhara server token mint karta hai, dashboard render ho jaata hai.
  0:25.8   3.3s          Har customer ko sirf uska data. Server pe enforced.
  0:29.1   2.9s          Theme chahiye? CSS variables se apne brand jaisa.
  0:32.0   2.5s          Caching, row limits, audit logs pehle se.
  0:34.5   2.9s          Months ka project nahi. Kuch ghanton ka kaam.
  0:37.5   2.5s  CTA     Docs link bio mein. 3 steps, bas.
------------------------------------------------------------------------
  - Beat(s) 2, 3, 5 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "3, steps" from the hook. Second watches are free reach.
  - Length is on target (40.0s against 40.0s).
```
