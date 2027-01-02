"""v2 strategy from 2027-01-03: 09:30 interview quiz, 13:30 hero pain-checklist, 19:30 product proof. All posted via Muse."""
import datetime as dt
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE), str(HERE.parent), str(HERE.parent / "viral")]
from hero_a import A  # noqa: E402
from hero_b import B  # noqa: E402
from hero_c import C  # noqa: E402
from interview import NAME as QNAME, Q as QVERB, items as interview_items  # noqa: E402
from product import NEW  # noqa: E402

START, END = dt.date(2027, 1, 3), dt.date(2027, 4, 30)
DAYS = [START + dt.timedelta(d) for d in range((END - START).days + 1)]
UTC = {"09:30": "04:00", "13:30": "08:00", "19:30": "14:00"}
STATUS = "Post via Muse"
LINK = {"LINEAGE": "https://www.usenoesis.dev/products/lineage", "EMBED": "https://www.usenoesis.dev/products/embed",
        "GITQL": "https://www.usenoesis.dev/products/gitql"}
LEAD = {"CHECKLIST": "Comment CHECKLIST and we'll send you the exact queries.",
        "QUERY": "Comment QUERY and we'll DM you every query in this post.",
        "LINEAGE": "Comment LINEAGE for the repo."}
PROD_LINE = {"lineage": "We build Lineage by Noesis, a free, open-source CLI that maps these dependencies for you.",
             "gitql": "We're building GitQL by Noesis (free beta) so every schema change lands in Git, with a name on it.",
             "embed": "We build Embed by Noesis: customer dashboards where the tenant filter is enforced server-side."}
IQ_TAGS = {"sql": "#sql #postgresql #sqlinterview #database #coding", "py": "#python #codinginterview #pythonprogramming #coding #programming",
           "js": "#javascript #codinginterview #webdevelopment #coding #programming"}
IQ_KEYS = {"sql": "SQL interview questions, PostgreSQL quiz, SQL NULL, database interview",
           "py": "Python interview questions, Python quiz, coding interview, Python tricks",
           "js": "JavaScript interview questions, JavaScript quiz, coding interview, JS tricks"}
P_TAGS = {"lineage": "#sqlserver #postgresql #datalineage #database #opensource", "embed": "#saas #embeddedanalytics #dashboard #startup #webdevelopment",
          "gitql": "#database #git #devops #sql #postgresql"}


def hero_order():
    allh = A + B + C
    first = [allh[i] for i in (0, 1, 2, 3, 4, 7, 6)]
    rest = [h for h in allh if h not in first]
    pools = {db: [h for h in rest if h["db"] == db] for db in ("PostgreSQL", "SQL Server", "MySQL")}
    tot = {k: len(v) for k, v in pools.items()}
    out, used = [], {k: 0 for k in pools}
    while any(pools.values()):
        k = max((k for k in pools if pools[k]), key=lambda k: (tot[k] - used[k]) / tot[k])
        out.append(pools[k].pop(0))
        used[k] += 1
    return first + out


def hero_caption(h):
    steps = "\n\n".join(f"{n}. {lab}\n{sql}" for n, (lab, sql) in enumerate(h["steps"], 1))
    parts = [LEAD[h["kw"]], h["hook"], steps, f"Caveat: {h['caveat']}",
             "Save this before you need it, and follow @noesis.18 for more database, explained simply.\nSend it to a friend who runs this in prod."]
    if h["prod"]:
        parts.append(PROD_LINE[h["prod"]])
    parts += [f"Keywords: {h['keys']}", h["tags"]]
    return "\n\n".join(parts)


def hero_dm(h):
    head = f"Thanks for commenting! Here are the queries from “{h['hook']}”\n"
    tail = f"\n\nLineage (free, open source): {LINK['LINEAGE']}" if h["kw"] == "LINEAGE" else ""
    body = ""
    for n, (_, sql) in enumerate(h["steps"], 1):
        nxt = f"\n{n}. {sql}\n"
        if len(head + body + nxt + tail) > 950:
            body += "\nThe rest are in the caption. Save the post so you have them."
            break
        body += nxt
    return (head + body).rstrip() + tail


def interview_caption(q):
    verb = QVERB[q["lang"]]
    return "\n\n".join([
        f"Interview question: {verb}? Most people say {q['wrong']}. Say this instead.",
        q["code"],
        "Comment your answer before the reveal. No running it.",
        f"Save this for your next interview, and follow @noesis.18 for a {QNAME[q['lang']]} interview question every morning.",
        f"Keywords: {IQ_KEYS[q['lang']]}", IQ_TAGS[q["lang"]]])


