// Procedural level generator. Every level is a pure function of (mode, number/seed, GEN_VERSION),
// so it can be rebuilt exactly, replayed, tested and stored as { id, gen }.
// Move allowances and star thresholds come from calibrate.js (solver simulations).

import { RNG, hashString } from './rng.js';
import { GEN_VERSION, DIFFICULTIES } from './constants.js';
import { makeBoard, idx, newDot, hasValidMove, shuffleBoard, connectable } from './board.js';

const ALL_LOOPS = { colour: true, capture: true, double: true };

// Mechanic introductions (level → mechanic). Each gets a short coach card and a planted example.
export const INTROS = {
  11: 'colour-loop', 26: 'ice', 31: 'stones', 51: 'wild', 56: 'capture', 76: 'lock', 86: 'drop',
  101: 'shift', 111: 'gravity', 126: 'bridge', 151: 'double', 161: 'link', 176: 'pulse',
};

const PATTERN = [0, 1, 1, 2, 0, 1, 2, 3, 1, 4]; // easy … expert, repeating every 10 levels

export function classicDifficulty(n) {
  if (INTROS[n]) return 'easy';
  const cap = n <= 10 ? 1 : n <= 30 ? 2 : n <= 60 ? 3 : 4;
  return DIFFICULTIES[Math.min(PATTERN[(n - 1) % 10], cap)];
}

function unlocked(n) {
  return {
    loopColour: n >= 11, ice: n >= 26, stones: n >= 31, masks: n >= 31, wild: n >= 51, capture: n >= 56,
    lock: n >= 76, drop: n >= 86, shift: n >= 101, gravity: n >= 111, bridge: n >= 126,
    double: n >= 151, link: n >= 161, pulse: n >= 176,
  };
}

function maskCells(shape, w, h) {
  const v = [];
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let off = false;
    if (shape === 'corners') off = (x === 0 || x === w - 1) && (y === 0 || y === h - 1);
    if (shape === 'diamond') off = Math.abs(x - cx) / (w / 2) + Math.abs(y - cy) / (h / 2) > 1.25;
    if (shape === 'hole') off = Math.abs(x - cx) < 1 && Math.abs(y - cy) < 1;
    if (shape === 'corridor') off = y === Math.floor(cy) && Math.abs(x - cx) > 1.1;
    if (shape === 'split') off = x === Math.floor(cx) && w % 2 === 1 && y > 0 && y < h - 1;
    if (shape === 'notch') off = y === 0 && Math.abs(x - cx) < 1.5;
    if (off) v.push(y * w + x);
  }
  return v;
}

