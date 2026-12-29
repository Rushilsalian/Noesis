# Spec: PlayNoesis master plan (animation, UI and conceptual understanding)

> Status: APPROVED 2026-12-29 (defaults in section 13) · P0 implemented on `fix/playnoesis-p0` · Date: 2026-12-29
> Scope: `apps/playnoesis` only. No database, auth, API or server work.
> Baseline: `main` @ `b9446a2`; 22/22 PlayNoesis unit tests pass.

## 1. The short version

PlayNoesis looks good but teaches less than it seems to. Players can win most of it without understanding lineage or tenant isolation, and the animation decorates events rather than explaining them.

The plan changes one thing at the core: **every animation shows a cause, and every win requires a prediction that only makes sense if you understood it.** Everything else (motion system, mobile, performance, sound, new levels) supports that.

Order of work: fix what is broken (P0), build the stage and motion system (P1), rebuild Lineage (P2) and Embed (P3) around concepts, add mastery and replay (P4), polish and launch (P5). P0 to P3 are the core; P4 and P5 can be cut without weakening it.

## 2. What is wrong today

Found by playing the dev build at 1366×768 and 390×844, reading the code, and simulating lazy strategies.

### 2.1 Conceptual problems

| # | Problem | Evidence |
|---|---|---|
| C1 | **The Lineage spill can be won without reading the map.** Reports carry an `RPT` badge, and shielding only the badged nodes saves everything. | Simulation: Kirana Mart 3/3, CityCare 3/3, FinLedger 4/5 |
| C2 | **The blind round is not blind.** The same badges show there, so "without Lineage" is as winnable as "with Lineage" on levels 1 and 2. This undercuts the product's main argument. | `isOutput` in `spill-board.tsx` ignores `fog` |
| C3 | **Embed is label matching.** Each card says "stops: Tenant tamper", and the wave intel says "Counter it with a signed token". | Playing the printed answers wins all 3 levels with 0 attacks through |
| C4 | **The Embed picture is wrong.** Attacks and rows share one pipe from the database to the dashboards. Really, a *request* travels towards the database and *rows* travel back. Token, origin and tenant checks act on the request, before any row exists. | `defender-board.tsx` geometry |
| C5 | **The hunt gives away the answer.** Innocent nodes say "Nothing here explains the incident"; the culprit says "Suspicious rule: repair it". The player never judges evidence. | `hunt-board.tsx` |
| C6 | **Wrong answers teach nothing.** A wrong rule costs 8 seconds, with no reason given. | `pick()` in `hunt-board.tsx` |
| C7 | **Failure is celebrated.** After wave 1 leaks customer data, the next screen fires confetti and says "Wave 1 cleared". | `WaveBanner`, `!first` |
| C8 | **Explanations arrive as text after the action**, away from the thing they explain. | `RoundOverlay` intel box |
| C9 | **Good teaching content is written but never used:** tables with no tenant column, patient names on rows, orphan tables, parser blind spots. | `tables` only feeds a count; `subject`, `orphans()` and `blindspots()` have no callers |
| C10 | A "shield" has no real-world meaning, so the skill does not transfer to work. | No text explains it |

### 2.2 UI and animation problems

| # | Problem | Evidence |
|---|---|---|
| U1 | **The board does not fit the screen.** On a 768 px laptop the Kirana map alone is 791 px high and FinLedger about 950 px, and the header, HUD and incident card sit above it. | Measured / computed at 1230 px board width |
| U2 | **Embed's cards and board are never visible together.** The tray starts at 975 px on a 768 px screen, so placing a module means scrolling. | Measured |
| U3 | **Lineage is unplayable on a phone.** Object names render at about 3.4 to 4 px, and the caption box covers the first rows of nodes. The header overflows too. | Computed and screenshot, 390 px |
| U4 | **Slow phones get slow motion.** Frame time is capped at 50 ms, so below 20 fps the clock itself slows. FinLedger round 1 had not finished after 60 s at 4× CPU throttle. | `use-frame.ts`; dev build |
| U5 | **Every frame re-renders the whole board** through React state. Kirana, the smallest graph, ran at 38 fps on a desktop. | Dev build; production baseline is task P0.1 |
| U6 | **Phases cut instead of flowing.** Intro, rounds and debrief swap instantly. The grid-to-map glide is the best moment in the game and passes in about 1.3 s while a timer pressures the player. | `lineage-game.tsx` |
| U7 | **One set of effects for everything.** Pulse, pop and blink are used for danger, selection, hints and decoration alike. Blinking the ▶ also leaves a hole in the main button. | `globals.css` |
| U8 | **Layout jumps.** The Embed wave banner mounts above the board and pushes it down between waves. | `defender-board.tsx` |
| U9 | **Reduced motion is partial.** CSS loops stop, but packets, rows and bursts still fly. | `useReducedMotion` is not used |
| U10 | **Long passive stretches, no pause.** About 20 s of watching in the first Lineage round if you do nothing; 58 to 90 s of waves in Embed with no speed control. | Measured / simulated |

