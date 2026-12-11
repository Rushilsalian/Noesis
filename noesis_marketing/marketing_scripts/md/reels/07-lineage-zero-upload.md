# 07 · Free tool, zero upload (Lineage privacy + open source)

**Product:** Lineage · **Type:** Why use it: trust / security · **Target:** 40s · **CTA:** Share

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **63 OK** ✅ | #20 Permission | Free tool. Zero upload. Data laptop pe hi. | FREE. ZERO UPLOAD. |
| 43 WEAK | #4 The Replacement | Free, open source, aur tumhare laptop se bahar kuch nahi jaata. | NOTHING LEAVES YOUR LAPTOP |
| 30 WEAK | #14 The Callout | Security team ka favourite tool bas yahi hoga. | SECURITY TEAM APPROVED? |

## Script

```script
Free tool. Zero upload. Data laptop pe hi.
SQL Server tumhari machine se bahar nahi jaata. Warna har free dev tool ka plot twist: "Bas apna connection string paste karo."
Bro, production credentials? Kisi random website pe? Red flag.
Lineage aisa nahi karta.
Scan tumhari machine pe chalta hai. Read-only. Sirf catalog aur procedure definitions padhta hai.
Credentials ya schema Noesis tak nahi aate.
Output ek lineage.json ya ek self-contained HTML file hai. Tumhare paas.
Hosted viewer bhi file browser mein hi kholta hai, upload nahi karta.
Share sirf tab hoga jab tum khud share command chalaoge.
Aur code? Open source, Apache-2.0. Khud padh lo.
Ye reel apni security team ko bhej do. Zero upload, promise.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` laptop with Wi-Fi icon crossed out (edit overlay) | **FREE. ZERO UPLOAD.** |
| 2 | `[SCR]` generic "paste your connection string" input (mock, no real brand) | "PASTE CONNECTION STRING" |
| 3 | `[ZM]` | 🚩 RED FLAG |
| 4 | `[OTS]` | NOT LINEAGE |
| 5 | `[HND]` running scan in terminal | LOCAL. READ-ONLY. |
| 6 | `[TXT]` | NOTHING SENT TO NOESIS |
| 7 | `[SCR]` file explorer showing lineage.json + .html | YOUR FILE. YOUR MACHINE. |
| 8 | `[SCR]` viewer opening a local file | VIEWER = NO UPLOAD |
| 9 | `[OTS]` | SHARE ONLY IF YOU CHOOSE |
| 10 | `[SCR]` GitHub repo, LICENSE file | APACHE-2.0 |
| 11 | `[SIL]` | SEND TO YOUR SECURITY TEAM |

**Loop:** "Zero upload" echoes the hook.

**Fact check:** every claim is from lineage.mdx and CLAUDE.md rule 10 (CLI never uploads without an explicit share command). If the share flow ever changes, update beat 9.

**Caption seed:** No connection string pasted into a website. Lineage scans your SQL Server locally, read-only, and keeps the output on your machine. Open source, Apache-2.0.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  118 words  ·  ~42.9s at 165 wpm  ·  target 40.0s
========================================================================
  0:00.0   2.9s  HOOK    Free tool. Zero upload. Data laptop pe hi.
  0:02.9   2.9s          SQL Server tumhari machine se bahar nahi jaata.
  0:05.8   5.1s          Warna har free dev tool ka plot twist: "Bas apna connection string paste karo.
                         ^ 5.1s on one beat
  0:10.9   0.0s          "
  0:10.9   3.3s          Bro, production credentials? Kisi random website pe? Red flag.
  0:14.2   1.4s          Lineage aisa nahi karta.
  0:15.6   5.1s          Scan tumhari machine pe chalta hai. Read-only. Sirf catalog aur procedure definitions padhta hai.
                         ^ 5.1s on one beat
  0:20.7   2.5s  MID     Credentials ya schema Noesis tak nahi aate.
  0:23.3   4.4s          Output ek lineage.json ya ek self-contained HTML file hai. Tumhare paas.
                         ^ 4.4s on one beat
  0:27.6   4.4s          Hosted viewer bhi file browser mein hi kholta hai, upload nahi karta.
                         ^ 4.4s on one beat
  0:32.0   3.6s          Share sirf tab hoga jab tum khud share command chalaoge.
  0:35.6   3.3s          Aur code? Open source, Apache-2.0. Khud padh lo.
  0:38.9   4.0s  CTA     Ye reel apni security team ko bhej do. Zero upload, promise.
------------------------------------------------------------------------
  - Beat(s) 3, 7, 9, 10 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "upload, zero" from the hook. Second watches are free reach.
  - Length is on target (42.9s against 40.0s).
```
