import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from reels import AUTOMATED, FAM, PROD, REELS  # noqa: E402
from vo import VO  # noqa: E402
from shoot import SHOOT  # noqa: E402

CUT = "2026-12-11"
REELS = [r for r in REELS if r["day"] < CUT]
BROLL = {"lineage": "f3", "embed": "s2"}

OUT = Path(__file__).parent / "out"
SITE = OUT / "site"
if SITE.exists():
    shutil.rmtree(SITE)
(SITE / "reels").mkdir(parents=True)
(SITE / "bio").mkdir()
meta = {m["id"]: m for m in json.loads((OUT / "meta.json").read_text())}
keep = {r["id"] for r in REELS} | set(BROLL.values())
for m in meta.values():
    if m["id"] not in keep:
        continue
    shutil.copy(OUT / m["file"], SITE / "reels" / m["file"])
    shutil.copy(OUT / m["voice"], SITE / "reels" / m["voice"])
    shutil.copy(OUT / m["cover"], SITE / "reels" / m["cover"])
for f in (OUT / "bio").iterdir():
    shutil.copy(f, SITE / "bio" / f.name)

items = []
for r in REELS:
    m = meta[r["id"]]
    if r["prod"]:
        name, fam, status = PROD[r["prod"]]
    else:
        name, fam, status = "Noesis", "studio", "Studio"
    items.append({"id": r["id"], "day": r["day"], "time": r["time"], "title": r["title"], "product": name, "status": status,
                  "color": FAM[fam][0], "audio": r["audio"], "caption": r["caption"], "file": "reels/" + m["file"], "voice": "reels/" + m["voice"], "script": "\n".join(VO[r["id"]]),
                  "cover": "reels/" + m["cover"], "dur": m["dur"], "mb": round(m["bytes"] / 1e6, 1), "kind": "manual"})
PNAME = {"lineage": ("Lineage", "Live", "#6F9BFF"), "embed": ("Embed", "Live", "#6F9BFF"), "gitql": ("GitQL", "Beta", "#F0A24A"), "studio": ("Noesis", "Founders", "#8A93A6")}
for r in SHOOT:
    name, status, color = PNAME[r["prod"]]
    b = BROLL.get(r["prod"])
    items.append({"id": "c-" + r["id"], "day": r["day"], "time": r["time"], "title": r["title"], "product": name, "status": status, "color": color,
                  "kind": "shoot", "caption": r["caption"], "length": r["length"], "keyword": r["keyword"], "setup": r["setup"],
                  "hook": f'{r["hook_formula"]} · scored {r["hook_score"]:.0f}', "beats": [list(x) for x in r["beats"]],
                  "script": "\n".join(f"{x[0]}: {x[1]}" for x in r["beats"]),
                  "broll": ("reels/" + meta[b]["file"]) if b else None})
for d, t, k, title in AUTOMATED:
    items.append({"id": "auto-" + d, "day": d, "time": t, "title": title, "product": "Lineage", "status": k, "kind": "auto"})
_R8 = OUT / "auto" / "noesis-r8-2027-01-02.mp4"
(SITE / "reels" / "auto").mkdir(exist_ok=True)
shutil.copy(_R8, SITE / "reels" / "auto" / _R8.name)
import subprocess as _sp0  # noqa: E402
_sp0.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "0.2", "-i", str(_R8), "-frames:v", "1", "-vf", "scale=270:-1", "-q:v", "4", str(SITE / "reels" / "auto" / "noesis-r8-2027-01-02.jpg")], check=True)
_R8CAP = open("/tmp/claude-0/s/027621450225/scratchpad/r8cap.txt").read().strip()
for i in items:
    if i["id"] == "auto-2027-01-02":
        i.update({"title": "Your laptop, your file", "code": "R8", "keyword": "LINEAGE", "color": "#6F9BFF", "status": "Post via Muse",
                  "file": "reels/auto/" + _R8.name, "cover": "reels/auto/noesis-r8-2027-01-02.jpg", "caption": _R8CAP,
                  "script": (Path("/home/user/Noesis/marketing/instagram/media/2027-01-02-r8/script.txt")).read_text().strip()})
