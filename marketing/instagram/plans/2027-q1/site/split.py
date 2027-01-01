import json, re, shutil, sys
from pathlib import Path
OUT = Path(__file__).parent / "out"
SITE = OUT / "site"
html = (SITE / "index.html").read_text()
m = re.search(r'const DATA = (\{.*?\});\n', html, re.S) or re.search(r'(\{"items".*?\})(?=;?\s*\n)', html, re.S)
raw = m.group(1)
data = json.loads(raw)
CUT = "2027-03-01"
parts = {"site1": lambda d: d < CUT, "site2": lambda d: d >= CUT}
links = json.loads(sys.argv[1]) if len(sys.argv) > 1 else {}
for name, keep in parts.items():
    dst = OUT / name
    if dst.exists():
        shutil.rmtree(dst)
    dst.mkdir()
    items = [i for i in data["items"] if keep(i["day"])]
    refs = set()
    for i in items:
        for k in ("file", "cover", "thumb", "voice"):
            v = i.get(k)
            if v:
                refs.add(v.split(":")[1] if v.startswith("spr:") else v)
        if i.get("full"):
            refs.add(i["full"][0])
    for r in refs:
        (dst / r).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(SITE / r, dst / r)
    shutil.copytree(SITE / "bio", dst / "bio")
    d = dict(data, items=items)
    h = html.replace(raw, json.dumps(d).replace("<", "\\u003c"))
    other = links.get(name)
    if other:
        lab, url = other
        h = re.sub(r'(<body[^>]*>)', r'\1' + f'<div style="background:#1B2230;color:#E8ECF2;font:500 15px/1.4 Inter,sans-serif;padding:10px 16px;text-align:center">{lab} <a href="{url}" target="_blank" rel="noopener" style="color:#9FD3FF">Open it</a></div>', h, 1)
    (dst / "index.html").write_text(h)
    print(name, len(items), sum(1 for _ in dst.rglob("*") if _.is_file()), min(i["day"] for i in items), max(i["day"] for i in items))
