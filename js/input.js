// Gesture recognition: drag (pointer events: touch, mouse, stylus), tap-to-connect and keyboard.
// Fast drags are sampled along the straight line between pointer events (plus coalesced events),
// so no dot on the way is skipped. A diagonal jump fills in the shared neighbour when that's legal.

import { newPath, step, bridgesBetween } from './path.js';
import { xOf, yOf } from './board.js';

export class Gesture {
  constructor(view, opts) {
    this.v = view;
    this.o = opts; // { canPlay(), loops(), onChange(path, action), onCommit(path), mode() → 'drag' | 'tap' }
    this.path = newPath();
    this.active = false;
    this.last = null;
    this.down = null;
    const cv = view.cv;
    cv.addEventListener('pointerdown', (e) => this.pdown(e));
    cv.addEventListener('pointermove', (e) => this.pmove(e));
    cv.addEventListener('pointerup', (e) => this.pup(e));
    cv.addEventListener('pointercancel', () => this.cancel());
    cv.addEventListener('lostpointercapture', () => { if (this.active && this.o.mode() === 'drag') this.release(); });
  }

  board() { return this.v.game.board; }
  head() { const s = this.path.seq; return s.length ? s[s.length - 1] : -1; }
  pos(e) { const r = this.v.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  reset() { this.path = newPath(); this.v.path = this.path; this.v.pointer = null; this.active = false; this.o.onChange(this.path, 'reset'); this.v.draw(); }

  // Try to extend the path to cell c. Returns the action taken.
  enter(c) {
    const b = this.board(), loops = this.o.loops();
    let r = step(b, this.path, c, loops);
    if (r === 'none') {
      const h = this.head();
      for (const mid of bridgesBetween(b, h, c)) {
        const r1 = step(b, this.path, mid, loops);
        if (r1 === 'none') continue;
        const r2 = step(b, this.path, c, loops);
        if (r2 !== 'none') { this.o.onChange(this.path, r1); r = r2; break; }
        step(b, this.path, h, loops); // undo the inserted dot
      }
    }
    if (r !== 'none') { this.o.onChange(this.path, r); this.v.draw(); }
    return r;
  }

  pdown(e) {
    if (!this.o.canPlay()) return;
    e.preventDefault();
    const [x, y] = this.pos(e);
    const c = this.v.cellAt(x, y, 0.5);
    this.down = { x, y, c, t: performance.now() };
    if (this.o.mode() === 'tap' && this.path.seq.length) { this.active = true; this.last = [x, y]; this.v.cv.setPointerCapture(e.pointerId); return; }
    if (c < 0) return;
    this.path = newPath(); this.v.path = this.path;
    if (this.enter(c) === 'none') return;
    this.active = true;
    this.last = [x, y];
    this.v.pointer = [x, y];
    this.v.cv.setPointerCapture(e.pointerId);
    this.v.loop();
  }

  pmove(e) {
    if (!this.active) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ce of evs.length ? evs : [e]) {
      const [x, y] = this.pos(ce);
      const [lx, ly] = this.last;
      const d = Math.hypot(x - lx, y - ly);
      const n = Math.max(1, Math.ceil(d / (this.v.pitch * 0.18)));
      for (let k = 1; k <= n; k++) this.sample(lx + ((x - lx) * k) / n, ly + ((y - ly) * k) / n);
      this.last = [x, y];
    }
    this.v.pointer = this.last;
    this.v.draw();
  }

  sample(x, y) {
    if (this.down && Math.hypot(x - this.down.x, y - this.down.y) > 6) this.down.moved = true;
    const c = this.v.cellAt(x, y, 0.4);
    if (c < 0 || c === this.head()) return;
    if (!this.path.seq.length) { this.enter(c); return; }
    this.enter(c);
  }

  pup(e) {
    if (this.o.mode() === 'tap') {
      const moved = this.down && this.down.moved;
      this.active = false; this.v.pointer = null;
      if (!moved && this.down) this.tap(this.down.c);
      this.v.draw();
      return;
    }
    if (this.active) this.release();
  }

  release() {
    this.active = false;
    this.v.pointer = null;
    if (this.path.seq.length >= 2) this.commit();
    else this.reset();
  }

  commit() {
    const p = this.path;
    this.path = newPath(); this.v.path = null; this.v.pointer = null;
    this.o.onCommit(p);
  }

  cancel() { this.active = false; this.reset(); }

  // Tap mode: tap dots one by one; tap the last dot again to connect; tap the previous dot to step back.
  tap(c) {
    if (c < 0 || !this.o.canPlay()) return;
    const s = this.path.seq;
    if (s.length >= 2 && c === s[s.length - 1]) { this.commit(); return; }
    if (!s.length) { this.path = newPath(); this.v.path = this.path; this.enter(c); return; }
    if (this.enter(c) === 'none') {
      // Not reachable: start a new connection from this dot instead.
      this.path = newPath(); this.v.path = this.path;
      if (this.enter(c) === 'none') this.reset();
    }
  }

  // Keyboard: cursor on a cell; Space/Enter adds it (Enter on the last dot connects).
  key(cell) {
    const s = this.path.seq;
    if (s.length >= 2 && cell === s[s.length - 1]) { this.commit(); return 'commit'; }
    if (!s.length) { this.path = newPath(); this.v.path = this.path; }
    const r = this.enter(cell);
    if (r === 'none' && s.length) { this.path = newPath(); this.v.path = this.path; return this.enter(cell); }
    return r;
  }

  back() {
    const s = this.path.seq;
    if (s.length >= 2) step(this.board(), this.path, s[s.length - 2], this.o.loops());
    else this.path = newPath();
    this.v.path = this.path;
    this.o.onChange(this.path, 'back');
    this.v.draw();
  }

  static describeCell(b, i) { return `row ${yOf(b, i) + 1}, column ${xOf(b, i) + 1}`; }
}
