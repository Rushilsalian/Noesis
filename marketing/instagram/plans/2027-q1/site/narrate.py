"""Kokoro TTS per scene -> out/_vo/<id>-<i>.wav and out/_vo/timing.json. Usage: narrate.py <out> [ids]"""
import json
import sys
from pathlib import Path

import soundfile as sf
from kokoro_onnx import Kokoro

sys.path.insert(0, str(Path(__file__).parent))
from reels import REELS  # noqa: E402
from vo import VO  # noqa: E402

TTS = Path(__file__).parent.parent / "tts"
OUT = Path(sys.argv[1]) / "_vo"
OUT.mkdir(parents=True, exist_ok=True)
ONLY = set(sys.argv[2].split(",")) if len(sys.argv) > 2 else None
VOICE, SPEED, LEAD, TAIL = "af_heart", 1.08, 0.2, 0.45
SAY = {"Noesis": "No-ee-sis", "SQL Server": "sequel server", "PR": "P.R.", "LINEAGE": "Lineage", "PATCHWIRE": "Patchwire",
       "TANDEM": "Tandem", "NOOK": "Nook", "TERRA": "Terra"}

k = Kokoro(str(TTS / "kokoro-v1.0.onnx"), str(TTS / "voices-v1.0.bin"))
tf = OUT / "timing.json"
timing = json.loads(tf.read_text()) if tf.exists() else {}
for r in REELS:
    if ONLY and r["id"] not in ONLY:
        continue
    ds = []
    for i, (sc, line) in enumerate(zip(r["scenes"], VO[r["id"]], strict=True)):
        spoken = line
        for a, b in SAY.items():
            spoken = spoken.replace(a, b)
        audio, sr = k.create(spoken, voice=VOICE, speed=SPEED, lang="en-us")
        sf.write(OUT / f"{r['id']}-{i}.wav", audio, sr)
        ds.append(round(max(sc["d"], LEAD + len(audio) / sr + TAIL), 2))
    timing[r["id"]] = {"d": ds, "lead": LEAD}
    print(r["id"], ds, round(sum(ds), 1))
tf.write_text(json.dumps(timing, indent=1))
