import test from 'node:test';
import assert from 'node:assert/strict';
import { boardFrom, rowsOf, at, NOLOOPS, ALL } from './helpers.mjs';
import { newPath, step, analyze, replay } from '../js/path.js';
import { resolveMove } from '../js/resolve.js';
import { applyGravity, hasValidMove, shuffleBoard, cloneBoard, countDots } from '../js/board.js';
import { RNG } from '../js/rng.js';
import { baseScore, moveScore, nextFlow } from '../js/scoring.js';
import { initObjectives, applyObjectives, allDone, anyBust } from '../js/objectives.js';

const cfg = (extra = {}) => ({ colors: [0, 1, 2, 3], refill: true, loops: ALL, ...extra });
const go = (b, seq, loops = ALL) => { const p = newPath(); const r = seq.map((i) => step(b, p, i, loops)); return { p, r }; };

test('horizontal and vertical connections are accepted', () => {
  const b = boardFrom(['AAB', 'ABB', 'ACC']);
  const { r, p } = go(b, [at(b, 0, 0), at(b, 1, 0), at(b, 0, 0)]);
  assert.deepEqual(r, ['start', 'add', 'back']);
  const v = go(b, [at(b, 0, 0), at(b, 0, 1), at(b, 0, 2)]);
  assert.deepEqual(v.r, ['start', 'add', 'add']);
  assert.equal(p.seq.length, 1);
});

test('diagonal connections are refused', () => {
  const b = boardFrom(['AB', 'BA']);
  const { r } = go(b, [at(b, 0, 0), at(b, 1, 1)]);
  assert.deepEqual(r, ['start', 'none']);
});

test('backtracking removes the last dot and keeps the rest', () => {
  const b = boardFrom(['AAAA']);
  const { p, r } = go(b, [0, 1, 2, 3, 2, 1]);
  assert.deepEqual(r, ['start', 'add', 'add', 'add', 'back', 'back']);
  assert.deepEqual(p.seq, [0, 1]);
  assert.equal(Object.keys(p.edges).length, 1);
});

test('a connection keeps one colour', () => {
  const b = boardFrom(['AAB']);
  const { r } = go(b, [0, 1, 2]);
  assert.equal(r[2], 'none');
});

test('Colour Loop: a 2×2 square clears every dot of the colour', () => {
  const b = boardFrom(['AAB', 'AAB', 'BBA']);
  const { p, r } = go(b, [0, 1, 4, 3, 0]);
  assert.equal(r[4], 'close');
  const a = analyze(b, p, ALL);
  assert.equal(a.type, 'colour');
  const { board, ev } = resolveMove(b, p, cfg({ refill: false }), new RNG(1));
  assert.equal(ev.removed[0], 5);
  assert.equal(ev.extra, 1);
  assert.equal(board.cells.filter((c) => c.t === 'dot' && c.c === 0).length, 0);
});

test('after a square, the dots that drop in never have the square\'s colour', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const b = boardFrom(['AAB', 'AAB', 'BBA']);
    const { p } = go(b, [0, 1, 4, 3, 0]);
    const { board, ev } = resolveMove(b, p, cfg({ refill: true, colors: [0, 1, 2] }), new RNG(seed));
    assert.equal(ev.removedTotal, 5);
    assert.equal(board.cells.filter((c) => c.t === 'dot' && c.c === 0).length, 0, `seed ${seed}`);
    assert.equal(countDots(board), 9);
  }
  // A plain connection can still bring the same colour back.
  let same = 0;
  for (let seed = 1; seed <= 50; seed++) {
    const b = boardFrom(['AAB', 'BBC', 'CCB']);
    const { p } = go(b, [0, 1]);
    const { board } = resolveMove(b, p, cfg({ refill: true, colors: [0, 1, 2] }), new RNG(seed));
    same += board.cells.filter((c) => c.t === 'dot' && c.c === 0).length;
  }
  assert.ok(same > 0);
});

test('a loop needs four distinct dots and loops must be allowed', () => {
  const b = boardFrom(['AA', 'AA']);
  const { r } = go(b, [0, 1, 3, 2, 0], NOLOOPS);
  assert.equal(r[4], 'none');
});