// Build the spec of classic level n (no moves yet).
export function classicSpec(n) {
  const rng = new RNG(hashString(`classic:${GEN_VERSION}:${n}`));
  const diff = classicDifficulty(n);
  const di = DIFFICULTIES.indexOf(diff);
  const u = unlocked(n);
  const intro = INTROS[n] || null;
  let [w, h] = n <= 5 ? [5, 5] : n <= 10 ? [6, 6] : n <= 25 ? rng.pick([[6, 6], [7, 7]]) : n <= 150 ? rng.pick([[7, 7], [7, 7], [7, 8], [8, 8]]) : rng.pick([[7, 8], [8, 8], [8, 8], [9, 9]]);
  let ncol = n <= 4 ? 3 : n <= 50 ? 4 : n <= 200 ? (di >= 3 ? 5 : 4) : rng.pick([4, 5, 5, 6]);
  if (intro) ncol = Math.min(ncol, 4);
  const spec = {
    mode: 'classic', n, id: `classic-${n}`, gen: GEN_VERSION, seed: hashString(`classic-board:${GEN_VERSION}:${n}`),
    title: `Level ${n}`, diff, w, h, colors: rng.shuffle([0, 1, 2, 3, 4, 5]).slice(0, ncol).sort(),
    voids: [], stones: [], special: {}, plant: null, intro, refill: true, spawn: null,
    loops: { colour: true, capture: u.capture, double: u.double }, loopObj: u.loopColour, gravity: null, exits: false, objectives: [],
  };
  if (n <= 4) spec.colors = [0, 1, 2];

  // Board shape and obstacles.
  if (u.masks && intro !== 'drop' && (intro === 'stones' || rng.chance(0.45))) {
    const shape = rng.pick(['corners', 'diamond', 'hole', 'corridor', 'split', 'notch']);
    if (!(shape === 'diamond' && w < 7)) spec.voids = maskCells(shape, w, h);
    spec.shape = shape;
  }
  if (u.stones && (intro === 'stones' || rng.chance(0.5))) {
    const k = rng.range(2, 3 + di);
    for (let t = 0; t < k * 3 && spec.stones.length < k; t++) {
      const i = idx({ w }, rng.range(0, w - 1), rng.range(1, h - 2));
      if (spec.voids.includes(i) || spec.stones.some((s) => s.i === i)) continue;
      spec.stones.push({ i, hp: n >= 40 && rng.chance(0.6) ? rng.range(1, 2) : 0 });
    }
  }

  // Mechanics: the newest one always appears on its introduction level; older ones by chance.
  const s = spec.special;
  const want = (key, p) => intro === key || (rng.chance(p) && !intro);
  if (u.ice && want('ice', n <= 50 ? 0.6 : 0.35)) s.ice = { count: rng.range(4, 5 + di * 2), layers: n >= 60 && rng.chance(0.35) ? 2 : 1 };
  if (u.wild && want('wild', 0.4)) s.wild = rng.range(2, 4);
  if (u.lock && want('lock', 0.4)) s.lock = { count: rng.range(3, 4 + di), need: n >= 90 ? rng.range(1, 2) : 1 };
  if (u.drop && want('drop', 0.3) && !spec.voids.length) { s.anchor = rng.range(2, 2 + Math.min(2, di)); spec.exits = true; }
  if (u.shift && want('shift', 0.35)) s.shift = rng.range(3, 6);
  if (u.bridge && want('bridge', 0.3)) s.bridge = rng.range(3, 5);
  if (u.link && want('link', 0.3)) s.link = rng.range(2, 3);
  if (u.pulse && want('pulse', 0.3)) s.pulse = rng.range(2, 4);
  if (u.gravity && (intro === 'gravity' || (!s.anchor && rng.chance(0.25)))) {
    spec.gravity = { start: 'down', every: rng.pick([4, 5, 6]), seq: rng.pick([['down', 'left'], ['down', 'right'], ['down', 'up'], ['down', 'left', 'up', 'right']]) };
  }
  if (intro === 'colour-loop') spec.plant = 'square';
  if (intro === 'capture') spec.plant = 'ring';
  if (intro === 'double') spec.plant = 'figure8';

  spec.objectives = pickObjectives(spec, rng, di);
  return spec;
}

