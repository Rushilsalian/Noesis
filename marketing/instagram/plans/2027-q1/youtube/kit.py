"""YouTube channel kit: banner, profile picture, watermark -> $KOUT; text fields -> kit.json."""
import json
import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
OUT = Path(os.environ.get("KOUT", "/tmp/claude-0/s/027621450225/scratchpad/yt/kit"))
OUT.mkdir(parents=True, exist_ok=True)
LOGO = Path("/tmp/claude-0/s/027621450225/scratchpad/studio/out/bio/profile-picture.jpg")
DISP = "/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf"
SEMI = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
BG, FG, MUT = (8, 9, 12), (232, 236, 242), (150, 158, 166)
ACC = [(111, 155, 255), (222, 157, 139), (127, 191, 159)]

logo = Image.open(LOGO).convert("RGB")
mark = logo.crop((260, 260, 820, 820))

logo.resize((800, 800), Image.LANCZOS).save(OUT / "profile-picture.jpg", quality=92)

wm = mark.resize((150, 150), Image.LANCZOS).convert("L")
a = wm.point(lambda v: 255 if v > 120 else 0)
w = Image.new("RGBA", (150, 150), (255, 255, 255, 0))
w.putalpha(a)
w.save(OUT / "watermark.png")

W, H = 2560, 1440
b = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(b)
for y in range(0, H, 80):
    d.line([(0, y), (W, y)], fill=(14, 16, 21))
for x in range(0, W, 80):
    d.line([(x, 0), (x, H)], fill=(14, 16, 21))
sx, sy, sw, sh = (W - 1546) // 2, (H - 423) // 2, 1546, 423
m = mark.resize((300, 300), Image.LANCZOS)
b.paste(Image.new("RGB", m.size, FG), (sx + 20, sy + 62), m.convert("L").point(lambda v: min(255, max(0, (v - 60) * 2))))
f1, f2, f3 = ImageFont.truetype(DISP, 150), ImageFont.truetype(SEMI, 54), ImageFont.truetype(MONO, 38)
tx = sx + 380
d.text((tx, sy + 40), "Noesis", font=f1, fill=FG)
d.text((tx, sy + 215), "Code puzzles, SQL and system design", font=f2, fill=FG)
x = tx
for k, lab in enumerate(["LINEAGE", "EMBED", "GITQL"]):
    tw = d.textlength(lab, font=f3)
    d.rounded_rectangle([x, sy + 310, x + tw + 44, sy + 372], 14, fill=ACC[k])
    d.text((x + 22, sy + 318), lab, font=f3, fill=BG)
    x += tw + 64
d.text((x + 10, sy + 318), "New Shorts daily", font=f3, fill=MUT)
b.save(OUT / "banner.jpg", quality=90, optimize=True)
prev = b.copy()
pd = ImageDraw.Draw(prev)
pd.rectangle([sx, sy, sx + sw, sy + sh], outline=(255, 80, 80), width=4)
pd.text((sx, sy + sh + 12), "Safe area: visible on every device (1546x423)", font=f3, fill=(255, 120, 120))
prev.resize((1280, 720)).save(OUT / "banner-safe-area-preview.jpg", quality=85)

KIT = {
    "name": "Noesis",
    "handle": "@usenoesis",
    "description": (
        "Short, sharp lessons for engineers who work with data.\n\n"
        "New Shorts every day: code puzzles in Python, JavaScript and SQL, how big systems "
        "handle scale, database internals, Git tricks and engineering craft. Guess the answer "
        "before the reveal.\n\n"
        "We build focused tools for the databases teams already run:\n"
        "- Lineage: map what your SQL Server and PostgreSQL procedures read, write and call. Free and open source.\n"
        "- Embed: multi-tenant dashboards inside your SaaS.\n"
        "- GitQL: Git-style version control for database schemas (beta).\n\n"
        "Subscribe for a new puzzle every day."
    ),
    "keywords": "SQL, PostgreSQL, SQL Server, Python, JavaScript, system design, databases, coding puzzles, data lineage, software engineering",
    "links": [["Website", "https://www.usenoesis.dev"], ["Lineage", "https://www.usenoesis.dev/products/lineage"],
              ["Embed", "https://www.usenoesis.dev/products/embed"], ["GitQL beta", "https://www.usenoesis.dev/products/gitql"],
              ["Instagram", "https://www.instagram.com/noesis.18"]],
    "trailer": "Pin the best-performing Short from week 1 as the channel trailer for non-subscribers (Customize channel > Layout).",
}
assert len(KIT["description"]) <= 1000 and len(KIT["keywords"]) <= 500
(HERE / "kit.json").write_text(json.dumps(KIT, indent=1, ensure_ascii=False))
print(len(KIT["description"]), sorted(p.name for p in OUT.iterdir()))
