"""Shorts thumbnails, 1080x1920: one sheet per day (3240x1920, Shorts in time order) -> $TOUT/day-<date>.jpg."""
import json
import os
import sys
from collections import defaultdict
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE.parent), str(HERE.parent / "viral")]
from plan import build  # noqa: E402
from posts import schedule  # noqa: E402

OUT = Path(os.environ.get("TOUT", "/tmp/claude-0/s/027621450225/scratchpad/yt/thumbs"))
OUT.mkdir(parents=True, exist_ok=True)
W, H = 1080, 1920
BG, FG, MUT, PANEL = (8, 9, 12), (240, 243, 244), (150, 158, 166), (20, 22, 28)
DISP = "/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf"
SEMI = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
ACC = {"py": (90, 160, 255), "js": (240, 219, 79), "sql": (127, 191, 159), "sys": (222, 157, 139), "db": (156, 182, 232),
       "org": (200, 160, 230), "git": (240, 140, 90), "num": (140, 210, 220), "career": (233, 200, 120),
       "sql_q": (111, 155, 255), "lineage": (156, 182, 232), "embed": (222, 157, 139), "gitql": (127, 191, 159),
       "iv_py": (90, 160, 255), "iv_js": (240, 219, 79), "iv_sql": (127, 191, 159), "chk_pg": (111, 155, 255), "chk_ms": (222, 157, 139), "chk_my": (240, 200, 90)}
LABEL = {"py": "PYTHON QUIZ", "js": "JAVASCRIPT QUIZ", "sql": "SQL QUIZ", "sys": "SYSTEM DESIGN", "db": "DATABASES",
         "org": "HOW BIG TEAMS WORK", "git": "GIT & TERMINAL", "num": "NUMBERS TO KNOW", "career": "ENGINEERING CRAFT",
         "sql_q": "SQL TIP", "lineage": "LINEAGE BY NOESIS", "embed": "EMBED BY NOESIS", "gitql": "GITQL BY NOESIS",
         "iv_py": "PYTHON INTERVIEW", "iv_js": "JAVASCRIPT INTERVIEW", "iv_sql": "SQL INTERVIEW", "chk_pg": "POSTGRESQL CHECKLIST",
         "chk_ms": "SQL SERVER CHECKLIST", "chk_my": "MYSQL CHECKLIST"}
_F = {}


def font(p, s):
    return _F.setdefault((p, s), ImageFont.truetype(p, s))


def wrap(d, text, f, maxw):
    out = []
    for para in text.split("\n"):
        line = ""
        for w in para.split(" "):
            t = (line + " " + w).strip()
            if d.textlength(t, font=f) <= maxw or not line:
                line = t
            else:
                out.append(line)
                line = w
        out.append(line)
    return out


def fit(d, text, path, maxw, maxh, hi, lo, lead=1.12, nowrap=False):
    for s in range(hi, lo - 1, -4):
        f = font(path, s)
        lines = text.split("\n") if nowrap else wrap(d, text, f, maxw)
        if all(d.textlength(x, font=f) <= maxw for x in lines) and len(lines) * s * lead <= maxh:
            return f, lines, s
    f = font(path, lo)
    return f, (text.split("\n") if nowrap else wrap(d, text, f, maxw)), lo


def base(topic):
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    a = ACC[topic]
    for y in range(0, H, 96):
        d.line([(0, y), (W, y)], fill=(14, 16, 21))
    for x in range(0, W, 96):
        d.line([(x, 0), (x, H)], fill=(14, 16, 21))
    f = font(MONO, 44)
    lab = LABEL[topic]
    tw = d.textlength(lab, font=f)
    d.rounded_rectangle([90, 300, 90 + tw + 56, 380], 18, fill=a)
    d.text((118, 314), lab, font=f, fill=BG)
    d.text((90, 1560), "usenoesis.dev", font=font(MONO, 40), fill=MUT)
    return im, d, a


def thumb(s):
    im, d, a = base(s["topic"])
    if s["kind"] == "quiz":
        f, lines, sz = fit(d, s["code"], MONO, W - 260, 760, 96, 30, 1.25, nowrap=True)
        h = int(len(lines) * sz * 1.25)
        q = s.get("q") or "What does it " + ("return?" if s["topic"] == "sql" else "print?")
        fq, ql, qs = fit(d, q, DISP, W - 180, 260, 120, 60)
        qh = len(ql) * qs * 1.08
        block = h + 80 + 110 + qh
        y0 = int(470 + max(0, (1500 - 470 - block) / 2)) + 40
        d.rounded_rectangle([70, y0 - 40, W - 70, y0 + h + 40], 28, fill=PANEL, outline=a, width=4)
        for i, ln in enumerate(lines):
            d.text((110, y0 + i * sz * 1.25), ln, font=f, fill=FG)
        y = y0 + h + 150
        for i, ln in enumerate(ql):
            d.text((90, y + i * qs * 1.08), ln, font=fq, fill=FG)
        d.rectangle([90, y + len(ql) * qs * 1.08 + 24, 330, y + len(ql) * qs * 1.08 + 38], fill=a)
    else:
        f, lines, sz = fit(d, s["head"], DISP, W - 180, 900, 170, 70, 1.06)
        h = len(lines) * sz * 1.06
        y0 = 480 + max(0, (900 - h) / 2)
        for i, ln in enumerate(lines):
            d.text((90, y0 + i * sz * 1.06), ln, font=f, fill=FG)
        d.rectangle([90, y0 + h + 36, 330, y0 + h + 52], fill=a)
    return im


def heads():
    q = {p["id"]: p for p in schedule()}
    v = {p["id"]: p for p in build() if str(p.get("id", "")).startswith("v")}
    out = {}
    for sid, p in q.items():
        out[sid] = {"kind": "text", "head": p["beats"][0][0]}
    for p in build():
        if p.get("fmt") == "hero":
            out[p["id"]] = {"kind": "text", "head": p["cover"]}
        elif p.get("fmt") == "interview":
            out[p["id"]] = {"kind": "quiz", "code": p["code"], "q": "Most people get this wrong."}
        elif p.get("fmt") == "product":
            out[p["id"]] = {"kind": "text", "head": p["beats"][0][0]}
    for sid, p in v.items():
        out[sid] = {"kind": "quiz", "code": p["code"]} if p["fmt"] == "quiz" else {"kind": "text", "head": p["beats"][0][0]}
    return out


if __name__ == "__main__":
    S = json.loads((HERE / "shorts.json").read_text())
    hd = heads()
    by = defaultdict(list)
    for s in S:
        by[s["day"]].append(s)
    idx = {}
    for day, ss in sorted(by.items()):
        ss.sort(key=lambda s: s["time"])
        sheet = Image.new("RGB", (W * len(ss), H), BG)
        for k, s in enumerate(ss):
            sheet.paste(thumb(dict(s, **hd[s["id"]])), (k * W, 0))
            idx[s["id"]] = [f"thumbs/day-{day}.jpg", k, len(ss)]
        sheet.save(OUT / f"day-{day}.jpg", quality=86, optimize=True)
    (HERE / "thumbs.json").write_text(json.dumps(idx))
    print(len(by), len(idx))
