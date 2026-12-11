# EP 02 · Kisne likha? Kyun likha?

**Series:** Legacy ka Bhoot · **Arc:** Problem statement · **Product:** Lineage · **Target:** 45s · **CTA:** Follow for EP 03

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **51 OK** ✅ | #23 The Statistic | 2000 lines. 1 procedure. 0 comments. | 2000 LINES · 0 COMMENTS |
| 30 WEAK | #21 Mid-Sentence Start | ...aur us procedure ka naam tha FINAL_v2_NEW. | FINAL_v2_NEW.sql |
| 52 OK | #3 Nobody Tells You | Nobody tells you: business logic database mein chhupa hai. | THE LOGIC IS IN THE DB |

## Script

```script
2000 lines. 1 procedure. 0 comments.
Problem simple hai. Business ke rules app mein nahi, database mein likhe hain.
Discount kab milega, invoice kab banega, kaun customer active hai.
Sab stored procedures mein. Ek procedure doosre ko call karta hai.
Woh ek table mein likhta hai, jo ek view padhta hai.
Naya developer aata hai, aur mahino tak sirf samajhta rehta hai.
Senior pe har sawaal. Senior ki chhutti cancel.
Aur documentation? Wiki page, last updated 2021.
Kaun kisko padhta hai, kaun kisme likhta hai, kisi ko nahi pata.
Code hai, par naksha nahi.
Agla episode: ek chhota change, teen reports dead. 2000 lines yaad rakhna.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` long code scrolling on monitor | **2000 LINES · 0 COMMENTS** |
| sting | `[TXT]` | LEGACY KA BHOOT · EP 02 |
| 2 | `[OTS]` | RULES LIVE IN THE DB |
| 3 | `[TXT]` three rule cards | DISCOUNT · INVOICE · ACTIVE |
| 4 | `[SCR]` EXEC inside a procedure (dummy SQL) | PROC → PROC |
| 5 | `[TXT]` chain animation | PROC → TABLE → VIEW |
| 6 | `[OTS]` | MONTHS TO RAMP UP |
| 7 | `[HND]` phone buzzing | LEAVE: CANCELLED |
| 8 | `[TXT]` fake wiki stamp | LAST UPDATED: 2021 |
| 9 | `[ZM]` | READS? WRITES? ??? |
| 10 | `[SIL]` | CODE YES. MAP NO. |
| 11 | `[SIL]` | NEXT: 1 CHANGE, 3 DEAD |

## Accuracy notes

- "Months to ramp up" matches the problem statement on the Lineage product page (lineage.mdx).
- Use a dummy procedure for the scroll shot, never real company code.

**Caption seed:** The real business logic of most companies lives in stored procedures. Nobody documents it. Episode 2 of Legacy ka Bhoot.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  106 words  ·  ~38.5s at 165 wpm  ·  target 45.0s
========================================================================
  0:00.0   2.2s  HOOK    2000 lines. 1 procedure. 0 comments.
  0:02.2   4.7s          Problem simple hai. Business ke rules app mein nahi, database mein likhe hain.
                         ^ 4.7s on one beat
  0:06.9   3.6s          Discount kab milega, invoice kab banega, kaun customer active hai.
  0:10.6   4.0s          Sab stored procedures mein. Ek procedure doosre ko call karta hai.
  0:14.6   4.0s          Woh ek table mein likhta hai, jo ek view padhta hai.
  0:18.6   4.0s  MID     Naya developer aata hai, aur mahino tak sirf samajhta rehta hai.
  0:22.6   2.9s          Senior pe har sawaal. Senior ki chhutti cancel.
  0:25.4   2.5s          Aur documentation? Wiki page, last updated 2021.
  0:28.0   4.4s          Kaun kisko padhta hai, kaun kisme likhta hai, kisi ko nahi pata.
                         ^ 4.4s on one beat
  0:32.4   1.8s          Code hai, par naksha nahi.
  0:34.2   4.4s  CTA     Agla episode: ek chhota change, teen reports dead. 2000 lines yaad rakhna.
                         ^ 4.4s on one beat
------------------------------------------------------------------------
  - Beat(s) 2, 9, 11 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 3-5 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "2,000, lines" from the hook. Second watches are free reach.
  - 6.5s under target. Either add 17 words or shoot it short. Short is usually right.
```
