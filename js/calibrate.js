// Move allowances and star thresholds from solver simulations.
// The greedy "objective" player stands in for a typical player; the allowance is its usual
// need × a slack factor per difficulty. The factors were tuned with sim/balance.mjs against
// the casual-player completion targets (see docs/BALANCE.md). Human playtesting still decides.

import { simulate } from './solver.js';
import { UNUSED_MOVE_BONUS, LEVEL_COMPLETE_BONUS } from './constants.js';

export const SLACK = { easy: 1.7, normal: 1.25, challenging: 0.97, hard: 0.93, expert: 0.76 };

const quant = (arr, q) => { const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(q * a.length))]; };

export function calibrate(spec, runs = 4) {
  const used = [], raw = [];
  for (let r = 0; r < runs; r++) {
    const res = simulate(spec, 'objective', r + 1, 90);
    used.push(res.status === 'won' ? res.used : 95);
    if (res.status === 'won') raw.push(res.raw);
  }
  const need = quant(used, 0.5);
  const moves = Math.max(10, Math.min(45, Math.round(need * (SLACK[spec.diff] || 1.2))));
  const left = Math.max(0, moves - need);
  const typical = (raw.length ? quant(raw, 0.5) : 1500) + left * UNUSED_MOVE_BONUS + LEVEL_COMPLETE_BONUS;
  const stars = [Math.round(typical * 0.75 / 10) * 10, Math.round(typical * 1.15 / 10) * 10];
  return { moves, stars, need };
}

// Validate a generated level and size it: the simulated player should need roughly
// `lo`–`hi` moves. Too short: grow the colour targets. Too long or not finishable: simplify the
// hardest objective. Returns the final spec with moves and stars.
const HARDNESS = { loop: 5, capture: 6, chain: 4, long: 5, balance: 3, drop: 5, unlock: 2, ice: 1, collect: 0, clear: 0 };
export function needBand(spec) {
  const n = spec.n || 80;
  return [Math.min(16, 7 + Math.floor(n / 18)), 34];
}
export function finalize(spec, runs = 4) {
  let sp = { ...spec, objectives: spec.objectives.map((o) => ({ ...o })) };
  const [lo, hi] = needBand(spec);
  let simplified = 0, best = null;
  for (let t = 0; t < 9; t++) {
    const c = calibrate(sp, runs);
    const res = { ...sp, objectives: sp.objectives.map((o) => ({ ...o })), moves: c.moves, stars: c.stars, need: c.need, simplified };
    if (c.need <= hi) best = res;
    const objs = sp.objectives;
    if (c.need < lo && t < 7 && sp.mode !== 'precision') {
      const grow = objs.filter((o) => o.type === 'collect');
      if (!grow.length) return res;
      const f = Math.min(1.8, Math.max(1.2, lo / Math.max(1, c.need)));
      grow.forEach((o) => { o.n = Math.round(o.n * f) + 1; });
      continue;
    }
    if (c.need <= hi) return res;
    if (t === 8) return best || res;
    simplified++;
    const hard = (objs.filter((o) => !o.keep).length ? objs.filter((o) => !o.keep) : objs).slice().sort((a, b) => (HARDNESS[b.type] || 0) - (HARDNESS[a.type] || 0))[0];
    const stuck = c.need >= 90; // the simulated player never finished: drop the objective outright
    if (hard.type === 'collect' || hard.type === 'clear' || (hard.n || 1) <= 1 || (stuck && objs.length > 1)) {
      if (objs.length > 1 && hard.type !== 'collect') sp.objectives = objs.filter((o) => o !== hard);
      else objs.forEach((o) => { if (o.n > 1) o.n = Math.max(1, Math.round(o.n * 0.75)); });
    } else hard.n = Math.max(1, Math.round(hard.n * 0.6));
  }
  return best;
}
