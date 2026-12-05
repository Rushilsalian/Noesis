"""Build the manual story kit: frames per day plus POSTING.md.

Usage: python3 manual_stories.py <media_dir> <out_dir> <scratch_dir>
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

MEDIA, OUT, SCRATCH = (Path(a) for a in sys.argv[1:4])
W1 = MEDIA / "stories-2026-12-07"

R = {
    "r3": MEDIA / "2026-12-14-r3/r3.mp4",
    "r4": MEDIA / "2026-12-18-r4/r4.mp4",
    "r5": MEDIA / "2026-12-21-r5/r5.mp4",
    "r6": MEDIA / "2026-12-26-r6/r6.mp4",
    "r7": MEDIA / "2026-12-29-r7/r7.mp4",
    "r8": MEDIA / "2027-01-02-r8/r8.mp4",
}


def clip(src, t0, t1, text, hl="Demo"):
    return {"kind": "clip", "src": src, "t0": t0, "t1": t1, "text": text, "hl": hl}


def still(kicker, h2, p="", sticker=None, hl=None, when=None):
    return {"kind": "still", "kicker": kicker, "h2": h2, "p": p, "sticker": sticker, "hl": hl, "when": when}


def share(post, text, when):
    return {"kind": "share", "post": post, "text": text, "when": when}


def copy(name, sticker=None, hl=None, when=None, note=None):
    return {"kind": "copy", "name": name, "sticker": sticker, "hl": hl, "when": when, "note": note}


A = '<span class="acc">'
E = "</span>"

DAYS = [
    # week 1 leftovers (5 plain frames are in PostZen; these are the rest)
    ("2026-12-07", "Mon", "PostZen posts frames 1-2 at 12:30", [
        copy("mon-3.jpg", sticker='Question box: "What\'s the worst proc name in your database?"', when="after 12:31"),
    ]),
    ("2026-12-08", "Tue", "PostZen posts frame 1 at 12:30 · R1 goes live 19:30", [
        copy("tue-2.jpg", sticker='Countdown: "R1" ending Tue 12-08 19:30', when="after 12:30"),
        share("R1", "It's up. Comment LINEAGE under it and I'll DM you the repo.", "after 19:30"),
    ]),
    ("2026-12-09", "Wed", "PostZen posts frame 1 at 12:30 and frame 3 at 20:30", [
        copy("wed-2.jpg", sticker='Poll: "<5 yrs / 5-10 yrs / 10+ yrs"', when="between 12:30 and 20:30"),
    ]),
    ("2026-12-10", "Thu", "C1 goes live 19:30", [
        copy("thu-1.jpg", hl="Permissions", when="12:30"),
        copy("thu-2.jpg", sticker='Quiz: sa / db_datareader / db_owner / VIEW DEFINITION only (correct)', when="12:35"),
        share("C1", "What it runs, and what it never writes. Save it for your next access request.", "after 19:30"),
    ]),
    ("2026-12-11", "Fri", "", [
        copy("fri-1.mp4", hl="Limits", when="12:30"),
        copy("fri-2.jpg", sticker='Question box: "Which T-SQL pattern has broken every tool you\'ve tried?"', when="12:35"),
        copy("fri-3.jpg", when="20:30"),
    ]),
    ("2026-12-12", "Sat", "R2 goes live 18:30", [
        copy("sat-1.mp4", hl="Limits", when="12:30"),
        share("R2", "Where my parser stops. Comment LINEAGE for the repo.", "after 18:30"),
        copy("sat-3.jpg", when="20:30", note="Edit in the app: replace [their answer] with one Friday reply and add one honest line (supported / partial + code / not in v1). Hide the username unless they agree."),
    ]),
    ("2026-12-13", "Sun", "", [
        copy("sun-1.jpg", hl="Install", when="12:30"),
        copy("sun-2.jpg", sticker='Question box: "What should the map show next?"', when="12:35"),
        copy("sun-3.jpg", when="20:00"),
    ]),
    # week 2
    ("2026-12-14", "Mon", "R3 goes live 19:30", [
        clip("r3", 6.5, 11.5, f"One nightly job. {A}4 direct calls, 8 procs, 6 tables.{E}"),
        still("Question", f"Which job would you {A}never touch on a Friday?{E}", sticker='Question box: "Which job would you never touch on a Friday?"'),
        share("R3", "It's up. Comment LINEAGE under it for the repo.", "after 19:30"),
    ]),
    ("2026-12-15", "Tue", "", [
        still("Blast radius", f"sp_x_nightly_batch writes {A}6 tables.{E}", "One of them is created at run time.", hl="Demo"),
        still("Poll", f"Do you know every table {A}your nightly job writes?{E}", sticker='Poll: "Yes / Roughly / No"'),
        still("Tomorrow · 19:30 IST", f"4 T-SQL patterns that {A}hide where your data goes.{E}", when="20:30"),
    ]),
    ("2026-12-16", "Wed", "C2 goes live 19:30", [
        still("Pattern 1 of 4", f"SQL built at run time. {A}Marked partial, not ignored.{E}", "The static parts still get mapped.", hl="Limits"),
        still("Quiz", f"What does Lineage do with {A}WITH ENCRYPTION?{E}", sticker='Quiz: Skips it / Guesses / Marks it failed (correct) / Decrypts it'),
        share("C2", "Save it for your next \"can we drop this table?\" meeting.", "after 19:30"),
    ]),
    ("2026-12-17", "Thu", "", [
        still("Temp tables", f"Followed inside one module. Filled elsewhere? {A}A flag, not a guess.{E}", "temp_table_unresolved", hl="Limits"),
        still("Question", f"Which pattern should I {A}tackle next?{E}", sticker='Question box: "Which pattern should I tackle next?"'),
        still("Tomorrow · 19:30 IST", f"Stop handing out {A}sa{E} so a tool can draw your schema.", when="20:30"),
    ]),
    ("2026-12-18", "Fri", "R4 goes live 19:30", [
        clip("r4", 6.8, 10.8, f"SELECTs on catalog views. {A}Never a write.{E}", hl="Permissions"),
        still("Poll", f"Has a tool ever asked you {A}for sa?{E}", sticker='Poll: "Yes / No"'),
        share("R4", "One grant. Comment LINEAGE for the repo.", "after 19:30"),
    ]),
    ("2026-12-19", "Sat", "", [
        still("Row counts", f"Optional. Only with {A}--row-counts.{E}", "That one needs VIEW DATABASE STATE. Without it, VIEW DEFINITION is enough.", hl="Permissions"),
        still("Question", f"What would you need to see before {A}granting VIEW DEFINITION?{E}", sticker='Question box: "What would you need to see before granting it?"'),
        still("Tomorrow · 18:30 IST", f"What's inside lineage.json {A}before you send it.{E}", when="20:30"),
    ]),
    ("2026-12-20", "Sun", "C3 goes live 18:30", [
        still("Before you share it", f"Rules are real T-SQL snippets. {A}Literals come along.{E}", "Full SQL and server names stay out unless you pass a flag.", hl="Permissions"),
        still("Poll", f"Would you send a lineage file {A}outside your team?{E}", sticker='Poll: "Yes / After a review / Never"'),
        share("C3", "Save it for the next \"is it safe to share?\"", "after 18:30"),
    ]),
    # week 3
    ("2026-12-21", "Mon", "R5 goes live 19:30", [
        clip("r5", 4.5, 11.5, f"Who earns commission? {A}A HAVING over 250,000 decides.{E}"),
        still("Question", f"Which proc is the {A}only documentation{E} for a rule where you work?", sticker='Question box: "Which proc is the only documentation for a rule?"'),
        share("R5", "Comment LINEAGE for the repo.", "after 19:30"),
    ]),
    ("2026-12-22", "Tue", "", [
        still("What it lists", f"Filters, joins, aggregations. {A}Per module.{E}", "Plus what each one reads, writes and calls.", hl="Demo"),
        still("Poll", f"Where do your {A}business rules{E} live?", sticker='Poll: "Procs / App code / Both, sadly"'),
        still("Tomorrow · 19:30 IST", f"Inherited a SQL Server? {A}Read it in this order.{E}", when="20:30"),
    ]),
    ("2026-12-23", "Wed", "C4 goes live 19:30", [
        still("Step 1 of 6", f"What's on it: {A}databases and their files.{E}", "Step 2 is the lineage map. The other four are tonight."),
        still("Question", f"What's the first thing you check on a server {A}you've inherited?{E}", sticker='Question box: "First thing you check on an inherited server?"'),
        share("C4", "Save it for your first week on a new database.", "after 19:30"),
    ]),
    ("2026-12-24", "Thu", "", [
        still("Honest gap", f"Agent jobs and triggers {A}aren't in v1.{E}", "Check those by hand.", hl="Limits"),
        still("Poll", f"Triggers in your database?", sticker='Poll: "A few / Lots / No idea"'),
        still("Saturday · 18:30 IST", f"Two commands. {A}One HTML file.{E} No server.", when="20:30"),
    ]),
    ("2026-12-25", "Fri", "light day", [
        still("Two commands", f"scan writes lineage.json. {A}render writes one HTML file.{E}", hl="Install"),
        still("Quiz", f"What can that HTML page {A}connect to?{E}", sticker='Quiz: Your server / A CDN / Nothing (correct)'),
    ]),
    ("2026-12-26", "Sat", "R6 goes live 18:30", [
        clip("r6", 14.2, 18.4, f"connect-src 'none'. {A}The page makes no requests.{E}"),
        share("R6", "One file. Opens offline. Comment LINEAGE for the repo.", "after 18:30"),
        still("Question", f"Where would you {A}attach this file?{E}", sticker='Question box: "Where would you attach it?"', when="20:30"),
    ]),
    ("2026-12-27", "Sun", "C5 goes live 18:30", [
        still("Before you trust a scan", f"ok, partial, failed. {A}Read the issues first.{E}", hl="Limits"),
        still("Quiz", f"Dynamic SQL built at run time {A}gets marked:{E}", sticker='Quiz: ok / partial (correct) / failed'),
        share("C5", "Save this for your first scan.", "after 18:30"),
    ]),
    # week 4
    ("2026-12-28", "Mon", "", [
        still("Tomorrow · 19:30 IST", f"23 objects, {A}written to be ugly.{E}", "Each one has an expected answer in the repo."),
        still("Poll", f"Worst T-SQL feature {A}to inherit?{E}", sticker='Poll: "Cursors / MERGE / Dynamic SQL"'),
    ]),
    ("2026-12-29", "Tue", "R7 goes live 19:30", [
        clip("r7", 15.2, 19.0, f"20 ok, 2 partial, 1 failed. {A}And it says why.{E}", hl="Limits"),
        still("Question", f"What should I add to {A}the ugly schema{E} next?", sticker='Question box: "What should I add to the ugly schema?"'),
        share("R7", "Comment LINEAGE for the repo.", "after 19:30"),
    ]),
    ("2026-12-30", "Wed", "C6 goes live 19:30", [
        still("Not in v1", f"Triggers. SSIS. Agent jobs. {A}Column lineage through expressions.{E}", hl="Limits"),
        still("Poll", f"Which gap should {A}go first?{E}", sticker='Poll: "Triggers / Agent jobs / SSIS / Column-level"'),
        share("C6", "Follow for updates as items come off the list.", "after 19:30"),
    ]),
    ("2026-12-31", "Thu", "", [
        still("Catch up", f"Missed a post? {A}It's in the highlights.{E}", "Demo · Permissions · Limits · Install"),
        still("Question", f"What did you inherit this year that {A}nobody documented?{E}", sticker='Question box: "What did you inherit that nobody documented?"'),
        still("Saturday · 18:30 IST", f"Your laptop, {A}your file.{E}", when="20:30"),
    ]),
    ("2027-01-01", "Fri", "light day", [
        still("Privacy", f"No telemetry. {A}No update checks.{E}", hl="Install"),
        still("Poll", f"Do you know if your tooling {A}phones home?{E}", sticker='Poll: "Yes / No / No idea"'),
    ]),
    ("2027-01-02", "Sat", "R8 goes live 18:30", [
        clip("r8", 7.2, 11.4, f"share asks first. {A}The default answer is No.{E}", hl="Install"),
        share("R8", "Nothing leaves your machine unless you run share. Comment LINEAGE for the repo.", "after 18:30"),
        still("Quiz", f"Default visibility when you {A}share a file?{E}", sticker='Quiz: Public / Private (correct) / Your org', when="20:30"),
    ]),
    ("2027-01-03", "Sun", "C7 goes live 18:30", [
        still("How to run it", f"Not on PyPI yet. {A}uv tool install from GitHub.{E}", "Python 3.12+, ODBC Driver 17 or 18.", hl="Install"),
        still("Question", f"What's stopped you from {A}trying it?{E}", sticker='Question box: "What\'s stopped you from trying it?"'),
        share("C7", "3 steps on your own SQL Server. Save it.", "after 18:30"),
    ]),
]

DEFAULT_WHEN = ["12:30", "12:35", "20:30"]
CSS = (W1 / "stills.html").read_text().split("<style>")[1].split("</style>")[0]
FOOT = '<div class="foot"><span>@noesis.18</span><span>Noesis Lineage</span></div>'


def section(f):
    p = f'<p>{f["p"]}</p>' if f["p"] else ""
    space = '<div class="space"></div>' if f["sticker"] else ""
    return f'<section><div class="k">{f["kicker"]}</div><h2>{f["h2"]}</h2>{p}{space}{FOOT}</section>\n'


def doc(body, extra=""):
    return f'<!DOCTYPE html><html><head><meta charset="utf-8"><style>{CSS}{extra}</style></head><body>\n{body}</body></html>'


if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir(parents=True)
stills, clips = [], []
for date, dow, _, frames in DAYS:
    d = OUT / f"{date}-{dow.lower()}"
    d.mkdir()
    for i, f in enumerate(frames, 1):
        f.setdefault("when", None)
        f["when"] = f["when"] or DEFAULT_WHEN[min(i - 1, 2)]
        if f["kind"] == "copy":
            f["file"] = f'{i}-{f["name"]}'
            shutil.copy(W1 / f["name"], d / f["file"])
        elif f["kind"] == "still":
            f["file"] = f"{i}.jpg"
            stills.append((d / f["file"], f))
        elif f["kind"] == "clip":
            f["file"] = f"{i}.mp4"
            clips.append((d / f["file"], f))

(SCRATCH / "ms-stills.html").write_text(doc("".join(section(f) for _, f in stills)))
ov = "".join(f'<section class="ov"><h3>{f["text"]}</h3></section>\n' for _, f in clips)
(SCRATCH / "ms-ov.html").write_text(doc(ov, "body{background:transparent}"))
shoot = str(MEDIA / "tools/shoot-story.js")
tmp = SCRATCH / "ms"
if tmp.exists():
    shutil.rmtree(tmp)
tmp.mkdir()
subprocess.run(["node", shoot, str(SCRATCH / "ms-stills.html"), str(tmp), ",".join(f"s{i}" for i in range(len(stills))), "1920"], check=True)
subprocess.run(["node", shoot, str(SCRATCH / "ms-ov.html"), str(tmp), ",".join(f"o{i}" for i in range(len(clips))), "240", "1"], check=True)
for i, (dst, _) in enumerate(stills):
    shutil.move(tmp / f"s{i}.jpg", dst)
for i, (dst, f) in enumerate(clips):
    fc = "color=c=0x0A0D12:s=1080x1920:r=30[bg];[0:v]crop=1080:1080:0:500[m];[bg][m]overlay=0:480:shortest=1[a];[a][1:v]overlay=0:240,format=yuv420p"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(f["t0"]), "-to", str(f["t1"]), "-i", str(R[f["src"]]),
                    "-i", str(tmp / f"o{i}.png"), "-filter_complex", fc, "-an", "-c:v", "libx264", "-crf", "18",
                    "-movflags", "+faststart", str(dst)], check=True)

lines = [
    "# Manual stories · 2026-12-07 to 2027-01-03",
    "",
    "PostZen free plan = 20 posts/month. Those 20 are: 15 feed posts (R1-R8, C1-C7) + 5 story frames",
    "(Mon 12-07 12:30/12:31, Tue 12-08 12:30, Wed 12-09 12:30/20:30). Everything below is posted by hand.",
    "",
    "How: open the day's folder on your phone, post frames in number order at the time shown (IST).",
    "Sticker frames: upload the image, then add the sticker in the empty space under the text.",
    "Share frames: open the live post > share > Add to story, then type the text shown.",
    "After every sticker: reply by DM to people who answered or voted. They acted first.",
    "",
]
for date, dow, note, frames in DAYS:
    lines.append(f"## {dow} {date}" + (f" · {note}" if note else ""))
    for i, f in enumerate(frames, 1):
        if f["kind"] == "share":
            what = f'share {f["post"]} to story, type: "{f["text"]}"'
        else:
            what = f'`{date}-{dow.lower()}/{f["file"]}`'
            if f.get("sticker"):
                what += f' + {f["sticker"]}'
        extra = f' · Highlight: {f["hl"]}' if f.get("hl") else ""
        lines.append(f'{i}. {f["when"]} · {what}{extra}')
        if f.get("note"):
            lines.append(f'   - {f["note"]}')
    lines.append("")
(OUT / "POSTING.md").write_text("\n".join(lines))
print(json.dumps({"days": len(DAYS), "stills": len(stills), "clips": len(clips),
                  "copied": sum(f["kind"] == "copy" for _, _, _, fr in DAYS for f in fr),
                  "shares": sum(f["kind"] == "share" for _, _, _, fr in DAYS for f in fr)}))
