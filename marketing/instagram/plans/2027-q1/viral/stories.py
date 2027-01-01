"""Story scripts for the daily plan, 2027-01-04..2027-04-30. Stickers are added by hand in the app."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
sys.path.insert(0, str(Path(__file__).parent.parent))
from plan import build  # noqa: E402
from posts import schedule  # noqa: E402

START = "2027-01-04"
AFTER = {"09:30": "10:00", "13:30": "14:00", "18:30": "19:00", "19:30": "20:00"}
POLL = {"quiz": ("Poll", "Did you get it? · First try / Had to watch twice"),
        "sys": ("Poll", "Seen this in production? · Yes, sadly / Not yet"),
        "db": ("Poll", "Knew this one? · Knew it / New to me"),
        "org": ("Poll", "Does your team do this? · We do / We should"),
        "git": ("Poll", "Already use this? · Daily / Trying it today"),
        "num": ("Poll", "Knew this number? · Knew it / No idea"),
        "career": ("Poll", "Agree? · Agree / Disagree")}
TYPE = {"quiz": "Guess before you watch. Answer at the end.", "sys": "How big systems survive this.", "db": "Your database does this.",
        "org": "How big engineering teams work.", "git": "Save this one.", "num": "A number worth knowing.", "career": "Hot take. Agree?"}
ASK = ["Send us a code puzzle that fooled you. The best one becomes a reel.",
       "What should we explain next?",
       "Worst production bug you've seen? No company names.",
       "Which language should tomorrow's puzzle be in?",
       "One tool you can't work without?",
       "What confused you most when you started coding?",
       "What do you want to see more of here?"]
HL = {"LINEAGE": "Lineage", "EMBED": "Embed", "GITQL": "GitQL"}


def stories():
    q = {x["id"]: x for x in schedule()}
    out, n = [], 0
    for p in build():
        if p["date"] < START:
            continue
        t = AFTER[p["ist"]]
        if p.get("src") and p["src"] != "r8":
            s = q[p["src"]]
            out.append({"day": p["date"], "time": t, "share": f"{p['src'].upper()} · {s['hook']}",
                        "text": f"Comment {s['kw']} on the reel and we'll DM you the link.", "sticker": "Question",
                        "sticker_text": f"Questions about {HL.get(s['kw'], 'Lineage')}? Ask here.", "highlight": HL.get(s["kw"])})
        elif p.get("id", "").startswith("v"):
            k = "quiz" if p["fmt"] == "quiz" else p["tag"]
            title = ("What does this " + ("return?" if p.get("lang") == "sql" else "print?")) if k == "quiz" else p["hook"]
            st, tx = POLL[k]
            out.append({"day": p["date"], "time": t, "share": f"{p['id'].upper()} · {title}", "text": TYPE[k],
                        "sticker": st, "sticker_text": tx, "highlight": None})
        if p["ist"] == "19:30" or p["ist"] == "18:30":
            out.append({"day": p["date"], "time": "21:00", "share": None, "text": None, "sticker": "Question",
                        "sticker_text": ASK[n % len(ASK)], "highlight": None})
            n += 1
    return out


if __name__ == "__main__":
    S = stories()
    rows = ["# Story scripts, 2027-01-04 to 2027-04-30", "",
            "Share each reel to your story about 30 minutes after it goes live, type the text, add the sticker. 21:00 is a plain question-box frame (text on a photo or a selfie). Reply by DM to everyone who answers or votes.", "",
            "| Date | Time | Reel to share | Type | Sticker |", "|---|---|---|---|---|"]
    rows += [f"| {s['day']} | {s['time']} | {s['share'] or '(no share: question frame)'} | {s['text'] or ''} | {s['sticker']}: {s['sticker_text']} |".replace("\n", " ") for s in S]
    (Path(__file__).parent / "stories.md").write_text("\n".join(rows) + "\n")
    print(len(S))
