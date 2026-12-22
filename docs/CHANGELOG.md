# Development changelog

Every update bumps `APP_VERSION` in `js/constants.js` (shown at the bottom of Settings) and the service-worker cache
name in `sw.js`, and gets an entry here.

## v1.3 — 2026-12-22

- Offline: the game now clears only its own older offline copies when it updates, and reads only from its own copy. It no longer deletes the offline copies of other BG Studios apps on the same site. Saves, scores and settings are untouched.

## v1.2 — 2026-12-21

- **No more look-alike colours in the unlockable themes.** Each theme had a green and a teal (or a blue and a violet)
  that were hard to tell apart. Closest pair (ΔE2000) before → after:
  - Ocean 14.4 → 25.3: teal → driftwood brown #9C7236, violet #7C6FD8 → #9A5FC8.
  - Botanical 15.8 → 20.5: teal → blossom pink #E888B0.
  - Retro 16.2 → 24.0: teal → brown #96723C.
  - Midnight 14.1 → 20.4: cyan → apricot #F6904E.
  - Neon 17.8 → 29.3: cyan → neon orange #FF8A1F.
  - Aurora 15.6 → 22.6: teal → amber #DE722A, violet #9B7BEA → #B06FD8.
  - Sunset (23.9) and Clear (22.3, the colour-blind-safe set) already passed and are unchanged.
  - Pastel stays at 17.9 (v1.1): soft colours can't get much further apart (the best possible fifth colour reaches about 19).
  - Monochrome keeps its six greys: they can't be far apart, so it always shows symbols inside the dots.
- No gameplay change.

## v1.1 — 2026-12-21