sys.path.insert(0, "/home/user/Noesis/marketing/instagram/plans/2027-q1")
sys.path.insert(0, "/home/user/Noesis/marketing/instagram/plans/2027-q1/viral")
from posts import schedule as q_schedule  # noqa: E402
from plan import build as v_build, LANG as V_LANG  # noqa: E402
QMEDIA = Path("/home/user/Noesis/marketing/instagram/media/2027-q1")
VMEDIA = Path("/tmp/claude-0/s/027621450225/scratchpad/v/out")
V2MEDIA = Path("/tmp/claude-0/s/027621450225/scratchpad/v2/ig")
V2COL = {"PostgreSQL": "#6F9BFF", "SQL Server": "#DE9D8B", "MySQL": "#F0C85A"}
QCOL = {"lineage": ("Lineage", "#6F9BFF"), "embed": ("Embed", "#DE9D8B"), "gitql": ("GitQL", "#7FBF9F"), "sql": ("SQL tip", "#9CB6E8")}
VCOL = {"py": "#5AA0FF", "js": "#F0DB4F", "sql": "#7FBF9F", "sys": "#DE9D8B", "db": "#9CB6E8", "org": "#C8A0E6", "git": "#F08C5A", "num": "#8CD2DC", "career": "#E9C878"}
VNAME = {"sys": "System design", "db": "Databases", "org": "How big teams work", "git": "Git & terminal", "num": "Numbers to know", "career": "Engineering craft"}
(SITE / "reels" / "q").mkdir()
(SITE / "reels" / "v").mkdir()
import subprocess as _sp  # noqa: E402
QS = {q["id"]: q for q in q_schedule()}
MISSING = []
for slot in v_build():
    src = slot.get("src")
    if src == "r8":
        continue
    if src:
        q = QS[src]
        f = QMEDIA / f"noesis-{src}-{q['date']}.mp4"
        vid = SITE / "reels" / "q" / f.name
        shutil.copy(f, vid)
        th = vid.with_suffix(".jpg")
        _sp.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "0.2", "-i", str(f), "-frames:v", "1", "-vf", "scale=270:-1", "-q:v", "4", str(th)], check=True)
        name, col = QCOL[q["tag"]]
        items.append({"id": src, "day": slot["date"], "time": slot["ist"], "title": q["hook"], "product": name, "color": col,
                      "status": slot["status"], "kind": "ready", "keyword": q["kw"], "caption": slot.get("caption") or q["caption"], "dm": slot.get("dm"),
                      "script": "\n".join(f"[{c}] {v}" for c, v in q["beats"]), "file": "reels/q/" + vid.name, "cover": "reels/q/" + th.name,
                      "code": src.upper()})
        continue
    if slot["fmt"] in ("hero", "interview", "product"):
        f = V2MEDIA / f"noesis-{slot['id']}-{slot['date']}.mp4"
        if not f.exists() or not f.with_suffix(".jpg").exists():
            MISSING.append(slot["id"])
            continue
        shutil.copy(f, SITE / "reels" / "v" / f.name)
        shutil.copy(f.with_suffix(".jpg"), SITE / "reels" / "v" / f.with_suffix(".jpg").name)
        if slot["fmt"] == "hero":
            title, prod, col, kw = slot["hook"], slot["db"] + " checklist", V2COL[slot["db"]], slot["kw"]
            script = f"[{slot['cover']}] {slot['hook']}\n\n" + "\n\n".join(f"Step {k}. {lab}\n{sql}" for k, (lab, sql) in enumerate(slot["steps"], 1)) + f"\n\nWarning: {slot['caveat']}\n\n[Save this before you need it.]"
        elif slot["fmt"] == "interview":
            title, prod, col, kw = slot["cover"].title().replace("Sql", "SQL").replace("Javascript", "JavaScript"), V_LANG[slot["lang"]][0] + " interview", VCOL[slot["lang"]], None
            script = f"[{slot['cover']}]\n{slot['code']}\n\nMost people say: {slot['wrong']}\nAnswer: {slot['answer']}\n{slot['why']}"
        else:
            name, col = QCOL[slot["tag"]]
            title, prod, kw = slot["hook"], name, slot["kw"]
            script = "\n".join(f"[{c}] {v}" for c, v in slot["beats"])
        items.append({"id": slot["id"], "day": slot["date"], "time": slot["ist"], "title": title, "product": prod, "color": col,
                      "status": slot["status"], "kind": "ready", "caption": slot["caption"], "pin": slot.get("pin"), "script": script,
                      "keyword": kw, "dm": slot.get("dm"), "file": "reels/v/" + f.name, "cover": "reels/v/" + f.with_suffix(".jpg").name,
                      "code": slot["id"].upper(), "role": slot["fmt"]})
        continue
    f = VMEDIA / f"noesis-{slot['id']}-{slot['date']}.mp4"
    if not f.exists() or not f.with_suffix(".jpg").exists():
        MISSING.append(slot["id"])
        continue
    shutil.copy(f, SITE / "reels" / "v" / f.name)
    shutil.copy(f.with_suffix(".jpg"), SITE / "reels" / "v" / f.with_suffix(".jpg").name)
    if slot["fmt"] == "quiz":
        title, prod, col = "What does this " + ("return?" if slot["lang"] == "sql" else "print?"), V_LANG[slot["lang"]][0] + " quiz", VCOL[slot["lang"]]
        script = slot["code"] + "\n\nAnswer: " + slot["answer"] + "\n" + slot["why"]
    else:
        title, prod, col = slot["hook"], VNAME[slot["tag"]], VCOL[slot["tag"]]
        script = "\n".join(f"[{c}] {v}" for c, v in slot["beats"])
    items.append({"id": slot["id"], "day": slot["date"], "time": slot["ist"], "title": title, "product": prod, "color": col,
                  "status": "Post by hand", "kind": "ready", "caption": slot["caption"], "pin": slot.get("pin"), "script": script,
                  "file": "reels/v/" + f.name, "cover": "reels/v/" + f.with_suffix(".jpg").name, "code": slot["id"].upper()})
