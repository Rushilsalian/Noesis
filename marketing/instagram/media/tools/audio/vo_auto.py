"""Voiceover for the automated Lineage reels, one line per timeline step."""

VO_AUTO = {
    "r2": [
        "Does it handle dynamic SQL? Partly.",
        "SQL inside a string literal gets parsed like normal code.",
        "But SQL built at run time? Nobody can know those tables.",
        "So it's marked partial, with the line number, and the static parts stay on the map.",
        "Encrypted procs can't be read at all, so they're marked failed.",
        "My test schema: twenty OK, two partial, one failed.",
        "Comment LINEAGE and I'll DM you the repo.",
    ],
    "r3": [
        "This proc runs every night.",
        "I didn't open it. I asked the map what's downstream.",
        "It calls four procs. Follow the chain, it's eight.",
        "And those eight write to six tables.",
        "That's the blast radius of one job, before anyone touches it.",
        "Read-only. Comment LINEAGE for the repo.",
    ],
    "r4": [
        "Stop handing out sa so a tool can draw your schema.",
        "Reading procs takes one grant. View definition.",
        "It runs selects on catalog views. Never a write.",
        "Row counts are optional. No flag, no extra grant.",
        "If a tool wants more for a diagram, ask why.",
        "Comment LINEAGE and I'll DM you the repo.",
    ],
    "r5": [
        "Is your proc the only documentation?",
        "This one calculates sales commission.",
        "Rule one: current employees with a quota.",
        "Rule two: only past two hundred fifty thousand in sales.",
        "To get there, it reads four tables and calls two functions.",
        "The scan pulled those rules out.",
        "Comment LINEAGE for the repo.",
    ],
    "r6": [
        "Two commands. One HTML file. Wifi off.",
        "Scan reads your catalog, read-only.",
        "Render turns it into one HTML file.",
        "Open it from disk. No server, nothing to install.",
        "The page blocks every network request.",
        "Comment LINEAGE and I'll DM you the repo.",
    ],
    "r7": [
        "I wrote twenty-three objects to break my own parser.",
        "A cursor over employees. OK.",
        "Two merge statements. OK.",
        "Cross apply into a function. OK.",
        "Twenty of twenty-three parsed clean.",
        "The other three are flagged, not hidden.",
        "Comment LINEAGE for the repo.",
    ],
    "r8": [
        "Your laptop. Your file.",
        "Scan and render never touch the internet.",
        "Share is the only command that uploads.",
        "And it asks first. The default answer is no.",
        "No telemetry. No update checks.",
        "Comment LINEAGE and I'll DM you the repo.",
    ],
}

CUTS = {
    "r2": [0.0, 2.6, 6.0, 9.6, 15.2, 20.6, 24.0],
    "r3": [0.0, 2.2, 6.4, 10.1, 13.2, 18.2],
    "r4": [0.0, 3.0, 6.6, 10.8, 15.0, 18.4],
    "r5": [0.0, 2.3, 5.1, 8.7, 12.5, 18.2, 20.8],
    "r6": [0.0, 2.8, 6.4, 10.2, 14.9, 19.3],
    "r7": [0.0, 3.0, 6.5, 10.2, 13.8, 17.6, 21.6],
    "r8": [0.0, 2.8, 7.0, 11.4, 15.6, 18.4],
}