test('Capture Loop: dots inside the loop clear whatever their colour', () => {
  const b = boardFrom(['AAA', 'ABA', 'AAA']);
  const ring = [0, 1, 2, 5, 8, 7, 6, 3, 0];
  const { p } = go(b, ring);
  const a = analyze(b, p, ALL);
  assert.equal(a.type, 'capture');
  assert.deepEqual(a.enclosed, [4]);
  const { ev } = resolveMove(b, p, cfg({ refill: false }), new RNG(1));
  assert.equal(ev.enclosedRemoved, 1);
  assert.equal(ev.removed[1], 1);
});

test('Capture Loop enclosure works for irregular shapes', () => {
  const b = boardFrom([
    'AAAA.',
    'ABBAA',
    'ABBBA',
    'AAAAA',
  ]);
  const seq = [0, 1, 2, 3, 8, 9, 14, 19, 18, 17, 16, 15, 10, 5, 0];
  const { p, r } = go(b, seq);
  assert.ok(!r.includes('none'), r.join());
  const a = analyze(b, p, ALL);
  assert.equal(a.type, 'capture');
  assert.deepEqual(a.enclosed.sort((x, y) => x - y), [6, 7, 11, 12, 13]);
});

test('without Capture Loops enabled, a ring behaves as a Colour Loop', () => {
  const b = boardFrom(['AAA', 'ABA', 'AAA']);
  const { p } = go(b, [0, 1, 2, 5, 8, 7, 6, 3, 0], { colour: true, capture: false, double: false });
  assert.equal(analyze(b, p, { colour: true, capture: false, double: false }).type, 'colour');
});

test('Double Loop: two loops in one gesture through a junction', () => {
  const b = boardFrom(['AAB', 'AAA', 'BAA']);
  // around the top-left square back to the junction (1,1), then around the bottom-right square
  const seq = [4, 1, 0, 3, 4, 5, 8, 7, 4];
  const { p, r } = go(b, seq);
  assert.deepEqual(r, ['start', 'add', 'add', 'add', 'close', 'add', 'add', 'add', 'close']);
  assert.equal(analyze(b, p, ALL).type, 'double');
  // A second loop is refused when Double Loops are not yet unlocked.
  const one = go(b, seq, { colour: true, capture: true, double: false });
  assert.equal(one.r[5], 'none');
  // Revisiting a dot without closing a new loop is refused (no accidental junctions).
  const acc = go(b, [0, 1, 4, 3, 0, 3]);
  assert.equal(acc.r[5], 'back');
});

test('the loop is only resolved on release, and closing it can be undone by dragging back', () => {
  const b = boardFrom(['AA', 'AA']);
  const { p, r } = go(b, [0, 1, 3, 2, 0, 2]);
  assert.equal(r[4], 'close');
  assert.equal(r[5], 'back');
  assert.equal(p.closes.length, 0);
});

test('wild dots join any colour but the connection keeps one colour', () => {
  const b = boardFrom(['A*B', 'A*A']);
  const ok = go(b, [0, 1, 4, 5]);
  assert.deepEqual(ok.r, ['start', 'add', 'add', 'add']);
  const bad = go(b, [0, 1, 2]);
  assert.equal(bad.r[2], 'none');
  const fromWild = go(b, [1, 2, 5]);
  assert.equal(fromWild.r[1], 'add');
  assert.equal(fromWild.r[2], 'none');
});

test('frozen dots lose one ice layer per hit before clearing', () => {
  const b = boardFrom(['AA', 'BC']);
  b.cells[0].ice = 2;
  const p = replay(b, [0, 1], ALL);
  const r1 = resolveMove(b, p, cfg({ refill: false }), new RNG(1));
  assert.equal(r1.ev.iceBroken, 1);
  assert.equal(r1.board.cells[0].ice, 1);
  assert.equal(r1.ev.removed[0], 1);
});

