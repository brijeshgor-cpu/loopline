// Save management: settings, progress, statistics, achievements and saved sessions.
// One versioned JSON blob in localStorage. Every access is guarded: the game works without storage.

import { SAVE_VERSION } from './constants.js';

const KEY = 'loopline.save';

export const DEFAULT_SETTINGS = {
  theme: 'auto', palette: 'loopline', shape: 'circle', line: 'solid', clearFx: 'shrink',
  symbols: false, contrast: false, motion: 'standard', sound: true, haptics: true, input: 'drag', text: 1,
  zenSize: 7, zenColors: 4, zenScore: true,
};

const blankStats = () => ({
  games: 0, wins: 0, connections: 0, dots: 0, longest: 0, loops: { colour: 0, capture: 0, double: 0 },
  captureMax: 0, maxFlow: 0, ice: 0, chains: 0, best: 0, time: 0, hints: 0, undos: 0, shuffles: 0, scoreSum: 0,
});

export function blankSave() {
  return {
    v: SAVE_VERSION,
    settings: { ...DEFAULT_SETTINGS },
    classic: { highest: 1, levels: {} },            // n → { stars, best, golden, attempts, done }
    gravity: { highest: 1, levels: {} },
    precision: { levels: {} },                        // k → { best (fewest moves), stars, time }
    bests: { endless: 0, endlessRun: 0, rush: {}, survival: 0, precisionFast: null },
    daily: { results: {}, streak: 0, longest: 0, last: null },
    weekly: {},                                       // weekKey → { scores: [5], done }
    stats: { all: blankStats(), modes: {} },
    recent: [],                                       // last 20 finished games { mode, score, won, d }
    ach: {},                                          // id → date unlocked
    sessions: {},                                     // mode → serialized Game state
    seen: {},                                         // coach cards seen
    recorded: {},                                     // game ids already counted (prevents double stats)
  };
}

let mem = null;

function migrate(d) {
  const base = blankSave();
  if (!d || typeof d !== 'object') return base;
  // v1 is the first format; future versions convert here and bump `v`.
  const out = { ...base, ...d, v: SAVE_VERSION };
  out.settings = { ...base.settings, ...(d.settings || {}) };
  out.stats = { all: { ...blankStats(), ...(d.stats?.all || {}) }, modes: d.stats?.modes || {} };
  out.bests = { ...base.bests, ...(d.bests || {}) };
  out.daily = { ...base.daily, ...(d.daily || {}) };
  return out;
}

export function load() {
  if (mem) return mem;
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { raw = null; }
  mem = migrate(raw);
  return mem;
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* storage full or blocked */ }
}

export function reset() { mem = blankSave(); save(); return mem; }

export function modeStats(mode) {
  const d = load();
  if (!d.stats.modes[mode]) d.stats.modes[mode] = blankStats();
  return d.stats.modes[mode];
}

// Count a finished game once (ids are unique per attempt).
export function recordGame(game, gameId, extra = {}) {
  const d = load();
  if (d.recorded[gameId]) return false;
  d.recorded[gameId] = 1;
  const keys = Object.keys(d.recorded);
  if (keys.length > 400) for (const k of keys.slice(0, keys.length - 400)) delete d.recorded[k];
  const s = game.s;
  for (const st of [d.stats.all, modeStats(s.spec.mode)]) {
    st.games++;
    if (s.status === 'won') st.wins++;
    st.connections += s.used;
    st.dots += s.stats.cleared;
    st.longest = Math.max(st.longest, s.stats.longest);
    for (const k of ['colour', 'capture', 'double']) st.loops[k] += s.stats.loops[k];
    st.captureMax = Math.max(st.captureMax, s.stats.captureMax);
    st.maxFlow = Math.max(st.maxFlow, s.stats.maxFlow);
    st.ice += s.stats.ice; st.chains += s.stats.chains;
    st.best = Math.max(st.best, s.score);
    st.scoreSum += s.score;
    st.time += Math.round(s.time);
    st.hints += s.assists.hint; st.undos += s.assists.undo; st.shuffles += s.assists.shuffle;
  }
  d.recent.push({ mode: s.spec.mode, score: s.score, won: s.status === 'won', d: Date.now(), ...extra });
  if (d.recent.length > 20) d.recent.shift();
  save();
  return true;
}

export function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, '0')}`;
}

export function dailyNumber(dateStr) {
  return Math.round((new Date(dateStr + 'T12:00:00') - new Date('2026-01-01T12:00:00')) / 86400000) + 1;
}

// Adopt a save carried over by the host (when localStorage is unavailable).
export function adopt(obj) { mem = migrate(obj); return mem; }
export function storageWorks() {
  try { localStorage.setItem('loopline.t', '1'); localStorage.removeItem('loopline.t'); return true; } catch { return false; }
}
export function hasStoredSave() { try { return !!localStorage.getItem(KEY); } catch { return false; } }