### 2.3 Broken or stale

- "Next level" goes to the level list, not the next level.
- Losing an Embed wave restarts from wave 1. A lost Lineage spill cannot be retried.
- The viewer link still uses `app.usenoesis.dev/lineage`, which only redirects; it should be `lineage.usenoesis.dev`.
- The install command builds from GitHub. `noesis-lineage` is on PyPI, so it should be `uvx noesis-lineage`.
- `playnoesis.usenoesis.dev` did not respond when checked, so the site appears not to be deployed.
- There are no end-to-end tests for this app.

## 3. Principles

1. **Motion explains.** Each animation answers "what caused this?" If it does not, it is cut or made quieter.
2. **Predict, then watch.** The player commits to an answer before the simulation runs. Being wrong and seeing why is the lesson.
3. **Same scene, one change.** "Without" and "with" the product differ by exactly one thing, so the difference is the product.
4. **Understanding is untimed.** Time pressure is an optional Expert mode, never the default.
5. **Feedback where you are looking.** Explanations attach to the node, row or rule, not to a box elsewhere.
6. **True to the product.** Every mechanic maps to a real command or guarantee, and the debrief names it.
7. **Private.** Progress stays in the browser. No analytics are added.

## 4. What players should understand

Each concept has a wrong belief to break, a visual that breaks it, and a check the player cannot pass by guessing.

### 4.1 Lineage Detective

| Concept | Wrong belief | Animation that shows it | Check | Real tool |
|---|---|---|---|---|
| L1 Dependencies are invisible in a name list | "I can tell from the names" | Names grid; arrows appear only as damage arrives, unannounced | Mark what will break, blind; score is shown honestly | `scan` |
| L2 Impact is transitive | "Only direct readers are affected" | Ripple moves one hop at a time with a hop counter; indirect hits marked "2 hops away" | Mark everything that breaks before the ripple runs | `impact` |
| L3 Choke points | "Protect the reports" | One shield dims a whole subtree; shielding a report leaves the tables above it red | Protect everything, including tables, with the fewest shields | `render` (map) |
| L4 Direction | "Everything connected is affected" | Upstream and downstream light in different colours and directions | Sort nodes: cause, affected, unrelated | viewer |
| L5 Edge kinds | "An arrow is an arrow" | Reads, writes, calls and foreign keys each have their own line and packet; nothing travels on a foreign key | Spot the connected table that stays clean | viewer |
| L6 Column-level impact | "Renaming a column breaks every reader" | Zoom into a table: a thread runs from one column to the reports that use it; others stay calm | Pick the reports that survive a rename | `impact` |
| L7 Business rules cause wrong numbers | "Wrong report means broken report" | Rows run through the WHERE rule and the UPI rows visibly fall out | Choose the guilty rule from evidence, then the fix | rules in the viewer |
| L8 Blind spots and orphans | "The map is complete" / "Unused means deletable" | Unparsed modules are hatched, with an uncertain halo downstream; orphans drift to a side shelf | "What can't we be sure about?" and "Safe to archive, or ask first?" | parse status, `unused` |

A **shield** gets a real meaning, stated once and shown on the node: *pause this job and keep serving yesterday's good copy.*

### 4.2 Embed Architect

| Concept | Wrong belief | Animation that shows it | Check | Real guarantee |
|---|---|---|---|---|
| E1 Request in, rows out | "Data flows to the dashboard" | A request capsule travels left to the database, collecting stamps; rows travel back | Put the stages in order | request pipeline |
| E2 One missing filter leaks | "Our queries are careful" | The WHERE clause is absent; another clinic's *named* (fictional) patient appears on screen | Point at the row that should not be there | tenant filter |
| E3 Who decides the tenant | "The front end sends the ID" | Editing `?clinic=102` changes an unsealed request; on a signed one the edit breaks the seal and it is rejected | Choose where `tenantValue` comes from: URL, page or server session | signed token |
| E4 Stolen token | "Signed means safe" | A copied token works, then its ring runs down and the next use fails | Predict which replay works: minute 2 or minute 20 | tokens last at most 15 minutes |
| E5 Allowed origins | "A valid token works anywhere" | The same token is accepted on one site and refused on another | Build the allowlist for ShipLog's subdomains | allowed origins |
| E6 Database limits | "The app layer is enough" | A write hits the read-only wall; a 40M-row query is cut off as the timer closes | Pick the layer that stops each one | read-only user, timeout, row cap |
| E7 Tables without a tenant column | "Every table has the ID" | `payment_lines` arrives unlabelled; joining `invoices` colours each row by clinic | Choose the join that gives it an owner | dataset with a tenant column |
| E8 Defence in depth | "One control covers everything" | Remove one layer and replay the same request | Match each failure to the missing layer | all of the above |