function pickObjectives(spec, rng, di) {
  const n = spec.n || 60;
  const cells = spec.w * spec.h - spec.voids.length - spec.stones.length;
  const s = spec.special;
  const objs = [];
  const scale = 1 + Math.min(1.2, n / 160) + di * 0.12;
  const per = (k) => Math.round((cells / spec.colors.length) * 0.55 * scale * k);
  // Mechanic objectives first.
  if (s.ice) objs.push({ type: 'ice', n: s.ice.count * s.ice.layers });
  if (s.lock) objs.push({ type: 'unlock', n: s.lock.count });
  if (s.anchor) objs.push({ type: 'drop', n: s.anchor });
  if (spec.intro === 'colour-loop' || ((spec.loopObj ?? spec.loops.colour) && !spec.loops.capture && rng.chance(0.3))) objs.push({ type: 'loop', kind: 'colour', n: spec.intro === 'colour-loop' ? 1 : rng.range(1, 2 + Math.floor(di / 2)) });
  if (spec.intro === 'capture' || (spec.loops.capture && !spec.intro && rng.chance(0.25))) objs.push({ type: 'capture', n: spec.intro === 'capture' ? 1 : rng.range(3, 5 + di * 2) });
  if (spec.intro === 'double' || (spec.loops.double && !spec.intro && rng.chance(0.15))) objs.push({ type: 'loop', kind: 'double', n: 1 });
  if ((s.pulse || s.link) && (spec.intro === 'pulse' || spec.intro === 'link' || rng.chance(0.5))) objs.push({ type: 'chain', n: spec.intro === 'pulse' || spec.intro === 'link' ? 2 : rng.range(2, 3 + di) });
  if (n >= 15 && !spec.intro && rng.chance(0.15)) objs.push({ type: 'long', len: rng.range(6, 7 + Math.floor(di / 2)), n: rng.range(1, 2) });
  // Colour collection fills the rest (always at least one objective).
  const nColour = objs.length >= 2 ? (rng.chance(0.4) ? 1 : 0) : objs.length === 1 ? rng.range(1, 2) : rng.range(1, Math.min(3, 1 + Math.floor(n / 6)));
  const cols = rng.shuffle(spec.colors.slice()).slice(0, Math.max(objs.length ? 0 : 1, nColour));
  for (const c of cols) {
    if (n >= 120 && !spec.intro && rng.chance(0.12)) {
      const k = per(0.8);
      objs.push({ type: 'balance', color: c, n: k, max: k + Math.max(6, Math.round(k * 0.35)) });
    } else objs.push({ type: 'collect', color: c, n: Math.max(6, per(rng.next() * 0.4 + 0.8)) });
  }
  const introType = { ice: 'ice', lock: 'unlock', drop: 'drop', 'colour-loop': 'loop', capture: 'capture', double: 'loop', pulse: 'chain', link: 'chain' }[spec.intro];
  const out = objs.slice(0, 4);
  for (const o of out) if (o.type === introType) o.keep = true;
  return out;
}

// Daily Loop: a deterministic level from the date; same for every player.
export function dailySpec(dateStr) {
  const seed = hashString(`daily:${GEN_VERSION}:${dateStr}`);
  const rng = new RNG(seed);
  const n = 20 + (seed % 160); // borrow the mechanics of a level between 20 and 179
  const spec = classicSpec(n);
  const dow = new Date(dateStr + 'T12:00:00').getDay();
  spec.mode = 'daily'; spec.id = `daily-${dateStr}`; spec.title = 'Daily Loop'; spec.date = dateStr;
  spec.diff = dow === 0 || dow === 6 ? 'challenging' : 'normal';
  spec.seed = hashString(`daily-board:${GEN_VERSION}:${dateStr}`);
  spec.intro = null; spec.plant = null;
  spec.objectives = pickObjectives({ ...spec, n }, rng, DIFFICULTIES.indexOf(spec.diff));
  return spec;
}

// Weekly challenge: five puzzles, rising difficulty.
export function weeklySpec(weekKey, k) {
  const base = 30 + (hashString(`weekly:${weekKey}`) % 120);
  const spec = classicSpec(base + k * 9);
  const rng = new RNG(hashString(`weekly:${GEN_VERSION}:${weekKey}:${k}`));
  spec.mode = 'weekly'; spec.id = `weekly-${weekKey}-${k}`; spec.title = `Weekly ${k + 1} of 5`;
  spec.diff = DIFFICULTIES[Math.min(4, k)]; spec.intro = null; spec.plant = null;
  spec.seed = hashString(`weekly-board:${GEN_VERSION}:${weekKey}:${k}`);
  spec.objectives = pickObjectives({ ...spec, n: base + k * 9 }, rng, k);
  return spec;
}

