"""X pack: same slots as the Instagram plan (X cut videos), posted via Muse.

xposts.py -> posts.json, posts.csv. Main post has no link (X demotes link posts); the link goes in the first reply.
"""
import csv
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE.parent), str(HERE.parent / "viral")]
from plan import build  # noqa: E402
from posts import SIGN, schedule  # noqa: E402

LINK = {"LINEAGE": "https://www.usenoesis.dev/products/lineage", "EMBED": "https://www.usenoesis.dev/products/embed",
        "GITQL": "https://www.usenoesis.dev/products/gitql"}
SITE = "https://www.usenoesis.dev"
LANG = {"py": "Python", "js": "JavaScript", "sql": "SQL"}
TAG = {"py": "#Python", "js": "#JavaScript", "sql": "#SQL", "PostgreSQL": "#PostgreSQL", "SQL Server": "#SQLServer", "MySQL": "#MySQL",
       "lineage": "#SQLServer #DataLineage", "embed": "#SaaS #Analytics", "gitql": "#Database #DevOps"}
PLINE = {"lineage": "We build Lineage by Noesis, a free, open-source CLI that maps these dependencies for you.",
         "gitql": "We're building GitQL by Noesis (free beta) so every schema change lands in Git, with a name on it.",
         "embed": "We build Embed by Noesis: customer dashboards where the tenant filter is enforced server-side."}
TOPIC = {"iv": "Interview question", "hero": "Checklist", "product": "Product proof", "quiz": "Quiz"}
URL = re.compile(r"https?://\S+")


def weight(s: str) -> int:
    """X weighted length: URLs count 23, most Latin text 1, other code points 2."""
    n = 0
    s2 = URL.sub("", s)
    n += 23 * len(URL.findall(s))
    for ch in s2:
        c = ord(ch)
        n += 1 if (c <= 4351 or 8192 <= c <= 8205 or 8208 <= c <= 8223 or 8242 <= c <= 8247) else 2
    return n


def sentences(p: str) -> list[str]:
    return [x for x in re.split(r"(?<=[.!?])\s+", p.strip()) if x]


def fit(parts: list[str], tail: str = "", cap: int = 280) -> str:
    """Join parts with blank lines, dropping trailing sentences until it fits."""
    out = "\n\n".join(p for p in parts if p)
    while weight(out + tail) > cap:
        last = parts[-1]
        ss = sentences(last)
        parts = parts[:-1] + ([" ".join(ss[:-1])] if len(ss) > 1 else [])
        out = "\n\n".join(p for p in parts if p)
        if not parts:
            raise ValueError("cannot fit")
    return out + tail


def flagged(text: str) -> list[str]:
    return [s for s in sentences(text.replace("\n", " ")) if "llustrative" in s]


def threads_text(post: str, link_reply: str | None) -> str:
    """Threads: one topic tag, and the link can sit in the post itself (500 characters max)."""
    body, _, tags = post.rpartition("\n\n")
    tag = tags.split()[0] if tags.startswith("#") else ""
    if not tags.startswith("#"):
        body = post
    out = body + (f"\n\n{link_reply}" if link_reply else "") + (f"\n\n{tag}" if tag else "")
    assert len(out) <= 500, out
    return out


def item(s: dict, q: dict) -> dict:
    sid = s.get("src") or s["id"]
    replies: list[str] = []
    if sid.startswith("q") or s["fmt"] == "product":
        p = q[sid] if sid.startswith("q") else s
        tag = p["tag"]
        link = LINK.get(p["kw"], SITE)
        ht = TAG.get(tag, "#SQL")
        if tag == "lineage" and re.search(r"Postgres", p["hook"] + p["body"]) and not re.search(r"SQL Server", p["hook"]):
            ht = "#PostgreSQL #DataLineage"
        post = fit([p["hook"], p["body"].split("\n\n")[0]], "\n\n" + ht)
        replies.append(f"{SIGN[tag]} {link}")
        rest = [x for x in flagged(p["body"]) if x not in post]
        if rest:
            replies[0] = " ".join(rest) + "\n\n" + replies[0]
        kind, label = "product", p.get("cover") or p["hook"]
    elif s["fmt"] == "hero":
        steps = "\n".join(f"{n}. {lab}" for n, (lab, _) in enumerate(s["steps"], 1))
        post = fit([s["hook"], steps, "Queries in the thread. Save this before you need it."], "\n\n" + TAG[s["db"]])
        if weight(post) > 280 or "thread" not in post:
            post = fit([s["hook"], "The queries are in the thread. Save this before you need it."], "\n\n" + TAG[s["db"]])
        for n, (lab, sql) in enumerate(s["steps"], 1):
            head, lines = f"{n}/ {lab}\n\n", sql.split("\n")
            while lines:
                k = len(lines)
                while k > 1 and weight(head + "\n".join(lines[:k])) > 280:
                    k -= 1
                replies.append(head + "\n".join(lines[:k]))
                lines, head = lines[k:], f"{n}/ (continued)\n\n"
        warn = f"Warning: {s['caveat']}"
        if s.get("prod"):
            warn = fit([warn, PLINE[s["prod"]]], " " + LINK[s["prod"].upper()])
        replies.append(warn)
        kind, label = "hero", s["cover"]
    elif s["fmt"] in ("interview", "quiz"):
        lang = LANG[s["lang"]]
        verb = "return" if s["lang"] == "sql" else "print"
        head = f"{lang} interview question: what does this {verb}?" if s["fmt"] == "interview" else f"{lang} quiz: what does this {verb}?"
        ask = f"Most people say {s['wrong']}. Reply with yours before you watch." if s.get("wrong") else "Reply with your answer before you watch."
        post = fit([head, s["code"], ask], "\n\n" + TAG[s["lang"]])
        if s["code"] not in post:
            post = fit([head, ask + " The code is in the video."], "\n\n" + TAG[s["lang"]])
        replies.append(s["pin"] + f"\n\nFollow for a {lang} question every morning.")
        kind, label = ("iv" if s["fmt"] == "interview" else "quiz"), s.get("cover") or head
    else:
        raise ValueError(s)
    post = post.replace("@noesis.18", "").replace("Comment ", "Reply ")
    for t in [post, *replies]:
        assert weight(t) <= 280, (sid, weight(t), t)
        assert "@noesis.18" not in t and "Subscribe" not in t
    threads = threads_text(post, replies[0] if kind == "product" else None)
    date = s.get("date") if not sid.startswith("q") else q[sid]["date"]
    return {"id": sid, "day": s["date"], "time": s["ist"], "kind": kind, "label": label, "post": post, "replies": replies,
            "file": f"v/noesis-{sid}-{date}.mp4", "chars": weight(post), "threads": threads}


def posts() -> list[dict]:
    q = {p["id"]: p for p in schedule()}
    return [item(s, q) for s in build() if (s.get("src") or s.get("id")) not in (None, "r8")]


if __name__ == "__main__":
    P = posts()
    (HERE / "posts.json").write_text(json.dumps(P, indent=1, ensure_ascii=False))
    with open(HERE / "posts.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["day", "time_ist", "id", "post", "reply_1", "more_replies", "threads_post", "file"])
        for p in P:
            w.writerow([p["day"], p["time"], p["id"], p["post"], p["replies"][0], "\n---\n".join(p["replies"][1:]), p["threads"], p["file"]])
    import collections
    print(len(P), P[0]["day"], P[-1]["day"], max(p["chars"] for p in P), collections.Counter(p["kind"] for p in P))
