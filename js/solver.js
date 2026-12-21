// Automated player: candidate moves, evaluation, strategies, simulations and a bounded
// search for fixed boards. Used by hints, level calibration and the balance tests.
// Simulations never peek at the real refill sequence: evaluation uses a separate RNG.

import { RNG } from './rng.js';
import { connectable, compatible, reach, idx, yOf, countDots, hasValidMove } from './board.js';
import { replay } from './path.js';
import { resolveMove } from './resolve.js';
import { remaining, objDone } from './objectives.js';
import { Game } from './game.js';

const key = (seq) => seq.join(',');

// Candidate gestures: pairs, long greedy paths, 2×2 Colour Loops, rectangular Capture Loops
// and figure-of-eight Double Loops. Every candidate is validated by replaying the gesture.
export function candidates(board, loops, opts = {}) {
  const out = new Map();
  const add = (seq) => {
    const k = key(seq);
    if (out.has(k)) return;
    const p = replay(board, seq, loops);
    if (p) out.set(k, p);
  };
  const cells = board.cells;
  for (let i = 0; i < cells.length; i++) {
    if (!connectable(cells[i])) continue;
    for (const j of reach(board, i)) if (j > i && compatible(cells[i], cells[j])) add([i, j]);
  }
  // Long paths: greedy walk preferring the neighbour with fewest onward options (keeps paths long).
  const starts = [];
  for (let i = 0; i < cells.length; i++) if (connectable(cells[i])) starts.push(i);
  const step = opts.full ? 1 : Math.max(1, Math.floor(starts.length / 24));
  for (let s = 0; s < starts.length; s += step) {
    const seq = [starts[s]];
    const seen = new Set(seq);
    let color = cells[starts[s]].k === 'wild' ? null : cells[starts[s]].c;
    for (;;) {
      const h = seq[seq.length - 1];
      const nx = reach(board, h).filter((j) => !seen.has(j) && connectable(cells[j]) && (cells[j].k === 'wild' || color == null || cells[j].c === color) && compatible(cells[h], cells[j]));
      if (!nx.length) break;
      const deg = (j) => reach(board, j).filter((m) => !seen.has(m) && connectable(cells[m]) && (cells[m].k === 'wild' || cells[m].c === (color ?? cells[j].c))).length;
      nx.sort((a, b) => deg(a) - deg(b));
      const j = nx[0];
      seq.push(j); seen.add(j);
      if (color == null && cells[j].k !== 'wild') color = cells[j].c;
    }
    if (seq.length >= 3) add(seq);
  }
  if (loops.colour || loops.capture || loops.double) {
    const same = (list) => {
      let color = null;
      for (const i of list) {
        const c = cells[i];
        if (!connectable(c)) return false;
        if (c.k === 'wild') continue;
        if (color == null) color = c.c; else if (c.c !== color) return false;
      }
      return true;
    };
    const rect = (x0, y0, rw, rh) => {
      const seq = [];
      for (let x = x0; x < x0 + rw; x++) seq.push(idx(board, x, y0));
      for (let y = y0 + 1; y < y0 + rh; y++) seq.push(idx(board, x0 + rw - 1, y));
      for (let x = x0 + rw - 2; x >= x0; x--) seq.push(idx(board, x, y0 + rh - 1));
      for (let y = y0 + rh - 2; y > y0; y--) seq.push(idx(board, x0, y));
      return seq;
    };
    const sizes = [[2, 2]];
    if (loops.capture) sizes.push([3, 3], [3, 2], [2, 3], [4, 3], [3, 4], [4, 4]);
    for (const [rw, rh] of sizes) for (let y = 0; y + rh <= board.h; y++) for (let x = 0; x + rw <= board.w; x++) {
      const r = rect(x, y, rw, rh);
      if (same(r)) add([...r, r[0]]);
    }
    if (loops.capture) {
      // Bounded search for irregular closed loops (bounding box at least 3×3 so they can enclose a cell).
      let budget = opts.full ? 20000 : 5000, found = 0;
      const okCell = (j, color) => connectable(cells[j]) && (cells[j].k === 'wild' || cells[j].c === color);
      for (const s0 of starts) {
        if (budget <= 0 || found > 40) break;
        if (cells[s0].k === 'wild') continue;
        const color = cells[s0].c;
        const path = [s0], seen = new Set(path);
        const dfs = () => {
          if (budget-- <= 0 || found > 40) return;
          const h = path[path.length - 1];
          for (const j of reach(board, h)) {
            if (j === s0 && path.length >= 8) {
              const xs = path.map((i) => i % board.w), ys = path.map((i) => Math.floor(i / board.w));
              if (Math.max(...xs) - Math.min(...xs) >= 2 && Math.max(...ys) - Math.min(...ys) >= 2) { add([...path, s0]); found++; }
              continue;
            }
            if (seen.has(j) || j < s0 || path.length >= 12 || !okCell(j, color)) continue;
            path.push(j); seen.add(j); dfs(); path.pop(); seen.delete(j);
          }
        };
        dfs();
      }
    }
    if (loops.double) {
      for (let y = 0; y + 3 <= board.h; y++) for (let x = 0; x + 3 <= board.w; x++) {
        const P = (dx, dy) => idx(board, x + dx, y + dy);
        // Two 2×2 squares touching at a corner: top-left + bottom-right, and top-right + bottom-left.
        const a = [P(1, 1), P(1, 0), P(0, 0), P(0, 1), P(1, 1), P(2, 1), P(2, 2), P(1, 2), P(1, 1)];
        const b = [P(1, 1), P(1, 0), P(2, 0), P(2, 1), P(1, 1), P(0, 1), P(0, 2), P(1, 2), P(1, 1)];
        for (const s of [a, b]) if (same([...new Set(s)])) add(s);
      }
    }
  }
  return [...out.values()];
}

