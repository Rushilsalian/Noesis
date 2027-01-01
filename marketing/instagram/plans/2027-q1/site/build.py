"""Render studio reels: scene PNGs (Playwright) -> mp4 (ffmpeg zoom + crossfade). Usage: build.py <repo> <out> [ids]"""
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from reels import FAM, PROD, REELS, WAIT  # noqa: E402
from vo import KEYWORD_END  # noqa: E402

REPO, OUT = Path(sys.argv[1]), Path(sys.argv[2])
ONLY = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else None
OUT.mkdir(parents=True, exist_ok=True)
WORK = OUT / "_work"
WORK.mkdir(exist_ok=True)
VODIR = OUT / "_vo"
TIMING = json.loads((VODIR / "timing.json").read_text())
MUSIC = OUT / "_music"
BED = {"t3": "tense", "t2": "chill", "w2": "chill", "w3": "chill", "h2": "chill", "u1": "chill", "u2": "chill", "m2": "chill"}
for _r in REELS:
    for _sc, _d in zip(_r["scenes"], TIMING[_r["id"]]["d"], strict=True):
        _sc["d"] = _d
    _e = _r["scenes"][-1]
    if _r["prod"] in KEYWORD_END and _e["cta"] == WAIT:
        _e["cta"], _e["extra"] = KEYWORD_END[_r["prod"]], "Waitlist link sent by DM"
NEWS = REPO / "apps/main-site/app/_og/fonts/newsreader/Newsreader72pt-Medium.ttf"
BRAND = REPO / "packages/ui/brand"


def svg(path, size, color):
    s = path.read_text()
    s = s.replace("<svg ", f'<svg width="{size}" height="{size}" style="color:{color}" ', 1)
    return s


MARK = svg(BRAND / "noesis-mark.svg", 56, "#E6EBF2")

CSS = f"""
@font-face{{font-family:News;src:url("file://{NEWS}")}}
*{{box-sizing:border-box;margin:0}}
body{{background:#0A0D12}}
section{{width:1080px;height:1920px;position:relative;overflow:hidden;background:#0A0D12;color:#E6EBF2;font-family:Inter,sans-serif}}
.glow{{position:absolute;width:1400px;height:1400px;border-radius:50%;left:-160px;top:-520px;background:radial-gradient(circle,var(--f) 0%,transparent 62%);opacity:.16}}
.grid{{position:absolute;inset:0;background-image:linear-gradient(#ffffff08 1px,transparent 1px),linear-gradient(90deg,#ffffff08 1px,transparent 1px);background-size:90px 90px}}
.top{{position:absolute;left:80px;right:80px;top:250px;display:flex;align-items:center;justify-content:space-between}}
.brand{{display:flex;align-items:center;gap:18px;font-size:38px;font-weight:600;letter-spacing:-.01em}}
.lock{{display:flex;align-items:center;gap:14px;font-size:30px;color:#C3CBD7}}
.lock b{{color:var(--f);font-weight:600}}
.badge{{font-size:24px;padding:8px 18px;border-radius:999px;border:2px solid var(--f);color:var(--f);font-weight:600}}
.body{{position:absolute;left:80px;right:110px;top:420px;bottom:520px;display:flex;flex-direction:column;justify-content:center;gap:40px}}
.k{{font-size:32px;font-weight:600;color:var(--f)}}
.big{{font-family:News,serif;font-size:96px;line-height:1.06;letter-spacing:-.02em}}
.hook .big{{font-size:108px}}
.big .acc{{color:var(--f)}}
.sub{{font-size:42px;line-height:1.35;color:#AEB7C4}}
.step{{display:flex;gap:30px;align-items:flex-start;font-size:46px;line-height:1.25}}
.n{{flex:none;width:74px;height:74px;border-radius:50%;background:var(--f);color:#0A0D12;display:grid;place-items:center;font-weight:700;font-size:38px}}
.steps{{display:flex;flex-direction:column;gap:44px}}
.rows{{display:flex;flex-direction:column;gap:26px}}
.row{{display:flex;gap:26px;align-items:center;padding:26px 30px;border-radius:22px;background:#11161E;border:2px solid #242D39}}
.dot{{flex:none;width:22px;height:22px;border-radius:50%}}
.row .a{{font-size:44px;font-weight:600}}
.row .b{{font-size:34px;color:#AEB7C4;margin-top:6px}}
.end{{align-items:flex-start}}
.icon{{width:180px;height:180px;border-radius:40px;background:#11161E;border:2px solid #242D39;display:grid;place-items:center}}
.name{{font-family:News,serif;font-size:150px;line-height:1;letter-spacing:-.03em}}
.by{{font-size:44px;color:#AEB7C4;margin-top:-10px}}
.cta{{font-size:44px;font-weight:600;padding:24px 40px;border-radius:999px;background:var(--f);color:#0A0D12}}
.extra{{font-size:36px;color:#AEB7C4}}
"""


