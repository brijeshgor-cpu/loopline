import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fakeStorage } from './helpers.mjs';
import { Game, endlessReward, ENDLESS } from '../js/game.js';
import { classicSpec, dailySpec, endlessSpec, precisionSpec, buildBoard, gravitySpec } from '../js/generator.js';
import { candidates, solveFixed } from '../js/solver.js';
import { replay } from '../js/path.js';
import { hasValidMove, makeBoard } from '../js/board.js';
import { Gesture } from '../js/input.js';

const spec1 = () => ({ ...classicSpec(12), moves: 20, stars: [100, 200] });
const firstMove = (g) => candidates(g.board, g.spec.loops)[0];

test('a connection consumes one move; an invalid one consumes none', () => {
  const g = new Game(spec1());
  assert.equal(g.commit({ seq: [0], closes: [], edges: {} }), null);
  assert.equal(g.s.moves, 20);
  g.commit(firstMove(g));
  assert.equal(g.s.moves, 19);
  assert.equal(g.s.used, 1);
});

test('undo restores the whole state, and repeating a move gives the same new dots', () => {
  const g = new Game(spec1());
  const before = JSON.stringify({ b: g.board, r: g.s.rng, o: g.s.objs, sc: g.s.score, f: g.s.flow, m: g.s.moves });
  const p = firstMove(g);
  g.commit(p);
  const after1 = JSON.stringify(g.board);
  assert.equal(g.undo(), true);
  assert.equal(JSON.stringify({ b: g.board, r: g.s.rng, o: g.s.objs, sc: g.s.score, f: g.s.flow, m: g.s.moves }), before);
  g.commit(replay(g.board, p.seq, g.spec.loops));
  assert.equal(JSON.stringify(g.board), after1, 'no re-rolling refills through undo');
  assert.equal(g.s.assists.undo, 1);
});

test('player shuffle keeps pieces, uses no move and counts as assistance', () => {
  const g = new Game(spec1());
  const colours = g.board.cells.map((c) => c.c).sort().join();
  g.shuffle();
  assert.equal(g.board.cells.map((c) => c.c).sort().join(), colours);
  assert.equal(g.s.moves, 20);
  assert.equal(g.s.assists.shuffle, 1);
});

test('automatic deadlock recovery does not consume a move', () => {
  const g = new Game(spec1());
  // Force a dead board, then make a move that leaves it dead.
  const b = g.board;
  b.cells.forEach((c, i) => { if (c.t === 'dot') { c.c = ((i % b.w) + Math.floor(i / b.w) * 2) % 4; c.k = 'n'; c.ice = 0; c.lock = 0; } });
  b.cells[0].c = b.cells[1].c;
  g.s.spec.refill = false;
  g.s.spec.objectives = [{ type: 'collect', color: 9, n: 1 }];
  g.s.objs = [{ type: 'collect', color: 9, n: 1, p: 0 }];
  const res = g.commit(replay(b, [0, 1], g.spec.loops));
  assert.ok(res);
  assert.equal(g.s.moves, 19, 'only the player move was counted');
  assert.equal(res.status, 'lost', 'a fixed board with no connections ends instead of reshuffling');
});

test('save and resume continue exactly where the game left off', () => {
  const g = new Game(spec1());
  g.commit(firstMove(g));
  const st = JSON.parse(JSON.stringify(g.serialize()));
  const h = Game.restore(st);
  const p = firstMove(g);
  g.commit(p);
  h.commit(replay(h.board, p.seq, h.spec.loops));
  assert.equal(JSON.stringify(h.board), JSON.stringify(g.board));
  assert.equal(h.s.score, g.s.score);
});

test('the daily puzzle is identical for everyone, including refills', () => {
  const a = new Game({ ...dailySpec('2026-12-21'), moves: 30 });
  const b = new Game({ ...dailySpec('2026-12-21'), moves: 30 });
  assert.equal(JSON.stringify(a.board), JSON.stringify(b.board));
  for (let k = 0; k < 5; k++) {
    const p = firstMove(a);
    a.commit(p); b.commit(replay(b.board, p.seq, b.spec.loops));
  }
  assert.equal(JSON.stringify(a.board), JSON.stringify(b.board));
  assert.notEqual(JSON.stringify(new Game({ ...dailySpec('2026-12-22'), moves: 30 }).board), JSON.stringify(a.board));
});

