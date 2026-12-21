// Test helpers: build boards from text.
//   A–F  dots of colours 0–5      *  wild dot      #  stone      %  cracked stone (hp 1)
//   @    drop object               _  void          .  empty
import { makeBoard } from '../js/board.js';

export function boardFrom(rows, g = 'down') {
  const h = rows.length, w = rows[0].length;
  const b = makeBoard(w, h);
  b.g = g;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x], i = y * w + x;
    if (ch >= 'A' && ch <= 'F') b.cells[i] = { t: 'dot', id: b.nid++, c: ch.charCodeAt(0) - 65, k: 'n', ice: 0, lock: 0, link: null };
    else if (ch === '*') b.cells[i] = { t: 'dot', id: b.nid++, c: 0, k: 'wild', ice: 0, lock: 0, link: null };
    else if (ch === '#') b.cells[i] = { t: 'stone', hp: 0 };
    else if (ch === '%') b.cells[i] = { t: 'stone', hp: 1 };
    else if (ch === '@') b.cells[i] = { t: 'anchor', id: b.nid++ };
    else if (ch === '_') b.cells[i] = { t: 'void' };
    else b.cells[i] = { t: 'empty' };
  }
  return b;
}

export function rowsOf(b) {
  const out = [];
  for (let y = 0; y < b.h; y++) {
    let r = '';
    for (let x = 0; x < b.w; x++) {
      const c = b.cells[y * b.w + x];
      r += c.t === 'dot' ? (c.k === 'wild' ? '*' : String.fromCharCode(65 + c.c)) : c.t === 'stone' ? (c.hp ? '%' : '#') : c.t === 'anchor' ? '@' : c.t === 'void' ? '_' : '.';
    }
    out.push(r);
  }
  return out;
}

export const at = (b, x, y) => y * b.w + x;
export const NOLOOPS = { colour: false, capture: false, double: false };
export const ALL = { colour: true, capture: true, double: true };

// In-memory localStorage for storage tests.
export function fakeStorage() {
  const m = new Map();
  globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  return m;
}