### 4.3 Coverage by level

| Level | Difficulty | Concepts |
|---|---|---|
| Kirana Mart | Easy | L1, L2, L3, L7 |
| CityCare | Medium | L4, L5, L7, L8 |
| FinLedger | Hard | L3 (no spare shields), L6, L7, L8 |
| ClinicFlow | Easy | E1, E2, E3, E7 |
| SchoolDesk | Medium | E3, E4, E6, E7 |
| ShipLog | Hard | E4, E5, E6, E8 |

## 5. The new level loop

| Beat | Player does | Screen does |
|---|---|---|
| 1. Incident | Reads one sentence and sees the broken number | Camera moves from the dashboard to the database |
| 2. Predict (blind) | Marks what they think will happen, no timer | Names only, no report badges |
| 3. Watch | Presses run; can pause, step and change speed | Cause and effect play out one hop at a time |
| 4. Compare | Sees prediction against reality | Correct, missed and false alarms marked in place |
| 5. Reveal | Runs the real command | The grid glides into the map, slowly, with nothing competing |
| 6. Solve | Same incident again, now with the tool | Same scene, one change |
| 7. Explain | Answers one "why" question | The answer replays the exact moment on the board |
| 8. Transfer | Tries a small unseen graph or request | No hints |
| 9. Execute | Copies the real command or code | Each line links to the moment it matched |

**Scoring.** Solving is worth 50%, prediction accuracy after the reveal 30%, transfer 20%. The blind round never costs XP. Hints cost a little XP but never block. Retry restarts the current beat, not the level.

**Winning conditions fixed.** C1 is solved by counting corrupted *tables* as well as reports, and by adding levels where shielding reports is not enough. A test runs the lazy strategies from section 2 and fails if one earns 3 stars.

## 6. Motion system

### 6.1 Vocabulary: one meaning per movement

| Movement | Means | Never used for |
|---|---|---|
| Travel along an edge | Data or a request moving | Decoration |
| Ripple, one hop at a time | Impact spreading | Loading |
| Glide between positions | The same object, seen differently | Entrances |
| Slow breathing outline | You can act here | Danger |
| Fracture and drop | Rejected or filtered out | Lost points |
| Short shake | Your last action was wrong | Attacks |
| Dim | Not relevant now | Disabled controls |
| Burst (confetti) | A level finished, once | Rounds, or anything after a leak |

Danger is shown by colour, icon and pattern together, never by blinking.

### 6.2 Tokens

Game tokens in `globals.css`, beside the shared `--duration-*` values:

| Token | Value | Use |
|---|---|---|
| `--pn-tap` | 100 ms | Press, select |
| `--pn-ui` | 200 ms | Panels, tooltips |
| `--pn-move` | 450 ms | Node state, detective step |
| `--pn-scene` | 700 ms | Phase change, camera |
| `--pn-reveal` | 2200 ms | Grid to map, staggered by layer |
| `--pn-hop` | 900 ms | One hop of impact at 1× |

Easing uses `--ease-standard`, plus one overshoot curve for objects landing in place. Exits take about 70% of the entrance time.

### 6.3 Signature moments

These get the polish time, in this order:

1. **The scan.** A scan line crosses the names grid. Each object lifts, sorts into its layer and settles, then edges draw from source to report. Untimed, skippable, replayable.
2. **The ripple.** Impact moves hop by hop with a counter; the path back to the cause stays lit.
3. **The filter.** Rows pour through a WHERE rule and the dropped ones pile up beside it, with a total. Repairing the rule lets the pile flow back and the KPI climbs with it.
4. **The seal.** An edited request visibly breaks its token seal and never reaches the database.
5. **The wrong patient.** A row with another clinic's patient lands on the dashboard; everything stops for a beat.
6. **The before and after.** The debrief replays blind and solved runs side by side.

### 6.4 Reduced motion