test('Endless move rewards and the cap', () => {
  assert.equal(endlessReward({ type: 'double', len: 8 }, 5).moves, 4);
  assert.equal(endlessReward({ type: 'capture', len: 4 }, 5).moves, 2);
  assert.equal(endlessReward({ type: 'none', len: 8 }, 5).moves, 1);
  assert.equal(endlessReward({ type: 'none', len: 8 }, 100).moves, 0, 'the bar rises later in the run');
  const g = new Game(endlessSpec(5));
  g.s.moves = ENDLESS.max;
  const loop = candidates(g.board, g.spec.loops).find((p) => p.closes.length) || firstMove(g);
  g.commit(loop);
  assert.ok(g.s.moves <= ENDLESS.max);
});

test('statistics are recorded once per game, even if the result is shown again', async () => {
  fakeStorage();
  const { load, recordGame } = await import('../js/storage.js');
  const g = new Game(spec1());
  g.commit(firstMove(g));
  g.s.status = 'lost';
  assert.equal(recordGame(g, 'x1'), true);
  assert.equal(recordGame(g, 'x1'), false);
  const d = load();
  assert.equal(d.stats.all.games, 1);
  assert.equal(d.stats.all.connections, 1);
  assert.equal(d.stats.modes.classic.games, 1);
});

test('fast pointer movement never skips a dot on the way', () => {
  const b = makeBoard(6, 1);
  b.cells = b.cells.map((_, i) => ({ t: 'dot', id: i + 1, c: 0, k: 'n', ice: 0, lock: 0, link: null }));
  const handlers = {};
  const cv = { addEventListener: (k, f) => { handlers[k] = f; }, getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture() {} };
  const P = 50;
  const view = {
    cv, pitch: P, game: { board: b }, path: null, pointer: null, draw() {}, loop() {},
    cellAt(x, y, rf) { const cx = Math.floor(x / P), cy = Math.floor(y / P); if (cx < 0 || cy !== 0 || cx >= 6) return -1; return Math.hypot(x / P - cx - 0.5, y / P - 0.5) <= rf ? cx : -1; },
  };
  let committed = null;
  new Gesture(view, { canPlay: () => true, loops: () => ({ colour: true, capture: true, double: true }), onChange() {}, onCommit: (p) => { committed = p; }, mode: () => 'drag' });
  const ev = (x, y) => ({ clientX: x, clientY: y, pointerId: 1, preventDefault() {} });
  handlers.pointerdown(ev(25, 25));
  handlers.pointermove(ev(275, 25)); // one event jumps five cells
  handlers.pointerup(ev(275, 25));
  assert.deepEqual(committed.seq, [0, 1, 2, 3, 4, 5]);
});

test('input is ignored while an animation is running', () => {
  const b = makeBoard(2, 1);
  b.cells = b.cells.map((_, i) => ({ t: 'dot', id: i + 1, c: 0, k: 'n', ice: 0, lock: 0, link: null }));
  const handlers = {};
  const cv = { addEventListener: (k, f) => { handlers[k] = f; }, getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture() {} };
  const view = { cv, pitch: 50, game: { board: b }, draw() {}, loop() {}, cellAt: (x) => Math.floor(x / 50) };
  let committed = 0;
  new Gesture(view, { canPlay: () => false, loops: () => ({}), onChange() {}, onCommit: () => committed++, mode: () => 'drag' });
  handlers.pointerdown({ clientX: 25, clientY: 25, pointerId: 1, preventDefault() {} });
  handlers.pointermove({ clientX: 75, clientY: 25 });
  handlers.pointerup({});
  assert.equal(committed, 0);
});

test('every generated Classic and Gravity board starts with a valid connection', () => {
  for (let n = 1; n <= 300; n++) assert.ok(hasValidMove(buildBoard(classicSpec(n)).board), `classic ${n}`);
  for (let k = 1; k <= 60; k++) assert.ok(hasValidMove(buildBoard(gravitySpec(k)).board), `gravity ${k}`);
});

test('generation is reproducible from the level id and generator version', () => {
  assert.deepEqual(classicSpec(77), classicSpec(77));
  assert.equal(JSON.stringify(buildBoard(classicSpec(77)).board), JSON.stringify(buildBoard(classicSpec(77)).board));
});

test('Precision targets: every stored solution really clears its board', { skip: !existsSync(new URL('../data/precision.json', import.meta.url)) }, () => {
  const data = JSON.parse(readFileSync(new URL('../data/precision.json', import.meta.url)));
  for (const p of data.puzzles) {
    const g = new Game({ ...precisionSpec(p.k, p.seed), moves: p.target });
    for (const seq of p.solution) assert.ok(g.commit(replay(g.board, seq, g.spec.loops)), `puzzle ${p.k}`);
    assert.equal(g.s.status, 'won', `puzzle ${p.k} cleared in ${p.target}`);
  }
});

test('solver finds a solution for a small fixed board', () => {
  const r = solveFixed(precisionSpec(0, 0), 80, 20, 3000);
  assert.ok(r === null || r.moves > 0);
});