test('locked dots cannot be connected and unlock after adjacent clears', () => {
  const b = boardFrom(['AAB', 'CBD']);
  b.cells[2].lock = 1;
  assert.equal(go(b, [2, 4]).r[0], 'none');
  const p = replay(b, [0, 1], ALL);
  const { board, ev } = resolveMove(b, p, cfg({ refill: false }), new RNG(1));
  assert.equal(ev.unlocked, 1);
  assert.equal(board.cells.find((c) => c.t === 'dot' && c.c === 1 && c.lock === 0) !== undefined, true);
});

test('colour-shifting dots advance after each move', () => {
  const b = boardFrom(['AAB', 'CDB']);
  Object.assign(b.cells[5], { k: 'shift', seq: [1, 2, 3], si: 0, c: 1 });
  const { board, ev } = resolveMove(b, replay(b, [0, 1], ALL), cfg({ refill: false }), new RNG(1));
  assert.equal(ev.shifted, 1);
  const sh = board.cells.find((c) => c.k === 'shift');
  assert.equal(sh.c, 2);
});

test('bridge dots connect across one space along their axis only', () => {
  const b = boardFrom(['ABA', 'CDC', 'ACA']);
  b.cells[0].k = 'bridge'; b.cells[0].br = 'h';
  assert.equal(go(b, [0, 2]).r[1], 'add');
  assert.equal(go(b, [0, 6]).r[1], 'none');
  b.cells[0].br = 'v';
  assert.equal(go(b, [0, 6]).r[1], 'add');
});

test('gravity in all four directions, split by voids and stones', () => {
  // Concrete expectations:
  const d2 = boardFrom(['AB', '..', 'C.']); applyGravity(d2, 'down', null);
  assert.deepEqual(rowsOf(d2), ['..', 'A.', 'CB']);
  const u = boardFrom(['..', 'A.', 'CB']); applyGravity(u, 'up', null);
  assert.deepEqual(rowsOf(u), ['AB', 'C.', '..']);
  const l = boardFrom(['.A.B']); applyGravity(l, 'left', null);
  assert.deepEqual(rowsOf(l), ['AB..']);
  const r = boardFrom(['A.B.']); applyGravity(r, 'right', null);
  assert.deepEqual(rowsOf(r), ['..AB']);
  const s = boardFrom(['A', '#', '.']); applyGravity(s, 'down', null);
  assert.deepEqual(rowsOf(s), ['A', '#', '.'], 'a stone stops dots falling past it');
  const v = boardFrom(['A', '_', '.']); applyGravity(v, 'down', null);
  assert.deepEqual(rowsOf(v), ['A', '_', '.'], 'a void splits the column');
});

test('refill fills every space deterministically from the RNG', () => {
  const mk = () => boardFrom(['A..', 'B.C']);
  const a = mk(), b2 = mk();
  applyGravity(a, 'down', () => ({ t: 'dot', id: a.nid++, c: new RNG(a.nid).int(4), k: 'n', ice: 0, lock: 0, link: null }));
  applyGravity(b2, 'down', () => ({ t: 'dot', id: b2.nid++, c: new RNG(b2.nid).int(4), k: 'n', ice: 0, lock: 0, link: null }));
  assert.equal(a.cells.every((c) => c.t === 'dot'), true);
  assert.deepEqual(rowsOf(a), rowsOf(b2));
  const r1 = resolveMove(boardFrom(['AAB', 'CDC']), replay(boardFrom(['AAB', 'CDC']), [0, 1], ALL), cfg(), new RNG(42));
  const r2 = resolveMove(boardFrom(['AAB', 'CDC']), replay(boardFrom(['AAB', 'CDC']), [0, 1], ALL), cfg(), new RNG(42));
  assert.deepEqual(rowsOf(r1.board), rowsOf(r2.board));
  assert.equal(countDots(r1.board), 6);
});

test('gravity shifts follow the published sequence', () => {
  const b = boardFrom(['AAB', 'CDC', 'BCD']);
  const g = { every: 2, seq: ['down', 'left'] };
  const r1 = resolveMove(b, replay(b, [0, 1], ALL), cfg({ gravity: g }), new RNG(3), 1);
  assert.equal(r1.board.g, 'down');
  const r2 = resolveMove(b, replay(b, [0, 1], ALL), cfg({ gravity: g }), new RNG(3), 2);
  assert.equal(r2.board.g, 'left');
  assert.equal(r2.ev.gravity, 'left');
});