A separate design, not a switch-off: the same simulation advances in still steps (Next / Back), with numbered hops and a text log. All concepts must be learnable this way. It is also offered as "Step by step" to everyone.

### 6.5 Sound

Off by default, one toggle in the header, remembered. About eight short sounds generated with Web Audio (no files, no dependency). Sound never carries information that is not also visible.

## 7. UI

- **One-screen stage.** Header, HUD, board and tray fit in `100dvh` at 1366×768. The incident brief collapses to one line after the player starts.
- **Board camera.** Fit to view by default, then pan and zoom to what matters. Level labels never render below 11 px.
- **Phone (390 px).** Lineage becomes a vertical layer list with the selected node's neighbours expanded, using the same simulation and rules. Embed's pipeline runs top to bottom, with modules in a bottom tray. Touch targets are at least 44 px.
- **Embed trays** sit beside the board on desktop, with drag and drop plus tap-to-place and keyboard placement.
- **Inspector** in a fixed place: what it is, its rules, why it is affected.
- **Run controls:** play, pause, step, 0.5× / 1× / 2×.
- **Home page:** the hero becomes a 15-second playable graph: tap a node and see what breaks. It replaces the decorative one.
- **Level map:** levels and concepts as a small lineage graph, so progress teaches the metaphor.
- **Copy:** plain sentences on the board, SQL only where it is evidence, and a tap-to-define glossary (procedure, view, tenant, token).
- **Tone:** no celebration after a leak. It says: "3 patients' records reached the wrong clinic."

## 8. Architecture

The simulations are already pure functions, and that stays.

| Piece | Location | Notes |
|---|---|---|
| Fixed-step clock | `lib/game/clock.ts` | Accumulates real time in fixed 1/60 s steps with a catch-up limit; supports pause, step and speed. Fixes U4 |
| Seeded randomness | `lib/game/random.ts` | Same seed, same run, so runs can be replayed and tested |
| Level flow | `lib/game/flow.ts` | One reducer for the beats in section 5, shared by both modes |
| Timeline | `lib/game/timeline.ts` | Records events (hop, block, leak) for replay, step mode and the text log |
| Stage | `components/game/stage/*` | Layout, camera, run controls, inspector |
| Moving layer | `components/game/stage/actors.tsx` | Packets and rows move through refs, not React state; nodes are memoised. Fixes U5 |
| Impact logic | `lib/lineage/impact.ts` | Prediction scoring, hop distance, column threads |
| Request logic | `lib/embed/request.ts` | Replaces `defender.ts`: request → origin → token → tenant → limits → rows |
| Questions | `lib/*/checks.ts` | Typed; every wrong option must carry a reason |
| Progress v2 | `lib/game/progress.ts` | Adds concept mastery; reads and converts `playnoesis-progress-v1`, so nobody loses XP or stars |

**Dependencies: none added.** CSS, the Web Animations API and SVG cover this. Phase changes use the browser's View Transitions where available and a plain fade elsewhere. If P1 shows that pan/zoom or drag needs a library, that is a separate decision with a note in the PR.

## 9. Phases

Each phase is its own branch and PR, and ships on its own.

### P0 Repair
1. Record a production-build baseline: fps on Kirana and FinLedger, JS size, LCP, CLS.
2. Hide report badges in the blind round (C2); remove confetti after leaks (C7).
3. Fixed-step clock with pause (U4). Pause when the tab is hidden.
4. Fix the header overflow, the caption covering nodes, "Next level", retry, and stale links and install command.
5. Give every wrong rule option a reason (C6).
6. Add `apps/playnoesis/e2e` with one full run per mode.

**Done when:** the lazy-strategy test exists (failing cases listed as known), both full runs pass, and FinLedger takes the same time at 4× throttle as at 1×, within 5%.

### P0 results (2026-12-29)

Production build, headless Chromium, 1366×768. Headless fps is only comparable with itself.

| Level | CPU | Blind round before → after | fps before → after |
|---|---|---|---|
| Kirana Mart | 1× | 20.5 → 20.5 s | 32 → 30 |
| Kirana Mart | 4× | 20.6 → 20.1 s | 25 → 26 |
| FinLedger | 1× | 27.1 → 26.6 s | 29 → 31 |
| FinLedger | 4× | 27.4 → 26.9 s | 24 → 25 |

- U4 as first reported came from the dev build; production already held time at 4× throttle.
- JS chunks: 729 KB → 756 KB.
- Found during P0: the AML rule in FinLedger puts `SUM() OVER` inside `WHERE`, which is invalid T-SQL. Fix in the P2 hunt rebuild.

