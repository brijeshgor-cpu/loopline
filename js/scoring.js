// Scoring and the Flow Streak.
//
// Order of operations for one move (documented in docs/CHANGELOG.md):
//   1. base = baseScore(distinct dots in the connection)
//   2. loop = base × loop multiplier (Colour ×2, Capture ×3, Double ×4)
//   3. extra = 10 × dots removed by effects outside the path (each dot counted once)
//   4. the Flow Streak updates (a qualifying move raises it first)
//   5. total = round((loop + extra) × Flow multiplier)

import { FLOW, LOOP_MULT, EXTRA_DOT_POINTS } from './constants.js';

// 2→20, 3→30, 4→50, 5→70, 6→90, 7→115, 8→140, 9→170, 10→200, then +35, +35, +40 …
export function baseScore(n) {
  if (n < 2) return 0;
  if (n <= 3) return 10 * n;
  let s = 50;
  for (let m = 5; m <= n; m++) s += 20 + 5 * Math.floor((m - 5) / 2);
  return s;
}

export function qualifies(ev, longThreshold = 5) {
  return ev.len >= longThreshold || ev.type !== 'none' || ev.chains > 0;
}

// decay: 'reduce' (drop one level) or 'reset' (back to Normal).
export function nextFlow(level, ev, decay = 'reduce') {
  if (qualifies(ev)) return Math.min(FLOW.length - 1, level + 1);
  return decay === 'reset' ? 0 : Math.max(0, level - 1);
}

export function moveScore(ev, flowLevel) {
  const base = baseScore(ev.len);
  const loop = base * LOOP_MULT[ev.type];
  const extra = EXTRA_DOT_POINTS * ev.extra;
  const mult = FLOW[flowLevel].m;
  return { base, loop, extra, mult, total: Math.round((loop + extra) * mult) };
}
