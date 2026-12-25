"""Writes plan.md from posts.py."""
import collections
from posts import schedule

s = schedule()
by_month = collections.defaultdict(list)
for x in s:
    by_month[x["date"][:7]].append(x)

head = """# @noesis.18: 90-day plan, 2027-01-05 to 2027-04-29

Generated from `posts.py` by `build_plan.py`. Edit `posts.py`, then rerun.

## What changed on main (2026-12-25 merge)

- Lineage CLI 0.3.0: **triggers** (SQL Server + PostgreSQL, `fires` edges), `diff --fail-on` for CI, `merge`, `unused`, `scan-files` (tsql/postgres/mysql/oracle/snowflake/ansi), `scan-dbt`, 200,000-object scans in bounded time.
- SQL Server installs now need the extra: `uvx --from 'noesis-lineage[mssql]' noesis-lineage scan`.
- `noesis-lineage-mcp` 0.2.1 on PyPI. Lineage app live at lineage.usenoesis.dev (free tier: 3 hosted scans/month, 1 datasource).
- 20 SEO guides on usenoesis.dev/guides. Dark technical redesign of the site.
- Not marketed yet: VS Code extension (not on Marketplace/Open VSX), Ask Noesis assistant (flag off in prod).

## Decisions

- **Reels only.** Carousels met the section 9 drop rule (C1 11, C2 9, C3 6 reach, 0 keyword comments).
- **PostZen Free counts posts by the month they are created (20).** Created in batches: Dec 25 q01-q07, Jan 1 q08-q27, Feb 1 q28-q47, Mar 1 q48-q66. Videos: `media/2027-q1/`, renderer: `render.py`.
- **4 reels a week** in PostZen: Tue and Sat 09:30 IST (best measured slot, Tue 04:00 UTC), Thu and Sun 19:30 IST (control). 16 to 17 a month, leaving 3 to 4 of the 20-post cap for re-cuts.
- **Mix:** 28 SQL tips (reach, from the guides), 17 Lineage, 11 Embed, 10 GitQL. Every reel ends on one keyword ask (LINEAGE / EMBED / GITQL automations already live).
- **Voice:** "we", never "I". Illustrative numbers are flagged in the caption.
- **Hooks:** all 66 score 50 or more on `hookscore.py`; all 66 scripts loop back to the hook (`beats.py`).
- **Render:** ≤6-word hook card at frame 1; a new frame every ≤3 s; Kokoro VO + original bed; burned-in captions.
- Founder reels and stories stay manual and don't count against the cap.

## December and early January cleanup

| Post | When (IST) | Action | Why |
|---|---|---|---|
| R6 | Sat 12-26 18:30 | Keep, caption "I'll" → "we'll" | |
| C5 | Sun 12-27 18:30 | Delete | Carousel drop rule |
| R7 | Tue 12-29 19:30 | Delete | Repeats R2's 23-object result |
| C6 | Wed 12-30 19:30 | Delete | Now wrong: says triggers aren't covered |
| R8 | Sat 01-02 18:30 | Keep, caption "I'll" → "we'll" | |
| C7 | Sun 01-03 18:30 | Delete | Install command out of date (needs `[mssql]`), carousel drop rule |
| LINEAGE DM | Automation | Update install line to `uvx --from 'noesis-lineage[mssql]' noesis-lineage --help`, add lineage.usenoesis.dev | 0.3.0 install change |

Posts per calendar month after this: Dec 10, Jan 17, Feb 16, Mar 17, Apr 17. Each month stays at or under 20.

## Review rules (unchanged from the 2026-12-07 plan, section 9)

Baseline is the median reach of the last 6. Keep a pillar when 2 of its last 3 reach 1.3x baseline. Change the hook (not the topic) when the 3-second hold is in the bottom third. Drop a pillar after 3 posts in a row under 0.7x baseline with no keyword comments. Swap queued reels within the month, not the cap.
"""

lines = [head]
for m, xs in by_month.items():
    lines.append(f"\n## {m} ({len(xs)} reels)\n\n| # | Date | IST | Pillar | Hook | Ask |\n|---|---|---|---|---|---|")
    for x in xs:
        lines.append(f"| {x['id']} | {x['dow']} {x['date']} | {x['ist']} | {x['tag']} | {x['hook']} | {x['kw']} |")
lines.append("\n## Scripts and captions\n")
for x in s:
    lines.append(f"### {x['id']} · {x['dow']} {x['date']} {x['ist']} IST · {x['tag']}\n")
    lines.append("| Card | Voiceover |\n|---|---|")
    for c, v in x["beats"]:
        lines.append(f"| {c.replace('|', '/')} | {v.replace('|', '/')} |")
    lines.append("\n```\n" + x["caption"] + "\n```\n")
open("plan.md", "w").write("\n".join(lines))
print("plan.md", sum(1 for _ in open("plan.md")))
