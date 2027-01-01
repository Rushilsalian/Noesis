"""Lint a YouTube Shorts pack: ytlint.py shorts.json. Exit 1 on any error."""
import json
import re
import sys

BAD = [(r"@noesis\.18", "Instagram handle"), (r"\bComment (LINEAGE|EMBED|GITQL)\b", "IG keyword ask"),
       (r"\bFollow\b", "say Subscribe on YouTube"), (r"[<>]", "YouTube rejects < and >")]


def lint(s: dict) -> list[str]:
    e = []
    t, d = s["title"], s["description"]
    if not 10 <= len(t) <= 100:
        e.append(f"title length {len(t)}")
    if len(d) > 5000:
        e.append("description over 5000")
    for pat, why in BAD:
        if re.search(pat, t + "\n" + d):
            e.append(why)
    tags = re.findall(r"#\w+", d.splitlines()[-1])
    if len(tags) != 3 or tags[0] != "#shorts":
        e.append("last line must be 3 hashtags, #shorts first")
    tg = [x for x in s["tags"].split(",") if x]
    if not 5 <= len(tg) <= 8 or len(s["tags"]) > 500:
        e.append(f"tags: {len(tg)} / {len(s['tags'])} chars")
    if s["id"].startswith("q") and not (s.get("pin") or "").startswith("Link: https://"):
        e.append("product Short needs the link pinned")
    return e


if __name__ == "__main__":
    S = json.load(open(sys.argv[1]))
    bad = {s["id"]: lint(s) for s in S if lint(s)}
    for k, v in bad.items():
        print(k, "; ".join(v))
    print(f"{len(S) - len(bad)}/{len(S)} pass")
    sys.exit(1 if bad else 0)