from stories import stories as v_stories  # noqa: E402
COVER = {i["code"].lower(): i["cover"] for i in items if i.get("code")}
VFILE = {i["code"].lower(): i["file"] for i in items if i.get("code")}
_SLOT = {(i["day"], i["time"]): i for i in items if i.get("code")}
_ROLE = {"interview": ("Interview question. Guess before you watch.", "Poll", "Did you get it? · First try / Had to watch twice"),
         "hero": ("Save this before you need it.", "Poll", "Has this happened to you in prod? · Yes / Not yet"),
         "product": ("New from Noesis. Tap to watch.", "Poll", "Would you use this? · Yes / Maybe later")}
_BACK = {"10:00": "09:30", "14:00": "13:30", "20:00": "19:30"}
for k, s in enumerate(v_stories()):
    if s["share"] and s["day"] >= "2027-01-03":
        new = _SLOT.get((s["day"], _BACK.get(s["time"], "")))
        if new:
            was_q = s["share"].split(" · ")[0].lower().startswith("q")
            s = dict(s, share=f"{new['code']} · {new['title']}")
            role = new.get("role") or "product"
            if not (role == "product" and was_q):
                s["text"], s["sticker"], s["sticker_text"] = _ROLE[role]
    rid = (s["share"] or "").split(" · ")[0].lower()
    if rid.startswith("v") and rid in MISSING:
        continue
    items.append({"id": f"vs-{s['day']}-{k}", "day": s["day"], "time": s["time"], "after": False, "kind": "story", "file": VFILE.get(rid),
                  "thumb": COVER.get(rid), "sticker": s["sticker"], "text": s["sticker_text"], "highlight": s["highlight"],
                  "share": s["share"], "note": (f"Type on the story: “{s['text']}”" if s["text"] else "Plain frame: text on a photo or a selfie, then add the sticker.")})
