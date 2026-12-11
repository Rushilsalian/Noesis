# EP 03 · Galat tenant, galat data

**Series:** Ek WHERE Clause Door · **Arc:** Problem: the danger · **Product:** Embed · **Target:** 45s · **CTA:** Follow for EP 04

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| 39 WEAK | #23 The Statistic | Ek missing WHERE. Doosre customer ka data. | 1 MISSING WHERE = LEAK |
| **52 OK** ✅ | #3 Nobody Tells You | Nobody tells you: tenant leak error nahi deta. | NO ERROR. JUST A LEAK. |
| 51 OK | #2 Negative Command | Stop taking tenant id from the frontend. | NOT FROM THE FRONTEND |

## Script

```script
Nobody tells you: tenant leak error nahi deta.
Ek missing WHERE, aur doosre customer ka data.
Clinic A login karta hai. Revenue chart kholta hai.
Aur chart mein clinic B ka revenue bhi hai.
Error nahi aaya. Page fast tha. Bas data galat customer ka tha.
Ye hota kaise hai? Teen common raaste.
Ek: naye endpoint mein WHERE tenant_id lagana bhool gaye.
Do: tenant id URL se aaya. Kisi ne number badal diya.
Teen: cache key mein tenant nahi tha. Ek ka result doosre ko mila.
Ek leak, aur customer ka trust khatam.
Rule simple hai: tenant filter developer ki yaaddasht pe nahi chhod sakte.
Agla episode: Embed ye kaise rokta hai. Yaad rakho, tenant leak error nahi deta.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **NO ERROR. JUST A LEAK.** |
| sting | `[TXT]` | EK WHERE CLAUSE DOOR · EP 03 |
| 2 | `[OTS]` | 1 MISSING WHERE = LEAK |
| 3 | `[SCR]` demo dashboard, tenant A | CLINIC A LOGS IN |
| 4 | `[SCR]` a second colour appears in the chart | CLINIC B's DATA 😶 |
| 5 | `[OTS]` | NO ERROR. WRONG DATA. |
| 6 | `[TXT]` | 3 WAYS |
| 7 | `[SCR]` query without the filter | 1. FORGOT THE WHERE |
| 8 | `[SCR]` ?tenant=41 → 42 | 2. TENANT IN THE URL |
| 9 | `[TXT]` cache box shared by two users | 3. CACHE WITHOUT TENANT |
| 10 | `[ZM]` | 1 LEAK = TRUST GONE |
| 11 | `[OTS]` | NOT A MEMORY TEST |
| 12 | `[SIL]` | NEXT: HOW EMBED STOPS IT |

## Accuracy notes

- These three are generic failure patterns, not incidents at Noesis or any customer. Say "aise hota hai", never "humare saath hua".
- Use the demo tenants (3 tenants, 60,000 orders in the demo data) and fake clinic names. Never show real patient or customer data.
- No legal claims (DPDP etc.) in the script; if commenters ask, keep it to "trust and compliance".

**Caption seed:** In a shared database, one forgotten WHERE clause shows a customer someone else's data. No error, no alert. Three ways it happens.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  120 words  ·  ~43.6s at 165 wpm  ·  target 45.0s
========================================================================
  0:00.0   2.9s  HOOK    Nobody tells you: tenant leak error nahi deta.
  0:02.9   2.9s          Ek missing WHERE, aur doosre customer ka data.
  0:05.8   3.3s          Clinic A login karta hai. Revenue chart kholta hai.
  0:09.1   3.3s          Aur chart mein clinic B ka revenue bhi hai.
  0:12.4   4.4s          Error nahi aaya. Page fast tha. Bas data galat customer ka tha.
                         ^ 4.4s on one beat
  0:16.7   2.5s          Ye hota kaise hai? Teen common raaste.
  0:19.3   3.6s  MID     Ek: naye endpoint mein WHERE tenant_id lagana bhool gaye.
  0:22.9   4.0s          Do: tenant id URL se aaya. Kisi ne number badal diya.
  0:26.9   4.7s          Teen: cache key mein tenant nahi tha. Ek ka result doosre ko mila.
                         ^ 4.7s on one beat
  0:31.6   2.5s          Ek leak, aur customer ka trust khatam.
  0:34.2   4.4s          Rule simple hai: tenant filter developer ki yaaddasht pe nahi chhod sakte.
                         ^ 4.4s on one beat
  0:38.5   5.1s  CTA     Agla episode: Embed ye kaise rokta hai. Yaad rakho, tenant leak error nahi deta.
                         ^ 5.1s on one beat
------------------------------------------------------------------------
  - Beat 1 has no number and no name in it. Hooks without something checkable are the ones that get scrolled.
  - Beat(s) 5, 9, 11, 12 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 9-11 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "deta, error, leak" from the hook. Second watches are free reach.
  - Length is on target (43.6s against 45.0s).
```