// How much a move helps the objectives (0 … objectives count), plus small terms for score and future.
export function objectiveValue(objs, ev, board, before) {
  let v = 0;
  for (const o of objs) {
    if (objDone(o)) continue;
    const need = Math.max(1, remaining(o));
    let gain = 0;
    switch (o.type) {
      case 'collect': gain = ev.removed[o.color] || 0; break;
      case 'balance': {
        const g = ev.removed[o.color] || 0;
        gain = o.p + g > o.max ? -need * 3 : g;
        break;
      }
      case 'ice': gain = ev.iceBroken; break;
      case 'loop': gain = ev.type !== 'none' && (o.kind === 'any' || o.kind === ev.type) ? 1 : 0; break;
      case 'long': gain = ev.len >= o.len ? 1 : ev.len / o.len / 3; break;
      case 'drop': gain = ev.anchors + 0.25 * anchorProgress(before, board) + 0.08 * underAnchors(before, ev); break;
      case 'clear': gain = ev.removedTotal; break;
      case 'capture': gain = ev.enclosedRemoved; break;
      case 'unlock': gain = ev.unlocked + 0.4 * ev.lockHits; break;
      case 'chain': gain = ev.chains; break;
    }
    v += Math.min(gain, need) / need;
  }
  return v;
}

// Dots cleared beneath or beside the space under a drop object (opens its way down).
function underAnchors(before, ev) {
  if (!before) return 0;
  const w = before.w;
  const an = [];
  before.cells.forEach((c, i) => { if (c.t === 'anchor') an.push([i % w, Math.floor(i / w)]); });
  let n = 0;
  for (const g of ev.gone) {
    const x = g.i % w, y = Math.floor(g.i / w);
    if (an.some(([ax, ay]) => y >= ay - 1 && Math.abs(x - ax) <= 2)) n += 1;
  }
  return n;
}

function anchorProgress(before, after) {
  if (!before || !after) return 0;
  const depth = (b) => b.cells.reduce((s, c, i) => (c.t === 'anchor' ? s + yOf(b, i) : s), 0);
  return depth(after) - depth(before);
}

function evaluate(game, path, rng) {
  const s = game.s;
  const { board, ev } = resolveMove(s.board, path, game.cfg(), rng, s.used + 1);
  const objs = s.objs.map((o) => ({ ...o }));
  let v = objs.length ? objectiveValue(objs, ev, board, s.board) * 10 : 0;
  v += ev.removedTotal * 0.02 + (ev.type !== 'none' ? 0.3 : 0);
  if (!objs.length) v += ev.removedTotal * 0.2 + (ev.type === 'double' ? 3 : ev.type === 'capture' ? 2 : ev.type === 'colour' ? 1 : 0);
  return { v, board, ev };
}

// Strategies. Each returns a path for the current game state.
export const STRATEGIES = {
  random(game, rng) {
    const c = candidates(game.board, game.spec.loops || {});
    return c.length ? c[rng.int(c.length)] : null;
  },
  longest(game) {
    const c = candidates(game.board, game.spec.loops || {});
    c.sort((a, b) => new Set(b.seq).size - new Set(a.seq).size);
    return c[0] || null;
  },
  objective(game, rng) { return bestBy(game, rng, 0); },
  casual(game, rng) { return bestBy(game, rng, 0, 0.35); },
  loop(game, rng) {
    const c = candidates(game.board, game.spec.loops || {});
    const loopy = c.filter((p) => p.closes.length);
    if (loopy.length) return bestBy(game, rng, 0, 0, loopy);
    return bestBy(game, rng, 0, 0, c);
  },
  lookahead(game, rng) { return bestBy(game, rng, 1); },
  strategic(game, rng) { return bestBy(game, rng, 2); },
};

