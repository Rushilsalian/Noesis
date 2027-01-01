"""Rewrite Instagram-only calls to action for the YouTube Shorts cut."""
import os
import re

PLATFORM = os.environ.get("PLATFORM", "ig")
YT = PLATFORM == "yt"
KW = r"(?:LINEAGE|EMBED|GITQL)"


def say(line: str) -> str:
    if not YT:
        return line
    line = re.sub(rf"^Comment {KW} for the (.+?)\.", r"The \1 is in the description.", line)
    line = re.sub(rf"^Comment {KW}\. ", "Link in the description. ", line)
    line = re.sub(rf"^Comment {KW}\.$", "Link in the description.", line)
    line = re.sub(rf"^Comment {KW}(,?) ", r"Grab the link in the description\1 ", line)
    line = re.sub(rf"\bComment {KW} for the link\.", "The link is in the description.", line)
    return line.replace("Follow for", "Subscribe for")


def card(text: str) -> str:
    if not YT:
        return text
    return re.sub(rf"^Comment {KW}$", "Link in description", text)


HANDLE = "usenoesis.dev" if YT else "@noesis.18"
