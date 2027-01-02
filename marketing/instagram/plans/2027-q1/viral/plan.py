"""Daily plan 2027-01-02..2027-04-30: 3 reels/day. PostZen Free posts 10/month (auto); everything else is posted by hand."""
import datetime as dt
import json
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))
from explainers import E  # noqa: E402
from posts import schedule as q_schedule  # noqa: E402
from quizzes import JS, PY, SQL  # noqa: E402

START, END = dt.date(2027, 1, 2), dt.date(2027, 4, 30)
SLOTS = ["09:30", "13:30", "19:30"]
UTC = {"09:30": "04:00", "13:30": "08:00", "18:30": "13:00", "19:30": "14:00"}
ANS = json.loads((HERE / "answers.json").read_text())
SCHEDULED = json.loads((HERE.parent / "scheduled.json").read_text())["posts"]

LANG = {"py": ("Python", "What does this print?", "#python #coding #programming #pythonprogramming"),
        "js": ("JavaScript", "What does this print?", "#javascript #coding #webdevelopment #programming"),
        "sql": ("PostgreSQL", "What does this return?", "#sql #postgresql #database #dataengineering")}
TAGS = {"sys": "#systemdesign #softwareengineering #backend #programming",
        "db": "#database #sql #softwareengineering #backend",
        "org": "#softwareengineering #engineeringmanagement #devops #tech",
        "git": "#git #linux #developer #programming",
        "num": "#computerscience #programming #tech #softwareengineer",
        "career": "#softwareengineer #developer #programming #techcareers"}
OPEN = ["Guess before the reveal.", "Don't scroll. Answer first.", "Be honest: did you get it?",
        "Looks easy. Isn't.", "Think you know this one?", "No running it. Just guess."]


def quiz_items():
    banks = {"py": PY, "js": JS, "sql": SQL}
    order, idx = [], {k: 0 for k in banks}
    while any(idx[k] < len(banks[k]) for k in banks):
        for k in ("py", "js", "sql"):
            if idx[k] < len(banks[k]):
                code, why = banks[k][idx[k]]
                order.append({"fmt": "quiz", "lang": k, "code": code, "why": why, "answer": ANS[f"{k}:{idx[k]}"]})
                idx[k] += 1
    return order


def expl_items():
    by = {}
    for t, beats, body in E:
        by.setdefault(t, []).append({"fmt": "explain", "tag": t, "beats": beats, "body": body, "hook": beats[0][1]})
    seq, keys = [], ["sys", "db", "org", "sys", "git", "career", "num", "db"]
    while any(by.values()):
        for k in keys:
            if by.get(k):
                seq.append(by[k].pop(0))
    return seq


def caption(it, n):
    if it["fmt"] == "quiz":
        name, q, tags = LANG[it["lang"]]
        return (f"{OPEN[n % len(OPEN)]} {q}\n\nComment your answer, then watch to the end.\n\n"
                f"A {name} puzzle every day. Follow @noesis.18 so you don't miss tomorrow's.\n\n{tags}")
    return (f"{it['hook']}\n\n{it['body']}\n\nSave this. Send it to the engineer who needs it.\n\n"
            f"Follow @noesis.18 for daily engineering, from the team building Noesis.\n\n{TAGS[it['tag']]}")


def build_v1():
    days = [START + dt.timedelta(d) for d in range((END - START).days + 1)]
    grid = {d.isoformat(): {s: None for s in SLOTS} for d in days}
    grid["2027-01-02"].pop("19:30")
    grid["2027-01-02"]["18:30"] = {"kind": "auto", "src": "r8", "title": "R8 · Your laptop, your file", "status": "Scheduled"}
    qs = {q["id"]: q for q in q_schedule()}
    for qid in [f"q{i:02d}" for i in range(1, 18)]:
        q = qs[qid]
        grid[q["date"]][q["ist"]] = {"kind": "auto", "src": qid, "status": "Scheduled"}
    rest = [f"q{i:02d}" for i in range(18, 67)]
    qdays = [d for d in days if d >= dt.date(2027, 2, 3)]
    step = len(qdays) / len(rest)
    picks = [qdays[int(i * step)] for i in range(len(rest))]
    month_auto = {2: 0, 3: 0, 4: 0}
    for qid, d in zip(rest, picks):
        m = d.month
        auto = month_auto[m] < 10 and d.day >= 2
        if auto:
            month_auto[m] += 1
        t = "09:30" if auto else "13:30"
        grid[d.isoformat()][t] = {"kind": "auto" if auto else "manual", "src": qid,
                                  "status": f"Schedule on 1 {d.strftime('%b')}" if auto else "Post by hand"}
    quiz, expl = quiz_items(), expl_items()
    out, n, qi, ei = [], 0, 0, 0
    for d in sorted(grid):
        for t in sorted(grid[d]):
            slot = grid[d][t]
            if slot is None:
                want_quiz = (t == "13:30") or (t == "09:30" and (n % 2 == 0))
                if (want_quiz and qi < len(quiz)) or ei >= len(expl):
                    it = dict(quiz[qi]); qi += 1
                else:
                    it = dict(expl[ei]); ei += 1
                n += 1
                it.update(id=f"v{n:03d}", kind="manual", status="Post by hand")
                it["caption"] = caption(it, n)
                if it["fmt"] == "quiz":
                    it["pin"] = f"Answer: {it['answer']}. {it['why']}"
                slot = it
            out.append({"date": d, "ist": t, "utc": UTC[t], **slot})
    assert qi == len(quiz) and ei == len(expl), (qi, len(quiz), ei, len(expl))
    return out


if __name__ == "__main__":
    P = build()
    import collections
    print(len(P), collections.Counter((p["kind"], p.get("fmt", p.get("src", "")[:1])) for p in P))
    print(collections.Counter((p["date"][:7], p["kind"]) for p in P))
    auto = [p for p in P if p["kind"] == "auto"]
    print([(p["src"], p["date"], p["ist"]) for p in auto if p["date"] >= "2027-02-03"])


V2_FROM = "2027-01-03"


def build():
    """1-2 Jan as first planned; from 3 Jan the v2 strategy (v2/plan2.py), all posted via Muse."""
    sys.path.insert(0, str(HERE.parent / "v2"))
    from plan2 import build2
    return [s for s in build_v1() if s["date"] < V2_FROM] + build2()
