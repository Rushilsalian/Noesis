"""Write daily.md from plan.build()."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
sys.path.insert(0, str(Path(__file__).parent.parent))
from plan import build  # noqa: E402
from posts import schedule  # noqa: E402

Q = {q["id"]: q for q in schedule()}
rows = ["# Daily plan: 3 reels/day, 2027-01-02 to 2027-04-30", "",
        "PostZen Free posts 10/month (auto). Everything else is posted by hand from the Reel Rundown artifact.",
        "Quiz answers come from verify.py (executed), never typed by hand. Sources: quizzes.py, explainers.py, plan.py, vrender.py.", "",
        "| Date | IST | ID | Mode | Format | Title |", "|---|---|---|---|---|---|"]
for p in build():
    if p.get("src"):
        t = "R8 · Your laptop, your file" if p["src"] == "r8" else Q[p["src"]]["hook"]
        rows.append(f"| {p['date']} | {p['ist']} | {p['src']} | {p['kind']} | product/SQL | {t} |")
    else:
        t = f"{p['lang']}: " + p["code"].replace("\n", " ⏎ ").replace("|", "\\|") if p["fmt"] == "quiz" else p["hook"]
        rows.append(f"| {p['date']} | {p['ist']} | {p['id']} | manual | {p['fmt']} | {t} |")
(Path(__file__).parent / "daily.md").write_text("\n".join(rows) + "\n")
print(len(rows) - 7)