import re  # noqa: E402
import subprocess  # noqa: E402

STORIES = Path("/home/user/Noesis/marketing/instagram/manual-stories")
HL = {"Demo": "Lineage", "Permissions": "Lineage", "Limits": "Lineage", "Install": "Lineage"}
(SITE / "stories").mkdir()
day = None
for line in (STORIES / "POSTING.md").read_text().splitlines():
    m = re.match(r"## \w+ (\d{4}-\d{2}-\d{2})", line)
    if m:
        day = m.group(1)
        continue
    if not day or day < "2026-12-08":
        continue
    if line.startswith("   - ") and items and items[-1]["kind"] == "story":
        items[-1]["note"] = line[5:]
        continue
    m = re.match(r"(\d+)\. (after )?(\d\d:\d\d) · (.*)$", line)
    if not m:
        continue
    n, after, t, rest = m.groups()
    it = {"id": f"s-{day}-{n}", "day": day, "time": t, "after": bool(after), "kind": "story", "file": None, "thumb": None,
          "sticker": None, "text": None, "highlight": None, "note": None}
    fm = re.match(r"`([^`]+)`(.*)$", rest)
    if fm:
        src = STORIES / fm.group(1)
        dst = SITE / "stories" / f"{day}-{src.name}"
        shutil.copy(src, dst)
        it["file"] = "stories/" + dst.name
        if src.suffix == ".mp4":
            th = dst.with_suffix(".jpg")
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "1", "-i", str(src), "-frames:v", "1", "-vf", "scale=360:-1", str(th)], check=True)
            it["thumb"] = "stories/" + th.name
        else:
            it["thumb"] = it["file"]
        tail = fm.group(2).strip()
        hm = re.search(r"Highlight: (\w[\w ]*)", tail)
        if hm:
            it["highlight"] = HL.get(hm.group(1), hm.group(1))
        sm = re.match(r"\+ ([\w ]+): (.*)$", tail)
        if sm:
            it["sticker"], it["text"] = sm.group(1), sm.group(2).strip().strip('"')
            if it["sticker"] == "Countdown":
                continue
        if "reminder" in tail:
            it["note"] = tail.strip("() ")
    else:
        sm = re.match(r"share (\w+) to story, type: \"(.*)\"$", rest)
        code = sm.group(1) if sm else None
        it["share"] = next((f"{code} · {title}" for d_, t_, k_, title in AUTOMATED if k_.split()[0] == code), code)
        it["text"] = sm.group(2) if sm else rest
    items.append(it)

for r in REELS:
    if r["time"] == "09:30":
        items.append({"id": f"s-{r['day']}-reel", "day": r["day"], "time": "10:00", "after": False, "kind": "story", "file": None,
                      "thumb": "reels/" + meta[r["id"]]["cover"], "sticker": None, "highlight": None, "note": None,
                      "share": r["title"], "text": "New reel. Tap to watch."})
for r in SHOOT:
    if r["time"] == "09:30":
        items.append({"id": f"s-{r['day']}-reel", "day": r["day"], "time": "10:00", "after": False, "kind": "story", "file": None,
                      "thumb": None, "sticker": None, "highlight": "Founders" if r["prod"] == "studio" else PNAME[r["prod"]][0], "note": None,
                      "share": r["title"], "text": "New reel. Tap to watch."})
for it in items:
    if it["kind"] == "story" and it["day"] == "2026-12-10" and (it.get("share") or "").startswith("C1"):
        it.update(day="2026-12-11", time="18:30", id="s-2026-12-11-c1", note="Moved: C1 now goes live Fri 11 Dec 18:30.")
for it in items:
    if it["kind"] == "auto" and it.get("file"):
        it["kind"] = "ready"
        it["dm"] = f"Thanks for commenting! Here's the link: https://www.usenoesis.dev/products/lineage"
items = [it for it in items if not (it["kind"] == "story" and str(it.get("share") or "").startswith("C7"))]
items.sort(key=lambda x: (x["day"], x["time"] + ("1" if x.get("after") else "0")))