def product_caption(p):
    return "\n\n".join([f"Comment {p['kw']} and we'll DM you the link. {p['hook']}", p["body"],
                        "Follow @noesis.18 for more database, explained simply.", f"Keywords: {p['kws']}", P_TAGS[p["tag"]]])


def with_keywords(caption, kws):
    paras = caption.rstrip().split("\n\n")
    if paras[-1].lstrip().startswith("#"):
        return "\n\n".join(paras[:-1] + [f"Keywords: {kws}", paras[-1]])
    return caption.rstrip() + f"\n\nKeywords: {kws}"


Q_KEYS = {"lineage": "SQL Server lineage, stored procedure dependencies, impact analysis, data lineage",
          "embed": "embedded analytics, multi-tenant dashboards, SaaS analytics, customer dashboards",
          "gitql": "database version control, schema migrations, schema drift, Git for databases"}


def product_order():
    from posts import schedule
    old = [q for q in schedule() if q.get("tag") != "sql"]
    pools = {t: [("q", q) for q in old if q["tag"] == t] for t in ("lineage", "embed", "gitql")}
    news = {t: [("p", p) for p in NEW if p["tag"] == t] for t in pools}
    merged = {}
    for t in pools:
        a, b, m = pools[t], news[t], []
        while a or b:
            if a and (not b or len(m) % 3 == 0):
                m.append(a.pop(0))
            else:
                m.append(b.pop(0))
        merged[t] = m
    tot = {k: len(v) for k, v in merged.items()}
    out, used = [], {k: 0 for k in merged}
    while any(merged.values()):
        k = max((k for k in merged if merged[k]), key=lambda k: (tot[k] - used[k]) / tot[k])
        out.append(merged[k].pop(0))
        used[k] += 1
    return out


def build2():
    heroes, quiz, prods = hero_order(), interview_items(), product_order()
    assert len(heroes) >= len(DAYS) and len(quiz) >= len(DAYS) and len(prods) >= len(DAYS), (len(heroes), len(quiz), len(prods))
    slots, pn = [], 0
    for n, d in enumerate(DAYS, 1):
        ds = d.isoformat()
        base = lambda ist: {"date": ds, "ist": ist, "utc": f"{ds}T{UTC[ist]}:00Z", "kind": "ready", "status": STATUS}  # noqa: E731
        q = quiz[n - 1]
        slots.append({**base("09:30"), "fmt": "interview", "id": f"i{n:03d}", **q, "caption": interview_caption(q),
                      "pin": f"Answer: {q['answer']}. {q['why']}",
                      "cover": f"{QNAME[q['lang']].upper()} INTERVIEW: MOST GET THIS WRONG".replace("POSTGRESQL", "SQL")})
        h = heroes[n - 1]
        slots.append({**base("13:30"), "fmt": "hero", "id": f"h{n:03d}", **h, "caption": hero_caption(h), "dm": hero_dm(h), "pin": None})
        kind, p = prods[n - 1]
        if kind == "q":
            slots.append({**base("19:30"), "fmt": "q", "id": p["id"], "src": p["id"], "tag": p["tag"], "kw": p["kw"], "hook": p["hook"],
                          "beats": p["beats"], "body": p["body"], "caption": with_keywords(p["caption"], Q_KEYS[p["tag"]]),
                          "dm": f"Thanks for commenting! Here's the link: {LINK[p['kw']]}", "pin": None, "cover": p["beats"][0][0]})
        else:
            pn += 1
            slots.append({**base("19:30"), "fmt": "product", "id": f"p{pn:03d}", **p, "caption": product_caption(p),
                          "dm": f"Thanks for commenting! Here's the link: {LINK[p['kw']]}", "pin": None, "cover": p["beats"][0][0]})
    return slots


if __name__ == "__main__":
    import collections
    S = build2()
    print(len(S), collections.Counter(s["fmt"] for s in S))
    L = [len(s["caption"]) for s in S]
    print("max caption", max(L), [s["id"] for s in S if len(s["caption"]) > 2200])
    print("max dm", max(len(s.get("dm") or "") for s in S))
    print("cover words>6", [(s["id"], s["cover"]) for s in S if len(s["cover"].split()) > 6])
    print("tags>5", [s["id"] for s in S if len(s["caption"].rsplit("\n\n", 1)[-1].split()) > 5])
    for s in S[:21]:
        if s["fmt"] == "hero":
            print(s["date"], s["cover"], "|", s["hook"])
