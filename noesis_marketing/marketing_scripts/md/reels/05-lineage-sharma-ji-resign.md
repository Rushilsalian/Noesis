# 05 · Sharma ji ne resign kar diya (Lineage onboarding use case)

**Product:** Lineage · **Type:** Real use case: new developer onboarding · **Target:** 40s · **CTA:** Save

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **63 OK** ✅ | #25 Someone Else's Result (inverted) | New developer. 3 mahine. Still DB samajh raha. | 3 MONTHS. STILL CONFUSED. |
| 48 WEAK | #21 Mid-Sentence Start | Naye developer ko bola DB samajh lo. 3 mahine baad still samajh raha hai. | "BAS DB SAMAJH LO" |
| 34 WEAK | #21 Mid-Sentence Start | Onboarding doc mein likha hai: Sharma ji se poocho. Sharma ji resign kar chuke hain. | ASK SHARMA JI (HE LEFT) |

## Script

```script
New developer. 3 mahine. Still DB samajh raha.
Onboarding doc mein bas ek line: "Doubts? Sharma ji se poocho."
Sharma ji ne last month resign kar diya.
Ab bacha hai 400 tables ka database, aur ek fresher jo silently cry kar raha hai.
Problem developer nahi hai. Problem ye hai ki database ka koi map hi nahi hai.
Lineage wahi map banata hai.
CLI install karo, apne SQL Server pe scan chalao.
Browser mein interactive map khulta hai. Tables, views, procedures, sab connected.
Search karo, schema clusters dekho, impact path trace karo.
Phir ek HTML report export karke onboarding doc mein daal do.
Save kar lo. Next new developer ko Sharma ji ki zaroorat nahi padegi.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` head in hands, monitor full of tables | **3 MONTHS. STILL CONFUSED.** |
| 2 | `[SCR]` a one-line onboarding doc (dummy) | "ASK SHARMA JI" |
| 3 | `[TXT]` | SHARMA JI: RESIGNED |
| 4 | `[SCR]` endless table list scrolling | 400 TABLES. 0 MAPS. |
| 5 | `[OTS]` | NO MAP = THE REAL PROBLEM |
| 6 | `[OTS]` | LINEAGE = THE MAP |
| 7 | `[HND]` typing scan command | SCAN LOCALLY |
| 8 | `[SCR]` interactive map | EVERYTHING CONNECTED |
| 9 | `[SCR]` search box + cluster view | SEARCH. CLUSTER. TRACE. |
| 10 | `[SCR]` exported HTML report opening | EXPORT → ONBOARDING DOC |
| 11 | `[SIL]` | SAVE FOR NEXT HIRE |

**Loop:** ends on "new developer", the hook's first words.

**Fact check:** search, schema clustering, impact paths and self-contained HTML export are all listed features in lineage.mdx. Sharma ji and the 400 tables are satire, not a customer story.

**Caption seed:** Your onboarding doc says "ask Sharma ji". Sharma ji left. Lineage gives every new dev a map of the database instead.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  116 words  ·  ~42.2s at 165 wpm  ·  target 40.0s
========================================================================
  0:00.0   2.9s  HOOK    New developer. 3 mahine. Still DB samajh raha.
  0:02.9   4.0s          Onboarding doc mein bas ek line: "Doubts? Sharma ji se poocho."
  0:06.9   2.9s          Sharma ji ne last month resign kar diya.
  0:09.8   5.8s          Ab bacha hai 400 tables ka database, aur ek fresher jo silently cry kar raha hai.
                         ^ 5.8s on one beat
  0:15.6   5.5s          Problem developer nahi hai. Problem ye hai ki database ka koi map hi nahi hai.
                         ^ 5.5s on one beat
  0:21.1   1.8s  MID     Lineage wahi map banata hai.
  0:22.9   3.3s          CLI install karo, apne SQL Server pe scan chalao.
  0:26.2   4.0s          Browser mein interactive map khulta hai. Tables, views, procedures, sab connected.
  0:30.2   3.3s          Search karo, schema clusters dekho, impact path trace karo.
  0:33.5   4.0s          Phir ek HTML report export karke onboarding doc mein daal do.
  0:37.5   4.7s  CTA     Save kar lo. Next new developer ko Sharma ji ki zaroorat nahi padegi.
                         ^ 4.7s on one beat
------------------------------------------------------------------------
  - Beat(s) 4, 5, 11 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "developer, new" from the hook. Second watches are free reach.
  - Length is on target (42.2s against 40.0s).
```
