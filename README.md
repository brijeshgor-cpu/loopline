# Loopline

**Connect. Clear. Repeat.** A minimal, mobile-first colour-connecting puzzle game in plain HTML, CSS and JavaScript
(ES modules, no build step, no dependencies, no accounts, no purchases).

Drag across neighbouring dots of the same colour to clear them. Close a loop (a square is the smallest) to clear a whole colour, and the new dots that drop in are other colours (Colour Loop),
loop around other dots to clear them too (Capture Loop), or close two loops in one gesture (Double Loop).

## Run it

Any static server works (ES modules need http, not `file://`):

```sh
python3 -m http.server 8000      # then open http://localhost:8000
```

GitHub Pages: push the folder and enable Pages on the branch root. The service worker (`sw.js`) caches the app for
offline play after the first load, and `manifest.webmanifest` makes it installable (Add to Home Screen on iPhone/iPad).

## Test and balance

```sh
node --test tests/*.test.mjs     # 40 tests: rules, loops, mechanics, gravity, scoring, undo, saves, input, generator
node sim/precompute.mjs          # regenerate data/levels.json (calibration) and data/precision.json (puzzle targets)
node sim/balance.mjs             # 11,600-board robustness check + strategy simulations → docs/BALANCE.md
```

## Modes

| Mode | What it is |
|---|---|
| Classic | Generated levels with objectives, move allowances, stars and Golden Loop awards; mechanics introduced gradually with a coach card. |
| Daily Loop | One deterministic puzzle per day (same board and refills for everyone); one official attempt, practice replays, streaks, shareable result. |
| Weekly Challenge | Five puzzles a week, rising difficulty, combined score. |
| Endless | Start with 20 moves; earn moves with loops and long connections (cap 30). The bar rises as the run goes on. |
| Zen | Unlimited moves and undo, adjustable size and colours, optional score, the board recovers itself. |
| Rush | 60 s, 3 min or 5 min; fast animations; Flow resets on basic moves. |
| Precision | 35 fixed boards with no refills; clear them in as few moves as possible. Targets found by the solver. |
| Survival | Consecutive puzzles with three lives for the run. |
| Gravity | 60 levels where gravity turns on a published schedule. |

## Code map (`js/`)

| File | System |
|---|---|
| `rng.js` | Seeded RNG (one uint32 of state: saved, undone and replayed exactly) |
| `board.js` | Board state, adjacency, gravity engine, refill, deadlock detection, shuffle |
| `path.js` | Connection validation, backtracking, loop detection, enclosure detection (polygon ray casting) |
| `resolve.js` | Applying a move: clears, ice, locks, stones, pulse and linked chains, drops, colour shifts, gravity shifts |
| `scoring.js` | Base scores, loop multipliers, Flow Streak |
| `objectives.js` | Objective types and tracking |
| `generator.js` | Procedural levels for every mode (versioned: `GEN_VERSION`) |
| `solver.js` | Candidate moves, strategies (random, longest, casual, objective, loop, lookahead, strategic), simulation, fixed-board search, hints |
| `calibrate.js` | Difficulty engine: move allowances and stars from simulations; validates and sizes each level |
| `game.js` | A game session: mode rules, undo, shuffle, save state |
| `render.js` | Canvas renderer and animation controller |
| `input.js` | Gestures: drag (touch, mouse, stylus), tap-to-connect, keyboard |
| `storage.js`, `achievements.js` | Versioned saves, statistics, achievements, theme unlocks |
| `audio.js` | Synthesised sound effects and haptics |
| `main.js` | Screens and UI |

See `docs/CHANGELOG.md` for decisions and `docs/BALANCE.md` for the latest simulation results.
