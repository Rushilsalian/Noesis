"""Render v-reels: vrender.py [ids...|all] -> $VOUT/noesis-<id>-<date>.mp4 (1080x1920, 30 fps, Kokoro VO + music bed)."""
import json
import os
import re
import subprocess
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
import soundfile as sf
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
from plan import build  # noqa: E402
sys.path.insert(0, str(HERE.parent / "youtube"))
from ytcopy import ABR, HANDLE, card as ycard, say  # noqa: E402

SCR = Path(os.environ.get("NOESIS_STUDIO", "/tmp/claude-0/s/027621450225/scratchpad"))
OUT = Path(os.environ.get("VOUT", SCR / "v/out"))
OUT.mkdir(parents=True, exist_ok=True)
W, H, FPS, SR = 1080, 1920, 30, 24000
BG, FG, MUT, PANEL, CHIP = (8, 9, 12), (233, 237, 238), (140, 148, 156), (18, 20, 26), (27, 30, 37)
DISP = "/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf"
SEMI = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
X0, X1 = 90, W - 230
ACC = {"py": (90, 160, 255), "js": (240, 219, 79), "sql": (127, 191, 159), "sys": (222, 157, 139), "db": (156, 182, 232),
       "org": (200, 160, 230), "git": (240, 140, 90), "num": (140, 210, 220), "career": (233, 200, 120)}
LABEL = {"py": "PYTHON · DAILY QUIZ", "js": "JAVASCRIPT · DAILY QUIZ", "sql": "POSTGRESQL · DAILY QUIZ",
         "sys": "SYSTEM DESIGN AT SCALE", "db": "DATABASES", "org": "HOW BIG TEAMS WORK", "git": "GIT & TERMINAL",
         "num": "NUMBERS TO KNOW", "career": "ENGINEERING CRAFT"}
BED = {"quiz": "drive", "sys": "tense", "db": "chill", "org": "chill", "git": "drive", "num": "tense", "career": "chill"}
SAY = [("PostgreSQL", "postgres Q L"), ("SQL", "sequel"), ("Noesis", "No-ee-sis"), ("p50", "P fifty"), ("p99", "P ninety-nine"),
       ("IPv4", "I P v four"), ("IPv6", "I P v six"), ("UUIDv7", "U U I D version seven"), ("429", "four twenty-nine"),
       ("99.9", "ninety-nine point nine"), ("99.99", "ninety-nine point nine nine"), ("0.1", "zero point one"),
       ("0.2", "zero point two"), ("0.3", "zero point three"), ("1 TB", "one terabyte"), ("KiB", "kibibyte"),
       ("µs", " microseconds"), ("ns", " nanoseconds"), ("jq", "J Q"), ("rg", "R G"), ("lsof", "L S O F"), ("PgBouncer", "P G bouncer"),
       ("pg_class", "P G class"), ("pg_trgm", "P G trigram"), ("ORM", "O R M"), ("GiST", "gist"), ("vs", "versus"), ("e.g.", "for example")]
ACR = {"API", "DNS", "CDN", "TLS", "HTTPS", "HTTP", "TTL", "RAM", "SSD", "JSON", "MVCC", "WAL", "CDC", "RLS", "SLO", "CPU",
       "IDE", "NAT", "UTC", "RPO", "RTO", "JWT", "SHA", "LFS", "PID", "UUID", "DDL", "PR", "CI", "SSE", "OK", "RFC", "ADR", "ASCII", "DORA"}


def spoken(t):
    for a, b in SAY:
        t = re.sub(rf"(?<![\w]){re.escape(a)}(?![\w])", b, t)
    return re.sub(r"\b[A-Z][A-Z]{1,}s?\b", lambda m: " ".join(m.group(0).rstrip("s")) + ("s" if m.group(0).endswith("s") and m.group(0)[:-1] in ACR else "")
                  if m.group(0).rstrip("s") in ACR else m.group(0).lower(), t)


_F = {}


def font(p, s):
    if (p, s) not in _F:
        _F[(p, s)] = ImageFont.truetype(p, s)
    return _F[(p, s)]


def wrap(d, text, f, width):
    out, cur = [], ""
    for w in text.split():
        t = (cur + " " + w).strip()
        if d.textlength(t, font=f) <= width or not cur:
            cur = t
        else:
            out.append(cur)
            cur = w
    return out + ([cur] if cur else [])


def fit(d, text, path, hi, lo, width, maxlines=4):
    for s in range(hi, lo - 1, -4):
        f = font(path, s)
        ls = wrap(d, text, f, width)
        if len(ls) <= maxlines and all(d.textlength(x, font=f) <= width for x in ls):
            return f, ls, s
    f = font(path, lo)
    return f, wrap(d, text, f, width), lo


