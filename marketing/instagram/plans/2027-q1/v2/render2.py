"""Render v2 reels: render2.py [ids...|all] -> $VOUT/noesis-<id>-<date>.mp4. PLATFORM=yt for the YouTube cut, PLATFORM=x for the X cut."""
import json
import os
import re
import subprocess
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE), str(HERE.parent / "viral"), str(HERE.parent / "youtube")]
os.environ.setdefault("VOUT", "/tmp/claude-0/s/027621450225/scratchpad/v2/" + {"yt": "yt", "x": "x"}.get(os.environ.get("PLATFORM", ""), "ig"))
import vrender as V  # noqa: E402
from plan2 import build2  # noqa: E402
from ytcopy import HANDLE, X, YT, say  # noqa: E402

W, H, FPS, SR = V.W, V.H, V.FPS, V.SR
X0, X1 = V.X0, V.X1
BG, FG, MUT, PANEL = V.BG, V.FG, V.MUT, V.PANEL
WARN = (240, 140, 90)
DBACC = {"PostgreSQL": (111, 155, 255), "SQL Server": (222, 157, 139), "MySQL": (240, 200, 90)}
V.ACC.update({"lineage": (111, 155, 255), "embed": (222, 157, 139), "gitql": (127, 191, 159)})
V.LABEL.update({"lineage": "LINEAGE BY NOESIS", "embed": "EMBED BY NOESIS", "gitql": "GITQL BY NOESIS · BETA"})
V.BED.update({"lineage": "chill", "embed": "chill", "gitql": "drive"})
QNAME = {"sql": "SQL", "py": "PYTHON", "js": "JAVASCRIPT"}
OUT = V.OUT
FOLLOW = ("Subscribe for more database, explained simply." if YT else "Follow for more database, explained simply." if X
          else f"Follow {HANDLE} for more database, explained simply.")
PRODSHORT = {"lineage": "We build Lineage by Noesis: this, as a map.", "gitql": "We're building GitQL by Noesis: schema changes in Git.",
             "embed": "We build Embed by Noesis: tenant filters enforced server-side."}


def base2(label, acc):
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    for x in range(0, W, 72):
        d.line([(x, 0), (x, H)], fill=(14, 16, 21))
    for y in range(0, H, 72):
        d.line([(0, y), (W, y)], fill=(14, 16, 21))
    d.rectangle([X0, 262, X0 + 18, 280], fill=acc)
    d.text((X0 + 34, 254), label, font=V.font(V.MONO, 30), fill=acc)
    d.text((X0, 1470), HANDLE, font=V.font(V.MONO, 30), fill=MUT)
    return im


def wrap_code(code, maxc, forced=None):
    out = []
    for ln in code.split("\n"):
        ind = len(ln) - len(ln.lstrip())
        while len(ln) > maxc:
            cut = max(ln.rfind(" ", 0, maxc), ln.rfind(",", 0, maxc) + 1)
            if cut <= ind + 4:
                cut = maxc
                if forced is not None:
                    forced.append(1)
            out.append(ln[:cut].rstrip())
            ln = " " * (ind + 2) + ln[cut:].lstrip()
        out.append(ln)
    return out