// Gravity mode: a series built around shifting gravity.
export function gravitySpec(k) {
  const spec = classicSpec(110 + ((k * 7) % 90));
  const rng = new RNG(hashString(`gravity:${GEN_VERSION}:${k}`));
  spec.mode = 'gravity'; spec.id = `gravity-${k}`; spec.title = `Gravity ${k}`; spec.intro = null; spec.plant = null;
  spec.special.anchor = 0; spec.exits = false;
  spec.seed = hashString(`gravity-board:${GEN_VERSION}:${k}`);
  spec.gravity = {
    start: 'down', every: k < 10 ? 5 : k < 25 ? 4 : 3,
    seq: k < 6 ? ['down', 'left'] : k < 14 ? rng.pick([['down', 'right', 'up', 'left'], ['down', 'up']]) : ['down', 'left', 'up', 'right'],
  };
  spec.diff = DIFFICULTIES[Math.min(4, 1 + Math.floor(k / 8) + (k % 5 === 4 ? 1 : 0))];
  spec.objectives = pickObjectives({ ...spec, n: 110 + k * 3 }, rng, DIFFICULTIES.indexOf(spec.diff));
  return spec;
}

// Survival: puzzle k of a run (run seed keeps each run different but reproducible).
export function survivalSpec(runSeed, k) {
  const spec = classicSpec(Math.min(240, 6 + k * 7));
  const rng = new RNG(hashString(`survival:${runSeed}:${k}`));
  spec.mode = 'survival'; spec.id = `survival-${runSeed}-${k}`; spec.title = `Puzzle ${k + 1}`;
  spec.intro = null; spec.plant = null;
  spec.seed = hashString(`survival-board:${runSeed}:${k}`);
  spec.diff = DIFFICULTIES[Math.min(3, Math.floor(k / 4))];
  spec.objectives = pickObjectives({ ...spec, n: 6 + k * 7 }, rng, DIFFICULTIES.indexOf(spec.diff));
  return spec;
}

export function endlessSpec(seed) {
  return {
    mode: 'endless', id: `endless-${seed}`, gen: GEN_VERSION, seed, title: 'Endless', w: 7, h: 7, colors: [0, 1, 2, 3],
    voids: [], stones: [], special: {}, refill: true, spawn: null, loops: ALL_LOOPS, gravity: null, objectives: [], moves: 20,
  };
}

export function zenSpec(seed, size = 7, ncol = 4) {
  return {
    mode: 'zen', id: `zen-${seed}`, gen: GEN_VERSION, seed, title: 'Zen', w: size, h: size, colors: [0, 1, 2, 3, 4, 5].slice(0, ncol),
    voids: [], stones: [], special: {}, refill: true, spawn: null, loops: ALL_LOOPS, gravity: null, objectives: [], moves: null,
  };
}

export function rushSpec(seed, secs) {
  return {
    mode: 'rush', id: `rush-${secs}-${seed}`, gen: GEN_VERSION, seed, title: `Rush · ${secs < 120 ? secs + ' s' : secs / 60 + ' min'}`, secs,
    w: 7, h: 7, colors: [0, 1, 2, 3], voids: [], stones: [], special: {}, refill: true, spawn: null, loops: ALL_LOOPS, gravity: null, objectives: [], moves: null,
  };
}

// Precision: a fixed board (no refills) to clear in as few moves as possible.
export function precisionSpec(k, seed) {
  const rng = new RNG(hashString(`precision:${GEN_VERSION}:${k}:${seed}`));
  const size = k < 8 ? 5 : k < 20 ? rng.pick([5, 6]) : 6;
  const ncol = k < 5 ? 3 : rng.pick([3, 4]);
  const spec = {
    mode: 'precision', id: `precision-${k}`, k, gen: GEN_VERSION, seed: hashString(`precision-board:${k}:${seed}`), title: `Puzzle ${k + 1}`,
    w: size, h: size, colors: rng.shuffle([0, 1, 2, 3, 4]).slice(0, ncol).sort(), voids: k >= 6 && rng.chance(0.5) ? maskCells(rng.pick(['corners', 'hole']), size, size) : [],
    stones: [], special: {}, refill: false, spawn: null, loops: ALL_LOOPS, gravity: null, objectives: [{ type: 'clear' }], moves: null,
  };
  return spec;
}

