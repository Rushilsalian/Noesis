"""Rewrite Instagram-only calls to action for the YouTube Shorts cut (PLATFORM=yt) and the X cut (PLATFORM=x)."""
import os
import re

PLATFORM = os.environ.get("PLATFORM", "ig")
YT = PLATFORM == "yt"
X = PLATFORM == "x"
KW = r"(?:LINEAGE|EMBED|GITQL)"
WHERE = "in the description" if YT else "below"


def say(line: str) -> str:
    if not (YT or X):
        return line
    line = re.sub(rf"^Comment {KW} for the (.+?)\.", rf"The \1 is {WHERE}.", line)
    line = re.sub(rf"^Comment {KW}\. ", f"Link {WHERE}. ", line)
    line = re.sub(rf"^Comment {KW}\.$", f"Link {WHERE}.", line)
    line = re.sub(rf"^Comment {KW}(,?) ", rf"Grab the link {WHERE}\1 ", line)
    line = re.sub(rf"\bComment {KW} for the link\.", f"The link is {WHERE}.", line)
    return line.replace("Follow for", "Subscribe for") if YT else line


def card(text: str) -> str:
    if not (YT or X):
        return text
    return re.sub(rf"^Comment {KW}$", "Link in description" if YT else "Link below", text)


HANDLE = "usenoesis.dev" if (YT or X) else "@noesis.18"
ABR = os.environ.get("ABR", "80k" if X else "160k")