def code_box(im, code, y0, ymax, acc, hi=44, lo=24):
    d = ImageDraw.Draw(im)
    inner = X1 - X0 - 20
    pick = None
    for s in range(hi, lo - 1, -2):
        f = V.font(V.MONO, s)
        cw = d.textlength("M", font=f)
        forced = []
        lines = wrap_code(code, int(inner // cw), forced)
        lh = int(s * 1.32)
        if len(lines) * lh + 56 <= ymax - y0:
            if not forced:
                pick = (s, f, lines, lh)
                break
            pick = pick or (s, f, lines, lh)
    if pick:
        s, f, lines, lh = pick
    h = len(lines) * lh + 56
    d.rounded_rectangle([X0 - 10, y0, X1 + 10, y0 + h], radius=22, fill=PANEL, outline=(34, 38, 46), width=2)
    d.rectangle([X0 - 10, y0 + 22, X0 - 4, y0 + h - 22], fill=acc)
    for i, ln in enumerate(lines):
        col = MUT if ln.lstrip().startswith(("--", "#")) else FG
        d.text((X0 + 14, y0 + 28 + i * lh), ln, font=f, fill=col)
    return y0 + h


def text_block(d, text, path, hi, lo, y, col, maxlines, width=None, lh=1.12):
    f, ls, s = V.fit(d, text, path, hi, lo, width or (X1 - X0), maxlines)
    for ln in ls:
        d.text((X0, y), ln, font=f, fill=col)
        y += int(s * lh)
    return y


def sil(sec):
    return np.zeros(int(sec * SR), np.float32)


def encode(scenes, total, acc, dst, bed):
    """scenes: list of (t0, t1, frame_fn(local_t) -> (key, image))."""
    silent = OUT / f"{dst.stem}.v.mp4"
    enc = V.encoder(silent)
    last_key, last_bytes = None, None
    cache = {}
    for fi in range(int(total * FPS)):
        t = fi / FPS
        sc = next((s for s in scenes if s[0] <= t < s[1]), scenes[-1])
        k, mk = sc[2](t - sc[0])
        bar = int(W * t / total) // 8
        key = (k, bar)
        if key != last_key:
            if k not in cache:
                cache = {k: mk()} if len(cache) > 30 else {**cache, k: mk()}
            im = cache[k].copy()
            ImageDraw.Draw(im).rectangle([0, 1428, bar * 8, 1434], fill=acc)
            last_key, last_bytes = key, im.tobytes()
        enc.stdin.write(last_bytes)
    enc.stdin.close()
    enc.wait()
    return silent


def render_hero(it):
    acc = DBACC[it["db"]]
    label = f"{it['db'].upper()} · CHECKLIST"
    n = len(it["steps"])
    vo_hook = V.tts(it["hook"], 1.12)
    vo_steps = [V.tts(f"Step {k}. {lab}.", 1.15) for k, (lab, _) in enumerate(it["steps"], 1)]
    vo_cav = V.tts("One warning. " + it["caveat"], 1.12)
    vo_end = V.tts(say("Save this before you need it. And follow for more database, explained simply."), 1.12)
    d_hook = max(3.0, 0.2 + len(vo_hook) / SR + 0.5)
    d_cav = len(vo_cav) / SR + 1.0
    d_end = len(vo_end) / SR + 1.2
    hold = 7.5
    for _ in range(20):
        d_steps = [max(len(v) / SR + 2.0, hold) for v in vo_steps]
        total = d_hook + sum(d_steps) + d_cav + d_end
        if total < 46:
            hold += 0.5
        elif total > 69 and hold > 5.0:
            hold -= 0.5
        else:
            break
    b = base2(label, acc)
    scenes, parts, t = [], [], 0.0

    def hook_frame(lt):
        def mk():
            im = b.copy()
            d = ImageDraw.Draw(im)
            y = text_block(d, it["cover"], V.DISP, 150, 84, 360, acc, 3, lh=1.08)
            text_block(d, it["hook"], V.SEMI, 56, 40, y + 50, FG, 4, lh=1.25)
            return im
        return ("hook",), mk
    scenes.append((t, t + d_hook, hook_frame))
    parts.append((t + 0.2, vo_hook))
    t += d_hook
    for k, ((lab, code), dur, vo) in enumerate(zip(it["steps"], d_steps, vo_steps), 1):
        def step_frame(lt, k=k, lab=lab, code=code):
            e = min(1.0, lt / 0.25)
            e = round(1 - (1 - e) ** 3, 1)

            def mk():
                im = b.copy()
                d = ImageDraw.Draw(im)
                d.text((X0, 330), f"STEP {k}/{n}", font=V.font(V.MONO, 36), fill=acc)
                for j in range(n):
                    x = X1 - (n - j) * 34
                    d.ellipse([x, 338, x + 18, 356], fill=acc if j < k else (40, 44, 52))
                y = text_block(d, lab, V.DISP, 66, 44, 392, FG, 2, lh=1.1)
                top = y + 34 + int((1 - e) * 60)
                code_box(im, code, top, 1400, acc)
                return im
            return ("step", k, e), mk
        scenes.append((t, t + dur, step_frame))
        parts.append((t + 0.15, vo))
        t += dur

    def cav_frame(lt):
        def mk():
            im = b.copy()
            d = ImageDraw.Draw(im)
            d.rounded_rectangle([X0, 380, X0 + 330, 456], radius=16, fill=WARN)
            d.text((X0 + 24, 392), "WARNING", font=V.font(V.MONO, 46), fill=BG)
            text_block(d, it["caveat"], V.DISP, 76, 46, 520, FG, 9, lh=1.18)
            return im
        return ("cav",), mk
    scenes.append((t, t + d_cav, cav_frame))
    parts.append((t + 0.15, vo_cav))
    t += d_cav

    def end_frame(lt):
        def mk():
            im = b.copy()
            d = ImageDraw.Draw(im)
            y = text_block(d, "Save this before you need it.", V.DISP, 118, 80, 420, acc, 3, lh=1.06)
            y = text_block(d, FOLLOW, V.SEMI, 54, 40, y + 60, FG, 3, lh=1.25)
            if it.get("prod"):
                text_block(d, PRODSHORT[it["prod"]], V.SEMI, 40, 32, y + 70, MUT, 2, lh=1.25)
            return im
        return ("end",), mk
    scenes.append((t, t + d_end, end_frame))
    parts.append((t + 0.15, vo_end))
    t += d_end
    total = t
    vo = np.zeros(int(total * SR) + SR, np.float32)
    for st, a in parts:
        i0 = int(st * SR)
        vo[i0:i0 + len(a)] += a[: len(vo) - i0]
    dst = OUT / f"noesis-{it['id']}-{it['date']}.mp4"
    silent = encode(scenes, total, acc, dst, "tense")
    V.mux(silent, vo, "tense", total, dst)
    return dst, total


def speakable(s):
    return bool(re.fullmatch(r"[A-Za-z0-9 .'\-]+", s)) and len(s) <= 24


def render_interview(it):
    lang = it["lang"]
    acc = V.ACC[lang]
    verb = it["cover"]
    q = "what does this return" if lang == "sql" else "what does this print"
    wrong = it["wrong"]
    vo1 = V.tts(f"Interview question: {q}? " + (f"Most people say {wrong}." if speakable(wrong) else "Most people say the obvious answer.")
                + " Say this instead.", 1.15)
    vo2 = V.tts("Here's why. " + it["why"], 1.15)
    vo3 = V.tts(say("Save this for your next interview. Follow for one every morning."), 1.15)
    t1 = 0.15 + len(vo1) / SR + 0.3
    cd0, cd1 = t1, t1 + 2.4
    t2 = cd1 + 0.6
    t3 = t2 + len(vo2) / SR + 0.5
    total = max(t3 + len(vo3) / SR + 0.8, 14.0)
    vo = np.zeros(int(total * SR) + SR, np.float32)
    for st, a in ((0.15, vo1), (t2, vo2), (t3, vo3)):
        i0 = int(st * SR)
        vo[i0:i0 + len(a)] += a[: len(vo) - i0]
    b = base2(f"{QNAME[lang]} · INTERVIEW QUESTION", acc)
    d = ImageDraw.Draw(b)
    y = text_block(d, verb, V.DISP, 104, 68, 330, acc, 3, lh=1.06)
    yend = code_box(b, it["code"], y + 40, 980, acc, hi=62, lo=30)
    wy = yend + 36
    wim = b.copy()
    dw = ImageDraw.Draw(wim)
    dw.text((X0, wy), "MOST PEOPLE SAY", font=V.font(V.MONO, 30), fill=WARN)
    wf, wl, ws = V.fit(dw, wrong, V.MONO, 60, 30, X1 - X0, 2)
    yy = wy + 46
    for ln in wl:
        dw.text((X0, yy), ln, font=wf, fill=WARN)
        tw = dw.textlength(ln, font=wf)
        dw.line([(X0, yy + ws * 0.55), (X0 + tw, yy + ws * 0.55)], fill=WARN, width=5)
        yy += int(ws * 1.2)
    ay = yy + 30
    rv = wim.copy()
    dr = ImageDraw.Draw(rv)
    dr.text((X0, ay), "SAY THIS INSTEAD", font=V.font(V.MONO, 30), fill=acc)
    ans = it["answer"] if len(it["answer"]) <= 80 else it["answer"][:77] + "..."
    af, al, asz = V.fit(dr, ans, V.MONO, 76, 30, X1 - X0, 3)
    yy = ay + 46
    for ln in al:
        dr.text((X0, yy), ln, font=af, fill=acc)
        yy += int(asz * 1.2)
    wf2, wl2, wsz = V.fit(dr, it["why"], V.SEMI, 42, 30, X1 - X0, 5)
    yy += 18
    for ln in wl2:
        if yy + wsz > 1410:
            break
        dr.text((X0, yy), ln, font=wf2, fill=FG)
        yy += int(wsz * 1.28)
    end = rv.copy()
    de = ImageDraw.Draw(end)
    tag = "Save this for your next interview"
    tw = de.textlength(tag, font=V.font(V.SEMI, 40))
    de.rounded_rectangle([X0, 1340, X0 + tw + 40, 1404], radius=14, fill=(27, 30, 37))
    de.text((X0 + 20, 1350), tag, font=V.font(V.SEMI, 40), fill=FG)

    def f_a(lt):
        return (("a",), lambda: b) if lt < 1.2 else (("w",), lambda: wim)

    def f_cd(lt):
        k = max(1, 3 - int(lt / 0.8))

        def mk():
            im = wim.copy()
            dd = ImageDraw.Draw(im)
            dd.text((X0, ay - 10), str(k), font=V.font(V.DISP, 180), fill=acc)
            return im
        return ("cd", k), mk

    scenes = [(0, cd0, f_a), (cd0, cd1 + 0.6, f_cd), (cd1 + 0.6, t3, lambda lt: (("rv",), lambda: rv)), (t3, total + 1, lambda lt: (("end",), lambda: end))]
    dst = OUT / f"noesis-{it['id']}-{it['date']}.mp4"
    silent = encode(scenes, total, acc, dst, "drive")
    V.mux(silent, vo, "drive", total, dst)
    return dst, total


def job(it):
    dst = OUT / f"noesis-{it['id']}-{it['date']}.mp4"
    if dst.exists() and dst.with_suffix(".jpg").exists():
        return {"id": it["id"], "skip": True}
    if it["fmt"] == "hero":
        dst, total = render_hero(it)
    elif it["fmt"] == "interview":
        dst, total = render_interview(it)
    else:
        dst, total = V.render_expl(it)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "0.1", "-i", str(dst), "-frames:v", "1", "-vf", "scale=270:-1",
                    "-q:v", "4", str(dst.with_suffix(".jpg"))], check=True)
    return {"id": it["id"], "secs": round(total, 1), "kb": dst.stat().st_size // 1024}


if __name__ == "__main__":
    items = [s for s in build2() if s["fmt"] in ("hero", "interview", "product")]
    want = sys.argv[1:]
    if want and want != ["all"]:
        items = [s for s in items if s["id"] in want]
    items.sort(key=lambda s: (s["date"], s["ist"]))
    with Pool(int(os.environ.get("JOBS", "4"))) as pool:
        for r in pool.imap_unordered(job, items):
            print(json.dumps(r), flush=True)
