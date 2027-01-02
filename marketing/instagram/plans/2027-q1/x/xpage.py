"""Build the X rundown site: xpage.py -> $SCR/x/site (index.html, posts.csv, v/*.mp4, thumbs/day-*.jpg)."""
import json
import re
import shutil
from pathlib import Path

from PIL import Image

SCR = Path("/tmp/claude-0/s/027621450225/scratchpad")
HERE = Path(__file__).parent
SITE = SCR / "x/site"
SRC = {"v2": SCR / "v2/x", "q": SCR / "x/q", "v": SCR / "x/v"}
COL = {"iv": "#5AA0FF", "hero": "#6F9BFF", "product": "#7FBF9F", "quiz": "#F0DB4F"}
NAME = {"iv": "Interview question", "hero": "Database checklist", "product": "Product proof", "quiz": "Quiz"}
PCOL = {"#SQLServer": "#DE9D8B", "#MySQL": "#F0C85A"}

if SITE.exists():
    shutil.rmtree(SITE)
(SITE / "v").mkdir(parents=True)
(SITE / "thumbs").mkdir()
P = json.loads((HERE / "posts.json").read_text())
items, missing, byday = [], [], {}
for p in P:
    name = Path(p["file"]).name
    src = next((d / name for d in ([SRC["q"]] if p["id"].startswith("q") else [SRC["v"]] if p["id"].startswith("v") else [SRC["v2"]])
                if (d / name).exists()), None)
    if src is None:
        missing.append(p["id"])
        continue
    shutil.copyfile(src, SITE / "v" / name)
    th = src.with_suffix(".jpg")
    byday.setdefault(p["day"], []).append((p, th))
for day, lst in byday.items():
    n = len(lst)
    sheet = Image.new("RGB", (270 * n, 480), (10, 13, 18))
    for k, (p, th) in enumerate(lst):
        if th.exists():
            sheet.paste(Image.open(th).convert("RGB").resize((270, 480)), (270 * k, 0))
        col = COL[p["kind"]]
        if p["kind"] == "hero":
            col = next((v for t, v in PCOL.items() if t in p["post"]), col)
        items.append(dict(p, thumb=[f"thumbs/day-{day}.jpg", k, n], color=col, product=NAME[p["kind"]]))
    sheet.save(SITE / "thumbs" / f"day-{day}.jpg", quality=82, optimize=True)
shutil.copyfile(HERE / "posts.csv", SITE / "posts.csv")
tpl = (SCR / "studio/page.html").read_text()
head = tpl[: tpl.index("</style>")].replace("<title>Noesis Reel Rundown</title>", "<title>Noesis X Rundown</title>")
head = re.sub(r'<meta name="claude:search" content="[^"]*">',
              '<meta name="claude:search" content="A posting rundown for the Noesis X account: each day\'s three posts with their time, a video preview, '
              'the post text and thread replies to copy, and buttons to download the videos. Team members mark posts as posted so nobody posts twice.">', head)
data = json.dumps({"items": items}, ensure_ascii=False).replace("<", "\\u003c")
body = (HERE / "body.html").read_text().replace("/*DATA*/null", data)
(SITE / "index.html").write_text(head + "</style>\n</head>\n" + body)
files = [f for f in SITE.rglob("*") if f.is_file()]
print(len(items), "missing", len(missing), missing[:5], "files", len(files), "MB", round(sum(f.stat().st_size for f in files) / 1e6, 1))
