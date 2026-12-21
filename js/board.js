// Board state engine: cells, adjacency, gravity, refill, deadlock detection and shuffling.
//
// A board is plain JSON: { w, h, g, nid, cells[], exit[] }.
// cell types:
//   { t: 'void' }                     missing grid cell (not part of the board)
//   { t: 'stone', hp }                obstacle; hp 0 = indestructible, n = clears after n adjacent clears
//   { t: 'empty' }                    playable space waiting to be filled
//   { t: 'anchor', id }               drop object: falls, can't be connected, collected on an exit cell
//   { t: 'dot', id, c, k, ice, lock, link, br, seq, si }
//      c   colour index        k   kind: n (normal) | wild | shift | bridge | pulse
//      ice frozen layers       lock adjacent clears still needed to unlock
//      link pair symbol (number) or null      br  bridge axis 'h' | 'v'
//      seq/si colour sequence and position for colour-shifting dots

export const DIRS = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };
export const DIR_ARROW = { down: '↓', up: '↑', left: '←', right: '→' };

export function makeBoard(w, h) {
  return { w, h, g: 'down', nid: 1, cells: Array.from({ length: w * h }, () => ({ t: 'empty' })), exit: null };
}

export const idx = (b, x, y) => y * b.w + x;
export const xOf = (b, i) => i % b.w;
export const yOf = (b, i) => Math.floor(i / b.w);
export const inBounds = (b, x, y) => x >= 0 && y >= 0 && x < b.w && y < b.h;

export function cloneBoard(b) {
  return {
    w: b.w, h: b.h, g: b.g, nid: b.nid,
    cells: b.cells.map((c) => (c.seq ? { ...c, seq: c.seq.slice() } : { ...c })),
    exit: b.exit ? b.exit.slice() : null,
  };
}

export function neighbors4(b, i) {
  const x = xOf(b, i), y = yOf(b, i), out = [];
  if (x > 0) out.push(i - 1);
  if (x < b.w - 1) out.push(i + 1);
  if (y > 0) out.push(i - b.w);
  if (y < b.h - 1) out.push(i + b.w);
  return out;
}

export function neighbors8(b, i) {
  const x = xOf(b, i), y = yOf(b, i), out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    if (inBounds(b, x + dx, y + dy)) out.push(idx(b, x + dx, y + dy));
  }
  return out;
}

export const isDot = (c) => c && c.t === 'dot';
export const connectable = (c) => isDot(c) && !(c.lock > 0);
export const playable = (c) => c && (c.t === 'dot' || c.t === 'empty' || c.t === 'anchor');

// Can these two dots share a connection? (colour test only)
export function compatible(a, b) {
  if (!connectable(a) || !connectable(b)) return false;
  return a.k === 'wild' || b.k === 'wild' || a.c === b.c;
}

// Is j reachable from i in one step? Orthogonal neighbour, or two cells along a bridge dot's axis.
export function linked(b, i, j) {
  const xi = xOf(b, i), yi = yOf(b, i), xj = xOf(b, j), yj = yOf(b, j);
  const dx = Math.abs(xi - xj), dy = Math.abs(yi - yj);
  if (dx + dy === 1) return true;
  const ci = b.cells[i], cj = b.cells[j];
  if (dy === 0 && dx === 2 && (ci.br === 'h' || cj.br === 'h')) return true;
  if (dx === 0 && dy === 2 && (ci.br === 'v' || cj.br === 'v')) return true;
  return false;
}

// All cells reachable in one step from i (neighbours plus bridge jumps).
export function reach(b, i) {
  const out = neighbors4(b, i);
  const x = xOf(b, i), y = yOf(b, i);
  for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
    if (!inBounds(b, x + dx, y + dy)) continue;
    const j = idx(b, x + dx, y + dy);
    if (linked(b, i, j)) out.push(j);
  }
  return out;
}

export function newDot(b, rng, colors, spawn) {
  const d = { t: 'dot', id: b.nid++, c: colors[rng.int(colors.length)], k: 'n', ice: 0, lock: 0, link: null };
  if (spawn) {
    const r = rng.next();
    if (spawn.wild && r < spawn.wild) d.k = 'wild';
    else if (spawn.ice && r < (spawn.wild || 0) + spawn.ice) d.ice = 1;
  }
  return d;
}

// Lines of cells for a gravity direction, each ordered floor → ceiling.
export function gravityLines(b, dir) {
  const lines = [];
  if (dir === 'down' || dir === 'up') {
    for (let x = 0; x < b.w; x++) {
      const line = [];
      for (let k = 0; k < b.h; k++) line.push(idx(b, x, dir === 'down' ? b.h - 1 - k : k));
      lines.push(line);
    }
  } else {
    for (let y = 0; y < b.h; y++) {
      const line = [];
      for (let k = 0; k < b.w; k++) line.push(idx(b, dir === 'right' ? b.w - 1 - k : k, y));
      lines.push(line);
    }
  }
  return lines;
}

const movable = (c) => c.t === 'dot' || c.t === 'anchor';
const blocker = (c) => c.t === 'void' || c.t === 'stone';

// Let everything fall in direction `dir`. Voids and stones split a line into segments;
// pieces fall within their segment. `refill()` makes a new dot for each empty space
// (null = fixed board). Returns { spawn: { id: cells travelled from outside } }.
export function applyGravity(b, dir, refill) {
  const spawn = {};
  for (const line of gravityLines(b, dir)) {
    let seg = [];
    const flush = () => {
      if (!seg.length) return;
      const items = seg.map((i) => b.cells[i]).filter(movable);
      let k = 0;
      for (; k < items.length; k++) b.cells[seg[k]] = items[k];
      const missing = seg.length - items.length;
      for (; k < seg.length; k++) {
        if (refill) {
          const d = refill();
          b.cells[seg[k]] = d;
          spawn[d.id] = missing;
        } else b.cells[seg[k]] = { t: 'empty' };
      }
      seg = [];
    };
    for (const i of line) {
      if (blocker(b.cells[i])) flush();
      else seg.push(i);
    }
    flush();
  }
  return { spawn };
}

export function hasValidMove(b) {
  for (let i = 0; i < b.cells.length; i++) {
    const c = b.cells[i];
    if (!connectable(c)) continue;
    for (const j of reach(b, i)) if (j > i && compatible(c, b.cells[j])) return true;
  }
  return false;
}

export function countDots(b) {
  let n = 0;
  for (const c of b.cells) if (c.t === 'dot') n++;
  return n;
}

// Rearrange eligible dots (unlocked dots; specials keep their state, they move with the dot)
// until a valid connection exists. Obstacles, anchors and empty cells stay where they are.
export function shuffleBoard(b, rng) {
  const slots = [];
  b.cells.forEach((c, i) => { if (connectable(c)) slots.push(i); });
  if (slots.length < 2) return false;
  const dots = slots.map((i) => b.cells[i]);
  for (let tries = 0; tries < 40; tries++) {
    rng.shuffle(dots);
    slots.forEach((i, k) => { b.cells[i] = dots[k]; });
    if (hasValidMove(b)) return true;
  }
  // Still stuck (e.g. every dot a different colour): recolour one plain dot to match a neighbour.
  for (const i of slots) {
    const c = b.cells[i];
    for (const j of neighbors4(b, i)) {
      const n = b.cells[j];
      if (connectable(n) && c.k === 'n' && n.k !== 'wild') { c.c = n.c; return true; }
    }
  }
  return hasValidMove(b);
}
