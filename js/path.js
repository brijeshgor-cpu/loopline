// Connection validation, loop detection and enclosure detection.
//
// A path is the player's gesture: { seq: [cell...], closes: [positions in seq that closed a loop],
// edges: { 'a-b': true }, color }. A dot appears twice in seq only at a loop closure (a junction).
// Moving onto the previous dot backtracks; moving onto an earlier dot closes a loop (if allowed).
// Loops are not resolved on closing: the player can keep going (Double Loop) until release.

import { connectable, compatible, linked, xOf, yOf, playable, neighbors4 } from './board.js';

export function newPath() { return { seq: [], closes: [], edges: {}, color: null }; }

const ekey = (a, b) => (a < b ? a + '-' + b : b + '-' + a);

export function pathColor(board, seq) {
  for (const i of seq) {
    const c = board.cells[i];
    if (c && c.t === 'dot' && c.k !== 'wild') return c.c;
  }
  return null;
}

// Try to move the gesture onto cell i. Returns 'start' | 'add' | 'close' | 'back' | 'none'.
// loops: { colour, capture, double } – which loop kinds the level allows.
export function step(board, path, i, loops = { colour: true, capture: true, double: true }) {
  const cell = board.cells[i];
  const seq = path.seq;
  if (!seq.length) {
    if (!connectable(cell)) return 'none';
    seq.push(i);
    path.color = pathColor(board, seq);
    return 'start';
  }
  const head = seq[seq.length - 1];
  if (i === head) return 'none';
  // Backtrack onto the previous dot.
  if (seq.length >= 2 && i === seq[seq.length - 2]) {
    const pos = seq.length - 1;
    delete path.edges[ekey(head, i)];
    seq.pop();
    if (path.closes.length && path.closes[path.closes.length - 1] === pos) path.closes.pop();
    path.color = pathColor(board, seq);
    return 'back';
  }
  const maxCloses = loops.double ? 2 : loops.colour || loops.capture ? 1 : 0;
  if (path.closes.length >= 2) return 'none';
  if (path.closes.length && path.closes.length >= maxCloses) return 'none';
  if (!linked(board, head, i)) return 'none';
  if (!connectable(cell)) return 'none';
  if (!compatible(board.cells[head], cell)) return 'none';
  if (path.color != null && cell.k !== 'wild' && cell.c !== path.color) return 'none';
  const e = ekey(head, i);
  if (path.edges[e]) return 'none';
  const at = seq.lastIndexOf(i);
  if (at >= 0) {
    // Closing a loop: needs at least four distinct dots in the cycle.
    if (path.closes.length >= maxCloses) return 'none';
    if (seq.length - at < 4) return 'none';
    seq.push(i);
    path.edges[e] = true;
    path.closes.push(seq.length - 1);
    return 'close';
  }
  seq.push(i);
  path.edges[e] = true;
  path.color = pathColor(board, seq);
  return 'add';
}

// Replay a whole gesture; returns the path or null if any step was refused.
export function replay(board, cells, loops) {
  const p = newPath();
  for (const i of cells) {
    const r = step(board, p, i, loops);
    if (r === 'none' || r === 'back') return null;
  }
  return p.seq.length >= 2 ? p : null;
}

export function cyclesOf(path) {
  return path.closes.map((k) => {
    const v = path.seq[k];
    let p = k - 1;
    while (p >= 0 && path.seq[p] !== v) p--;
    return path.seq.slice(p, k);
  });
}

// Ray casting with a tiny offset so points never sit exactly on a vertex or edge.
export function pointInPolygon(px, py, pts) {
  px += 1e-3; py += 1.7e-3;
  let inside = false;
  for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
    const [xa, ya] = pts[a], [xb, yb] = pts[b];
    if (ya > py !== yb > py && px < ((xb - xa) * (py - ya)) / (yb - ya) + xa) inside = !inside;
  }
  return inside;
}

export function polygonArea(pts) {
  let s = 0;
  for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) s += (pts[b][0] + pts[a][0]) * (pts[b][1] - pts[a][1]);
  return Math.abs(s / 2);
}

// Cells strictly inside the cycle polygon (cell centres), not on the path.
export function enclosedCells(board, cycle, onPath) {
  const pts = cycle.map((i) => [xOf(board, i), yOf(board, i)]);
  if (polygonArea(pts) < 0.5) return [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const out = [];
  for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) {
    const i = y * board.w + x;
    if (onPath.has(i) || board.cells[i].t === 'void') continue;
    if (pointInPolygon(x, y, pts)) out.push(i);
  }
  return out;
}

// Describe a finished gesture: colour, distinct dots, loop type and enclosed cells.
export function analyze(board, path, loops = { colour: true, capture: true, double: true }) {
  const unique = [...new Set(path.seq)];
  const color = pathColor(board, unique);
  const cycles = cyclesOf(path);
  const onPath = new Set(unique);
  let type = 'none';
  let enclosed = [];
  if (cycles.length) {
    const set = new Set();
    for (const cyc of cycles) for (const i of enclosedCells(board, cyc, onPath)) set.add(i);
    enclosed = [...set];
    const playableInside = enclosed.filter((i) => playable(board.cells[i])).length;
    if (cycles.length >= 2 && loops.double) type = 'double';
    else if (playableInside > 0 && loops.capture) type = 'capture';
    else if (loops.colour || loops.capture) type = 'colour';
    if (type === 'colour') enclosed = [];
  }
  return { color, unique, cycles, enclosed, type };
}

// For the diagonal-jump helper in the gesture: the orthogonal cells between i and a diagonal j.
export function bridgesBetween(board, i, j) {
  const xi = xOf(board, i), yi = yOf(board, i), xj = xOf(board, j), yj = yOf(board, j);
  if (Math.abs(xi - xj) !== 1 || Math.abs(yi - yj) !== 1) return [];
  return [yi * board.w + xj, yj * board.w + xi].filter((k) => neighbors4(board, i).includes(k));
}
