# 19 · Code ready hai. Ship kyun nahi kiya? (build in public)

**Product:** MCP servers + skills packaging · **Type:** Build in public / honest status · **Target:** 40s · **CTA:** Comment
**Status gate:** true as of 2026-12-10 (`manual_attention.md`). Re-check each item before recording; drop the ones that are done.

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **66 OK** ✅ | #12 The Objection | Tests pass. Still not shipped. 3 reasons. | READY. NOT SHIPPED. |
| 56 OK | #3 Nobody Tells You | Nobody tells you: package ka naam bhi security risk hai. | THE NAME IS A RISK |
| 48 WEAK | #15 The Flop Record | Hamara MCP server 1 naam ki wajah se ruka hua hai. | BLOCKED BY 1 NAME |

## Script

```script
Tests pass. Still not shipped. 3 reasons.
Lineage MCP ke 30 tests pass. Embed MCP ke 19. Skills ke scripts bhi.
Ruka kyun? Teen boring reasons. Boring hi important hai.
Ek: naam. Humara MCP noesis-lineage package pe depend karta hai.
PyPI pe wo naam kisi aur ne le liya, toh uska code tumhare laptop pe. Dependency confusion.
Pehle naam reserve, phir publish.
Do: lockfile. Bina lockfile har install alag ho sakta hai.
Teen: security review ka doosra round. Pehla fail hua tha.
Ship fast, haan. Par users ko risk mein daal ke nahi.
Comment karo: publish se pehle tum kya check karte ho? Mere 3 reasons ke saath.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` cursor hovering over a "Publish" button | **READY. NOT SHIPPED.** |
| 2 | `[SCR]` green test output (counts visible) | 30 ✅ 19 ✅ |
| 3 | `[OTS]` | 3 BORING REASONS |
| 4 | `[SCR]` `pyproject.toml` dependency line `noesis-lineage>=0.1.0rc1` | 1: THE NAME |
| 5 | `[TXT]` diagram: squatted package → your laptop | DEPENDENCY CONFUSION |
| 6 | `[HND]` | RESERVE FIRST |
| 7 | `[TXT]` | 2: LOCKFILE |
| 8 | `[TXT]` "review #1 ❌ → fixes ✅ → review #2 ⏳" | 3: SECOND REVIEW |
| 9 | `[SIL]` | FAST ≠ RECKLESS |
| 10 | `[OTS]` | WHAT DO YOU CHECK? 👇 |

**Fact check:** counts from `manual_attention.md` ("lineage-mcp 30 passed + 1 skipped, embed-mcp 19, skill scripts 4 + 3"); the PyPI name reservation, the missing `uv.lock` and the pending second security review are open items in the same file. If the counts change, update beat 2 from a fresh test run, not from memory.

**Caption seed:** Our MCP servers pass their tests and still aren't published: a package name to reserve, a lockfile to commit, and a second security review. Shipping fast doesn't mean shipping risky.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  108 words  ·  ~39.3s at 165 wpm  ·  target 40.0s
========================================================================
  0:00.0   2.5s  HOOK    Tests pass. Still not shipped. 3 reasons.
  0:02.5   5.1s          Lineage MCP ke 30 tests pass. Embed MCP ke 19. Skills ke scripts bhi.
                         ^ 5.1s on one beat
  0:07.6   3.3s          Ruka kyun? Teen boring reasons. Boring hi important hai.
  0:10.9   3.6s          Ek: naam. Humara MCP noesis-lineage package pe depend karta hai.
  0:14.6   5.5s  MID     PyPI pe wo naam kisi aur ne le liya, toh uska code tumhare laptop pe.
                         ^ 5.5s on one beat
  0:20.0   0.7s          Dependency confusion.
  0:20.7   1.8s          Pehle naam reserve, phir publish.
  0:22.6   3.6s          Do: lockfile. Bina lockfile har install alag ho sakta hai.
  0:26.2   3.6s          Teen: security review ka doosra round. Pehla fail hua tha.
  0:29.8   4.0s          Ship fast, haan. Par users ko risk mein daal ke nahi.
  0:33.8   5.5s  CTA     Comment karo: publish se pehle tum kya check karte ho? Mere 3 reasons ke saath.
                         ^ 5.5s on one beat
------------------------------------------------------------------------
  - Beat(s) 2, 5, 11 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 5-7 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "3, reasons" from the hook. Second watches are free reach.
  - Length is on target (39.3s against 40.0s).
```
