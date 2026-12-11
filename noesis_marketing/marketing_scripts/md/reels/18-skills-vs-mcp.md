# 18 · Skill ya MCP? Humne dono banaye (Claude skills explainer)

**Product:** Claude skills `noesis-lineage` + `noesis-embed`, and both MCP servers · **Type:** Explainer · **Target:** 45s · **CTA:** Save
**Status gate:** skills are folders in the repo (`tools/claude-skills/`), installed by copying. Not merged to `main` yet. Fine to post as "how we're building it".

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **60 OK** ✅ | #17 Head To Head | Skill vs MCP. Humne dono banaye. | SKILL vs MCP |
| 40 WEAK | #16 Verbatim Question | Skill aur MCP mein farak kya hai? 30 second mein. | SKILL ≠ MCP. 30 SEC. |
| 52 OK | #3 Nobody Tells You | Nobody tells you: har AI integration ko server nahi chahiye. | NOT EVERYTHING NEEDS A SERVER |

## Script

```script
Skill vs MCP. Humne dono banaye.
Ek hi product ke liye. Skill ek folder hai: SKILL.md, scripts, reference docs.
Claude padhta hai, samajhta hai kab use kare, scripts chalata hai.
Server nahi. Copy karo, shuru.
MCP server chalta hua program hai. Claude ko typed tools deta hai.
Secrets environment mein, rules code mein, har client mein same.
Kab kya? Jaldi shuru, akela dev, Claude Code: skill.
Team, kai AI clients, strict guardrails: MCP.
Embed ke snippets ek jagah se generate hote hain. Skill aur MCP, same code.
Lineage ke liye bhi dono hain.
Save karo. Skill vs MCP ka sawal aaye, ye reel bhejna.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **SKILL vs MCP** |
| 2 | `[SCR]` folder tree: `SKILL.md`, `scripts/`, `references/` | SKILL = FOLDER |
| 3 | `[SCR]` Claude Code picking up the skill | CLAUDE READS IT |
| 4 | `[HND]` `cp -r` command | NO SERVER |
| 5 | `[SCR]` MCP tool list with typed params | MCP = TOOLS + TYPES |
| 6 | `[TXT]` env 🔒, rules in code | SECRETS IN ENV |
| 7 | `[TXT]` left column | FAST + SOLO → SKILL |
| 8 | `[TXT]` right column | TEAM + GUARDRAILS → MCP |
| 9 | `[SCR]` `references/snippets.md` header "generated from embed_snippet" | SAME CODE, BOTH WAYS |
| 10 | `[OTS]` | LINEAGE: BOTH TOO |
| 11 | `[SIL]` | SAVE THIS |

**Fact check:** skill structure and the shared snippet source are from `tools/claude-skills/README.md` ("`noesis-embed/references/snippets.md` is generated from the `embed_snippet` tool, so the skill and the MCP server give the same code"). The "when to use which" lines are general guidance, not a product claim. Typed inputs: the MCP tools validate arguments; check the schema before zooming on it.

**Caption seed:** A Claude skill is a folder Claude reads. An MCP server is a program that gives Claude tools. We built both for Lineage and Embed. Here's when to use which.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  105 words  ·  ~38.2s at 165 wpm  ·  target 40.0s
========================================================================
  0:00.0   2.2s  HOOK    Skill vs MCP. Humne dono banaye.
  0:02.2   5.1s          Ek hi product ke liye. Skill ek folder hai: SKILL.md, scripts, reference docs.
                         ^ 5.1s on one beat
  0:07.3   4.0s          Claude padhta hai, samajhta hai kab use kare, scripts chalata hai.
  0:11.3   1.8s          Server nahi. Copy karo, shuru.
  0:13.1   4.4s          MCP server chalta hua program hai. Claude ko typed tools deta hai.
                         ^ 4.4s on one beat
  0:17.4   3.6s  MID     Secrets environment mein, rules code mein, har client mein same.
  0:21.1   3.3s          Kab kya? Jaldi shuru, akela dev, Claude Code: skill.
  0:24.4   2.5s          Team, kai AI clients, strict guardrails: MCP.
  0:26.9   5.1s          Embed ke snippets ek jagah se generate hote hain. Skill aur MCP, same code.
                         ^ 5.1s on one beat
  0:32.0   2.2s          Lineage ke liye bhi dono hain.
  0:34.2   4.0s  CTA     Save karo. Skill vs MCP ka sawal aaye, ye reel bhejna.
------------------------------------------------------------------------
  - Beat(s) 2, 5, 9 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "mcp, skill, vs" from the hook. Second watches are free reach.
  - Length is on target (38.2s against 40.0s).
```