### P1 Stage and motion
1. Motion tokens and vocabulary; remove effects that break section 6.1.
2. Stage, camera, run controls, ref-driven moving layer.
3. Phase transitions; no layout jumps.
4. Phone layouts for both modes.
5. Step-by-step mode, also used for reduced motion.
6. The scan moment (6.3, item 1).

**Done when:** everything fits at 1366×768 without scrolling; labels are at least 11 px at 390 px; CLS is under 0.05 during play; production runs at 55+ fps on desktop and 30+ fps at 4× throttle.

### P2 Lineage around concepts
1. Predict, run, compare loop with hop-by-hop ripple (L1, L2).
2. Spill scoring over tables and reports, and the shield's real meaning (L3).
3. Direction and edge kinds (L4, L5).
4. Hunt rebuilt on evidence: sample rows at each node, no giveaway text, accuse a rule, then repair it (L7).
5. Column threads (L6), blind spots and orphans (L8).
6. Three transfer puzzles.

**Done when:** no lazy strategy earns 3 stars; every concept in 4.3 has a check; every wrong option explains itself.

### P3 Embed around the request
1. Request pipeline replaces the shared pipe (E1).
2. Leak scene with named rows, and tables without a tenant column (E2, E7).
3. Token seal, expiry and origins (E3 to E5).
4. Database limits and remove-a-layer replay (E6, E8).
5. Remove "stops: X" labels; the player sees the raw request and works out the layer.
6. Three transfer puzzles.

**Done when:** as P2, and the security reviewer confirms every claim matches what Embed enforces.

### P4 Mastery and replay
1. Concept mastery on the level map and debrief, with "practise this" links.
2. Expert mode: timers, fewer hints, separate best score.
3. Daily incident: a small puzzle from the date seed, no server.
4. Share card drawn in the browser (score and pattern only).
5. Before-and-after replay in the debrief.

### P5 Polish and launch
1. Sound, home-page playable hero, glossary.
2. Full accessibility, visual and copy audit.
3. Playtest (section 10), then fix what it finds.
4. Deploy, domain, social images, link from the main site.

## 10. How we know it worked

| Question | Measure | Target |
|---|---|---|
| Did they learn it? | Five people new to the product answer six questions before and after one level per mode | Average rises from baseline to at least 5/6 after |
| Does it transfer? | First-try pass on transfer puzzles, in the playtest | At least 70% |
| Can they explain it? | "What does Lineage do?" in their own words | 4 of 5 mention hidden dependencies or impact |
| Is it smooth? | P1 performance numbers | Met on production |
| Is it usable by all? | Keyboard-only, reduced-motion and phone runs | Every level completable |

Results come from watching people, because the app promises that progress stays in the browser.

**Automated tests:** unit tests for clock, flow, impact, request and progress conversion; lazy strategies per level; every level solvable; every wrong option has a reason; every concept covered. End-to-end at 390, 768 and 1366 px, by keyboard, and with reduced motion.

## 11. Out of scope

- Accounts, leaderboards, server storage and analytics.
- 3D or a game engine; the subject is a graph, and SVG stays accessible.
- A GitQL mode, until its patent position is settled.
- An Atlas or Lab mode, since those are not core products.

## 12. Risks

| Risk | Answer |
|---|---|
| It becomes a lesson and stops being fun | Keep text under 25 words a beat; playtest at the end of P2, not only P5 |
| Phone layout doubles the work | One simulation and flow, two renderers; no phone-only rules |
| Game claims drift from the product | Commands and limits are checked against the CLI and `packages/shared` in tests |
| Returning players' scores change meaning | Old bests are kept and shown as "Classic"; new scores start fresh |

## 13. Decisions needed

Work proceeds on the bold default unless changed.

1. Timers: **untimed by default, Expert mode in P4** / keep timers.
2. Embed: **rebuild around the request** / keep tower defence and only fix the labels. The first costs more but fixes a wrong mental model.
3. Phone: **fully playable** / "best on desktop" notice.
4. Launch: **deploy after P3** / deploy after P0 and improve in public.

## 14. Working rules

- Gameplay changes go beyond the "UI must not alter behaviour" rule in `CLAUDE.md`; approving this spec approves them for `apps/playnoesis` only.
- UI phases use the `impeccable` skills as `CLAUDE.md` asks. They were not available in the session that wrote this plan.
- Colours come from `@noesis/ui` tokens only. All companies and people stay fictional.
- Each phase ends with `/gate` and a handoff.
