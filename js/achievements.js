// Achievements, checked after each finished game (never mid-move, so they don't interrupt play).

import { load, save } from './storage.js';

export const ACHIEVEMENTS = [
  { id: 'first-connection', name: 'First Connection', desc: 'Complete your first level.', test: (d) => d.stats.all.wins >= 1 },
  { id: 'full-circle', name: 'Full Circle', desc: 'Create your first Colour Loop.', test: (d) => d.stats.all.loops.colour >= 1 },
  { id: 'inside-lines', name: 'Inside the Lines', desc: 'Create your first Capture Loop.', test: (d) => d.stats.all.loops.capture >= 1 },
  { id: 'double-trouble', name: 'Double Trouble', desc: 'Create your first Double Loop.', test: (d) => d.stats.all.loops.double >= 1 },
  { id: 'long-story', name: 'Long Story', desc: 'Connect 20 dots in one move.', test: (d) => d.stats.all.longest >= 20 },
  { id: 'golden-touch', name: 'Golden Touch', desc: 'Earn 10 Golden Loop awards.', test: (d) => Object.values(d.classic.levels).filter((l) => l.golden).length >= 10 },
  { id: 'in-the-flow', name: 'In the Flow', desc: 'Reach a ×4 multiplier.', test: (d) => d.stats.all.maxFlow >= 4 },
  { id: 'century', name: 'Century', desc: 'Complete 100 levels.', test: (d) => Object.values(d.classic.levels).filter((l) => l.done).length >= 100 },
  { id: 'endless-thinking', name: 'Endless Thinking', desc: 'Score 20,000 in one Endless run.', test: (d) => d.bests.endless >= 20000 },
  { id: 'daily-ritual', name: 'Daily Ritual', desc: 'Complete seven daily challenges in a row.', test: (d) => d.daily.longest >= 7 },
  { id: 'icebreaker', name: 'Icebreaker', desc: 'Break 500 ice layers.', test: (d) => d.stats.all.ice >= 500 },
  { id: 'colour-master', name: 'Colour Master', desc: 'Clear 10,000 dots.', test: (d) => d.stats.all.dots >= 10000 },
  { id: 'pure-skill', name: 'Pure Skill', desc: 'Complete 25 levels without assistance.', test: (d) => Object.values(d.classic.levels).filter((l) => l.clean).length >= 25 },
];

// Returns achievements newly unlocked.
export function checkAchievements() {
  const d = load();
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (!d.ach[a.id] && a.test(d)) { d.ach[a.id] = Date.now(); fresh.push(a); }
  }
  if (fresh.length) save();
  return fresh;
}

// Is a cosmetic palette unlocked? (`level:N` = reach Classic level N, `ach:id` = an achievement)
export function paletteUnlocked(p) {
  if (!p.unlock) return true;
  const d = load();
  const [kind, v] = p.unlock.split(':');
  if (kind === 'level') return d.classic.highest > Number(v);
  if (kind === 'ach') return !!d.ach[v];
  return false;
}

export function unlockText(p) {
  if (!p.unlock) return '';
  const [kind, v] = p.unlock.split(':');
  if (kind === 'level') return `Complete level ${v}`;
  const a = ACHIEVEMENTS.find((x) => x.id === v);
  return a ? `Earn “${a.name}”` : '';
}
