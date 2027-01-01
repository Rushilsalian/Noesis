"""Render plan reels: render.py <id> [<id> ...]  -> out/<id>.mp4 (1080x1920, 30fps, Kokoro VO + bed)."""
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
SCR = HERE.parent
sys.path.insert(0, "/home/user/Noesis/marketing/instagram/plans/2027-q1")
from posts import schedule  # noqa: E402
sys.path.insert(0, "/home/user/Noesis/marketing/instagram/plans/2027-q1/youtube")
from ytcopy import card as ycard, say  # noqa: E402

OUT = Path(__import__("os").environ.get("QOUT", HERE / "out"))
OUT.mkdir(exist_ok=True)
W, H, FPS = 1080, 1920, 30
BG = (8, 9, 12)
FG = (233, 237, 238)
MUTED = (140, 148, 156)
CHIP = (27, 30, 37)
ACC = {"lineage": (156, 182, 232), "embed": (222, 157, 139), "gitql": (127, 191, 159), "sql": (111, 155, 255)}
LABEL = {"lineage": "LINEAGE BY NOESIS", "embed": "EMBED BY NOESIS", "gitql": "GITQL BY NOESIS", "sql": "SQL · NOESIS GUIDES"}
BED = {"lineage": "chill", "embed": "chill", "gitql": "tense", "sql": "drive"}
DISP = "/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf"
SEMI = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
X0, X1 = 90, W - 230          # safe zone: right 230 px clear
LEAD, GAP = 0.08, 0.32

SAY = [
    ("12,34,567", "twelve lakh, thirty-four thousand, five hundred sixty-seven"),
    ("1,234,567", "one million, two hundred thirty-four thousand, five hundred sixty-seven"),
    ("200,000", "two hundred thousand"), ("1,000", "one thousand"),
    ("0.3.0", "zero point three"), ("1/2", "one divided by two"), ("0%", "zero percent"),
    ("2am", "2 A.M."), ("10x", "ten times"), ("4x", "four times"), ("2x", "two times"),
    ("'Ann' + NULL", "Ann plus null"), ("NULL = NULL", "null equals null"), ("SELECT *", "select star"),
    ("COUNT(email)", "count of email"), ("YEAR(OrderDate)", "year of order date"),
    ("lineage.json", "lineage dot json"), ("usenoesis.dev", "use noesis dot dev"),
    ("lineage.usenoesis.dev", "lineage dot use noesis dot dev"),
    ("GitQL", "Git Q L"), ("gitql", "git Q L"), ("Noesis", "No-ee-sis"), ("PyPI", "pie P I"),
    ("stdio", "standard I O"), ("sp_rename", "S P rename"), ("sp_depends", "S P depends"),
    ("sp_executesql", "S P execute S Q L"), ("sp_refreshview", "S P refresh view"),
    ("-c", "dash C"), ("-d up", "dash D up"), ("--fail-on", "fail on"), ("dbt", "D B T"),
    ("pg_", "P G "), ("sys.", "sys dot "), ("Intl.NumberFormat", "Intl number format"),
    ("en-IN", "E N, I N"), ("OrderDate", "order date"), ("SubTotal", "sub total"),
    ("SQL", "sequel"), ("SSMS", "S S M S"), ("@", " at "), ("_", " "),
]
ACR = {"CPU", "CI", "AI", "MCP", "ODBC", "DDL", "JSON", "HTML", "CSS", "UPI", "INR", "URL", "ANSI", "OK", "NULL"}


def spoken(text):
    for a, b in SAY:
        text = text.replace(a, b)

    def caps(m):
        t = m.group(0)
        if t in ACR and t != "NULL":
            return " ".join(t)
        return t.lower()
    return re.sub(r"\b[A-Z][A-Z_]{2,}\b", caps, text)


def font(path, size):
    return ImageFont.truetype(path, size)


def wrap(draw, text, f, width):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if draw.textlength(t, font=f) <= width:
            cur = t
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def fit_card(text):
    d = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    codey = bool(re.search(r"[_()=*<>/@]|--|\b[a-z]+\.[a-z]|^[a-z]", text))
    path = MONO if codey else DISP
    opts = []
    for size in range(168, 70, -4):
        f = font(path, size)
        lines = wrap(d, text, f, X1 - X0)
        if all(d.textlength(x, font=f) <= X1 - X0 for x in lines):
            opts.append((f, lines, size))
    if not opts:
        f = font(path, 60)
        return f, wrap(d, text, f, X1 - X0), 60
    fewest = min(len(o[1]) for o in opts)
    target = fewest if fewest > 1 or opts[[len(o[1]) for o in opts].index(1)][2] >= 96 else 2
    for o in opts:
        if len(o[1]) <= max(target, fewest):
            return o
    return opts[-1]