def base(tag):
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    for x in range(0, W, 72):
        d.line([(x, 0), (x, H)], fill=(14, 16, 21))
    for y in range(0, H, 72):
        d.line([(0, y), (W, y)], fill=(14, 16, 21))
    a = ACC[tag]
    d.rectangle([X0, 262, X0 + 18, 280], fill=a)
    d.text((X0 + 34, 254), LABEL[tag], font=font(MONO, 30), fill=a)
    d.text((X0, 1470), HANDLE, font=font(MONO, 30), fill=MUT)
    return im


_K = None


def tts(text, speed=1.15):
    global _K
    if _K is None:
        from kokoro_onnx import Kokoro
        _K = Kokoro(str(SCR / "tts/kokoro-v1.0.onnx"), str(SCR / "tts/voices-v1.0.bin"))
    a, sr = _K.create(spoken(text), voice="af_heart", speed=speed, lang="en-us")
    return a.astype(np.float32)


def encoder(path):
    return subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                             "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", str(path)],
                            stdin=subprocess.PIPE)


def mux(silent, vo, bed, total, dst):
    wav = silent.with_suffix(".wav")
    sf.write(wav, vo, SR)
    music = SCR / "studio/out/_music" / f"{bed}.wav"
    fc = (f"[1:a]aresample=44100,aformat=channel_layouts=stereo,apad,atrim=0:{total:.3f},volume=1.6,asplit=2[v1][v2];"
          f"[2:a]atrim=0:{total:.3f},volume=0.34,afade=t=in:d=0.2,afade=t=out:st={total - 0.8:.2f}:d=0.8[bed];"
          "[bed][v1]sidechaincompress=threshold=0.04:ratio=6:attack=20:release=300[duck];"
          "[duck][v2]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(silent), "-i", str(wav), "-stream_loop", "-1", "-i", str(music),
                    "-filter_complex", fc, "-map", "0:v", "-map", "[out]", "-c:v", "copy", "-c:a", "aac", "-b:a", ABR,
                    "-t", f"{total:.3f}", "-movflags", "+faststart", str(dst)], check=True)
    silent.unlink()
    wav.unlink()


def code_panel(im, code, y0, a):
    d = ImageDraw.Draw(im)
    lines = code.split("\n")
    longest = max(lines, key=len)
    s = 66
    while s > 26 and (d.textlength(longest, font=font(MONO, s)) > X1 - X0 - 60 or len(lines) * s * 1.35 > 560):
        s -= 2
    f, lh = font(MONO, s), int(s * 1.35)
    h = len(lines) * lh + 60
    d.rounded_rectangle([X0 - 10, y0, X1 + 10, y0 + h], radius=22, fill=PANEL, outline=(34, 38, 46), width=2)
    for i, ln in enumerate(lines):
        d.text((X0 + 20, y0 + 30 + i * lh), ln, font=f, fill=FG)
    return y0 + h


def render_quiz(it):
    tag, a = it["lang"], ACC[it["lang"]]
    q = "What does this return?" if tag == "sql" else "What does this print?"
    v1 = tts(q + " Comment before the reveal.", 1.18)
    v2 = tts(say("Did you get it? Follow for a new one every day."), 1.15)
    t1 = 0.15 + len(v1) / SR
    cd0, cd1 = t1 + 0.1, t1 + 0.1 + 2.4
    rev = cd1
    t2 = rev + 2.2
    total = t2 + len(v2) / SR + 0.4
    vo = np.zeros(int(total * SR) + SR, dtype=np.float32)
    vo[int(0.15 * SR):int(0.15 * SR) + len(v1)] += v1
    vo[int(t2 * SR):int(t2 * SR) + len(v2)] += v2
    b = base(tag)
    d = ImageDraw.Draw(b)
    d.text((X0, 330), q, font=font(DISP, 76), fill=FG)
    yend = code_panel(b, it["code"], 460, a)
    ay = max(yend + 50, 900)
    ans = it["answer"] if len(it["answer"]) <= 80 else it["answer"][:77] + "..."
    rv = b.copy()
    dr = ImageDraw.Draw(rv)
    dr.text((X0, ay), "ANSWER", font=font(MONO, 32), fill=a)
    af, al, asz = fit(dr, ans, MONO, 84, 34, X1 - X0, 3)
    yy = ay + 52
    for ln in al:
        dr.text((X0, yy), ln, font=af, fill=a)
        yy += int(asz * 1.2)
    wf, wl, wsz = fit(dr, it["why"], SEMI, 44, 32, X1 - X0, 4)
    yy += 24
    for ln in wl:
        if yy + wsz > 1440:
            break
        dr.text((X0, yy), ln, font=wf, fill=FG)
        yy += int(wsz * 1.3)
    silent = OUT / f"{it['id']}.v.mp4"
    enc = encoder(silent)
    for fi in range(int(total * FPS)):
        t = fi / FPS
        if t < cd0:
            im = b.copy()
        elif t < cd1:
            im = b.copy()
            dd = ImageDraw.Draw(im)
            k = 3 - int((t - cd0) / 0.8)
            dd.text((X0, ay), str(max(k, 1)), font=font(DISP, 200), fill=a)
            frac = (t - cd0) / (cd1 - cd0)
            dd.rectangle([X0, ay + 240, X0 + int((X1 - X0) * frac), ay + 250], fill=a)
        else:
            im = rv.copy()
        ImageDraw.Draw(im).rectangle([0, 1428, int(W * t / total), 1434], fill=a)
        enc.stdin.write(im.tobytes())
    enc.stdin.close()
    enc.wait()
    dst = OUT / f"noesis-{it['id']}-{it['date']}.mp4"
    mux(silent, vo, BED["quiz"], total, dst)
    return dst, total