// depth 0: greedy. depth 1/2: add the best follow-up value of the top moves (sim RNG, not the real one).
// noise: chance of picking a random decent move (models a casual player).
function bestBy(game, rng, depth, noise = 0, list) {
  const c = list || candidates(game.board, game.spec.loops || {});
  if (!c.length) return null;
  const simR = new RNG(rng.s ^ 0x5bd1e995);
  const scored = c.map((p) => ({ p, ...evaluate(game, p, new RNG(simR.s)) }));
  for (const x of scored) x.v += rng.next() * 1e-3; // random tie-break: no bias towards the top-left
  scored.sort((a, b) => b.v - a.v);
  if (noise && rng.chance(noise)) return scored[Math.min(scored.length - 1, rng.int(Math.min(6, scored.length)))].p;
  if (depth > 0) {
    const top = scored.slice(0, depth === 1 ? 6 : 10);
    for (const t of top) {
      const g2 = new Game(game.spec, { sim: true, state: { ...game.s, board: t.board, objs: game.s.objs.map((o) => ({ ...o })), hist: [] } });
      const c2 = candidates(t.board, game.spec.loops || {});
      let best = 0;
      for (const p2 of c2.slice(0, depth === 1 ? 60 : 120)) best = Math.max(best, evaluate(g2, p2, new RNG(rng.s ^ 0x1234567)).v);
      t.v2 = t.v + 0.6 * best;
    }
    top.sort((a, b) => b.v2 - a.v2);
    return top[0].p;
  }
  return scored[0].p;
}

// Play a level to the end with a strategy. seedSalt varies the refill sequence between runs.
export function simulate(spec, strategy = 'objective', seedSalt = 0, maxMoves = 120) {
  const sp = { ...spec };
  if (sp.moves == null && spec.mode !== 'zen' && spec.mode !== 'rush') sp.moves = maxMoves;
  const game = new Game(sp, { sim: true });
  // Same starting board; the salt only changes the refill sequence.
  if (seedSalt) game.s.rng = (game.s.rng ^ Math.imul(seedSalt, 0x9e3779b1)) >>> 0;
  const rng = new RNG(0xabc + seedSalt * 7919);
  const fn = STRATEGIES[strategy];
  let guard = 0;
  while (game.s.status === 'play' && guard++ < maxMoves) {
    const p = fn(game, rng);
    if (!p) break;
    game.commit(p);
  }
  const s = game.s;
  return { status: s.status, used: s.used, score: s.score, raw: s.score - s.bonus, moves: s.moves, stats: s.stats, objs: s.objs };
}

// Hint: the best move for the current objectives (greedy + one step of lookahead), never peeking at refills.
export function hint(game) {
  const rng = new RNG(game.s.rng ^ 0x7f4a7c15);
  return bestBy(game, rng, game.board.w * game.board.h > 64 ? 0 : 1);
}

// Fixed boards (no refill): beam search for the fewest moves that clear every dot.
// Returns { moves, solution: [seq…] } or null. A null result is not proof of impossibility.
export function solveFixed(spec, beam = 120, maxDepth = 30, timeMs = 4000) {
  const t0 = Date.now();
  const g0 = new Game({ ...spec, moves: 99 }, { sim: true });
  let layer = [{ board: g0.board, sol: [] }];
  const loops = spec.loops;
  const h = (b) => {
    let n = 0;
    const per = {};
    for (const c of b.cells) if (c.t === 'dot') { n++; per[c.c] = (per[c.c] || 0) + 1; }
    let lonely = 0;
    for (const k in per) if (per[k] === 1) lonely += 5;
    return n + lonely;
  };
  for (let d = 0; d < maxDepth; d++) {
    const next = [];
    const seen = new Set();
    for (const st of layer) {
      for (const p of candidates(st.board, loops, { full: true })) {
        const { board } = resolveMove(st.board, p, { colors: spec.colors, refill: false, loops }, new RNG(1), d + 1);
        const k = board.cells.map((c) => (c.t === 'dot' ? c.c : c.t[0])).join('');
        if (seen.has(k)) continue;
        seen.add(k);
        const sol = [...st.sol, p.seq];
        if (countDots(board) === 0) return { moves: sol.length, solution: sol };
        if (!hasValidMove(board)) continue;
        next.push({ board, sol, f: h(board) });
      }
      if (Date.now() - t0 > timeMs) return null;
    }
    if (!next.length) return null;
    next.sort((a, b) => a.f - b.f);
    layer = next.slice(0, beam);
  }
  return null;
}