def base(tag):
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    for x in range(0, W, 72):
        d.line([(x, 0), (x, H)], fill=(15, 17, 22))
    for y in range(0, H, 72):
        d.line([(0, y), (W, y)], fill=(15, 17, 22))
    a = ACC[tag]
    d.rectangle([X0, 262, X0 + 18, 280], fill=a)
    d.text((X0 + 34, 254), LABEL[tag], font=font(MONO, 30), fill=a)
    return im


def chunks(text, n=4):
    w = text.split()
    return [" ".join(w[i:i + n]) for i in range(0, len(w), n)]


def render(p, kokoro):
    rid, tag, a = p["id"], p["tag"], ACC[p["tag"]]
    sr = 24000
    vo, segs, t = [], [], LEAD
    vo.append(np.zeros(int(LEAD * sr), dtype=np.float32))
    for i, (card, line) in enumerate(p["beats"]):
        card, line = ycard(card), say(line)
        audio, sr = kokoro.create(spoken(line), voice="af_heart", speed=1.12 if i else 1.18, lang="en-us")
        audio = audio.astype(np.float32)
        dur = len(audio) / sr
        segs.append((t, dur, card, line))
        vo += [audio, np.zeros(int(GAP * sr), dtype=np.float32)]
        t += dur + GAP
    total = t + 0.5
    vo.append(np.zeros(int(0.5 * sr), dtype=np.float32))
    wav = OUT / f"{rid}.vo.wav"
    sf.write(wav, np.concatenate(vo), sr)

    bg = base(tag)
    cards = [fit_card(c) for _, _, c, _ in segs]
    capf = font(SEMI, 54)
    silent = OUT / f"{rid}.v.mp4"
    enc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                            "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                            "-pix_fmt", "yuv420p", str(silent)], stdin=subprocess.PIPE)
    nframes = int(total * FPS)
    for fi in range(nframes):
        ft = fi / FPS
        bi = max(i for i, s in enumerate(segs) if s[0] <= ft or i == 0)
        st, dur, _, line = segs[bi]
        f, lines, size = cards[bi]
        local = ft - st
        prog = 1.0 if (bi == 0) else min(1.0, max(0.0, local / 0.22))
        e = 1 - (1 - prog) ** 3
        im = bg.copy()
        d = ImageDraw.Draw(im)
        lh = int(size * 1.12)
        y = 760 - (len(lines) * lh) // 2 + int((1 - e) * 46)
        col = tuple(int(BG[k] + (FG[k] - BG[k]) * e) for k in range(3))
        for ln in lines:
            d.text((X0, y), ln, font=f, fill=col)
            y += lh
        bar = int((X1 - X0) * min(1.0, (local + 0.3) / max(dur, 0.5)))
        d.rectangle([X0, y + 26, X0 + max(bar, 40), y + 34], fill=a)
        cs = chunks(line)
        lens = np.cumsum([len(c) + 1 for c in cs]) / sum(len(c) + 1 for c in cs)
        ci = int(np.searchsorted(lens, min(0.999, max(0.0, local / max(dur, 0.1))), side="right"))
        if local <= dur + 0.15:
            cap = cs[min(ci, len(cs) - 1)]
            for k, cl in enumerate(wrap(d, cap, capf, X1 - X0 - 48)[:2]):
                tw = d.textlength(cl, font=capf)
                cy = 1250 + k * 78
                d.rounded_rectangle([X0, cy - 12, X0 + tw + 48, cy + 66], radius=14, fill=CHIP)
                d.text((X0 + 24, cy), cl, font=capf, fill=FG)
        d.rectangle([0, 1428, int(W * ft / total), 1434], fill=a)
        enc.stdin.write(im.tobytes())
    enc.stdin.close()
    enc.wait()

    dst = OUT / f"noesis-{rid}-{p['date']}.mp4"
    music = SCR / "studio/out/_music" / f"{BED[tag]}.wav"
    fc = (f"[1:a]aresample=44100,aformat=channel_layouts=stereo,apad,atrim=0:{total:.3f},volume=1.6,asplit=2[vo1][vo2];"
          f"[2:a]atrim=0:{total:.3f},volume=0.30,afade=t=in:d=0.3,afade=t=out:st={total - 1.2:.2f}:d=1.2[bed];"
          "[bed][vo1]sidechaincompress=threshold=0.04:ratio=6:attack=20:release=350[duck];"
          "[duck][vo2]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(silent), "-i", str(wav), "-stream_loop", "-1",
                    "-i", str(music), "-filter_complex", fc, "-map", "0:v", "-map", "[out]", "-c:v", "copy",
                    "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-t", f"{total:.3f}", "-movflags", "+faststart",
                    str(dst)], check=True)
    silent.unlink()
    wav.unlink()
    return {"id": rid, "file": str(dst), "secs": round(total, 1), "bytes": dst.stat().st_size}


if __name__ == "__main__":
    k = Kokoro(str(SCR / "tts/kokoro-v1.0.onnx"), str(SCR / "tts/voices-v1.0.bin"))
    want = set(sys.argv[1:])
    for p in schedule():
        if p["id"] in want:
            print(json.dumps(render(p, k)), flush=True)
