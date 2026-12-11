# 09 · Dashboard kab aayega? (Embed problem)

**Product:** Embed · **Type:** Problem / satire · **Target:** 40s · **CTA:** Link in bio

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **63 OK** ✅ | #16 Verbatim Question | Dashboard kab aayega? 3rd time. Still nahi bana. | "DASHBOARD KAB AAYEGA?" x3 |
| 43 WEAK | #3 Nobody Tells You | Nobody tells you ki B2B customer ko apna hi data nahi dikhta, aur wo chupchaap churn karta hai. | THEY CAN'T SEE THEIR DATA |
| 38 WEAK | #13 Before And After | Tumhara roadmap: AI feature. Customer ka roadmap: ek simple dashboard. | YOUR ROADMAP vs THEIRS |

## Script

```script
Dashboard kab aayega? 3rd time. Still nahi bana.
Tumhara roadmap: AI feature, AI chatbot, AI everything.
Customer ka roadmap: "Bhai bas mera monthly data dikha do."
Dev team bolti hai, "Charts banana easy hai, 2 hafte."
6 hafte baad: filters, permissions, har client ka alag data, export. Still chal raha hai.
Yahi kaam Embed karta hai.
Apna database read-only connect karo.
Datasets define karo, visual editor mein dashboard banao.
Apne product mein ek React component ya web component daalo.
Har customer ko sirf apna data dikhta hai.
Tum AI feature banao. Dashboard Embed pe chhodo.
Link bio mein. Phir koi nahi poochega, dashboard kab aayega?
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SCR]` mock chat, same message 3 times (no real names) | **"DASHBOARD KAB AAYEGA?" x3** |
| 2 | `[TXT]` roadmap list: AI, AI, AI | YOUR ROADMAP: AI AI AI |
| 3 | `[OTS]` | THEIR ROADMAP: 1 DASHBOARD |
| 4 | `[SIL]` | "2 HAFTE" 🤡 |
| 5 | `[SCR]` Jira-style board with tickets piling up (mock) | 6 WEEKS LATER... |
| 6 | `[OTS]` | ENTER: EMBED |
| 7 | `[SCR]` connect datasource screen | CONNECT READ-ONLY |
| 8 | `[SCR]` dashboard editor | BUILD VISUALLY |
| 9 | `[SCR]` code: `<NoesisDashboard ... />` or web component | DROP IN SDK |
| 10 | `[SCR]` two customers, two different dashboards | EACH CUSTOMER = OWN DATA |
| 11 | `[OTS]` | YOU: AI. EMBED: DASHBOARDS. |
| 12 | `[SIL]` | LINK IN BIO |

**Loop:** ends on "dashboard kab aayega?", the hook question.

**Fact check:** "2 hafte / 6 hafte" is satire about estimates in general, not a claim about Embed's speed. Check the SDK component name in `packages/embed-sdk` before you show code on screen.

**Caption seed:** Your customers don't want another AI feature. They want to see their own numbers. Embed puts multi-tenant dashboards inside your SaaS.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  105 words  ·  ~38.2s at 165 wpm  ·  target 40.0s
========================================================================
  0:00.0   2.9s  HOOK    Dashboard kab aayega? 3rd time. Still nahi bana.
  0:02.9   2.9s          Tumhara roadmap: AI feature, AI chatbot, AI everything.
  0:05.8   3.6s          Customer ka roadmap: "Bhai bas mera monthly data dikha do."
  0:09.4   3.6s          Dev team bolti hai, "Charts banana easy hai, 2 hafte."
  0:13.1   5.5s          6 hafte baad: filters, permissions, har client ka alag data, export. Still chal raha hai.
                         ^ 5.5s on one beat
  0:18.6   1.8s  MID     Yahi kaam Embed karta hai.
  0:20.4   1.8s          Apna database read-only connect karo.
  0:22.2   2.9s          Datasets define karo, visual editor mein dashboard banao.
  0:25.1   3.6s          Apne product mein ek React component ya web component daalo.
  0:28.7   2.9s          Har customer ko sirf apna data dikhta hai.
  0:31.6   2.9s          Tum AI feature banao. Dashboard Embed pe chhodo.
  0:34.5   3.6s  CTA     Link bio mein. Phir koi nahi poochega, dashboard kab aayega?
------------------------------------------------------------------------
  - Beat(s) 5 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "aayega, dashboard, kab" from the hook. Second watches are free reach.
  - Length is on target (38.2s against 40.0s).
```