- **Teal replaced by clay brown (#A07856)** in the default Loopline colours. Teal (#4EA9A5) and sage (#78A995) looked
  like two greens on a phone (colour difference ΔE2000 8.8). The closest pair is now sky and lavender at 20.1; clay is
  21.5 or more from every other colour and stands out on both the light and dark board. Pastel's teal became a
  pastel clay (#BF9A7C) for the same reason (closest pair 8.7 → 17.9). Colour 5 is now called "clay".
- No gameplay change; levels, scores and saves are unaffected.

## v1.0 — 2026-12-21 (generator g1, calibration 2, save format v1)

- **Version number** at the bottom of Settings ("Loopline v1.0 · generator g1"). It goes up with every update; the
  offline cache is renamed with it, so installed copies pick up the new files.
- **Squares work from Level 1.** Closing any loop of one colour (a 2×2 square is the smallest) clears every dot of
  that colour. Before, Colour Loops only unlocked at Level 11, so in Levels 1–10 the line refused to close. A
  "Colour Loop" card explains it on Level 2. Level 11 keeps its loop objective; no level's board or objectives changed.
- **New dots after a loop are other colours.** The dots that drop in to fill the gaps never have the loop's colour
  (when another colour is in play), so the colour really is gone from the board for that move. Plain connections
  refill from every colour as before.
- **Recalibrated** Classic 1–300 and Gravity 1–60 (`data/levels.json`, `cal: 2`). Locally cached calibrations from
  0.1.0 are ignored. Level 1 now gives 12 moves (was 15), Level 2 11 (was 14). Balance after the change: casual
  simulated player completes easy 81%, normal 67%, challenging 40%, hard 43%, expert 38%; 0 impossible boards in 11,600.
  Endless runs last longer with loop play (median 75 moves vs ~40 before) and still none reached the 300-move cap.
- New test: after a square, no dot of that colour comes back in the refill (50 seeds).

## 0.1.0 — 2026-12-21 (generator g1, save format v1)

First playable build covering the brief's phases 1–4 and most of phase 5.

### Technical decisions
- **Rendering: Canvas 2D.** One canvas, drawn on demand (only animates while something moves). Positions are kept in
  cell units so resizing never breaks an animation. Chosen over SVG/DOM for smooth 60 fps line drawing on large boards.
- **Input: pointer events** (touch, mouse, stylus) with pointer capture. Each move is sampled along the straight line
  from the previous point (every 0.18 × cell) and coalesced events are read, so a fast swipe never skips a dot. A
  diagonal jump inserts the shared neighbour when that is legal. Tap-to-connect and keyboard modes use the same rules.
- **Loops:** the gesture is a sequence of cells. Moving onto the previous dot backtracks; moving onto an earlier dot
  closes a loop (at least four dots, an edge can't be reused). Nothing resolves until release, so the player can carry
  on from the junction into a Double Loop. Enclosure uses ray casting against each loop's polygon of dot centres, with
  a tiny offset so no point sits on an edge.
- **Determinism:** one 32-bit RNG state drives refills. It is saved with every move and restored by undo, so undoing
  and repeating a move gives the same new dots (no re-rolling). Daily puzzles are a pure function of the date.
- **Levels are generated, then validated.** `classicSpec(n)` picks size, colours, shape, obstacles, mechanics and
  objectives from a seeded RNG. `finalize()` plays each level with the simulated player: if it needs fewer moves than the
  target band, colour targets grow; if more, or it can't finish, the hardest objective is reduced or removed (tutorial
  objectives are protected). Results for Classic 1–300 and Gravity 1–60 are precomputed in `data/levels.json`; other
  levels are calibrated in the browser once and cached.
- **No Web Worker yet.** Runtime calibration takes 20–950 ms per uncached level (measured in Node) and only runs for
  levels outside the precomputed table (daily, weekly, survival, Classic 301+). Moving it to a worker is the next step if
  that pause shows up on slow phones.
- **Saves:** one versioned JSON blob in `localStorage` (`v: 1`, with a `migrate()` step for future formats). Sessions
  save after every move and every 5 s; finished games are recorded once by attempt id, so reloading a result never
  double-counts statistics.

### Rules and balance decisions
- **Scoring order:** base(length) × loop multiplier (Colour ×2, Capture ×3, Double ×4), plus 10 per extra dot removed by
  effects (each dot once), then × the Flow multiplier after the streak updates. Classic adds 50 per unused move and 500
  for completing. Values are the brief's provisional ones.
- **Flow Streak:** a move with 5+ dots, any loop or a chain reaction raises it one level (×1 → ×1.5 → ×2 → ×3 → ×4). A
  basic move drops one level in Classic/Daily/Zen and resets it in Endless and Rush. No streak timers.
- **Drop objects (changed after simulation):** the first version only moved drops when the dot directly below cleared.
  Simulations showed drops stuck one row above the exit for 30+ moves (a bottom-row dot rarely gets a partner). Drops now
  also slip past the dot below whenever a dot right next to them clears, and are never placed in the edge columns.
- **Generator bug found by the 11,600-board check:** drop objects were placed after ice and locks and could overwrite
  them, leaving "break 6 ice" objectives with 5 ice on the board (163 boards). Drops are now placed first: 0 failures.
- **Move allowance slack** (× the simulated player's median need) tuned against the casual-player targets:
  easy 1.5 → 1.7, challenging 1.1 → 0.97, hard 1.0 → 0.93, expert 0.92 → 0.76. Normal stays 1.25.
- **Stars:** 2 stars at 75% of a typical score, 3 at 115% and no shuffles (first version was 90%/130%, which gave one star
  for a solid easy-level win).
- **Golden Loop:** first attempt, no hint, undo or shuffle. Tied to the attempt number, so replays can earn stars but
  never a missed Golden Loop.
- **Deadlocks:** Classic, Daily, Weekly, Gravity, Survival, Zen and Rush reshuffle automatically (no move used, not
  counted as assistance). Endless ends. Precision and other fixed boards end.

### Test results (this build)
- `node --test`: 40 tests pass.
- `sim/balance.mjs`: see `docs/BALANCE.md`. Summary: 0 of 11,600 boards without a starting move or with an impossible
  objective; random 4% → casual 62% → greedy 77% → lookahead 88% completion (planning pays); no Endless strategy reaches
  300 moves; ~10% of sampled levels were won only with lucky refills (listed in the report).

### Not done yet (honest list)
- Human playtesting: every difficulty number is from simulated players.
- Puzzle collections (themed sets) and online leaderboards (the share format and stats are ready for them).
- A verified optimum for Precision targets (targets are the best the bounded search found).
- Dot-shape customisation beyond round / square / diamond; more clearing animations.
- Web Worker for runtime calibration; native packaging.