def head(r):
    if r["prod"]:
        name, fam, status = PROD[r["prod"]]
        color = FAM[fam][0]
        right = f'<div class="lock"><b>{name}</b> by Noesis <span class="badge">{status}</span></div>'
    else:
        color = FAM[r.get("fam", "studio")][0]
        right = '<div class="lock">Product studio</div>'
    return color, f'<div class="top"><div class="brand">{MARK}Noesis</div>{right}</div>'


def scene(r, sc, color, top):
    t = sc["t"]
    if t == "hook":
        inner = f'<div class="big">{sc["big"]}</div>'
    elif t == "text":
        sub = f'<div class="sub">{sc["sub"]}</div>' if sc["sub"] else ""
        inner = f'<div class="k">{sc["k"]}</div><div class="big">{sc["big"]}</div>{sub}'
    elif t == "steps":
        items = "".join(f'<div class="step"><div class="n">{i}</div><div>{x}</div></div>' for i, x in enumerate(sc["items"], 1))
        inner = f'<div class="k">{sc["k"]}</div><div class="steps">{items}</div>'
    elif t == "rows":
        items = "".join(f'<div class="row"><span class="dot" style="background:{FAM[f][0]}"></span><div><div class="a">{a}</div><div class="b">{b}</div></div></div>' for f, a, b in sc["items"])
        inner = f'<div class="k">{sc["k"]}</div><div class="rows">{items}</div>'
    else:
        if r["prod"]:
            name, fam, status = PROD[r["prod"]]
            icon = svg(BRAND / f"products/{r['prod']}.svg", 110, color)
            title = f'<div class="name">{name}</div><div class="by">by Noesis · {status}</div>'
        else:
            icon = svg(BRAND / "noesis-mark.svg", 110, color)
            title = '<div class="name">Noesis</div><div class="by">Product studio</div>'
        extra = f'<div class="extra">{sc["extra"]}</div>' if sc["extra"] else ""
        inner = f'<div class="icon">{icon}</div><div>{title}</div>{extra}<div class="cta">{sc["cta"]}</div>'
    cls = "hook" if t == "hook" else ("end" if t == "end" else "")
    return f'<section style="--f:{color}"><div class="grid"></div><div class="glow"></div>{top}<div class="body {cls}">{inner}</div></section>\n'


reels = [r for r in REELS if not ONLY or r["id"] in ONLY]
html, names = "", []
for r in reels:
    color, top = head(r)
    for i, sc in enumerate(r["scenes"]):
        html += scene(r, sc, color, top)
        names.append(f"{r['id']}-{i}")
page = WORK / "scenes.html"
page.write_text(f'<!DOCTYPE html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{html}</body></html>')
subprocess.run(["node", str(REPO / "marketing/instagram/media/tools/shoot-story.js"), str(page), str(WORK), ",".join(names), "1920"], check=True)

FPS, XF = 30, 0.35