def render_expl(it):
    tag, a = it["tag"], ACC[it["tag"]]
    segs, parts, t = [], [np.zeros(int(0.1 * SR), np.float32)], 0.1
    for i, (card, line) in enumerate(it["beats"]):
        card, line = ycard(card), say(line)
        au = tts(line, 1.24 if i == 0 else 1.2)
        segs.append((t, len(au) / SR, card, line))
        parts += [au, np.zeros(int(0.16 * SR), np.float32)]
        t += len(au) / SR + 0.16
    total = t + 0.4
    vo = np.concatenate(parts + [np.zeros(int(0.5 * SR), np.float32)])
    b = base(tag)
    d = ImageDraw.Draw(b)
    cards = []
    for _, _, c, _ in segs:
        codey = bool(re.search(r"[_()=*<>/%]|--|\b[a-z]+ [a-z-]+ --|^(git|sudo|lsof|jq|watch|rg|date) ", c))
        cards.append(fit(d, c, MONO if codey else DISP, 150, 64, X1 - X0, 4))
    capf = font(SEMI, 52)
    frames = {}
    silent = OUT / f"{it['id']}.v.mp4"
    enc = encoder(silent)
    for fi in range(int(total * FPS)):
        ft = fi / FPS
        bi = max(i for i, s in enumerate(segs) if s[0] <= ft or i == 0)
        st, dur, _, line = segs[bi]
        local = ft - st
        e = 1.0 if bi == 0 else 1 - (1 - min(1.0, max(0.0, local / 0.2))) ** 3
        words = line.split()
        chunks = [" ".join(words[i:i + 4]) for i in range(0, len(words), 4)]
        ci = min(len(chunks) - 1, int(len(chunks) * min(0.999, max(0.0, local / max(dur, 0.1)))))
        key = (bi, round(e, 2), ci if local <= dur + 0.1 else -1)
        if key not in frames:
            im = b.copy()
            dd = ImageDraw.Draw(im)
            f, ls, s = cards[bi]
            lh = int(s * 1.12)
            y = 720 - (len(ls) * lh) // 2 + int((1 - e) * 40)
            col = tuple(int(BG[k] + (FG[k] - BG[k]) * e) for k in range(3))
            for ln in ls:
                dd.text((X0, y), ln, font=f, fill=col)
                y += lh
            dd.rectangle([X0, y + 24, X0 + 120, y + 32], fill=a)
            if key[2] >= 0:
                for k, cl in enumerate(wrap(dd, chunks[ci], capf, X1 - X0 - 48)[:2]):
                    tw = dd.textlength(cl, font=capf)
                    cy = 1250 + k * 76
                    dd.rounded_rectangle([X0, cy - 12, X0 + tw + 48, cy + 64], radius=14, fill=CHIP)
                    dd.text((X0 + 24, cy), cl, font=capf, fill=FG)
            frames = {key: im} if len(frames) > 40 else {**frames, key: im}
        im = frames[key].copy()
        ImageDraw.Draw(im).rectangle([0, 1428, int(W * ft / total), 1434], fill=a)
        enc.stdin.write(im.tobytes())
    enc.stdin.close()
    enc.wait()
    dst = OUT / f"noesis-{it['id']}-{it['date']}.mp4"
    mux(silent, vo, BED[tag], total, dst)
    return dst, total


def job(it):
    dst = OUT / f"noesis-{it['id']}-{it['date']}.mp4"
    if dst.exists():
        return {"id": it["id"], "skip": True}
    dst, total = (render_quiz if it["fmt"] == "quiz" else render_expl)(it)
    th = dst.with_suffix(".jpg")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "0.1", "-i", str(dst), "-frames:v", "1", "-vf", "scale=270:-1",
                    "-q:v", "4", str(th)], check=True)
    return {"id": it["id"], "secs": round(total, 1), "kb": dst.stat().st_size // 1024}


if __name__ == "__main__":
    items = [p for p in build() if p["id"].startswith("v")] if False else [p for p in build() if str(p.get("id", "")).startswith("v")]
    want = sys.argv[1:]
    if want and want != ["all"]:
        items = [p for p in items if p["id"] in want]
    with Pool(int(os.environ.get("JOBS", "4"))) as pool:
        for r in pool.imap_unordered(job, items):
            print(json.dumps(r), flush=True)