BIO = {
    "name": "Noesis | Database tools",
    "category": "Software company",
    "bio": "Tools for the databases you already run.\nLineage: map SQL Server & Postgres\nEmbed: dashboards in your SaaS\nGitQL: Git for schemas (beta) ↓",
    "links": [["Website", "https://www.usenoesis.dev"], ["GitQL beta", "https://www.usenoesis.dev/products/gitql"],
              ["Lineage on GitHub", "https://github.com/usenoesis/Noesis"]],
}

from PIL import Image as _Im  # noqa: E402
_SPR, _COLS, _ROWS, _W, _H = {}, 10, 6, 270, 480
for grp in ("q", "v"):
    covs = sorted({i["cover"] for i in items if str(i.get("cover", "")).startswith(f"reels/{grp}/")})
    for s in range(0, len(covs), _COLS * _ROWS):
        chunk, name = covs[s:s + _COLS * _ROWS], f"reels/sprites/{grp}{s // (_COLS * _ROWS)}.jpg"
        sheet = _Im.new("RGB", (_COLS * _W, _ROWS * _H), (10, 13, 18))
        for k, c in enumerate(chunk):
            im = _Im.open(SITE / c).convert("RGB").resize((_W, _H))
            sheet.paste(im, ((k % _COLS) * _W, (k // _COLS) * _H))
            _SPR[c] = f"spr:{name}:{_COLS}:{_ROWS}:{k % _COLS}:{k // _COLS}"
            (SITE / c).unlink()
        (SITE / "reels" / "sprites").mkdir(exist_ok=True)
        sheet.save(SITE / name, quality=80, optimize=True)
for i in items:
    for k in ("cover", "thumb"):
        if i.get(k) in _SPR:
            i[k] = _SPR[i[k]]

import subprocess as _sp  # noqa: E402
from collections import defaultdict as _dd  # noqa: E402
_LINK = {"LINEAGE": "https://www.usenoesis.dev/products/lineage", "EMBED": "https://www.usenoesis.dev/products/embed", "GITQL": "https://www.usenoesis.dev/products/gitql"}
_FC = Path("/tmp/claude-0/s/027621450225/scratchpad/fullcov")
_FC.mkdir(exist_ok=True)
_byday = _dd(list)
for i in items:
    if i["kind"] in ("ready", "auto") and str(i.get("file", "")).startswith(("reels/q/", "reels/v/", "reels/auto/")):
        _byday[i["day"]].append(i)
    if i["kind"] == "ready" and not i.get("dm") and i.get("keyword") in _LINK and "Comment " + i["keyword"] in i["caption"]:
        i["dm"] = f"Thanks for commenting! Here's the link: {_LINK[i['keyword']]}"
(SITE / "reels" / "covers").mkdir(exist_ok=True)
for d, its in sorted(_byday.items()):
    its.sort(key=lambda x: x["time"])
    sheet = _Im.new("RGB", (1080 * len(its), 1920))
    for k, i in enumerate(its):
        src = SITE / i["file"]
        fc = _FC / (src.stem + ".jpg")
        if not fc.exists() or fc.stat().st_mtime < src.stat().st_mtime:
            _sp.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "0.1", "-i", str(src), "-frames:v", "1", "-vf", "scale=1080:1920", "-q:v", "3", str(fc)], check=True)
        sheet.paste(_Im.open(fc).convert("RGB"), (k * 1080, 0))
        i["full"] = [f"reels/covers/day-{d}.jpg", k, len(its)]
    sheet.save(SITE / "reels" / "covers" / f"day-{d}.jpg", quality=84, optimize=True)
data = json.dumps({"items": items, "bio": BIO}).replace("<", "\\u003c")
tpl = (Path(__file__).parent / "page.html").read_text()
(SITE / "index.html").write_text(tpl.replace("/*DATA*/null", data))
print(len(items), len(BIO["bio"]), {k: sum(1 for i in items if i["kind"] == k) for k in ("manual", "shoot", "story", "auto", "ready")})
print("missing v-reels:", len(MISSING), MISSING[:3])
