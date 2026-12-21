// Precompute level calibration (moves, stars, validated objectives) and Precision puzzles.
// Output: data/levels.json, data/precision.json. Deterministic for a given GEN_VERSION.
import { writeFileSync } from 'node:fs';
import { GEN_VERSION, CAL_VERSION } from '../js/constants.js';
import { classicSpec, gravitySpec, precisionSpec } from '../js/generator.js';
import { finalize } from '../js/calibrate.js';
import { solveFixed } from '../js/solver.js';

const which = process.argv[2] || 'all';
const t0 = Date.now();
if (which === 'all' || which === 'levels') {
  const out = { gen: GEN_VERSION, cal: CAL_VERSION, classic: {}, gravity: {}, simplified: [] };
  for (let n = 1; n <= 300; n++) {
    const f = finalize(classicSpec(n), 4);
    out.classic[n] = { o: f.objectives, m: f.moves, s: f.stars };
    if (f.simplified) out.simplified.push(n);
  }
  for (let k = 1; k <= 60; k++) {
    const f = finalize(gravitySpec(k), 4);
    out.gravity[k] = { o: f.objectives, m: f.moves, s: f.stars };
  }
  writeFileSync(new URL('../data/levels.json', import.meta.url), JSON.stringify(out));
  console.log('levels done', (Date.now() - t0) / 1000 + 's', 'simplified', out.simplified.length);
}
if (which === 'all' || which === 'precision') {
  const puzzles = [];
  for (let k = 0; k < 36; k++) {
    for (let seed = 0; seed < 40; seed++) {
      const spec = precisionSpec(k, seed);
      const r = solveFixed(spec, k < 10 ? 150 : 220, 30, 6000);
      if (r && r.moves >= 4 + Math.floor(k / 9)) { puzzles.push({ k, seed, target: r.moves, solution: r.solution }); break; }
    }
    if (puzzles.length !== k + 1) console.log("no puzzle for", k);
  }
  writeFileSync(new URL('../data/precision.json', import.meta.url), JSON.stringify({ gen: GEN_VERSION, puzzles }));
  console.log('precision done', puzzles.length, puzzles.map((p) => p.target).join(','), (Date.now() - t0) / 1000 + 's');
}
