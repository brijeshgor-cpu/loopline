// Applies one connection to the board: clears, special effects, gravity, refill, drop exits,
// colour shifts and gravity shifts. Pure apart from the RNG it is given (used for refills).

import { cloneBoard, neighbors4, neighbors8, applyGravity, newDot, DIRS } from './board.js';
import { analyze } from './path.js';

export function emptyEvent() {
  return {
    color: null, len: 0, type: 'none', cycles: 0, enclosed: [], removed: {}, removedTotal: 0,
    gone: [], iceHits: [], iceBroken: 0, enclosedRemoved: 0, unlocked: 0, lockHits: 0, chains: 0,
    anchors: 0, stonesBroken: 0, extra: 0, spawn: {}, pulses: [], gravity: null, shifted: 0,
  };
}

// cfg: { colors, refill, spawn, loops, gravity: { every, seq } }
// moveNo: 1-based count of connections made, including this one (drives gravity shifts).
export function resolveMove(board0, path, cfg, rng, moveNo = 1) {
  const b = cloneBoard(board0);
  const loops = cfg.loops || { colour: true, capture: true, double: true };
  const a = analyze(b, path, loops);
  const ev = emptyEvent();
  ev.color = a.color; ev.len = a.unique.length; ev.type = a.type; ev.cycles = a.cycles.length;
  ev.enclosed = a.enclosed.slice();

  const onPath = new Set(a.unique);
  const inside = new Set(a.enclosed);
  const queued = new Set();
  const slip = new Set(); // drop objects beside a cleared dot slip past the dot below them
  const queue = [];
  const push = (i) => { if (!queued.has(i)) { queued.add(i); queue.push(i); } };

  a.unique.forEach(push);
  if (a.type !== 'none') {
    if (a.color != null) b.cells.forEach((c, i) => {
      if (c.t === 'dot' && !(c.lock > 0) && c.k !== 'wild' && c.c === a.color) push(i);
    });
    a.enclosed.forEach(push);
  }

  const damageStone = (j) => {
    const s = b.cells[j];
    if (s.t === 'stone' && s.hp > 0) {
      s.hp--;
      if (s.hp === 0) { b.cells[j] = { t: 'empty' }; ev.stonesBroken++; }
    }
  };

  while (queue.length) {
    const i = queue.shift();
    const c = b.cells[i];
    if (c.t === 'stone') { damageStone(i); continue; }
    if (c.t !== 'dot' || c.lock > 0) continue;
    if (c.ice > 0) { c.ice--; ev.iceBroken++; ev.iceHits.push(c.id); continue; }
    b.cells[i] = { t: 'empty' };
    ev.gone.push({ id: c.id, i, c: c.c, k: c.k });
    if (c.k !== 'wild') ev.removed[c.c] = (ev.removed[c.c] || 0) + 1;
    ev.removedTotal++;
    if (!onPath.has(i)) ev.extra++;
    if (inside.has(i)) ev.enclosedRemoved++;
    for (const j of neighbors4(b, i)) {
      const n = b.cells[j];
      if (n.t === 'dot' && n.lock > 0) {
        n.lock--; ev.lockHits++;
        if (n.lock === 0) ev.unlocked++;
      } else if (n.t === 'stone') damageStone(j);
      else if (n.t === 'anchor') slip.add(n.id);
    }
    if (c.k === 'pulse') {
      ev.pulses.push(i); ev.chains++;
      for (const j of neighbors8(b, i)) push(j);
    }
    if (c.link != null) {
      const p = b.cells.findIndex((d, k) => k !== i && d.t === 'dot' && d.link === c.link);
      if (p >= 0 && !queued.has(p)) { ev.chains++; push(p); }
    }
  }

  // After a loop, the new dots that drop in never have the loop's colour (if another colour is in play).
  const fresh = a.type !== 'none' && a.color != null && cfg.colors.filter((c) => c !== a.color).length > 0
    ? cfg.colors.filter((c) => c !== a.color) : cfg.colors;
  const refill = cfg.refill ? () => newDot(b, rng, fresh, cfg.spawn) : null;
  const settle = () => {
    const { spawn } = applyGravity(b, b.g, refill);
    Object.assign(ev.spawn, spawn);
    // Collect drop objects that reached an exit, then settle again.
    if (!b.exit) return;
    let got = false;
    b.cells.forEach((c, i) => {
      if (c.t === 'anchor' && b.exit[i]) {
        ev.gone.push({ id: c.id, i, anchor: true });
        b.cells[i] = { t: 'empty' }; ev.anchors++; got = true;
      }
    });
    if (got) settle();
  };
  settle();
  if (slip.size) {
    const [dx, dy] = DIRS[b.g];
    let moved = false;
    b.cells.forEach((c, i) => {
      if (c.t !== 'anchor' || !slip.has(c.id) || c.slipped) return;
      const x = i % b.w + dx, y = Math.floor(i / b.w) + dy;
      if (x < 0 || y < 0 || x >= b.w || y >= b.h) return;
      const j = y * b.w + x;
      if (b.cells[j].t === 'dot') { b.cells[i] = b.cells[j]; b.cells[j] = c; c.slipped = true; moved = true; }
    });
    b.cells.forEach((c) => { if (c.slipped) delete c.slipped; });
    if (moved) settle();
  }

  // Colour-shifting dots advance after every successful move.
  for (const c of b.cells) if (c.t === 'dot' && c.k === 'shift' && c.seq) {
    c.si = (c.si + 1) % c.seq.length; c.c = c.seq[c.si]; ev.shifted++;
  }

  // Predictable gravity shifts: every N moves, to the next direction in the sequence.
  const gs = cfg.gravity;
  if (gs && gs.every && gs.seq && gs.seq.length > 1 && moveNo % gs.every === 0) {
    const next = gs.seq[(moveNo / gs.every) % gs.seq.length];
    if (next !== b.g) { b.g = next; ev.gravity = next; settle(); }
  }
  return { board: b, ev };
}

// Where gravity goes next and in how many moves (for the HUD).
export function nextGravity(cfg, movesUsed) {
  const gs = cfg.gravity;
  if (!gs || !gs.every || !gs.seq || gs.seq.length < 2) return null;
  const left = gs.every - (movesUsed % gs.every);
  const at = movesUsed + left;
  return { dir: gs.seq[(at / gs.every) % gs.seq.length], inMoves: left };
}