test('stones: cracked stones break after an adjacent clear; solid stones stay', () => {
  const b = boardFrom(['AA#', '%BC']);
  const { board, ev } = resolveMove(b, replay(b, [0, 1], ALL), cfg({ refill: false }), new RNG(1));
  assert.equal(ev.stonesBroken, 1);
  assert.equal(board.cells[2].t, 'stone');
});

test('pulse dots clear their surroundings; linked dots clear their partner; each dot counts once', () => {
  const b = boardFrom(['AAB', 'CDC', 'BCD']);
  b.cells[1].k = 'pulse';
  b.cells[8].link = 0; b.cells[6].link = 0;
  const { ev } = resolveMove(b, replay(b, [0, 1], ALL), cfg({ refill: false }), new RNG(1));
  const ids = ev.gone.map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length, 'no dot counted twice');
  assert.ok(ev.chains >= 1);
  assert.equal(ev.removedTotal, ids.length);
  assert.ok(ev.gone.some((g) => g.i === 4), 'pulse cleared the cell below it');
});

test('drop objects are collected on an exit, and slip down beside a clear', () => {
  const b = boardFrom(['@B', 'AA', 'CD']);
  b.exit = [false, false, false, false, true, true];
  const { ev, board } = resolveMove(b, replay(b, [2, 3], ALL), cfg({ refill: false }), new RNG(1));
  // the anchor falls one row (dots below it cleared) and slips past C into the exit row
  assert.equal(ev.anchors, 1);
  assert.equal(board.cells.some((c) => c.t === 'anchor'), false);
});

test('scoring table and order of operations', () => {
  assert.deepEqual([2, 3, 4, 5, 6, 8, 10].map(baseScore), [20, 30, 50, 70, 90, 140, 200]);
  const ev = { len: 4, type: 'colour', extra: 3, chains: 0 };
  assert.equal(moveScore(ev, 0).total, (50 * 2 + 30) * 1);
  assert.equal(moveScore(ev, 2).total, (50 * 2 + 30) * 2);
});

test('Flow Streak rises on qualifying moves; basic moves reduce or reset it', () => {
  const good = { len: 5, type: 'none', chains: 0 }, basic = { len: 2, type: 'none', chains: 0 };
  let f = 0;
  for (let k = 0; k < 6; k++) f = nextFlow(f, good);
  assert.equal(f, 4);
  assert.equal(nextFlow(4, basic, 'reduce'), 3);
  assert.equal(nextFlow(4, basic, 'reset'), 0);
  assert.equal(nextFlow(0, { len: 2, type: 'colour', chains: 0 }), 1);
});

test('objective tracking, including balance limits', () => {
  const o = initObjectives([{ type: 'collect', color: 0, n: 3 }, { type: 'loop', kind: 'colour', n: 1 }, { type: 'long', len: 4, n: 1 }]);
  applyObjectives(o, { removed: { 0: 3 }, type: 'colour', len: 4, iceBroken: 0, anchors: 0, enclosedRemoved: 0, unlocked: 0, chains: 0 }, boardFrom(['A']));
  assert.equal(allDone(o), true);
  const bal = initObjectives([{ type: 'balance', color: 1, n: 2, max: 3 }]);
  applyObjectives(bal, { removed: { 1: 4 }, type: 'none', len: 4 }, boardFrom(['A']));
  assert.equal(anyBust(bal), true);
});

test('deadlocks are detected and a shuffle restores a valid move without changing the pieces', () => {
  const dead = boardFrom(['ABC', 'BCA', 'CAB']);
  assert.equal(hasValidMove(dead), false);
  const before = dead.cells.map((c) => c.c).sort().join();
  shuffleBoard(dead, new RNG(9));
  assert.equal(hasValidMove(dead), true);
  assert.equal(dead.cells.map((c) => c.c).sort().join(), before);
  const withStone = boardFrom(['AB#', 'BAB', 'ABA']);
  shuffleBoard(withStone, new RNG(4));
  assert.equal(withStone.cells[2].t, 'stone', 'obstacles stay in place');
});
