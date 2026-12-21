// Canvas renderer and animation controller for the board.
// Positions are kept in cell units so a resize never breaks a running animation.

import { xOf, yOf, DIRS } from './board.js';
import { cyclesOf, analyze } from './path.js';
import { SYMBOLS, LINK_SYMBOLS } from './constants.js';

const easeOut = (t) => 1 - (1 - t) ** 3;
const easeBack = (t) => { const c = 1.25; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };

export class BoardView {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.vis = new Map();        // id → { x, y, s, a } in cell units
    this.tw = [];                 // tweens
    this.fx = [];                 // one-off effects (rings, flashes)
    this.path = null;
    this.pointer = null;
    this.hintSeq = null;
    this.cursor = null;
    this.raf = 0;
    this.speed = 1;
    this.ro = new ResizeObserver(() => { this.resize(); this.draw(); });
    this.ro.observe(canvas);
  }

  destroy() { this.ro.disconnect(); cancelAnimationFrame(this.raf); }

  setTheme(t) { this.t = t; this.draw(); }

  setGame(game) {
    this.game = game;
    this.vis.clear(); this.tw = []; this.fx = [];
    this.syncInstant();
    this.resize();
    this.draw();
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    this.W = r.width; this.H = r.height;
    this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!this.game) return;
    const b = this.game.board;
    const pad = 8;
    this.pitch = Math.min((this.W - pad * 2) / b.w, (this.H - pad * 2) / b.h);
    this.ox = (this.W - this.pitch * b.w) / 2;
    this.oy = (this.H - this.pitch * b.h) / 2;
  }

  px(fx) { return this.ox + fx * this.pitch; }
  py(fy) { return this.oy + fy * this.pitch; }
  center(i) { const b = this.game.board; return [this.px(xOf(b, i) + 0.5), this.py(yOf(b, i) + 0.5)]; }

  // Cell under a point, if the point is within `rf` × pitch of the cell centre.
  cellAt(x, y, rf = 0.47) {
    const b = this.game.board;
    const fx = (x - this.ox) / this.pitch, fy = (y - this.oy) / this.pitch;
    const cx = Math.floor(fx), cy = Math.floor(fy);
    if (cx < 0 || cy < 0 || cx >= b.w || cy >= b.h) return -1;
    const dx = fx - cx - 0.5, dy = fy - cy - 0.5;
    return Math.hypot(dx, dy) <= rf ? cy * b.w + cx : -1;
  }

  syncInstant() {
    const b = this.game.board;
    this.vis.clear();
    b.cells.forEach((c, i) => {
      if (c.id) this.vis.set(c.id, { x: xOf(b, i) + 0.5, y: yOf(b, i) + 0.5, s: 1, a: 1 });
    });
  }

  // Animate from the board before a move to the board after it.
  animate(before, ev, onDone) {
    const b = this.game.board;
    const k = this.speed;
    this.ghost(ev, before);
    if (k === 0) { this.syncInstant(); this.draw(); onDone && onDone(); return; }
    const now = performance.now();
    const dClear = 150 * k;
    for (const g of ev.gone) {
      const v = this.vis.get(g.id);
      if (!v) continue;
      this.tw.push({ id: g.id, t0: now, d: dClear, kind: 'gone' });
    }
    for (const id of ev.iceHits) this.fx.push({ kind: 'ice', id, t0: now, d: 260 * k });
    for (const i of ev.pulses) this.fx.push({ kind: 'ring', x: xOf(before, i) + 0.5, y: yOf(before, i) + 0.5, t0: now, d: 380 * k, c: '#fff' });
    const [gx, gy] = DIRS[b.g];
    let longest = dClear;
    b.cells.forEach((c, i) => {
      if (!c.id) return;
      const tx = xOf(b, i) + 0.5, ty = yOf(b, i) + 0.5;
      let v = this.vis.get(c.id);
      if (!v || ev.spawn[c.id] != null) {
        const dist = ev.spawn[c.id] || 1;
        v = { x: tx - gx * dist, y: ty - gy * dist, s: 1, a: 1, spawn: true };
        this.vis.set(c.id, v);
      }
      const dd = Math.hypot(tx - v.x, ty - v.y);
      if (dd < 0.01) return;
      const d = (130 + 55 * Math.sqrt(dd)) * k;
      this.tw.push({ id: c.id, t0: now + dClear * 0.75, d, kind: 'move', fx: v.x, fy: v.y, tx, ty });
      longest = Math.max(longest, dClear * 0.75 + d);
    });
    this.onDone = onDone;
    this.animEnd = now + longest + 10;
    this.loop();
  }

  flashLoop(color) { this.fx.push({ kind: 'wash', t0: performance.now(), d: 420 * Math.max(this.speed, 0.4), c: color }); this.loop(); }

  loop() {
    if (this.raf) return;
    const tick = () => {
      this.raf = 0;
      const now = performance.now();
      this.step(now);
      this.draw(now);
      const busy = this.tw.length || this.fx.length || this.hintSeq || (this.animEnd && now < this.animEnd);
      if (this.animEnd && now >= this.animEnd) {
        this.animEnd = 0;
        this.syncInstant();
        const cb = this.onDone; this.onDone = null;
        cb && cb();
      }
      if (busy) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  step(now) {
    this.tw = this.tw.filter((t) => {
      const v = this.vis.get(t.id);
      if (!v) return false;
      const p = Math.max(0, Math.min(1, (now - t.t0) / t.d));
      if (t.kind === 'gone') {
        if (this.clearFx === 'burst') { v.s = 1 + 0.5 * easeOut(p); v.a = 1 - p; }
        else { v.s = 1 - easeOut(p); v.a = 1; }
        if (p >= 1) { this.vis.delete(t.id); return false; }
      } else if (now >= t.t0) {
        const e = easeBack(p);
        v.x = t.fx + (t.tx - t.fx) * e; v.y = t.fy + (t.ty - t.fy) * e;
      }
      return p < 1;
    });
    this.fx = this.fx.filter((f) => now - f.t0 < f.d);
  }

  draw(now = performance.now()) {
    const ctx = this.ctx, t = this.t, g = this.game;
    if (!ctx || !t || !g || !this.pitch) return;
    const b = g.board, P = this.pitch;
    ctx.clearRect(0, 0, this.W, this.H);

    // Board panel: each playable cell, outer corners rounded.
    ctx.fillStyle = t.boardBg;
    const R = P * 0.32;
    const solid = (x, y) => x >= 0 && y >= 0 && x < b.w && y < b.h && b.cells[y * b.w + x].t !== 'void';
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      if (!solid(x, y)) continue;
      const rr = [
        !solid(x - 1, y) && !solid(x, y - 1) ? R : 0, !solid(x + 1, y) && !solid(x, y - 1) ? R : 0,
        !solid(x + 1, y) && !solid(x, y + 1) ? R : 0, !solid(x - 1, y) && !solid(x, y + 1) ? R : 0,
      ];
      ctx.beginPath();
      ctx.roundRect(this.px(x) - 0.5, this.py(y) - 0.5, P + 1, P + 1, rr);
      ctx.fill();
    }

    // Exits for drop objects.
    if (b.exit) {
      ctx.fillStyle = t.sub;
      b.exit.forEach((e, i) => {
        if (!e) return;
        const [cx, cy] = this.center(i);
        const y = cy + P * 0.5 - 3;
        ctx.globalAlpha = 0.5;
        ctx.beginPath(); ctx.moveTo(cx - P * 0.12, y - P * 0.08); ctx.lineTo(cx + P * 0.12, y - P * 0.08); ctx.lineTo(cx, y); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      });
    }

    // Loop preview: tint the loop's area and the cells it will capture.
    const path = this.path;
    const pcol = path && path.seq.length ? this.colorFor(path) : null;
    if (path && path.closes.length) {
      const a = analyze(b, path, g.spec.loops);
      ctx.fillStyle = pcol; ctx.globalAlpha = 0.13;
      for (const cyc of cyclesOf(path)) {
        ctx.beginPath();
        cyc.forEach((i, k) => { const [x, y] = this.center(i); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 0.2;
      for (const i of a.enclosed) {
        const [x, y] = this.center(i);
        ctx.beginPath(); ctx.roundRect(x - P * 0.42, y - P * 0.42, P * 0.84, P * 0.84, P * 0.2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Whole-board wash after a loop clears a colour.
    for (const f of this.fx) if (f.kind === 'wash') {
      const p = (now - f.t0) / f.d;
      ctx.fillStyle = f.c; ctx.globalAlpha = 0.16 * (1 - p);
      ctx.fillRect(this.ox, this.oy, P * b.w, P * b.h);
      ctx.globalAlpha = 1;
    }

    // Hint: ghost path.
    if (this.hintSeq && !path?.seq.length) {
      const pulse = 0.35 + 0.25 * Math.sin(now / 220);
      ctx.strokeStyle = t.ink; ctx.globalAlpha = pulse; ctx.lineWidth = P * 0.1; ctx.lineCap = ctx.lineJoin = 'round';
      ctx.setLineDash([P * 0.12, P * 0.16]);
      ctx.beginPath();
      this.hintSeq.forEach((i, k) => { const [x, y] = this.center(i); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }

    // Connection line.
    if (path && path.seq.length) {
      ctx.strokeStyle = pcol; ctx.lineWidth = P * 0.15; ctx.lineCap = ctx.lineJoin = 'round';
      if (this.lineStyle === 'dotted') ctx.setLineDash([0.1, P * 0.26]);
      ctx.beginPath();
      path.seq.forEach((i, k) => { const [x, y] = this.center(i); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      if (this.pointer && path.closes.length < 2) ctx.lineTo(this.pointer[0], this.pointer[1]);
      ctx.stroke(); ctx.setLineDash([]);
    }

    // Pieces.
    const sel = new Set(path ? path.seq : []);
    const head = path && path.seq.length ? path.seq[path.seq.length - 1] : -1;
    b.cells.forEach((c, i) => {
      if (c.t === 'stone') this.drawStone(c, ...this.center(i));
    });
    for (const [i, c] of b.cells.entries()) {
      if (!c.id) continue;
      const v = this.vis.get(c.id);
      if (!v) continue;
      this.drawPiece(c, this.px(v.x), this.py(v.y), v.s * (sel.has(i) ? 1.16 : 1), v.a, now);
    }
    // Dots being cleared (no longer on the board).
    for (const tw of this.tw) if (tw.kind === 'gone') {
      const v = this.vis.get(tw.id);
      if (v && v.ghost) this.drawPiece(v.ghost, this.px(v.x), this.py(v.y), v.s, v.a, now);
    }
    if (head >= 0) {
      const [x, y] = this.center(head);
      ctx.strokeStyle = pcol; ctx.globalAlpha = 0.4; ctx.lineWidth = P * 0.05;
      ctx.beginPath(); ctx.arc(x, y, P * 0.46, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    }
    for (const f of this.fx) {
      const p = (now - f.t0) / f.d;
      if (f.kind === 'ring') {
        ctx.strokeStyle = t.ink; ctx.globalAlpha = 0.35 * (1 - p); ctx.lineWidth = P * 0.06;
        ctx.beginPath(); ctx.arc(this.px(f.x), this.py(f.y), P * (0.3 + 1.3 * p), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
    if (this.cursor != null && this.cursor >= 0) {
      const [x, y] = this.center(this.cursor);
      ctx.strokeStyle = t.ink; ctx.lineWidth = 2.5; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.roundRect(x - P * 0.47, y - P * 0.47, P * 0.94, P * 0.94, P * 0.22); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  // Keep a copy of a cleared dot so its exit animation can still draw it.
  ghost(ev, before) {
    for (const g of ev.gone) {
      const v = this.vis.get(g.id);
      if (v) v.ghost = before.cells[g.i];
    }
  }

  colorFor(path) {
    if (path.color != null) return this.dot(path.color);
    return this.t.ink;
  }

  dot(c) { return this.colors[c] || '#999'; }

  drawStone(c, x, y) {
    const ctx = this.ctx, P = this.pitch;
    ctx.fillStyle = this.t.stone;
    ctx.beginPath(); ctx.roundRect(x - P * 0.38, y - P * 0.38, P * 0.76, P * 0.76, P * 0.14); ctx.fill();
    if (c.hp > 0) {
      ctx.strokeStyle = this.t.boardBg; ctx.lineWidth = 2;
      for (let k = 0; k < c.hp; k++) {
        ctx.beginPath(); ctx.moveTo(x - P * 0.18, y - P * 0.12 + k * P * 0.18); ctx.lineTo(x + P * 0.18, y - P * 0.02 + k * P * 0.18); ctx.stroke();
      }
    } else {
      ctx.fillStyle = this.t.boardBg; ctx.globalAlpha = 0.35;
      ctx.beginPath(); ctx.arc(x, y, P * 0.08, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    }
  }

  drawPiece(c, x, y, s, a, now) {
    const ctx = this.ctx, P = this.pitch, t = this.t;
    const r = P * 0.29 * s;
    if (r <= 0.3) return;
    ctx.globalAlpha = a;
    if (c.t === 'anchor') {
      ctx.fillStyle = t.ink;
      ctx.beginPath(); ctx.roundRect(x - r, y - r, r * 2, r * 2, r * 0.45); ctx.fill();
      ctx.strokeStyle = t.bg; ctx.lineWidth = Math.max(2, r * 0.22); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y - r * 0.5); ctx.lineTo(x, y + r * 0.45); ctx.moveTo(x - r * 0.4, y + 0.05 * r); ctx.lineTo(x, y + r * 0.45); ctx.lineTo(x + r * 0.4, y + 0.05 * r); ctx.stroke();
      ctx.globalAlpha = 1;
      return;
    }
    const locked = c.lock > 0;
    if (c.k === 'wild') {
      ctx.fillStyle = t.wild;
      this.shapePath(x, y, r); ctx.fill();
      const n = this.ncol || 4;
      for (let k = 0; k < n; k++) {
        ctx.strokeStyle = this.dot(this.levelColors ? this.levelColors[k] : k); ctx.lineWidth = r * 0.28;
        ctx.beginPath(); ctx.arc(x, y, r * 0.62, -Math.PI / 2 + (k * 2 * Math.PI) / n + 0.1, -Math.PI / 2 + ((k + 1) * 2 * Math.PI) / n - 0.1); ctx.stroke();
      }
    } else {
      ctx.fillStyle = this.dot(c.c);
      if (locked) ctx.globalAlpha = a * 0.4;
      this.shapePath(x, y, r); ctx.fill();
      ctx.globalAlpha = a;
      if (this.symbols) this.glyph(SYMBOLS[c.c], x, y, r * 0.42, 'rgba(255,255,255,.88)');
    }
    if (c.k === 'pulse') {
      ctx.strokeStyle = this.dot(c.c); ctx.lineWidth = r * 0.14; ctx.globalAlpha = a * (0.45 + 0.2 * Math.sin(now / 300));
      ctx.beginPath(); ctx.arc(x, y, r * 1.38, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(x, y, r * 0.2, 0, Math.PI * 2); ctx.fill();
    }
    if (c.k === 'shift' && c.seq) {
      const next = c.seq[(c.si + 1) % c.seq.length];
      ctx.strokeStyle = this.dot(next); ctx.lineWidth = r * 0.26;
      ctx.beginPath(); ctx.arc(x, y, r * 1.28, -Math.PI * 0.85, Math.PI * 0.35); ctx.stroke();
      const ax = x + Math.cos(Math.PI * 0.35) * r * 1.28, ay = y + Math.sin(Math.PI * 0.35) * r * 1.28;
      ctx.fillStyle = this.dot(next);
      ctx.beginPath(); ctx.arc(ax, ay, r * 0.2, 0, Math.PI * 2); ctx.fill();
    }
    if (c.k === 'bridge') {
      ctx.strokeStyle = t.ink; ctx.lineWidth = Math.max(1.5, r * 0.16); ctx.lineCap = 'round'; ctx.globalAlpha = a * 0.7;
      const h = c.br === 'h';
      for (const sgn of [-1, 1]) {
        const bx = x + (h ? sgn * r * 1.45 : 0), by = y + (h ? 0 : sgn * r * 1.45);
        ctx.beginPath();
        if (h) { ctx.moveTo(bx - sgn * r * 0.3, by - r * 0.32); ctx.lineTo(bx, by); ctx.lineTo(bx - sgn * r * 0.3, by + r * 0.32); }
        else { ctx.moveTo(bx - r * 0.32, by - sgn * r * 0.3); ctx.lineTo(bx, by); ctx.lineTo(bx + r * 0.32, by - sgn * r * 0.3); }
        ctx.stroke();
      }
      ctx.globalAlpha = a;
    }
    if (c.link != null) {
      this.glyph(LINK_SYMBOLS[c.link % LINK_SYMBOLS.length], x, y, r * 0.45, t.bg, t.ink);
    }
    if (c.ice > 0) {
      ctx.fillStyle = t.ice; ctx.globalAlpha = a * (0.35 + 0.18 * c.ice);
      ctx.beginPath(); ctx.roundRect(x - r * 1.32, y - r * 1.32, r * 2.64, r * 2.64, r * 0.5); ctx.fill();
      ctx.globalAlpha = a; ctx.strokeStyle = t.iceEdge; ctx.lineWidth = 1.5;
      for (let k = 0; k < c.ice; k++) { ctx.beginPath(); ctx.roundRect(x - r * (1.32 - k * 0.22), y - r * (1.32 - k * 0.22), r * (2.64 - k * 0.44), r * (2.64 - k * 0.44), r * 0.45); ctx.stroke(); }
    }
    for (const f of this.fx) if (f.kind === 'ice' && f.id === c.id) {
      const p = (now - f.t0) / f.d;
      ctx.strokeStyle = t.iceEdge; ctx.globalAlpha = 1 - p; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, r * (1.3 + p), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = a;
    }
    if (locked) {
      ctx.strokeStyle = t.ink; ctx.fillStyle = t.ink; ctx.lineWidth = Math.max(1.5, r * 0.15);
      ctx.beginPath(); ctx.arc(x, y - r * 0.18, r * 0.3, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(x - r * 0.45, y - r * 0.15, r * 0.9, r * 0.7, r * 0.12); ctx.fill();
      if (c.lock > 1) {
        ctx.fillStyle = t.bg; ctx.font = `600 ${Math.round(r * 0.5)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(c.lock), x, y + r * 0.2);
      }
    }
    ctx.globalAlpha = 1;
  }

  shapePath(x, y, r) {
    const ctx = this.ctx;
    ctx.beginPath();
    if (this.shape === 'square') ctx.roundRect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, r * 0.38);
    else if (this.shape === 'diamond') { ctx.moveTo(x, y - r * 1.12); ctx.lineTo(x + r * 1.12, y); ctx.lineTo(x, y + r * 1.12); ctx.lineTo(x - r * 1.12, y); ctx.closePath(); }
    else ctx.arc(x, y, r, 0, Math.PI * 2);
  }

  glyph(kind, x, y, r, fill, stroke) {
    const ctx = this.ctx;
    ctx.beginPath();
    if (kind === 'circle') ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
    else if (kind === 'triangle') { ctx.moveTo(x, y - r * 0.8); ctx.lineTo(x + r * 0.75, y + r * 0.55); ctx.lineTo(x - r * 0.75, y + r * 0.55); ctx.closePath(); }
    else if (kind === 'square') ctx.rect(x - r * 0.6, y - r * 0.6, r * 1.2, r * 1.2);
    else if (kind === 'diamond') { ctx.moveTo(x, y - r * 0.85); ctx.lineTo(x + r * 0.7, y); ctx.lineTo(x, y + r * 0.85); ctx.lineTo(x - r * 0.7, y); ctx.closePath(); }
    else if (kind === 'plus') { const w = r * 0.28; ctx.rect(x - w, y - r * 0.75, w * 2, r * 1.5); ctx.rect(x - r * 0.75, y - w, r * 1.5, w * 2); }
    else if (kind === 'star') {
      for (let k = 0; k < 10; k++) {
        const rr = k % 2 ? r * 0.38 : r * 0.85, an = -Math.PI / 2 + (k * Math.PI) / 5;
        k ? ctx.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr) : ctx.moveTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr);
      }
      ctx.closePath();
    }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1.2, r * 0.22); ctx.stroke(); }
    ctx.fillStyle = fill; ctx.fill('nonzero');
  }
}
