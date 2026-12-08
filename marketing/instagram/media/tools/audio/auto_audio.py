"""Add Kokoro voiceover + original bed to the automated Lineage reels. Usage: auto_audio.py <media_dir> <out_dir>"""
import json
import subprocess
import sys
from pathlib import Path

import soundfile as sf
from kokoro_onnx import Kokoro

sys.path.insert(0, str(Path(__file__).parent))
from vo_auto import CUTS, VO_AUTO  # noqa: E402

HERE = Path(__file__).parent
TTS = HERE.parent / "tts"
MEDIA, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
DIRS = {"r2": "2026-12-12-r2", "r3": "2026-12-14-r3", "r4": "2026-12-18-r4", "r5": "2026-12-21-r5",
        "r6": "2026-12-26-r6", "r7": "2026-12-29-r7", "r8": "2027-01-02-r8"}
BED = {"r2": "tense", "r5": "chill", "r6": "chill", "r8": "chill"}
SAY = {"Noesis": "No-ee-sis", "LINEAGE": "Lineage", "SQL": "sequel", "sa ": "S.A. ", "HTML": "H.T.M.L."}
LEAD = 0.15

k = Kokoro(str(TTS / "kokoro-v1.0.onnx"), str(TTS / "voices-v1.0.bin"))
report = {}
for rid, d in DIRS.items():
    src = MEDIA / d / f"{rid}.mp4"
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(src)],
                               capture_output=True, text=True).stdout)
    cuts = CUTS[rid] + [dur]
    ins, parts, rep = [], [], []
    for i, line in enumerate(VO_AUTO[rid]):
        room = cuts[i + 1] - cuts[i] - LEAD - 0.2
        spoken = line
        for a, b in SAY.items():
            spoken = spoken.replace(a, b)
        speed = 1.08
        while True:
            audio, sr = k.create(spoken, voice="af_heart", speed=speed, lang="en-us")
            if len(audio) / sr <= room or speed >= 1.4:
                break
            speed = round(speed + 0.06, 2)
        w = OUT / f"{rid}-{i}.wav"
        sf.write(w, audio, sr)
        rep.append((round(len(audio) / sr, 2), round(room, 2), speed))
        ins += ["-i", str(w)]
        ms = int((cuts[i] + LEAD) * 1000)
        parts.append(f"[{i + 1}:a]aresample=44100,aformat=channel_layouts=stereo,adelay={ms}|{ms}[a{i}]")
    n = len(VO_AUTO[rid])
    labels = "".join(f"[a{i}]" for i in range(n))
    bi = n + 1
    fc = (";".join(parts) + f";{labels}amix=inputs={n}:normalize=0,apad,atrim=0:{dur:.3f},volume=1.6,asplit=2[vo1][vo2]"
          f";[{bi}:a]atrim=0:{dur:.3f},volume=0.32,afade=t=in:d=0.3,afade=t=out:st={dur - 1.5:.2f}:d=1.5[bed]"
          ";[bed][vo1]sidechaincompress=threshold=0.04:ratio=6:attack=20:release=350[duck]"
          ";[duck][vo2]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]")
    dst = OUT / f"noesis-{rid}-{d[:10]}.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), *ins, "-stream_loop", "-1", "-i",
                    str(HERE / "out/_music" / f"{BED.get(rid, 'drive')}.wav"), "-filter_complex", fc, "-map", "0:v",
                    "-map", "[out]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-t", f"{dur:.3f}",
                    "-movflags", "+faststart", str(dst)], check=True)
    report[rid] = {"file": dst.name, "lines": rep}
    print(rid, dst.name, rep)
(OUT / "report.json").write_text(json.dumps(report, indent=1))
