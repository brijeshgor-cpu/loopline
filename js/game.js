// A game session: one level in one mode. Holds everything that undo and save/resume need,
// applies moves, tracks objectives, the Flow Streak, mode rules and assistance.

import { RNG } from './rng.js';
import { buildBoard } from './generator.js';
import { resolveMove, nextGravity } from './resolve.js';
import { hasValidMove, shuffleBoard, countDots } from './board.js';
import { moveScore, nextFlow } from './scoring.js';
import { initObjectives, applyObjectives, allDone, anyBust } from './objectives.js';
import { UNUSED_MOVE_BONUS, LEVEL_COMPLETE_BONUS, SAVE_VERSION } from './constants.js';

// Per-mode rules.
export const MODE_RULES = {
  classic: { limited: true, decay: 'reduce', deadlock: 'shuffle', assists: { hint: Infinity, undo: Infinity, shuffle: Infinity } },
  daily: { limited: true, decay: 'reduce', deadlock: 'shuffle', assists: { hint: 1, undo: 1, shuffle: 1 } },
  weekly: { limited: true, decay: 'reduce', deadlock: 'shuffle', assists: { hint: 1, undo: 1, shuffle: 1 } },
  gravity: { limited: true, decay: 'reduce', deadlock: 'shuffle', assists: { hint: Infinity, undo: Infinity, shuffle: Infinity } },
  survival: { limited: true, decay: 'reduce', deadlock: 'shuffle', assists: { hint: 1, undo: 0, shuffle: 1 } },
  endless: { limited: true, decay: 'reset', deadlock: 'end', assists: { hint: 3, undo: 0, shuffle: 0 } },
  rush: { limited: false, decay: 'reset', deadlock: 'shuffle', assists: { hint: 0, undo: 0, shuffle: 0 } },
  zen: { limited: false, decay: 'reduce', deadlock: 'shuffle', assists: { hint: Infinity, undo: Infinity, shuffle: Infinity } },
  precision: { limited: true, decay: 'reduce', deadlock: 'end', assists: { hint: 3, undo: Infinity, shuffle: 0 } },
};

// Endless: moves earned by meaningful plays; thresholds rise as the run goes on.
export const ENDLESS = { start: 20, max: 30 };
export function endlessReward(ev, movesUsed) {
  const longLen = movesUsed < 40 ? 8 : movesUsed < 90 ? 9 : 10;
  let r = 0;
  const why = [];
  if (ev.type === 'double') { r += 3; why.push('Double Loop'); }
  else if (ev.type === 'capture') { r += 2; why.push('Capture Loop'); }
  else if (ev.type === 'colour') { r += 1; why.push('Colour Loop'); }
  if (ev.len >= longLen) { r += 1; why.push(`${ev.len} dots`); }
  // Later in the run a plain Colour Loop stops paying.
  if (movesUsed >= 120 && ev.type === 'colour' && ev.len < longLen) { r -= 1; why.shift(); }
  return { moves: r, why, longLen };
}
export function endlessColors(movesUsed) { return movesUsed < 30 ? [0, 1, 2, 3] : movesUsed < 80 ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5]; }

export class Game {
  constructor(spec, opts = {}) {
    this.sim = !!opts.sim;
    if (opts.state) { this.s = opts.state; return; }
    const { board, rngState } = buildBoard(spec);
    const rules = MODE_RULES[spec.mode] || MODE_RULES.classic;
    this.s = {
      v: SAVE_VERSION, spec, board, start: board, rng: rngState,
      moves: rules.limited ? spec.moves ?? 20 : null, used: 0, score: 0, flow: 0,
      objs: initObjectives(spec.objectives || []), status: 'play',
      stats: { longest: 0, loops: { colour: 0, capture: 0, double: 0 }, maxFlow: 0, cleared: 0, captureMax: 0, ice: 0, chains: 0, unlocked: 0, drops: 0 },
      assists: { hint: 0, undo: 0, shuffle: 0 }, autoShuffles: 0, hist: [], log: [], time: 0, timeLeft: spec.secs || null,
      bonus: 0, reason: null,
    };
  }

  get spec() { return this.s.spec; }
  get board() { return this.s.board; }
  get rules() { return MODE_RULES[this.s.spec.mode] || MODE_RULES.classic; }
  cfg() {
    const sp = this.s.spec;
    const colors = sp.mode === 'endless' ? endlessColors(this.s.used) : sp.colors;
    return { colors, refill: sp.refill, spawn: sp.mode === 'endless' && this.s.used > 60 ? { ice: 0.03 } : sp.spawn, loops: sp.loops, gravity: sp.gravity };
  }
  nextGravity() { return nextGravity(this.cfg(), this.s.used); }
  assistLeft(kind) { return this.rules.assists[kind] - this.s.assists[kind]; }