def mix_audio(r, dst):
    """dst (silent) -> dst with voice + music bed, and dst_voice.mp4 with voice only."""
    lead = TIMING[r["id"]]["lead"]
    ins, parts, t = [], [], 0.0
    for i, sc in enumerate(r["scenes"]):
        ins += ["-i", str(VODIR / f"{r['id']}-{i}.wav")]
        ms = int((t + lead) * 1000)
        parts.append(f"[{i + 1}:a]aresample=44100,aformat=channel_layouts=stereo,adelay={ms}|{ms}[a{i}]")
        t += sc["d"]
    n = len(r["scenes"])
    total = t + XF
    labels = "".join(f"[a{i}]" for i in range(n))
    vo = ";".join(parts) + f";{labels}amix=inputs={n}:normalize=0,apad,atrim=0:{total:.3f},volume=1.6[vo]"
    voice = dst.with_name(dst.stem + "_voice.mp4")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(dst), *ins, "-filter_complex",
                    vo + ";[vo]loudnorm=I=-14:TP=-1.5:LRA=11[out]", "-map", "0:v", "-map", "[out]",
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-shortest", str(voice)], check=True)
    bed = MUSIC / f"{BED.get(r['id'], 'drive')}.wav"
    bi = len(ins) // 2 + 1
    fo = max(total - 1.5, 0)
    fc = (vo + ";[vo]asplit=2[vo1][vo2]"
          f";[{bi}:a]atrim=0:{total:.3f},volume=0.32,afade=t=in:d=0.3,afade=t=out:st={fo:.2f}:d=1.5[bed]"
          ";[bed][vo1]sidechaincompress=threshold=0.04:ratio=6:attack=20:release=350[duck]"
          ";[duck][vo2]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]")
    tmp = dst.with_name(dst.stem + "_tmp.mp4")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(dst), *ins, "-stream_loop", "-1", "-i", str(bed),
                    "-filter_complex", fc, "-map", "0:v", "-map", "[out]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
                    "-ar", "44100", "-t", f"{total:.3f}", "-movflags", "+faststart", str(tmp)], check=True)
    tmp.replace(dst)
meta = []
for r in reels:
    clips = []
    for i, sc in enumerate(r["scenes"]):
        d = sc["d"] + XF
        n = int(d * FPS)
        c = WORK / f"{r['id']}-{i}.mp4"
        z = f"zoompan=z='1+0.03*on/{n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s=1080x1920:fps={FPS}"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-i", str(WORK / f"{r['id']}-{i}.jpg"),
                        "-vf", f"scale=2160:3840,{z},format=yuv420p", "-frames:v", str(n), "-c:v", "libx264", "-crf", "18", str(c)], check=True)
        clips.append((c, d))
    inputs, fc, off, prev = [], [], 0.0, "0:v"
    for c, _ in clips:
        inputs += ["-i", str(c)]
    for i in range(1, len(clips)):
        off += clips[i - 1][1] - XF
        lab = f"v{i}"
        fc.append(f"[{prev}][{i}:v]xfade=transition=fade:duration={XF}:offset={off:.3f}[{lab}]")
        prev = lab
    dst = OUT / f"{r['day']}_{r['time'].replace(':', '')}_{r['id']}.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", ";".join(fc), "-map", f"[{prev}]",
                    "-c:v", "libx264", "-crf", "20", "-preset", "medium", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(dst)], check=True)
    mix_audio(r, dst)
    cover = OUT / f"{r['day']}_{r['time'].replace(':', '')}_{r['id']}_cover.jpg"
    subprocess.run(["cp", str(WORK / f"{r['id']}-0.jpg"), str(cover)], check=True)
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(dst)], capture_output=True, text=True).stdout)
    meta.append({"id": r["id"], "file": dst.name, "voice": dst.stem + "_voice.mp4", "cover": cover.name, "dur": round(dur, 1),
                 "bytes": dst.stat().st_size})
(OUT / "meta.json").write_text(json.dumps(meta, indent=1))
print(json.dumps(meta))