// Turn a spec into a starting board. Returns { board, rngState } (the RNG continues into refills).
export function buildBoard(spec) {
  const rng = new RNG(spec.seed);
  const b = makeBoard(spec.w, spec.h);
  b.g = spec.gravity ? spec.gravity.start : 'down';
  for (const i of spec.voids) b.cells[i] = { t: 'void' };
  for (const s of spec.stones) b.cells[s.i] = { t: 'stone', hp: s.hp };
  b.cells.forEach((c, i) => { if (c.t === 'empty') b.cells[i] = newDot(b, rng, spec.colors); });
  const reserved = new Set();
  if (spec.plant) plant(b, spec, rng, reserved);
  const free = () => rng.shuffle(b.cells.map((c, i) => i).filter((i) => b.cells[i].t === 'dot' && b.cells[i].k === 'n' && !b.cells[i].ice && !b.cells[i].lock && !b.cells[i].link && !reserved.has(i)));
  const s = spec.special || {};
  const take = (k, f) => { for (const i of free().slice(0, k)) f(b.cells[i], i); };
  if (s.anchor) {
    const tops = [];
    for (let x = 1; x < b.w - 1; x++) { const c = b.cells[x]; if (c.t === 'dot' && c.k === 'n' && !c.ice && !c.lock && c.link == null && !reserved.has(x)) tops.push(x); }
    for (const i of rng.shuffle(tops).slice(0, s.anchor)) b.cells[i] = { t: 'anchor', id: b.nid++ };
  }
  if (s.ice) take(s.ice.count, (c) => { c.ice = s.ice.layers; });
  if (s.lock) take(s.lock.count, (c) => { c.lock = s.lock.need; });
  if (s.wild) take(s.wild, (c) => { c.k = 'wild'; });
  if (s.shift) take(s.shift, (c) => {
    c.k = 'shift';
    const others = rng.shuffle(spec.colors.filter((x) => x !== c.c)).slice(0, 2);
    c.seq = [c.c, ...others]; c.si = 0;
  });
  if (s.bridge) take(s.bridge, (c) => { c.k = 'bridge'; c.br = rng.pick(['h', 'v']); });
  if (s.pulse) take(s.pulse, (c) => { c.k = 'pulse'; });
  if (s.link) {
    for (let p = 0; p < s.link; p++) {
      const f = free();
      if (f.length < 2) break;
      const a = f[0];
      const far = f.slice(1).sort((x, y) => dist(b, y, a) - dist(b, x, a))[0];
      b.cells[a].link = p; b.cells[far].link = p;
    }
  }
  if (spec.exits) {
    b.exit = b.cells.map(() => false);
    for (let x = 0; x < b.w; x++) b.exit[(b.h - 1) * b.w + x] = b.cells[(b.h - 1) * b.w + x].t !== 'void';
  }
  if (!hasValidMove(b)) shuffleBoard(b, rng);
  return { board: b, rngState: rng.s };
}

const dist = (b, i, j) => Math.abs((i % b.w) - (j % b.w)) + Math.abs(Math.floor(i / b.w) - Math.floor(j / b.w));

// Tutorial boards: plant an example of the new loop so the coach card can point at it.
function plant(b, spec, rng, reserved) {
  const shapes = {
    square: [[0, 0], [1, 0], [0, 1], [1, 1]],
    ring: [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]],
    figure8: [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]],
  };
  const pts = shapes[spec.plant];
  const sw = Math.max(...pts.map((p) => p[0])) + 1, sh = Math.max(...pts.map((p) => p[1])) + 1;
  const color = spec.colors[0];
  for (let t = 0; t < 60; t++) {
    const ox = rng.range(0, b.w - sw), oy = rng.range(1, Math.max(1, b.h - sh - 1));
    const cells = pts.map(([x, y]) => idx(b, ox + x, oy + y));
    if (!cells.every((i) => b.cells[i] && b.cells[i].t === 'dot')) continue;
    for (const i of cells) { b.cells[i].c = color; reserved.add(i); }
    if (spec.plant === 'ring') { const mid = idx(b, ox + 1, oy + 1); if (b.cells[mid].c === color) b.cells[mid].c = spec.colors[1]; reserved.add(mid); }
    b.plant = cells;
    return;
  }
}

export function isConnectableCount(b) { return b.cells.filter(connectable).length; }