  snapshot() {
    const s = this.s;
    return JSON.stringify({ board: s.board, rng: s.rng, moves: s.moves, used: s.used, score: s.score, flow: s.flow, objs: s.objs, stats: s.stats, status: s.status, log: s.log, bonus: s.bonus, reason: s.reason });
  }

  // Apply a finished gesture. Returns details for animation and feedback, or null if invalid.
  commit(path) {
    const s = this.s;
    if (s.status !== 'play' || !path || path.seq.length < 2) return null;
    if (!this.sim) { s.hist.push(this.snapshot()); if (s.hist.length > 60) s.hist.shift(); }
    const rng = new RNG(s.rng);
    const { board, ev } = resolveMove(s.board, path, this.cfg(), rng, s.used + 1);
    s.board = board;
    s.rng = rng.s;
    s.used++;
    if (s.moves != null) s.moves--;
    const flowBefore = s.flow;
    s.flow = nextFlow(s.flow, ev, this.rules.decay);
    const sc = moveScore(ev, s.flow);
    s.score += sc.total;
    applyObjectives(s.objs, ev, board);
    const st = s.stats;
    st.longest = Math.max(st.longest, ev.len);
    if (ev.type !== 'none') st.loops[ev.type]++;
    st.maxFlow = Math.max(st.maxFlow, s.flow);
    st.cleared += ev.removedTotal;
    st.captureMax = Math.max(st.captureMax, ev.enclosedRemoved);
    st.ice += ev.iceBroken; st.chains += ev.chains; st.unlocked += ev.unlocked; st.drops += ev.anchors;
    if (!this.sim) s.log.push({ n: ev.len, t: ev.type[0], sc: sc.total });

    const out = { ev, score: sc, flowBefore, flow: s.flow, reward: null, autoShuffle: false, status: 'play' };
    if (s.spec.mode === 'endless') {
      const r = endlessReward(ev, s.used);
      if (r.moves > 0) { s.moves = Math.min(ENDLESS.max, s.moves + r.moves); out.reward = r; }
    }
    this.checkEnd(out);
    return out;
  }

  checkEnd(out = {}) {
    const s = this.s;
    const mode = s.spec.mode;
    if (s.objs.length && anyBust(s.objs)) return this.finish('lost', 'Collected too many', out);
    if (s.objs.length && allDone(s.objs)) {
      if (s.moves != null && mode !== 'precision') s.bonus = s.moves * UNUSED_MOVE_BONUS + LEVEL_COMPLETE_BONUS;
      else s.bonus = LEVEL_COMPLETE_BONUS;
      s.score += s.bonus;
      return this.finish('won', null, out);
    }
    if (s.moves != null && s.moves <= 0) return this.finish(mode === 'endless' ? 'over' : 'lost', 'Out of moves', out);
    if (!hasValidMove(s.board)) {
      const fixed = !s.spec.refill;
      if (this.rules.deadlock === 'end' || fixed) {
        return this.finish(mode === 'endless' ? 'over' : 'lost', fixed && countDots(s.board) ? 'No connections left' : 'No connections left', out);
      }
      const rng = new RNG(s.rng);
      shuffleBoard(s.board, rng);
      s.rng = rng.s;
      s.autoShuffles++;
      out.autoShuffle = true;
    }
    return out;
  }

  finish(status, reason, out) {
    this.s.status = status; this.s.reason = reason;
    out.status = status;
    return out;
  }

  timeUp() {
    if (this.s.status === 'play') this.finish('over', 'Time', {});
  }

  canUndo() { return this.s.hist.length > 0 && this.assistLeft('undo') > 0 && this.s.status === 'play'; }
  undo() {
    if (!this.canUndo()) return false;
    const snap = JSON.parse(this.s.hist.pop());
    Object.assign(this.s, snap);
    this.s.assists.undo++;
    return true;
  }

  // Player-requested shuffle (an assist; consumes no move). The RNG state is saved, so undo can't re-roll it.
  shuffle() {
    if (this.assistLeft('shuffle') <= 0 || this.s.status !== 'play') return false;
    this.s.hist.push(this.snapshot());
    const rng = new RNG(this.s.rng);
    shuffleBoard(this.s.board, rng);
    this.s.rng = rng.s;
    this.s.assists.shuffle++;
    return true;
  }

  serialize() { return JSON.parse(JSON.stringify(this.s)); }
  static restore(state) { return new Game(state.spec, { state }); }
}
