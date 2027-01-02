import json, re, shutil, subprocess, sys
from pathlib import Path
from PIL import Image
SCR = Path("/tmp/claude-0/s/027621450225/scratchpad")
REPO = Path("/home/user/Noesis/marketing/instagram/plans/2027-q1/youtube")
SITE = SCR / "yt/site"
if SITE.exists():
    shutil.rmtree(SITE)
(SITE / "v").mkdir(parents=True)
S = json.load(open(REPO / "shorts.json"))
COL = {"py": "#5AA0FF", "js": "#F0DB4F", "sql": "#7FBF9F", "sys": "#DE9D8B", "db": "#9CB6E8", "org": "#C8A0E6", "git": "#F08C5A",
       "num": "#8CD2DC", "career": "#E9C878", "sql_q": "#6F9BFF", "lineage": "#9CB6E8", "embed": "#DE9D8B", "gitql": "#7FBF9F",
       "iv_py": "#5AA0FF", "iv_js": "#F0DB4F", "iv_sql": "#7FBF9F", "chk_pg": "#6F9BFF", "chk_ms": "#DE9D8B", "chk_my": "#F0C85A"}
NAME = {"py": "Python quiz", "js": "JavaScript quiz", "sql": "SQL quiz", "sys": "System design", "db": "Databases", "org": "How big teams work",
        "git": "Git & terminal", "num": "Numbers to know", "career": "Engineering craft", "sql_q": "SQL tip", "lineage": "Lineage by Noesis",
        "embed": "Embed by Noesis", "gitql": "GitQL by Noesis",
        "iv_py": "Python interview", "iv_js": "JavaScript interview", "iv_sql": "SQL interview", "chk_pg": "PostgreSQL checklist",
        "chk_ms": "SQL Server checklist", "chk_my": "MySQL checklist"}
items, missing, thumbs = [], [], []
for s in S:
    src = SCR / s["file"]
    if not src.exists() or (s["file"].startswith("yt/v/") and not src.with_suffix(".jpg").exists()):
        missing.append(s["id"]); continue
    dst = SITE / "v" / src.name
    shutil.copy(src, dst)
    th = src.with_suffix(".jpg")
    if not th.exists():
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "0.2", "-i", str(src), "-frames:v", "1", "-vf", "scale=270:-1", "-q:v", "4", str(th)], check=True)
    thumbs.append(th)
    items.append(dict(s, file="v/" + src.name, product=NAME[s["topic"]], color=COL[s["topic"]], n=len(thumbs) - 1))
TH = json.load(open(REPO / "thumbs.json"))
shutil.copytree(SCR / "yt/thumbs", SITE / "thumbs")
for i in items:
    i["thumb"] = TH[i["id"]]
C, R, Wt, Ht = 10, 6, 270, 480
for k in range(0, 0):
    sheet = Image.new("RGB", (C * Wt, R * Ht), (10, 13, 18))
    for j, th in enumerate(thumbs[k:k + C * R]):
        sheet.paste(Image.open(th).convert("RGB").resize((Wt, Ht)), ((j % C) * Wt, (j // C) * Ht))
    sheet.save(SITE / f"sprite{k // (C * R)}.jpg", quality=80, optimize=True)
for i in items:
    i.pop("n")
shutil.copy(REPO / "shorts.csv", SITE / "shorts.csv")
shutil.copy(REPO / "community.md", SITE / "community.md")
shutil.copytree(SCR / "yt/kit", SITE / "kit")
KIT = json.load(open(REPO / "kit.json"))
tpl = (SCR / "studio/page.html").read_text()
head = tpl[:tpl.index("</style>")]
head = head.replace("<title>Noesis Reel Rundown</title>", "<title>Noesis Shorts Rundown</title>")
head = re.sub(r'<meta name="claude:search" content="[^"]*">', '<meta name="claude:search" content="A scheduling rundown for the Noesis YouTube Shorts channel: each day\'s Shorts with their time, a preview, the title, description, tags and pinned comment to copy, and a button to download the video. Team members mark Shorts as scheduled so nobody uploads twice.">', head)
body = (SCR / "yt/body.html").read_text()
C_ = json.load(open(REPO / "community.json"))
for c in C_:
    c["id"] = "c-" + c["day"]
data = json.dumps({"items": items, "community": C_, "kit": KIT}).replace("<", "\\u003c")
(SITE / "index.html").write_text(head + ".meta{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:14px;color:var(--mut);margin:6px 0}\n</style>\n</head>\n" + body.replace("/*DATA*/null", data))
print(len(items), "missing", len(missing), missing[:5], sum(1 for _ in SITE.rglob("*") if _.is_file()))
