"""One YouTube community post a day, 12:00 IST, 2027-01-02..2027-04-30: community.json / community.md.

Sunday: poll on the week's puzzles. Product day: the link post. Otherwise: a teaser for the day's puzzle Short.
"""
import json
from collections import defaultdict
from datetime import date
from pathlib import Path

HERE = Path(__file__).parent
S = json.loads((HERE / "shorts.json").read_text())
LANG = {"py": "Python", "js": "JavaScript", "sql": "SQL", "iv_py": "Python", "iv_js": "JavaScript", "iv_sql": "SQL"}
CHK = {"chk_pg", "chk_ms", "chk_my"}
PROD = {"lineage": "Lineage", "embed": "Embed", "gitql": "GitQL"}


def code_of(s):
    d = s["description"]
    return d.split("\n\n")[1].replace("\uff1c", "<").replace("\uff1e", ">")


def clip(t, n=65):
    return t if len(t) <= n else t[: n - 1] + "…"


def at(short):
    h, m = map(int, short["time"].split(":"))
    return "12:00" if h * 60 + m >= 13 * 60 else f"{(h * 60 + m - 60) // 60:02d}:{(h * 60 + m - 60) % 60:02d}"


def posts():
    by = defaultdict(list)
    for s in S:
        by[s["day"]].append(s)
    week, out = [], []
    for day in sorted(by):
        ss = by[day]
        quiz = next((s for s in ss if s["topic"] in LANG), None)
        prod = next((s for s in ss if s["topic"] in PROD), None)
        hero = next((s for s in ss if s["topic"] in CHK), None)
        wd = date.fromisoformat(day).weekday()
        if day >= "2027-01-03" and wd != 6:
            if wd in (0, 2, 4) and hero:
                if quiz:
                    week.append(quiz)
                out.append({"day": day, "time": "12:00", "type": "Poll", "short": hero["id"],
                            "text": f"{hero['title']}\n\nToday's Short at {hero['time']} has the exact queries. Has this happened to you?",
                            "options": ["Yes, in prod", "Not yet", "I'd restart it"]})
                continue
            if wd != 5:
                prod = None
        if quiz:
            week.append(quiz)
        if date.fromisoformat(day).weekday() == 6 and len(week) >= 2:
            opts = [clip(f"{LANG[q['topic']]}: {code_of(q).splitlines()[0].strip()}") for q in week[-4:]]
            opts = list(dict.fromkeys(opts))
            out.append({"day": day, "time": "12:00", "type": "Poll", "text": "Which puzzle this week got you? Be honest.",
                        "options": opts, "short": None})
            week = []
        elif prod:
            link = (prod["pin"] or "").removeprefix("Link: ")
            out.append({"day": day, "time": at(prod), "type": "Text", "short": prod["id"],
                        "text": f"{prod['title']}\n\nToday's Short at {prod['time']} shows how {PROD[prod['topic']]} by Noesis handles it.\n\nTry it: {link}",
                        "options": None})
        elif quiz:
            verb = "return" if quiz["topic"].endswith("sql") else "print"
            out.append({"day": day, "time": at(quiz), "type": "Text", "short": quiz["id"],
                        "text": f"Today's {LANG[quiz['topic']]} puzzle. What does this {verb}?\n\n{code_of(quiz)}\n\nReply with your answer. The reveal is in today's Short at {quiz['time']}.",
                        "options": None})
        else:
            s = ss[-1]
            out.append({"day": day, "time": "12:00", "type": "Poll", "short": s["id"], "text": f"{s['title']}\n\nSeen this happen at work?",
                        "options": ["Yes, sadly", "Not yet", "What's that?"]})
    for p in out:
        assert all(len(o) <= 65 for o in p["options"] or [])
    return out


if __name__ == "__main__":
    P = posts()
    (HERE / "community.json").write_text(json.dumps(P, indent=1, ensure_ascii=False))
    rows = ["# YouTube community posts, 2027-01-02 to 2027-04-30 (IST)", "",
            "Channel → Create → Create post (the Posts tab; YouTube may not offer it to every new channel yet). Schedule each at its time: 12:00 IST, or an hour before a morning Short. Reply to the first answers.", ""]
    for p in P:
        rows += [f"## {p['day']} {p['time']} · {p['type']}", "", p["text"], ""]
        if p["options"]:
            rows += [f"- {o}" for o in p["options"]] + [""]
    (HERE / "community.md").write_text("\n".join(rows))
    from collections import Counter
    print(len(P), Counter(p["type"] + ("/prod" if "Try it" in p["text"] else "") for p in P))
