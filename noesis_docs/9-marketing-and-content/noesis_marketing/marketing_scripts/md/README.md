# Noesis reel scripts

Short-form vertical video scripts (Instagram Reels / YouTube Shorts) for the launch of **Lineage by Noesis** and **Embed by Noesis**, plus brand intros for **Noesis** itself.

| Folder / file | What |
|---|---|
| `reels/01–14` | Launch reels: Noesis intros, Lineage, Embed |
| `reels/15–19` | MCP servers + Claude skills (build in public / coming soon) |
| [`series/join-kahan-atka-s1/`](series/join-kahan-atka-s1/README.md) | 11-episode teaching series "JOIN kahan atka?": 5 classics + 6 cases from our own codebase |
| [`series/legacy-ka-bhoot/`](series/legacy-ka-bhoot/README.md) | 7-episode Lineage story series "Legacy ka Bhoot": intro → problem → Lineage → use cases → finale |
| [`series/ek-where-clause-door/`](series/ek-where-clause-door/README.md) | 7-episode Embed story series "Ek WHERE Clause Door": intro → problem → Embed → use cases → finale |
| [`IDEAS.md`](IDEAS.md) | What more we can do: three content tracks, MCP/skills rollout and packaging plan, more series, repurposing |

## The format

- **Who is on camera:** one anonymous founder. Camera is **behind the head / over the shoulder**, face never shown. Hoodie, desk lamp, monitor glowing. The screen is the second character.
- **Language:** Hinglish (Roman script), mild GenZ. Words like *bro, lowkey, red flag, it's giving, main character* are fine, at most two per reel. No cringe overload.
- **Tone:** like talking to one dev friend at 11pm, not presenting to an audience. Satire goes after the *problem* (legacy chaos, everything-apps, "contact sales" pricing), never after the viewer or a named company.
- **Length:** 30 to 45 seconds. One idea per reel.

## Shot vocabulary (used in every script)

| Code | Shot |
|---|---|
| `[OTS]` | Over-the-shoulder: back of head + monitor in frame. Default talking shot. |
| `[SIL]` | Silhouette: back of head against window / lamp. For punchlines and hooks. |
| `[SCR]` | Full-screen screen recording (terminal, Lineage map, Embed dashboard). |
| `[HND]` | Close-up of hands on keyboard / mouse. |
| `[TXT]` | Text card on a dark background, nothing else. |
| `[ZM]` | Push-in or crop zoom on the current shot (cheap "frame change" in edit). |

Change the frame **every beat** (every line of the script). Hold one shot for 4 seconds and people leave.

## On-screen text rules

- 6 words or fewer per card. The hook card is up from frame 1.
- Safe zone on a 1080x1920 frame: nothing above y=230, nothing below y=1440, keep the right 230 px clear.
- Burn in captions for the whole spoken script (most people watch muted first).

## Index

| # | File | Product | Type | Hook score |
|---|---|---|---|---|
| 01 | [01-noesis-do-tools.md](reels/01-noesis-do-tools.md) | Noesis | Brand intro | 80 |
| 02 | [02-noesis-everything-app.md](reels/02-noesis-everything-app.md) | Noesis | Satire intro | 95 |
| 03 | [03-noesis-face-nahi-kaam.md](reels/03-noesis-face-nahi-kaam.md) | Noesis | Anonymous founder intro | 63 |
| 04 | [04-lineage-2000-line-procedure.md](reels/04-lineage-2000-line-procedure.md) | Lineage | Problem / satire | 81 |
| 05 | [05-lineage-sharma-ji-resign.md](reels/05-lineage-sharma-ji-resign.md) | Lineage | Use case: onboarding | 63 |
| 06 | [06-lineage-column-rename.md](reels/06-lineage-column-rename.md) | Lineage | Use case: impact analysis | 63 |
| 07 | [07-lineage-zero-upload.md](reels/07-lineage-zero-upload.md) | Lineage | Why: privacy / open source | 63 |
| 08 | [08-lineage-demo.md](reels/08-lineage-demo.md) | Lineage | Explainer demo | 80 |
| 09 | [09-embed-dashboard-kab-aayega.md](reels/09-embed-dashboard-kab-aayega.md) | Embed | Problem / satire | 63 |
| 10 | [10-embed-where-clause.md](reels/10-embed-where-clause.md) | Embed | Why: tenant isolation | 63 |
| 11 | [11-embed-lakh-crore.md](reels/11-embed-lakh-crore.md) | Embed | Why: Indian formatting | 51 |
| 12 | [12-embed-dollar-pricing.md](reels/12-embed-dollar-pricing.md) | Embed | Why: build vs buy | 60 |
| 13 | [13-embed-clinic-use-case.md](reels/13-embed-clinic-use-case.md) | Embed | Use case: clinic SaaS | 59 |
| 14 | [14-embed-3-steps.md](reels/14-embed-3-steps.md) | Embed | Explainer demo | 80 |
| 15 | [15-mcp-lineage-ask-claude.md](reels/15-mcp-lineage-ask-claude.md) | Lineage MCP | Demo (post after publish) | 80 |
| 16 | [16-mcp-security-review-failed.md](reels/16-mcp-security-review-failed.md) | Lineage MCP | Build in public (post now) | 63 |
| 17 | [17-mcp-embed-claude-integrates.md](reels/17-mcp-embed-claude-integrates.md) | Embed MCP | Demo (post after publish) | 80 |
| 18 | [18-skills-vs-mcp.md](reels/18-skills-vs-mcp.md) | Skills + MCP | Explainer (post now) | 60 |
| 19 | [19-why-not-shipped-yet.md](reels/19-why-not-shipped-yet.md) | MCP packaging | Build in public (post now) | 66 |

Suggested posting order: 01, 04, 09, 03, 08, 10, 05, 11, 02, 06, 13, 07, 12, 14 (intro first, then alternate Lineage and Embed, explainers after the problem reels). Weave in 16, 18 and 19 as weekly trust posts now; hold 15 and 17 until the MCP packages are published (see `IDEAS.md` §2). Run the JOIN series alongside, 2 episodes a week. After the launch reels, run Legacy ka Bhoot, then Ek WHERE Clause Door (2 episodes a week each).

## How these were checked

- Hooks were scored with `.claude/skills/ig-reel/hookscore.py`. It is tuned for English, so Hindi words like *tum/tumhara* (you) and *nahi* (no) don't count. Most Hinglish hooks lose points on "ADDRESS" for that reason only. Every chosen hook scores 50 or higher.
- Each script was timed with `.claude/skills/ig-reel/beats.py` at 165 wpm. The beat sheet is at the bottom of each file. Hinglish is usually spoken faster than that, so expect the real takes to be a little shorter.
- Every product claim is taken from `apps/main-site/content/products/lineage.mdx` and `embed.mdx`. Satire characters (Sharma ji, the 2019 bhaiya, the CFO) are fictional and are not presented as customers. **No customer stories, metrics or testimonials have been invented.** If you add real ones later, replace the satire with them.

## Before you shoot

- [ ] The "link in bio" CTA needs the bio link set (usenoesis.dev, or the product pages).
- [ ] Reels 02 and 13 ask people to comment. Reply to those comments yourself; no DM automation is assumed.
- [ ] Lineage install is from GitHub via `uv` (not on PyPI yet). If that changes, update reel 08.
- [ ] Run the caption for each reel through `/ig-caption` before posting.
