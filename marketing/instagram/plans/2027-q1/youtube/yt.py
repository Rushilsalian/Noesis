"""YouTube Shorts pack: same videos as the Instagram plan (YouTube cut), scheduled in YouTube Studio.

yt.py -> shorts.json, shorts.csv, shorts.md. One Short per plan slot from 2027-01-02, posted one hour after the reel.
"""
import csv
import json
import os
import sys
from datetime import datetime, timedelta
from pathlib import Path

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE.parent), str(HERE.parent / "viral")]
from plan import build  # noqa: E402
from posts import SIGN, schedule  # noqa: E402

os.environ["PLATFORM"] = "yt"
sys.path.insert(0, str(HERE))
from ytcopy import say  # noqa: E402

LINK = {"LINEAGE": "https://www.usenoesis.dev/products/lineage", "EMBED": "https://www.usenoesis.dev/products/embed",
        "GITQL": "https://www.usenoesis.dev/products/gitql"}
SITE = "https://www.usenoesis.dev"
LANG = {"py": "Python", "js": "JavaScript", "sql": "SQL"}
HASH = {"py": "#shorts #python #coding", "js": "#shorts #javascript #coding", "sql": "#shorts #sql #postgresql",
        "sys": "#shorts #systemdesign #softwareengineering", "db": "#shorts #database #sql", "org": "#shorts #softwareengineering #tech",
        "git": "#shorts #git #programming", "num": "#shorts #programming #computerscience", "career": "#shorts #softwareengineering #programming",
        "sql_q": "#shorts #sqlserver #sql", "lineage": "#shorts #sqlserver #datalineage", "embed": "#shorts #saas #dashboards",
        "gitql": "#shorts #database #devops"}
TAGS = {"py": "python,python quiz,python tricks,coding quiz,programming,learn python,python interview",
        "js": "javascript,javascript quiz,js tricks,coding quiz,web development,frontend,javascript interview",
        "sql": "sql,postgresql,sql quiz,database,sql interview,data engineering,learn sql",
        "sys": "system design,software engineering,backend,distributed systems,scalability,tech",
        "db": "database,sql,postgresql,sql server,data engineering,backend",
        "org": "software engineering,engineering teams,big tech,developer productivity,tech careers",
        "git": "git,terminal,command line,developer tools,programming tips,linux",
        "num": "computer science,programming,performance,latency,software engineering",
        "career": "software engineering,programming,developer,tech careers,coding",
        "sql_q": "sql server,sql,t-sql,database,dba,sql tips",
        "lineage": "data lineage,sql server,postgresql,dba,database,open source",
        "embed": "embedded analytics,saas,dashboards,multi-tenant,analytics",
        "gitql": "database schema,schema migration,version control,devops,database"}
TOPIC = {"sql": "sql_q"}


def ist_plus(date: str, ist: str, mins: int = 60) -> tuple[str, str]:
    t = datetime.fromisoformat(f"{date}T{ist}") + timedelta(minutes=mins)
    return t.strftime("%Y-%m-%d"), t.strftime("%H:%M")


def clip(s: str, n: int = 100) -> str:
    return s if len(s) <= n else s[: n - 1].rsplit(" ", 1)[0] + "…"


def shorts() -> list[dict]:
    q = {p["id"]: p for p in schedule()}
    out = []
    for s in build():
        sid = s.get("src") or s.get("id")
        if not sid or sid == "r8":
            continue
        day, at = ist_plus(s["date"], s["ist"])
        if sid.startswith("q"):
            p = q[sid]
            topic = TOPIC.get(p["tag"], p["tag"])
            link = LINK.get(p["kw"], SITE)
            title = clip(p["hook"])
            desc = f"{p['hook']}\n\n{p['body']}\n\n{SIGN[p['tag']]}\nLink: {link}\n\nSubscribe for a short on databases every day.\n\n{HASH[topic]}"
            pin = f"Link: {link}"
            file = f"yt/q/noesis-{sid}-{p['date']}.mp4"
        elif s["fmt"] == "quiz":
            lang, topic = LANG[s["lang"]], s["lang"]
            verb = "return" if s["lang"] == "sql" else "print"
            first = s["code"].strip().splitlines()
            ok = len(first) == 1 and len(first[0]) <= 48 and not set("<>") & set(first[0])
            title = f"{lang} quiz: what does {first[0]} {verb}?" if ok else f"{lang} quiz: what does this {verb}?"
            desc = (f"What does this {lang} code {verb}? Answer in the comments before the reveal.\n\n{s['code']}\n\n"
                    f"The answer and why are in the pinned comment.\n\nA new {lang} puzzle every day. Subscribe so you don't miss tomorrow's.\n\n{HASH[topic]}")
            pin = s["pin"]
            file = f"yt/v/noesis-{sid}-{s['date']}.mp4"
        else:
            topic = s["tag"]
            title = clip(s["hook"])
            body = say(s["body"])
            desc = f"{s['hook']}\n\n{body}\n\nSubscribe for daily engineering, from the team building Noesis ({SITE}).\n\n{HASH[topic]}"
            pin = f"Link: {LINK['LINEAGE']}" if "Lineage by Noesis" in body else None
            if pin:
                desc = desc.replace("is in the description.", f"is in the description: {LINK['LINEAGE']}")
            file = f"yt/v/noesis-{sid}-{s['date']}.mp4"
        desc = desc.replace("<", "\uff1c").replace(">", "\uff1e")
        assert not set("<>") & set(title + desc)
        assert len(title) <= 100 and len(desc) <= 5000 and "@noesis.18" not in desc and "Follow" not in desc
        out.append({"id": sid, "day": day, "time": at, "title": title, "description": desc, "tags": TAGS[topic],
                    "pin": pin, "file": file, "topic": topic})
    return out


if __name__ == "__main__":
    S = shorts()
    (HERE / "shorts.json").write_text(json.dumps(S, indent=1, ensure_ascii=False))
    with open(HERE / "shorts.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["day", "time", "id", "title", "description", "tags", "pin", "file"], extrasaction="ignore")
        w.writeheader()
        w.writerows(S)
    rows = ["# YouTube Shorts schedule, 2027-01-02 to 2027-04-30 (IST)", "",
            "Upload in YouTube Studio, set Visibility → Schedule at the time below. Paste title, description and tags; after it goes live, add and pin the pinned comment.", "",
            "| Date | Time | ID | Title | Pinned comment |", "|---|---|---|---|---|"]
    rows += [f"| {s['day']} | {s['time']} | {s['id']} | {s['title']} | {(s['pin'] or '').replace('|', '/')} |" for s in S]
    (HERE / "shorts.md").write_text("\n".join(rows) + "\n")
    print(len(S), S[0]["day"], S[-1]["day"], max(len(s["title"]) for s in S))
