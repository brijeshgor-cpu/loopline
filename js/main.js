// User interface: screens, game screen wiring, results, modes, statistics and settings.

import { APP_VERSION, GEN_VERSION, CAL_VERSION, PALETTES, HIGH_CONTRAST, FLOW, LOOP_LABEL, COLOR_NAMES, DIFF_LABEL } from './constants.js';
import { classicSpec, dailySpec, weeklySpec, gravitySpec, survivalSpec, endlessSpec, zenSpec, rushSpec, precisionSpec, INTROS } from './generator.js';
import { finalize } from './calibrate.js';
import { Game, MODE_RULES } from './game.js';
import { BoardView } from './render.js';
import { Gesture } from './input.js';
import { analyze, replay } from './path.js';
const replayPath = (game, seq) => replay(game.board, seq, game.spec.loops);
import { DIR_ARROW, xOf, yOf } from './board.js';
import { hint as solverHint } from './solver.js';
import { objShort, objLabel, objDone, objBust, remaining, target } from './objectives.js';
import { load, save, reset as resetSave, recordGame, localDate, isoWeek, dailyNumber, modeStats, adopt, storageWorks, hasStoredSave } from './storage.js';
import { ACHIEVEMENTS, checkAchievements, paletteUnlocked, unlockText } from './achievements.js';
import { sfx, haptic, setSound, setHaptics } from './audio.js';
import { RNG } from './rng.js';

const app = document.getElementById('app');
const live = document.getElementById('live');
let S = load();
let DATA = { levels: null, precision: null };
let cleanup = [];
let here = { screen: 'home' };

const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  hint: '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4l12 8-12 8z"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>',
  inf: '<svg viewBox="0 0 24 24"><path d="M7 8c-2.2 0-4 1.8-4 4s1.8 4 4 4c4 0 6-8 10-8 2.2 0 4 1.8 4 4s-1.8 4-4 4c-4 0-6-8-10-8z"/></svg>',
  grid: '<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="12" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>',
  leaf: '<svg viewBox="0 0 24 24"><path d="M5 19c8 0 14-6 14-14-8 0-14 6-14 14z"/><path d="M5 19l7-7"/></svg>',
  timer: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg>',
  target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
  grav: '<svg viewBox="0 0 24 24"><path d="M12 3v14M6 11l6 6 6-6M5 21h14"/></svg>',
  week: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 13h2M11 13h2M15 13h2M7 17h2"/></svg>',
  chev: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M9 6l6 6-6 6"/></svg>',
  ice: '<svg viewBox="0 0 24 24"><path d="M12 2v20M3 7l18 10M21 7L3 17"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  loop: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="4"/></svg>',
  drop: '<svg viewBox="0 0 24 24"><path d="M12 4v14M6 12l6 6 6-6"/></svg>',
  chain: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/></svg>',
  long: '<svg viewBox="0 0 24 24"><path d="M3 12h18"/><circle cx="4" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="20" cy="12" r="1.5"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 3v13M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
};

const COACH = {
  'colour-loop': ['Colour Loop', 'Join four or more dots of one colour into a closed shape, such as a square, ending on the dot you started from. Every dot of that colour clears, and the new dots that drop in are other colours.'],
  ice: ['Frozen dots', 'Each connection through a frozen dot breaks one layer of ice. Once the ice is gone, the dot clears as normal.'],
  stones: ['Stones', 'Stones block connections and falling dots. Cracked stones break after you clear dots next to them.'],
  wild: ['Wild dots', 'A wild dot joins a connection of any colour, but the connection still keeps one colour.'],
  capture: ['Capture Loop', 'Close a loop around other dots. The loop’s colour clears, and so does every dot inside it, whatever its colour.'],
  lock: ['Locked dots', 'Locked dots can’t be connected. Clear dots next to one to open its lock; the number shows how many clears it needs.'],
  drop: ['Drop objects', 'Get each drop object to the bottom row. Clear the dots under it, and it also slips down a space whenever you clear a dot right next to it.'],
  shift: ['Colour-shifting dots', 'These dots change colour after every move. The small arc shows the colour they become next.'],
  gravity: ['Gravity shifts', 'Every few moves gravity changes direction. The arrow under the level shows where it goes next and when.'],
  bridge: ['Bridge dots', 'A bridge dot connects across one space, in the direction its arrows point.'],
  double: ['Double Loop', 'Close one loop, keep dragging from the junction dot and close a second loop before you let go.'],
  link: ['Linked dots', 'Dots with the same symbol are linked: clear one and its partner clears too.'],
  pulse: ['Pulse dots', 'When a pulse dot clears, it clears the eight cells around it too. Pulses can set each other off.'],
};

/* ---------- settings & theme ---------- */

function applySettings() {
  const st = S.settings, root = document.documentElement;
  if (st.theme === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', st.theme);
  root.style.setProperty('--ts', st.text);
  root.classList.toggle('rm', st.motion === 'reduced');
  setSound(st.sound); setHaptics(st.haptics);
}
const palette = () => PALETTES[S.settings.palette] && paletteUnlocked(PALETTES[S.settings.palette]) ? PALETTES[S.settings.palette] : PALETTES.loopline;
const dotColors = () => (S.settings.contrast ? HIGH_CONTRAST : palette().dots);
const symbolsOn = () => S.settings.symbols || !!palette().symbols;
const animSpeed = (mode) => (S.settings.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : S.settings.motion === 'fast' || mode === 'rush' ? 0.55 : 1);
function themeVars() {
  const probe = document.createElement('div');
  document.body.appendChild(probe);
  const res = (n) => { probe.style.color = `var(${n})`; return getComputedStyle(probe).color; };
  const t = { bg: res('--bg'), boardBg: res('--board'), ink: res('--ink'), sub: res('--sub'), stone: res('--stone'), ice: res('--ice'), iceEdge: res('--ice-edge'), wild: res('--wild') };
  probe.remove();
  return t;
}

function announce(msg) { live.textContent = ''; setTimeout(() => { live.textContent = msg; }, 30); }
function toast(msg, ms = 2600) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg; t.setAttribute('role', 'status');
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
const fmt = (n) => Math.round(n).toLocaleString('en-GB');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- navigation ---------- */

function go(screen, arg) {
  cleanup.forEach((f) => f()); cleanup = [];
  document.querySelectorAll('.veil').forEach((v) => v.remove());
  here = { screen, arg };
  SCREENS[screen](arg);
  window.scrollTo(0, 0);
}
const top = (title, back = 'home', right = '') => `<header class="top"><button class="ib" data-go="${back}" aria-label="Back">${ICON.back}</button><h1>${title}</h1>${right || '<span></span>'}</header>`;
function wireGo(root = app) {
  root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go, b.dataset.arg)));
}

/* ---------- level specs (precomputed calibration, else simulate and cache) ---------- */

function cached(spec) {
  const table = spec.mode === 'classic' ? DATA.levels?.classic : spec.mode === 'gravity' ? DATA.levels?.gravity : null;
  const key = spec.mode === 'classic' ? spec.n : spec.mode === 'gravity' ? spec.id.split('-')[1] : null;
  if (table && DATA.levels.gen === GEN_VERSION && DATA.levels.cal === CAL_VERSION && table[key]) {
    const r = table[key];
    return { ...spec, objectives: r.o, moves: r.m, stars: r.s };
  }
  const ck = `loopline.cal.${GEN_VERSION}.${CAL_VERSION}.${spec.id}`;
  try { const c = JSON.parse(localStorage.getItem(ck)); if (c) return { ...spec, objectives: c.o, moves: c.m, stars: c.s }; } catch { /* no cache */ }
  const f = finalize(spec, 3);
  try { localStorage.setItem(ck, JSON.stringify({ o: f.objectives, m: f.moves, s: f.stars })); } catch { /* ignore */ }
  return f;
}

/* ---------- home ---------- */

const SCREENS = {};
let lastKey = null;

SCREENS.home = () => {
  const cl = S.sessions.classic;
  const n = cl && cl.status === 'play' ? cl.spec.n : S.classic.highest;
  const today = localDate();
  const dres = S.daily.results[today];
  app.innerHTML = `<div class="home">
    <header class="top"><span></span><span></span><button class="ib" data-go="settings" aria-label="Settings">${ICON.gear}</button></header>
    <div class="brand"><h1>loopline.</h1><p>Connect. Clear. Repeat.</p></div>
    <canvas id="hero" aria-hidden="true"></canvas>
    <button class="cont" id="cont"><b>Continue Playing</b><span>Classic · Level ${n}${cl && cl.status === 'play' ? ' · in progress' : ''}</span></button>
    <div class="list">
      ${row('daily', ICON.cal, 'Daily Loop', dres ? (dres.won ? 'Completed today' : 'Played today') : `Daily #${dailyNumber(today)}`, S.daily.streak ? `${S.daily.streak}-day streak` : '')}
      ${row('endless', ICON.inf, 'Endless', S.bests.endless ? `Best ${fmt(S.bests.endless)}` : 'How long can you last?')}
      ${row('modes', ICON.grid, 'Game Modes', 'Zen, Rush, Precision, Survival, Gravity, Weekly')}
      ${row('stats', ICON.chart, 'Your Progress', `${Object.values(S.classic.levels).filter((l) => l.done).length} levels · ${Object.keys(S.ach).length} achievements`)}
    </div>
    <p class="foot">${S.stats.all.best ? `Personal best ${fmt(S.stats.all.best)}` : 'Find your first connection.'}</p>
  </div>`;
  wireGo();
  app.querySelector('#cont').addEventListener('click', () => playClassic(n));
  app.querySelectorAll('[data-row]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.row;
    if (k === 'endless') startEndless(); else go(k);
  }));
  heroAnim(app.querySelector('#hero'));
};

function row(key, icon, title, sub, right = '') {
  return `<button class="row" data-row="${key}">${icon}<span><b>${title}</b><br><small>${sub}</small></span><small>${right}</small><span class="chev">${ICON.chev}</span></button>`;
}

// The home picture: a small board where a Capture Loop draws itself and clears.
function heroAnim(cv) {
  const ctx = cv.getContext('2d');
  const N = 5;
  const cols = dotColors();
  const rng = new RNG(7);
  const grid = Array.from({ length: N * N }, () => 1 + rng.int(3));
  const ring = [6, 7, 8, 13, 18, 17, 16, 11];
  ring.forEach((i) => { grid[i] = 0; });
  grid[12] = 2;
  let t0 = performance.now(), raf = 0;
  const still = animSpeed() === 0;
  const t = themeVars();
  const draw = (now) => {
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = r.width, P = W / N;
    ctx.clearRect(0, 0, W, W);
    ctx.fillStyle = t.boardBg; ctx.beginPath(); ctx.roundRect(0, 0, W, W, P * 0.35); ctx.fill();
    const cycle = 4200;
    const ph = still ? 0.55 : ((now - t0) % cycle) / cycle;
    const draw01 = Math.min(1, ph / 0.5);
    const gone = ph > 0.62 ? Math.min(1, (ph - 0.62) / 0.12) : 0;
    const back = ph > 0.86 ? Math.min(1, (ph - 0.86) / 0.12) : 0;
    const C = (i) => [(i % N + 0.5) * P, (Math.floor(i / N) + 0.5) * P];
    const seg = draw01 * ring.length;
    if (seg > 0 && gone < 1) {
      ctx.fillStyle = cols[0]; ctx.globalAlpha = draw01 >= 1 ? 0.13 * (1 - gone) : 0;
      ctx.beginPath(); ring.forEach((i, k) => { const [x, y] = C(i); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1 - gone;
      ctx.strokeStyle = cols[0]; ctx.lineWidth = P * 0.15; ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath();
      const pts = [...ring, ring[0]];
      for (let k = 0; k <= Math.min(Math.floor(seg), ring.length); k++) { const [x, y] = C(pts[k]); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      if (seg < ring.length) {
        const k = Math.floor(seg), f = seg - k, [x0, y0] = C(pts[k]), [x1, y1] = C(pts[k + 1]);
        ctx.lineTo(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f);
      }
      ctx.stroke(); ctx.globalAlpha = 1;
    }
    grid.forEach((c, i) => {
      const [x, y] = C(i);
      const inLoop = ring.includes(i) || i === 12;
      let s = 1;
      if (inLoop && gone > 0) s = back > 0 ? back : 1 - gone;
      const selected = ring.indexOf(i) >= 0 && ring.indexOf(i) < seg + 1 && gone === 0;
      ctx.fillStyle = cols[c];
      ctx.beginPath(); ctx.arc(x, y, P * 0.29 * s * (selected ? 1.12 : 1), 0, Math.PI * 2); ctx.fill();
    });
    if (!still) raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  cleanup.push(() => cancelAnimationFrame(raf));
}

/* ---------- modes ---------- */

SCREENS.modes = () => {
  const run = S.sessions.survivalRun;
  app.innerHTML = `<div class="page">${top('Game Modes')}
    <div class="list">
      ${row('levels', ICON.grid, 'Classic', `Level ${S.classic.highest} · replay any level`)}
      ${row('daily', ICON.cal, 'Daily Loop', 'One shared puzzle a day')}
      ${row('weekly', ICON.week, 'Weekly Challenge', 'Five puzzles, one combined score')}
      ${row('endless', ICON.inf, 'Endless', S.bests.endless ? `Best ${fmt(S.bests.endless)} · ${S.bests.endlessRun} moves` : 'Earn moves with loops and long connections')}
      ${row('zen', ICON.leaf, 'Zen', 'No moves, no timer, no pressure')}
      ${row('rush', ICON.timer, 'Rush', 'Score as much as you can against the clock')}
      ${row('precision', ICON.target, 'Precision', 'Clear fixed boards in as few moves as possible')}
      ${row('survival', ICON.heart, 'Survival', run && run.lives > 0 ? `Run in progress · puzzle ${run.k + 1} · ${run.lives} lives` : `Best run ${S.bests.survival} puzzles`)}
      ${row('gravitylist', ICON.grav, 'Gravity', 'Boards where gravity changes direction')}
    </div></div>`;
  wireGo();
  app.querySelectorAll('[data-row]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.row;
    if (k === 'endless') startEndless();
    else if (k === 'zen') zenSheet();
    else if (k === 'rush') rushSheet();
    else if (k === 'survival') startSurvival();
    else go(k);
  }));
};

SCREENS.levels = () => {
  const hi = S.classic.highest;
  const max = Math.max(hi + 4, 40);
  let tiles = '';
  for (let n = 1; n <= max; n++) {
    const L = S.classic.levels[n] || {};
    const st = L.stars ? '★'.repeat(L.stars) : '';
    const intro = INTROS[n] ? ' · new' : '';
    tiles += `<button class="lv ${L.golden ? 'gold' : ''} ${n === hi ? 'cur' : ''}" data-n="${n}" ${n > hi ? 'disabled' : ''} aria-label="Level ${n}${L.stars ? `, ${L.stars} stars` : ''}${L.golden ? ', Golden Loop' : ''}${intro}">${n}<small>${st || '&nbsp;'}</small></button>`;
  }
  const golds = Object.values(S.classic.levels).filter((l) => l.golden).length;
  app.innerHTML = `<div class="page">${top('Classic', 'modes')}
    <p class="note">${Object.values(S.classic.levels).filter((l) => l.done).length} levels complete · ${golds} Golden Loop${golds === 1 ? '' : 's'}. A gold outline marks a level finished on the first try with no hints, undos or shuffles.</p>
    <div class="grid">${tiles}</div></div>`;
  wireGo();
  app.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => playClassic(+b.dataset.n)));
};

SCREENS.gravitylist = () => {
  const hi = S.gravity.highest;
  let tiles = '';
  for (let k = 1; k <= 60; k++) {
    const L = S.gravity.levels[k] || {};
    tiles += `<button class="lv ${k === hi ? 'cur' : ''}" data-k="${k}" ${k > hi ? 'disabled' : ''}>${k}<small>${L.stars ? '★'.repeat(L.stars) : '&nbsp;'}</small></button>`;
  }
  app.innerHTML = `<div class="page">${top('Gravity', 'modes')}<p class="note">Gravity turns every few moves, always in the order shown under the level. Plan where the dots will fall.</p><div class="grid">${tiles}</div></div>`;
  wireGo();
  app.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => {
    const k = +b.dataset.k;
    startGame(cached(gravitySpec(k)), { key: 'gravity' });
  }));
};

SCREENS.precision = () => {
  const list = DATA.precision?.puzzles || [];
  let tiles = '';
  list.forEach((p, k) => {
    const L = S.precision.levels[k] || {};
    const open = k === 0 || S.precision.levels[k - 1]?.best;
    tiles += `<button class="lv" data-k="${k}" ${open ? '' : 'disabled'} aria-label="Puzzle ${k + 1}, target ${p.target} moves${L.best ? `, best ${L.best}` : ''}">${k + 1}<small>${L.stars ? '★'.repeat(L.stars) : `${p.target} mv`}</small></button>`;
  });
  app.innerHTML = `<div class="page">${top('Precision', 'modes')}<p class="note">Fixed boards with no new dots. Clear every dot. Each target was found by the solver; match it for three stars, beat it if you can.</p><div class="grid">${tiles || '<p class="note">Puzzles are loading…</p>'}</div></div>`;
  wireGo();
  app.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => startPrecision(+b.dataset.k)));
};

SCREENS.daily = () => {
  const today = localDate();
  const res = S.daily.results[today];
  const sess = S.sessions.daily;
  const inProgress = sess && sess.status === 'play' && sess.spec.date === today;
  app.innerHTML = `<div class="page">${top('Daily Loop', 'home')}
    <h2>Daily #${dailyNumber(today)}</h2>
    <p class="note">${new Date(today + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}. Everyone gets the same board and the same new dots. One official attempt; replays are practice.</p>
    <div class="tiles">
      <div class="tile"><b>${S.daily.streak}</b><span>Current streak</span></div>
      <div class="tile"><b>${S.daily.longest}</b><span>Longest streak</span></div>
      ${res ? `<div class="tile"><b>${fmt(res.score)}</b><span>Today · ${res.won ? 'completed' : 'not completed'}</span></div><div class="tile"><b>${res.used}/${res.moves}</b><span>Moves used</span></div>` : ''}
    </div>
    <div class="acts" style="margin-top:16px">
      ${res ? `<button class="btn pri" id="prac">Practise today’s puzzle</button><button class="btn" id="shr">Share result</button>` : `<button class="btn pri" id="play">${inProgress ? 'Resume' : 'Play'} today’s puzzle</button>`}
    </div>
    <h3>Recent</h3><div class="list">${Object.entries(S.daily.results).slice(-7).reverse().map(([d, r]) => `<div class="row" style="cursor:default"><span>${r.won ? '✓' : '·'}</span><span>${d}</span><small>${fmt(r.score)}</small><span></span></div>`).join('') || '<div class="row" style="cursor:default"><span></span><small>No daily puzzles yet</small></div>'}</div>
  </div>`;
  wireGo();
  app.querySelector('#play')?.addEventListener('click', () => {
    if (inProgress) resumeSession('daily'); else startGame(cached(dailySpec(today)), { key: 'daily' });
  });
  app.querySelector('#prac')?.addEventListener('click', () => startGame(cached(dailySpec(today)), { key: 'dailyPractice', practice: true }));
  app.querySelector('#shr')?.addEventListener('click', () => shareText(dailyShare(today, res)));
};

SCREENS.weekly = () => {
  const wk = isoWeek();
  const W = S.weekly[wk] || { scores: [null, null, null, null, null] };
  const total = W.scores.reduce((s, x) => s + (x || 0), 0);
  app.innerHTML = `<div class="page">${top('Weekly Challenge', 'modes')}
    <h2>Week ${wk.split('-W')[1]}</h2><p class="note">Five puzzles, getting harder. Your best score on each adds up. New puzzles every Monday.</p>
    <div class="tiles"><div class="tile"><b>${fmt(total)}</b><span>Combined score</span></div><div class="tile"><b>${W.scores.filter((x) => x != null).length}/5</b><span>Puzzles played</span></div></div>
    <div class="list" style="margin-top:14px">${W.scores.map((s, k) => `<button class="row" data-k="${k}"><span>${k + 1}</span><span><b>${['Easy', 'Normal', 'Challenging', 'Hard', 'Expert'][k]}</b></span><small>${s == null ? 'Not played' : fmt(s)}</small><span class="chev">${ICON.chev}</span></button>`).join('')}</div></div>`;
  wireGo();
  app.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => startGame(cached(weeklySpec(wk, +b.dataset.k)), { key: 'weekly' })));
};

SCREENS.stats = (mode = 'all') => {
  const st = mode === 'all' ? S.stats.all : modeStats(mode);
  const lv = Object.values(S.classic.levels);
  const done = lv.filter((l) => l.done);
  const first = lv.filter((l) => l.firstWin).length;
  const tried = lv.filter((l) => l.attempts).length;
  const t = Math.round(st.time / 60);
  const tiles = [
    [done.length, 'Levels completed'], [S.classic.highest - 1, 'Highest Classic level'], [fmt(st.dots), 'Dots cleared'], [fmt(st.connections), 'Connections'],
    [st.longest, 'Longest connection'], [st.loops.colour, 'Colour Loops'], [st.loops.capture, 'Capture Loops'], [st.loops.double, 'Double Loops'],
    [st.captureMax, 'Largest capture'], [lv.filter((l) => l.golden).length, 'Golden Loops'], [st.games ? fmt(st.scoreSum / st.games) : '–', 'Average score'],
    [tried ? Math.round((first / tried) * 100) + '%' : '–', 'First-attempt wins'], [FLOW[st.maxFlow].name, 'Highest Flow'], [fmt(S.bests.endless), 'Endless best'],
    [Object.entries(S.bests.rush).map(([k, v]) => `${k < 120 ? k + 's' : k / 60 + 'm'} ${fmt(v)}`).join(' · ') || '–', 'Rush bests'], [S.bests.survival, 'Survival best'],
    [S.daily.streak, 'Daily streak'], [S.daily.longest, 'Longest daily streak'], [t >= 60 ? `${Math.floor(t / 60)}h ${t % 60}m` : `${t}m`, 'Time played'],
    [st.hints, 'Hints used'], [st.undos, 'Undos used'], [`${Object.keys(S.ach).length}/${ACHIEVEMENTS.length}`, 'Achievements'],
  ];
  const rec = S.recent.filter((r) => mode === 'all' || r.mode === mode);
  const mx = Math.max(1, ...rec.map((r) => r.score));
  const modes = ['all', 'classic', 'daily', 'weekly', 'endless', 'rush', 'zen', 'precision', 'survival', 'gravity'];
  app.innerHTML = `<div class="page">${top('Your Connections', 'home', `<button class="ib" data-go="achievements" aria-label="Achievements">${ICON.trophy}</button>`)}
    <div class="seg" role="group" aria-label="Mode">${modes.map((m) => `<button data-m="${m}" aria-pressed="${m === mode}">${m === 'all' ? 'All' : m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>
    <h3>Recent games</h3>
    <div class="bars" aria-label="Scores of your last ${rec.length} games">${rec.map((r) => `<i class="${r.won ? 'w' : ''}" style="height:${Math.max(4, (r.score / mx) * 100)}%" title="${r.mode} ${fmt(r.score)}"></i>`).join('') || '<small class="note">Play a game to see your trend.</small>'}</div>
    <p class="note">Green bars are completed puzzles.</p>
    <div class="tiles">${tiles.map(([b, s]) => `<div class="tile"><b>${b}</b><span>${s}</span></div>`).join('')}</div>
  </div>`;
  wireGo();
  app.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => go('stats', b.dataset.m)));
};

SCREENS.achievements = () => {
  app.innerHTML = `<div class="page">${top('Achievements', 'stats')}
    ${ACHIEVEMENTS.map((a) => `<div class="ach ${S.ach[a.id] ? 'on' : ''}"><i>${S.ach[a.id] ? '★' : '·'}</i><div><b>${a.name}</b><small>${a.desc}${S.ach[a.id] ? ' · ' + new Date(S.ach[a.id]).toLocaleDateString('en-GB') : ''}</small></div></div>`).join('')}
  </div>`;
  wireGo();
};

SCREENS.settings = (ret) => {
  const st = S.settings;
  const seg = (key, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button data-set="${key}" data-v="${v}" aria-pressed="${String(st[key]) === String(v)}">${l}</button>`).join('')}</div>`;
  const tog = (key, label, sub) => `<div class="set"><div><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div><button class="sw" role="switch" aria-label="${label}" aria-checked="${!!st[key]}" data-tog="${key}"></button></div>`;
  const pals = Object.entries(PALETTES).map(([k, p]) => {
    const ok = paletteUnlocked(p);
    return `<button class="pal" data-pal="${k}" aria-pressed="${st.palette === k}" ${ok ? '' : 'disabled'}><span class="sw6">${p.dots.map((c) => `<i style="background:${c}"></i>`).join('')}</span><b>${p.name}</b><small>${ok ? p.note || '&nbsp;' : unlockText(p)}</small></button>`;
  }).join('');
  app.innerHTML = `<div class="page">${top('Settings', ret ? 'resume' : 'home')}
    <h3>Appearance</h3>
    <div class="set"><div><b>Theme</b></div>${seg('theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']])}</div>
    <div class="set"><div><b>Colours</b><small>Themes unlock as you play. They only change the look.</small></div><div class="pals">${pals}</div></div>
    <div class="set"><div><b>Dot shape</b></div>${seg('shape', [['circle', 'Round'], ['square', 'Square'], ['diamond', 'Diamond']])}</div>
    <div class="set"><div><b>Connection line</b></div>${seg('line', [['solid', 'Solid'], ['dotted', 'Dotted']])}</div>
    <div class="set"><div><b>Clearing animation</b></div>${seg('clearFx', [['shrink', 'Shrink'], ['burst', 'Fade out']])}</div>
    <h3>Accessibility</h3>
    ${tog('symbols', 'Symbols inside dots', 'A different shape for each colour')}
    ${tog('contrast', 'High contrast', 'Stronger colours')}
    <div class="set"><div><b>Motion</b></div>${seg('motion', [['standard', 'Standard'], ['fast', 'Fast'], ['reduced', 'Reduced']])}</div>
    <div class="set"><div><b>Connect by</b><small>Tap mode: tap dots one by one, then tap the last dot again (or Connect).</small></div>${seg('input', [['drag', 'Dragging'], ['tap', 'Tapping']])}</div>
    <div class="set"><div><b>Text size</b></div>${seg('text', [[0.9, 'Small'], [1, 'Standard'], [1.15, 'Large'], [1.3, 'Largest']])}</div>
    <h3>Sound and touch</h3>
    ${tog('sound', 'Sound effects')}
    ${tog('haptics', 'Haptic feedback', 'Where your device supports it')}
    <h3>Keyboard</h3>
    <p class="note">Focus the board, move with the arrow keys, press Space to add a dot and Enter to connect. Backspace steps back, Escape cancels, U undoes, H shows a hint.</p>
    <h3>Data</h3>
    <div class="acts"><button class="btn" id="rst">Reset all progress</button></div>
    <p class="note">Progress is saved on this device only. No account, no ads, no purchases.</p>
    <p class="ver">Loopline v${APP_VERSION} · generator ${GEN_VERSION}</p>
  </div>`;
  wireGo();
  const rerender = () => { save(); applySettings(); go('settings', ret); };
  app.querySelectorAll('[data-set]').forEach((b) => b.addEventListener('click', () => {
    const v = b.dataset.v; st[b.dataset.set] = isNaN(+v) ? v : +v; rerender();
  }));
  app.querySelectorAll('[data-tog]').forEach((b) => b.addEventListener('click', () => { st[b.dataset.tog] = !st[b.dataset.tog]; rerender(); }));
  app.querySelectorAll('[data-pal]').forEach((b) => b.addEventListener('click', () => { st.palette = b.dataset.pal; rerender(); }));
  app.querySelector('#rst').addEventListener('click', () => confirmSheet('Reset all progress?', 'Levels, statistics, streaks, achievements and saved games will be deleted from this device.', 'Reset', () => { S = resetSave(); applySettings(); go('home'); }));
};
SCREENS.resume = () => { const k = lastKey; if (k && S.sessions[k]) resumeSession(k); else go('home'); };

/* ---------- starting games ---------- */

function playClassic(n) {
  const cl = S.sessions.classic;
  if (cl && cl.status === 'play' && cl.spec.n === n) return resumeSession('classic');
  startGame(cached(classicSpec(n)), { key: 'classic' });
}

function startEndless() {
  const s = S.sessions.endless;
  if (s && s.status === 'play') return resumeSession('endless');
  startGame(endlessSpec((Date.now() & 0xffffff) >>> 0), { key: 'endless' });
}

function startPrecision(k) {
  const p = DATA.precision.puzzles[k];
  const spec = { ...precisionSpec(p.k, p.seed), k, id: `precision-${k}`, title: `Puzzle ${k + 1}`, moves: p.target + 3, target: p.target };
  startGame(spec, { key: 'precision' });
}

function startSurvival() {
  let run = S.sessions.survivalRun;
  if (run && run.lives > 0 && S.sessions.survival && S.sessions.survival.status === 'play') return resumeSession('survival');
  if (!run || run.lives <= 0) run = S.sessions.survivalRun = { seed: (Date.now() & 0xfffff) >>> 0, k: 0, lives: 3, score: 0 };
  save();
  startGame(cached(survivalSpec(run.seed, run.k)), { key: 'survival' });
}

function zenSheet() {
  const s = S.sessions.zen;
  const st = S.settings;
  sheet(`<h2>Zen</h2><p class="note">Unlimited moves and undo, no timer. The board recovers by itself when you run out of connections.</p>
    <div class="set"><div><b>Board size</b></div><div class="seg">${[5, 6, 7, 8, 9].map((n) => `<button data-z="zenSize" data-v="${n}" aria-pressed="${st.zenSize === n}">${n}×${n}</button>`).join('')}</div></div>
    <div class="set"><div><b>Colours</b></div><div class="seg">${[3, 4, 5, 6].map((n) => `<button data-z="zenColors" data-v="${n}" aria-pressed="${st.zenColors === n}">${n}</button>`).join('')}</div></div>
    <div class="set"><div><b>Show score</b></div><button class="sw" role="switch" aria-checked="${st.zenScore}" data-z="zenScore"></button></div>
    <div class="acts" style="margin-top:14px">${s && s.status === 'play' ? '<button class="btn pri" data-a="resume">Resume</button><button class="btn" data-a="new">New board</button>' : '<button class="btn pri" data-a="new">Start</button>'}<button class="btn" data-a="close">Cancel</button></div>`, (root, close) => {
    root.querySelectorAll('[data-z]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.z;
      st[k] = k === 'zenScore' ? !st[k] : +b.dataset.v;
      save(); close(); zenSheet();
    }));
    root.querySelector('[data-a=resume]')?.addEventListener('click', () => { close(); resumeSession('zen'); });
    root.querySelector('[data-a=new]').addEventListener('click', () => { close(); startGame(zenSpec((Date.now() & 0xffffff) >>> 0, st.zenSize, st.zenColors), { key: 'zen' }); });
    root.querySelector('[data-a=close]').addEventListener('click', close);
  });
}

function rushSheet() {
  const b = S.bests.rush;
  sheet(`<h2>Rush</h2><p class="note">Score as much as you can before time runs out. Basic connections reset your Flow Streak, so keep making loops and long chains.</p>
    <div class="acts">${[60, 180, 300].map((s) => `<button class="btn" data-s="${s}">${s < 120 ? s + ' seconds' : s / 60 + ' minutes'}${b[s] ? ` · best ${fmt(b[s])}` : ''}</button>`).join('')}<button class="btn" data-s="0">Cancel</button></div>`, (root, close) => {
    root.querySelectorAll('[data-s]').forEach((x) => x.addEventListener('click', () => {
      close();
      const s = +x.dataset.s;
      if (s) startGame(rushSpec((Date.now() & 0xffffff) >>> 0, s), { key: 'rush' });
    }));
  });
}

function startGame(spec, opts) {
  const game = new Game(spec);
  game.s.aid = `${spec.id}:${Date.now().toString(36)}`;
  game.s.key = opts.key;
  game.s.practice = !!opts.practice;
  if (spec.mode === 'classic' || spec.mode === 'gravity') {
    const book = spec.mode === 'classic' ? S.classic : S.gravity;
    const k = spec.mode === 'classic' ? spec.n : +spec.id.split('-')[1];
    const L = (book.levels[k] = book.levels[k] || {});
    L.attempts = (L.attempts || 0) + 1;
    game.s.attempt = L.attempts;
  }
  S.sessions[opts.key] = game.serialize();
  save();
  go('game', { game });
}

function resumeSession(key) {
  const st = S.sessions[key];
  if (!st) return go('home');
  st.hist = st.hist || [];
  go('game', { game: Game.restore(st) });
}

/* ---------- game screen ---------- */

SCREENS.game = ({ game }) => {
  const sp = game.spec;
  lastKey = game.s.key;
  const rules = game.rules;
  const mode = sp.mode;
  const modeLabel = { classic: 'Classic', daily: game.s.practice ? 'Daily · practice' : `Daily #${dailyNumber(sp.date || localDate())}`, weekly: 'Weekly', endless: 'Endless', zen: 'Zen', rush: 'Rush', precision: 'Precision', survival: 'Survival', gravity: 'Gravity' }[mode];
  const tools = [['undo', 'Undo', ICON.undo], ['hint', 'Hint', ICON.hint], ['shuffle', 'Shuffle', ICON.shuffle]].filter(([k]) => rules.assists[k] > 0);
  app.innerHTML = `
    <header class="top"><button class="ib" id="gBack" aria-label="Back to home">${ICON.back}</button><h1>loopline.</h1><button class="ib" id="gMenu" aria-label="Pause and options">${ICON.gear}</button></header>
    <div class="mode">${modeLabel}${sp.diff && mode !== 'zen' ? ` · ${DIFF_LABEL[sp.diff]}` : ''}</div>
    <h2 class="lvl">${esc(sp.title)}</h2>
    <div class="meta" id="meta"></div>
    <div class="hud"><div class="mv" id="mv"></div><div class="vr"></div><div class="objs" id="objs"></div></div>
    <div class="stage" id="stage"><canvas id="board" tabindex="0" role="application" aria-roledescription="puzzle board"></canvas></div>
    <div class="fb" id="fb" aria-hidden="true"></div>
    <div id="coach"></div>
    <div class="bar" id="bar">${tools.map(([k, l, ic]) => `<button class="tb" id="t-${k}" aria-label="${l}"><span class="k">${ic}<em hidden></em></span>${l}</button>`).join('')}<button class="tb go" id="t-go" hidden aria-label="Connect"><span class="k">${ICON.link}</span>Connect</button></div>
    <div class="status" id="status">Find your next connection.</div>`;
  const $ = (id) => app.querySelector('#' + id);
  const cv = $('board');
  const view = new BoardView(cv);
  view.colors = dotColors(); view.symbols = symbolsOn(); view.shape = S.settings.shape; view.lineStyle = S.settings.line; view.clearFx = S.settings.clearFx;
  view.speed = animSpeed(mode);
  view.levelColors = sp.colors; view.ncol = sp.colors.length;
  view.t = themeVars();
  view.setGame(game);
  let busy = false;
  let cursor = -1;
  const loops = () => sp.loops || { colour: true, capture: true, double: true };
  const playable = () => !busy && game.s.status === 'play';

  // Fit the canvas to the space left for it.
  const fit = () => {
    const st = $('stage');
    const aw = st.clientWidth, ah = Math.max(240, window.innerHeight - (st.getBoundingClientRect().top + window.scrollY) - ($('fb').offsetHeight + $('bar').offsetHeight + $('status').offsetHeight + $('coach').offsetHeight + 60));
    const r = game.board.w / game.board.h;
    let w = aw, h = aw / r;
    if (h > ah) { h = ah; w = ah * r; }
    cv.style.width = Math.floor(w) + 'px'; cv.style.height = Math.floor(h) + 'px';
  };
  fit();
  const onResize = () => { fit(); };
  window.addEventListener('resize', onResize);
  const mq = matchMedia('(prefers-color-scheme: dark)');
  const onScheme = () => { view.t = themeVars(); view.draw(); };
  mq.addEventListener('change', onScheme);

  const gesture = new Gesture(view, {
    canPlay: playable,
    loops,
    mode: () => S.settings.input,
    onChange: (path, action) => {
      if (action === 'add' || action === 'start') { sfx.dot(path.seq.length); haptic(6); }
      if (action === 'close') { sfx.loop(); haptic(16); }
      if (action === 'back') sfx.back();
      preview(path);
      $('t-go').hidden = !(S.settings.input === 'tap' && path.seq.length >= 2);
    },
    onCommit: (path) => commit(path),
  });

  function preview(path) {
    if (!path || path.seq.length < 2) { setFb(); return; }
    const a = analyze(game.board, path, loops());
    const col = a.color != null ? view.dot(a.color) : '';
    if (a.type !== 'none') {
      const extra = a.type === 'capture' || a.type === 'double' ? ` · ${a.enclosed.filter((i) => game.board.cells[i].t === 'dot').length} inside` : '';
      setFb(LOOP_LABEL[a.type], `${a.color != null ? 'Clears every ' + COLOR_NAMES[a.color] + ' dot' : 'Release to clear'}${extra}`, col, false);
    } else setFb(`${a.unique.length} dots`, '', col, false);
  }

  function setFb(big = '', small = '', color = '', pop = true) {
    $('fb').innerHTML = big ? `<div class="big ${pop ? 'pop' : ''}" style="${color ? `color:${color}` : ''}">${esc(big)}</div><div class="small">${esc(small)}</div>` : '';
  }

  function hud() {
    const s = game.s;
    const mv = $('mv');
    if (mode === 'rush') mv.innerHTML = `<b>${Math.max(0, Math.ceil(s.timeLeft))}</b><span>Seconds</span>`;
    else if (s.moves == null) mv.innerHTML = `<b>${s.used}</b><span>Moves</span>`;
    else mv.innerHTML = `<b>${s.moves}</b><span>${mode === 'endless' ? `Moves · max ${30}` : 'Moves'}</span>`;
    mv.classList.toggle('low', s.moves != null && s.moves <= 3 && s.status === 'play');
    let ob = '';
    if (s.objs.length) {
      ob = s.objs.map((o) => {
        const rem = o.type === 'balance' ? `${o.p}/${o.n}–${o.max}` : remaining(o);
        const icon = o.type === 'collect' || o.type === 'balance' ? `<i style="background:${view.dot(o.color)}"></i>` : `<i style="background:var(--ink)">${{ ice: ICON.ice, loop: ICON.loop, capture: ICON.loop, drop: ICON.drop, unlock: ICON.lock, chain: ICON.chain, long: ICON.long, clear: ICON.grid }[o.type] || ''}</i>`;
        return `<div class="ob ${objDone(o) ? 'done' : ''} ${objBust(o) ? 'bust' : ''}" title="${objLabel(o)}" aria-label="${objLabel(o)}: ${objDone(o) ? 'done' : rem + ' to go'}"><span class="${objDone(o) ? 'ck' : ''}">${icon}</span><span>${rem}</span></div>`;
      }).join('');
    } else {
      ob = `<div class="ob"><span style="font-size:1.6rem;font-weight:650">${mode === 'zen' && !S.settings.zenScore ? '–' : fmt(s.score)}</span><span class="flow">Score</span></div>`;
    }
    $('objs').innerHTML = ob;
    const fl = FLOW[s.flow];
    const g = game.nextGravity();
    const bits = [];
    if (s.objs.length && !(mode === 'zen' && !S.settings.zenScore)) bits.push(`<b>${fmt(s.score)}</b> pts`);
    bits.push(s.flow ? `<span class="flow"><b>${fl.name} ×${fl.m}</b></span>` : `<span class="flow">Flow ×1</span>`);
    if (sp.gravity) bits.push(`Gravity ${DIR_ARROW[game.board.g]}${g ? ` · ${DIR_ARROW[g.dir]} in ${g.inMoves}` : ''}`);
    if (mode === 'survival') { const run = S.sessions.survivalRun; bits.push(`${'♥'.repeat(run.lives)}${'♡'.repeat(3 - run.lives)}`); }
    if (mode === 'precision') bits.push(`Target ${sp.target}`);
    $('meta').innerHTML = bits.join(' · ');
    for (const [k] of tools) {
      const b = $('t-' + k);
      const left = game.assistLeft(k);
      b.disabled = !playable() || left <= 0 || (k === 'undo' && !game.canUndo());
      const em = b.querySelector('em');
      if (left !== Infinity && left >= 0) { em.hidden = false; em.textContent = left; } else em.hidden = true;
    }
    cv.setAttribute('aria-label', boardSummary());
    navBadge();
  }

  function boardSummary() {
    const s = game.s;
    const goals = s.objs.map((o) => `${objLabel(o)}: ${objDone(o) ? 'done' : remaining(o) + ' to go'}`).join('. ');
    return `${game.board.w} by ${game.board.h} board. ${s.moves != null ? s.moves + ' moves left. ' : ''}${goals}. Use arrow keys and Space to connect, Enter to finish.`;
  }

  function describeCell(i) {
    const c = game.board.cells[i];
    const where = `Row ${yOf(game.board, i) + 1}, column ${xOf(game.board, i) + 1}: `;
    if (c.t === 'void') return where + 'no cell';
    if (c.t === 'stone') return where + (c.hp ? `cracked stone, ${c.hp} to break` : 'stone');
    if (c.t === 'anchor') return where + 'drop object';
    if (c.t === 'empty') return where + 'empty';
    let d = c.k === 'wild' ? 'wild dot' : `${COLOR_NAMES[c.c]} dot`;
    if (c.k === 'shift') d += `, turns ${COLOR_NAMES[c.seq[(c.si + 1) % c.seq.length]]} next`;
    if (c.k === 'bridge') d += `, bridge ${c.br === 'h' ? 'left and right' : 'up and down'}`;
    if (c.k === 'pulse') d += ', pulse';
    if (c.link != null) d += `, linked pair ${c.link + 1}`;
    if (c.ice) d += `, frozen ${c.ice}`;
    if (c.lock) d += `, locked ${c.lock}`;
    if (gesture.path.seq.includes(i)) d += ', selected';
    return where + d;
  }

  function navBadge() { /* reserved for future online features */ }

  function persist() {
    const st = game.serialize();
    st.hist = st.hist.slice(-12);
    S.sessions[game.s.key] = st;
    save();
  }

  function commit(path) {
    if (!playable()) return;
    view.hintSeq = null;
    const before = game.board;
    const objsBefore = game.s.objs.filter(objDone).length;
    const res = game.commit(path);
    if (!res) { gesture.reset(); return; }
    busy = true;
    const ev = res.ev;
    if (ev.type !== 'none') view.flashLoop(ev.color != null ? view.dot(ev.color) : view.t.ink);
    sfx.clear(ev.removedTotal);
    view.animate(before, ev, () => { busy = false; afterMove(res); });
    // Feedback
    const col = ev.color != null ? view.dot(ev.color) : '';
    const parts = [];
    if (mode !== 'zen' || S.settings.zenScore) parts.push(`+${fmt(res.score.total)}`);
    if (res.flow > res.flowBefore) parts.push(`${FLOW[res.flow].name} ×${FLOW[res.flow].m}`);
    if (res.reward) parts.push(`+${res.reward.moves} move${res.reward.moves > 1 ? 's' : ''}`);
    if (ev.gravity) parts.push(`Gravity ${DIR_ARROW[ev.gravity]}`);
    const objsNow = game.s.objs.filter(objDone).length;
    let big = ev.type !== 'none' ? LOOP_LABEL[ev.type] : ev.chains ? 'Chain reaction' : ev.len >= 8 ? `${ev.len} dots` : '';
    if (objsNow > objsBefore && game.s.status === 'play') big = big || 'Objective complete';
    if (objsNow > objsBefore && big !== 'Objective complete') parts.push('Objective complete');
    if (big) setFb(big, parts.join(' · '), col); else setFb(parts.join(' · '), '', '', true);
    $('status').textContent = res.autoShuffle ? 'No connections left — the board was reshuffled. No move used.' : statusLine();
    hud();
    persist();
    announce(`${big ? big + '. ' : ''}${ev.removedTotal} dots cleared. ${game.s.moves != null ? game.s.moves + ' moves left. ' : ''}${game.s.objs.filter((o) => !objDone(o)).map((o) => `${objShort(o)} ${remaining(o)} to go`).join(', ')}`);
  }

  function statusLine() {
    const s = game.s;
    if (S.settings.input === 'tap') return 'Tap dots to connect; tap the last dot again to finish.';
    if (s.moves != null && s.moves <= 3 && s.status === 'play') return `${s.moves} move${s.moves === 1 ? '' : 's'} left.`;
    return 'Find your next connection.';
  }

  function afterMove(res) {
    if (res.autoShuffle) { view.syncInstant(); view.draw(); }
    hud();
    if (game.s.status !== 'play') endGame();
  }

  function endGame() {
    clearInterval(timer);
    const s = game.s;
    if (s.status === 'won') sfx.win(); else sfx.lose();
    persist();
    const info = recordEnd(game);
    setTimeout(() => resultsSheet(game, info), animSpeed(mode) ? 350 : 0);
  }

  // Toolbar
  $('t-undo')?.addEventListener('click', () => {
    if (busy || !game.undo()) return;
    gesture.reset(); view.hintSeq = null; view.syncInstant(); view.draw(); hud(); persist();
    setFb('Undone', 'The new dots will be the same if you repeat a move.');
  });
  $('t-hint')?.addEventListener('click', () => {
    if (!playable() || game.assistLeft('hint') <= 0) return;
    const p = solverHint(game);
    if (!p) return;
    game.s.assists.hint++;
    view.hintSeq = p.seq; view.loop();
    const a = analyze(game.board, p, loops());
    setFb(a.type !== 'none' ? `Try a ${LOOP_LABEL[a.type]}` : `Try these ${a.unique.length} dots`, 'Follow the dotted line.', a.color != null ? view.dot(a.color) : '');
    hud(); persist();
  });
  $('t-shuffle')?.addEventListener('click', () => {
    if (!playable() || !game.shuffle()) return;
    view.syncInstant(); view.draw(); hud(); persist();
    setFb('Shuffled', 'No move used. Counts as assistance.');
  });
  $('t-go').addEventListener('click', () => { if (gesture.path.seq.length >= 2) gesture.commit(); $('t-go').hidden = true; });
  $('gBack').addEventListener('click', () => go('home'));
  $('gMenu').addEventListener('click', () => pauseSheet(game, { restart, describe: () => describeBoard() }));

  function restart() {
    const sp0 = game.spec;
    if (mode === 'survival') return;
    startGame(sp0.mode === 'precision' ? sp0 : sp0.mode === 'endless' ? endlessSpec((Date.now() & 0xffffff) >>> 0) : sp0.mode === 'zen' ? zenSpec((Date.now() & 0xffffff) >>> 0, S.settings.zenSize, S.settings.zenColors) : sp0.mode === 'rush' ? rushSpec((Date.now() & 0xffffff) >>> 0, sp0.secs) : sp0, { key: game.s.key, practice: game.s.practice });
  }
  here.restart = restart;

  function describeBoard() {
    const b = game.board;
    const rows = [];
    for (let y = 0; y < b.h; y++) {
      const r = [];
      for (let x = 0; x < b.w; x++) r.push(describeCell(y * b.w + x).split(': ')[1]);
      rows.push(`Row ${y + 1}: ${r.join(', ')}`);
    }
    sheet(`<h2>Board</h2><p class="note">${esc(boardSummary())}</p><ol>${rows.map((r) => `<li>${esc(r.slice(r.indexOf(':') + 2))}</li>`).join('')}</ol><button class="btn pri" data-a="x">Close</button>`, (root, close) => root.querySelector('[data-a=x]').addEventListener('click', close));
  }

  // Keyboard
  cv.addEventListener('focus', () => {
    if (cursor < 0) cursor = game.board.cells.findIndex((c) => c.t === 'dot');
    view.cursor = cursor; view.draw(); announce(describeCell(cursor));
  });
  cv.addEventListener('blur', () => { view.cursor = null; view.draw(); });
  cv.addEventListener('keydown', (e) => {
    const b = game.board;
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mv) {
      e.preventDefault();
      const x = Math.max(0, Math.min(b.w - 1, xOf(b, cursor) + mv[0])), y = Math.max(0, Math.min(b.h - 1, yOf(b, cursor) + mv[1]));
      cursor = y * b.w + x; view.cursor = cursor; view.draw(); announce(describeCell(cursor));
      if (e.shiftKey && playable()) gesture.key(cursor);
      return;
    }
    if (!playable()) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      const s = gesture.path.seq;
      if (e.key === 'Enter' && s.length >= 2) gesture.commit();
      else { const r = gesture.key(cursor); announce(r === 'none' ? 'Can’t connect that dot' : describeCell(cursor)); }
    } else if (e.key === 'Backspace') { e.preventDefault(); gesture.back(); }
    else if (e.key === 'Escape') gesture.reset();
    else if (e.key === 'u' || e.key === 'U') $('t-undo')?.click();
    else if (e.key === 'h' || e.key === 'H') $('t-hint')?.click();
  });

  // Timers: play time for everyone, countdown for Rush.
  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(1, (now - last) / 1000);
    last = now;
    if (document.hidden || game.s.status !== 'play' || document.querySelector('.veil')) return;
    game.s.time += dt;
    if (mode === 'rush') {
      game.s.timeLeft -= dt;
      $('mv').querySelector('b').textContent = Math.max(0, Math.ceil(game.s.timeLeft));
      if (game.s.timeLeft <= 0 && !busy) { game.timeUp(); hud(); endGame(); }
    }
  }, 100);
  const saveTick = setInterval(() => { if (game.s.status === 'play') persist(); }, 5000);
  if (location.search.includes('debug')) window.LL = { game, commit: (seq) => commit(replayPath(game, seq)), hint: () => solverHint(game) };
  cleanup.push(() => { app.classList.remove('has-coach'); clearInterval(timer); clearInterval(saveTick); view.destroy(); window.removeEventListener('resize', onResize); mq.removeEventListener('change', onScheme); if (game.s.status === 'play') persist(); });

  // Coach card for a new mechanic.
  // Squares work from the first level; the Colour Loop card shows on level 2 (or the first loop level reached).
  const tip = sp.intro || (sp.mode === 'classic' && sp.n >= 2 && sp.n < 11 ? 'colour-loop' : null);
  if (tip && COACH[tip] && !S.seen[tip]) {
    const [h, p] = COACH[tip];
    $('coach').innerHTML = `<div class="coach"><p><b>${h}</b>${p}</p><button id="cOk">Got it</button></div>`;
    app.classList.add('has-coach');
    $('cOk').addEventListener('click', () => { S.seen[tip] = 1; save(); $('coach').innerHTML = ''; app.classList.remove('has-coach'); fit(); });
    if (['colour-loop', 'capture', 'double'].includes(tip) && game.s.used === 0) {
      const p2 = solverHint(game);
      if (p2) { view.hintSeq = p2.seq; view.loop(); }
    }
    fit();
  }
  if (S.settings.input === 'tap') $('status').textContent = statusLine();
  hud();
  if (game.s.status !== 'play') setTimeout(() => resultsSheet(game, recordEnd(game)), 50);
};

/* ---------- end of game: records, results, sharing ---------- */

function recordEnd(game) {
  const s = game.s, sp = s.spec;
  const info = { stars: 0, golden: false, newBest: false, extra: [] };
  const won = s.status === 'won';
  const assisted = s.assists.hint + s.assists.undo + s.assists.shuffle > 0;
  const first = !S.recorded[s.aid];
  if (sp.mode === 'classic' || sp.mode === 'gravity' || sp.mode === 'weekly' || sp.mode === 'daily' || sp.mode === 'survival') {
    if (won) {
      const [s2, s3] = sp.stars || [0, 0];
      info.stars = s.score >= s3 && !s.assists.shuffle ? 3 : s.score >= s2 ? 2 : 1;
    }
  }
  if (sp.mode === 'classic' || sp.mode === 'gravity') {
    const book = sp.mode === 'classic' ? S.classic : S.gravity;
    const k = sp.mode === 'classic' ? sp.n : +sp.id.split('-')[1];
    const L = (book.levels[k] = book.levels[k] || {});
    if (won) {
      info.golden = sp.mode === 'classic' && s.attempt === 1 && !assisted;
      if (first) {
        if (!L.done && s.attempt === 1) L.firstWin = true;
        L.done = true;
        info.newBest = s.score > (L.best || 0) && !!L.best;
        L.best = Math.max(L.best || 0, s.score);
        L.stars = Math.max(L.stars || 0, info.stars);
        if (info.golden) L.golden = true;
        if (!assisted) L.clean = true;
        book.highest = Math.max(book.highest, k + 1);
      }
    }
  }
  if (sp.mode === 'precision' && won && first) {
    const L = (S.precision.levels[sp.k] = S.precision.levels[sp.k] || {});
    info.stars = s.used <= sp.target ? 3 : s.used <= sp.target + 1 ? 2 : 1;
    info.newBest = !L.best || s.used < L.best;
    L.best = Math.min(L.best || 99, s.used);
    L.stars = Math.max(L.stars || 0, info.stars);
    L.time = Math.min(L.time || 1e9, Math.round(s.time));
    S.bests.precisionFast = Math.min(S.bests.precisionFast || 1e9, Math.round(s.time));
  }
  if (sp.mode === 'endless' && first) {
    info.newBest = s.score > S.bests.endless;
    S.bests.endless = Math.max(S.bests.endless, s.score);
    S.bests.endlessRun = Math.max(S.bests.endlessRun, s.used);
  }
  if (sp.mode === 'rush' && first) {
    info.newBest = s.score > (S.bests.rush[sp.secs] || 0);
    S.bests.rush[sp.secs] = Math.max(S.bests.rush[sp.secs] || 0, s.score);
  }
  if (sp.mode === 'daily' && !s.practice && first) {
    const d = sp.date;
    if (!S.daily.results[d]) {
      S.daily.results[d] = { score: s.score, won, used: s.used, moves: sp.moves, loops: { ...s.stats.loops }, assists: { ...s.assists }, objs: s.objs.filter(objDone).length + '/' + s.objs.length };
      if (won) {
        const y = new Date(d + 'T12:00'); y.setDate(y.getDate() - 1);
        S.daily.streak = S.daily.last === localDate(y) ? S.daily.streak + 1 : 1;
        S.daily.last = d;
        S.daily.longest = Math.max(S.daily.longest, S.daily.streak);
      } else S.daily.streak = 0;
    }
  }
  if (sp.mode === 'weekly' && first) {
    const wk = sp.id.split('-').slice(1, 3).join('-');
    const k = +sp.id.split('-')[3];
    const W = (S.weekly[wk] = S.weekly[wk] || { scores: [null, null, null, null, null] });
    W.scores[k] = Math.max(W.scores[k] || 0, won ? s.score : Math.round(s.score / 2));
  }
  if (sp.mode === 'survival' && first) {
    const run = S.sessions.survivalRun;
    if (won) { run.k++; run.score += s.score; } else run.lives--;
    S.bests.survival = Math.max(S.bests.survival, run.k);
    info.run = { ...run };
  }
  if (first) {
    recordGame(game, s.aid);
    S = load();
    if (sp.mode !== 'zen') delete S.sessions[s.key];
    info.ach = checkAchievements();
    save();
  }
  return info;
}

function resultsSheet(game, info) {
  const s = game.s, sp = s.spec, won = s.status === 'won';
  const mode = sp.mode;
  const kicker = info.golden ? '<div class="kick">GOLDEN LOOP</div>' : info.newBest ? '<div class="kick">NEW PERSONAL BEST</div>' : `<div class="kick plain">${won ? 'COMPLETE' : mode === 'endless' || mode === 'rush' ? 'RUN OVER' : 'NOT THIS TIME'}</div>`;
  const loopsN = s.stats.loops.colour + s.stats.loops.capture + s.stats.loops.double;
  let title = won ? `${sp.title} complete` : mode === 'rush' ? 'Time’s up' : mode === 'endless' ? (s.reason === 'Out of moves' ? 'Out of moves' : 'No connections left') : s.reason || 'Out of moves';
  if (mode === 'precision' && won) title = `Cleared in ${s.used} moves`;
  const facts = [[fmt(s.score), 'Score']];
  if (s.moves != null && mode !== 'endless') facts.push([won ? s.moves : `${s.objs.filter(objDone).length}/${s.objs.length}`, won ? 'Moves remaining' : 'Objectives completed']);
  if (mode === 'endless') facts.push([s.used, 'Moves survived']);
  if (mode === 'precision') facts.push([sp.target, 'Target']);
  facts.push([`${s.stats.longest} dots`, 'Longest connection'], [loopsN, 'Loops created']);
  if (s.stats.maxFlow) facts.push([`×${FLOW[s.stats.maxFlow].m}`, 'Best Flow']);
  if (!won && s.objs.length) facts.push([s.objs.filter((o) => !objDone(o)).map((o) => `${objShort(o)} ${remaining(o)}`).join(', ') || '—', 'Still to do']);
  const stars = info.stars ? `<div class="stars" aria-label="${info.stars} of 3 stars">${'★'.repeat(info.stars)}<span class="off">${'★'.repeat(3 - info.stars)}</span></div>` : '';
  const achs = (info.ach || []).map((a) => `<p class="note">Achievement unlocked: <b>${a.name}</b></p>`).join('');
  let acts = '';
  if (mode === 'classic' || mode === 'gravity') acts = won ? `<button class="btn pri" data-a="next">Next Level</button><div class="row2"><button class="btn" data-a="replay">Replay</button><button class="btn" data-a="share">Share</button><button class="btn" data-a="home">Home</button></div>` : `<button class="btn pri" data-a="replay">Retry</button><div class="row2"><button class="btn" data-a="levels">Levels</button><button class="btn" data-a="share">Share</button><button class="btn" data-a="home">Home</button></div>`;
  else if (mode === 'survival') {
    const run = info.run || S.sessions.survivalRun;
    acts = run && run.lives > 0 ? `<p class="note">${'♥'.repeat(run.lives)}${'♡'.repeat(3 - run.lives)} · ${run.k} puzzle${run.k === 1 ? '' : 's'} solved</p><button class="btn pri" data-a="survive">${won ? 'Next puzzle' : 'Try another puzzle'}</button><div class="row2"><button class="btn" data-a="share">Share</button><button class="btn" data-a="modes">Modes</button><button class="btn" data-a="home">Home</button></div>` : `<p class="note">Run over: ${run ? run.k : 0} puzzles solved. Best ${S.bests.survival}.</p><button class="btn pri" data-a="newrun">New run</button><div class="row2"><button class="btn" data-a="share">Share</button><button class="btn" data-a="modes">Modes</button><button class="btn" data-a="home">Home</button></div>`;
  } else if (mode === 'daily') acts = `<button class="btn pri" data-a="share">Share Result</button><div class="row2"><button class="btn" data-a="practice">Practise</button><button class="btn" data-a="daily">Daily</button><button class="btn" data-a="home">Home</button></div>`;
  else if (mode === 'weekly') acts = `<button class="btn pri" data-a="weekly">Weekly Challenge</button><div class="row2"><button class="btn" data-a="replay">Replay</button><button class="btn" data-a="share">Share</button><button class="btn" data-a="home">Home</button></div>`;
  else if (mode === 'precision') acts = won ? `<button class="btn pri" data-a="pnext">Next Puzzle</button><div class="row2"><button class="btn" data-a="replay">Replay</button><button class="btn" data-a="share">Share</button><button class="btn" data-a="precision">Puzzles</button></div>` : `<button class="btn pri" data-a="replay">Retry</button><div class="row2"><button class="btn" data-a="precision">Puzzles</button><button class="btn" data-a="share">Share</button><button class="btn" data-a="home">Home</button></div>`;
  else acts = `<button class="btn pri" data-a="replay">Play again</button><div class="row2"><button class="btn" data-a="share">Share</button><button class="btn" data-a="modes">Modes</button><button class="btn" data-a="home">Home</button></div>`;
  sheet(`${kicker}<h2>${esc(title)}</h2>${stars}<div class="facts">${facts.map(([b, l]) => `<div class="fact"><b>${b}</b><span>${l}</span></div>`).join('')}</div>${s.practice ? '<p class="note">Practice game: your official daily result is unchanged.</p>' : ''}${achs}<div class="acts">${acts}</div>`, (root, close) => {
    const on = (a, f) => root.querySelector(`[data-a=${a}]`)?.addEventListener('click', () => { close(); f(); });
    on('next', () => (mode === 'gravity' ? startGame(cached(gravitySpec(+sp.id.split('-')[1] + 1)), { key: 'gravity' }) : playClassic(sp.n + 1)));
    on('replay', () => here.restart && here.restart());
    on('home', () => go('home'));
    on('levels', () => go('levels'));
    on('modes', () => go('modes'));
    on('daily', () => go('daily'));
    on('weekly', () => go('weekly'));
    on('precision', () => go('precision'));
    on('pnext', () => (DATA.precision.puzzles[sp.k + 1] ? startPrecision(sp.k + 1) : go('precision')));
    on('practice', () => startGame(cached(dailySpec(sp.date)), { key: 'dailyPractice', practice: true }));
    on('survive', () => startSurvival());
    on('newrun', () => { S.sessions.survivalRun = null; startSurvival(); });
    root.querySelector('[data-a=share]')?.addEventListener('click', () => shareText(gameShare(game, info)));
  }, { modal: true });
  announce(`${won ? 'Complete' : 'Game over'}. Score ${fmt(s.score)}.`);
}

function dailyShare(d, r) {
  return [`LOOPLINE — DAILY #${String(dailyNumber(d)).padStart(3, '0')}`, '', r.won ? 'Completed' : 'Not completed', '', `Score: ${fmt(r.score)}`, '', `Moves used: ${r.used}/${r.moves}`, '', `Colour Loops: ${r.loops.colour}`, `Capture Loops: ${r.loops.capture}`, `Double Loops: ${r.loops.double}`, '', `Assistance: ${r.assists.hint + r.assists.undo + r.assists.shuffle ? r.assists.hint + r.assists.undo + r.assists.shuffle + ' used' : 'none'}`, `Daily streak: ${S.daily.streak} day${S.daily.streak === 1 ? '' : 's'}`, '', 'Connect. Clear. Repeat.'].join('\n');
}

function gameShare(game, info) {
  const s = game.s, sp = s.spec;
  if (sp.mode === 'daily' && !s.practice && S.daily.results[sp.date]) return dailyShare(sp.date, S.daily.results[sp.date]);
  const head = { classic: `LOOPLINE — LEVEL ${sp.n}`, gravity: `LOOPLINE — ${sp.title.toUpperCase()}`, endless: 'LOOPLINE — ENDLESS', rush: `LOOPLINE — RUSH ${sp.secs < 120 ? sp.secs + 's' : sp.secs / 60 + ' MIN'}`, zen: 'LOOPLINE — ZEN', precision: `LOOPLINE — PRECISION ${sp.k + 1}`, survival: 'LOOPLINE — SURVIVAL', weekly: `LOOPLINE — ${sp.title.toUpperCase()}`, daily: 'LOOPLINE — DAILY (PRACTICE)' }[sp.mode];
  const lines = [head, '', s.status === 'won' ? `Completed${info.golden ? ' · Golden Loop' : ''}${info.stars ? ' · ' + '★'.repeat(info.stars) : ''}` : 'Finished', '', `Score: ${fmt(s.score)}`];
  if (s.moves != null && sp.mode !== 'endless') lines.push(`Moves used: ${s.used}/${sp.moves}`);
  if (sp.mode === 'endless') lines.push(`Moves survived: ${s.used}`);
  if (sp.mode === 'survival' && info.run) lines.push(`Puzzles solved: ${info.run.k}`);
  lines.push('', `Colour Loops: ${s.stats.loops.colour}`, `Capture Loops: ${s.stats.loops.capture}`, `Double Loops: ${s.stats.loops.double}`, `Longest connection: ${s.stats.longest}`, '', 'Connect. Clear. Repeat.');
  return lines.join('\n');
}

async function shareText(text) {
  try { if (navigator.share) { await navigator.share({ text }); return; } } catch { /* refused or cancelled: fall back */ }
  try { await navigator.clipboard.writeText(text); toast('Result copied'); return; } catch { /* no clipboard */ }
  sheet(`<h2>Share</h2><p class="note">Copy this text:</p><textarea class="share" readonly>${esc(text)}</textarea><div class="acts" style="margin-top:10px"><button class="btn pri" data-a="x">Done</button></div>`, (root, close) => {
    const ta = root.querySelector('textarea'); ta.focus(); ta.select();
    root.querySelector('[data-a=x]').addEventListener('click', close);
  });
}

/* ---------- sheets ---------- */

function sheet(html, wire, opts = {}) {
  const veil = document.createElement('div');
  veil.className = 'veil';
  veil.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(veil);
  const prev = document.activeElement;
  const close = () => { veil.remove(); document.removeEventListener('keydown', onKey); prev && prev.focus && prev.focus(); };
  const onKey = (e) => { if (e.key === 'Escape' && !opts.modal) close(); };
  document.addEventListener('keydown', onKey);
  if (!opts.modal) veil.addEventListener('click', (e) => { if (e.target === veil) close(); });
  wire(veil, close);
  (veil.querySelector('.btn.pri') || veil.querySelector('button'))?.focus();
  return close;
}

function confirmSheet(title, body, okLabel, ok) {
  sheet(`<h2>${title}</h2><p class="note">${body}</p><div class="acts"><button class="btn pri" data-a="ok">${okLabel}</button><button class="btn" data-a="no">Cancel</button></div>`, (root, close) => {
    root.querySelector('[data-a=ok]').addEventListener('click', () => { close(); ok(); });
    root.querySelector('[data-a=no]').addEventListener('click', close);
  });
}

function pauseSheet(game, { restart, describe }) {
  const sp = game.spec;
  const lines = game.s.objs.map((o) => `<li>${objLabel(o)}${objDone(o) ? ' ✓' : ` — ${o.type === 'balance' ? `${o.p} so far` : remaining(o) + ' to go'}`}</li>`).join('');
  const rules = { endless: 'Earn moves: 8+ dots +1, Colour Loop +1, Capture Loop +2, Double Loop +3 (most 30). The bar rises as the run goes on.', rush: 'Basic connections reset your Flow Streak.', zen: 'Unlimited moves and undo.', precision: 'No new dots fall. Clear every dot.' }[sp.mode] || '';
  sheet(`<h2>Paused</h2>${lines ? `<ul class="note">${lines}</ul>` : ''}${rules ? `<p class="note">${rules}</p>` : ''}<p class="note">Loops: ${['colour', 'capture', 'double'].filter((k) => sp.loops?.[k]).map((k) => LOOP_LABEL[k]).join(', ') || 'not yet'}.</p>
    <div class="acts"><button class="btn pri" data-a="r">Resume</button>${sp.mode !== 'survival' ? '<button class="btn" data-a="restart">Restart</button>' : ''}<button class="btn" data-a="desc">Describe the board</button><div class="row2"><button class="btn" data-a="set">Settings</button><button class="btn" data-a="modes">Modes</button><button class="btn" data-a="home">Home</button></div></div>`, (root, close) => {
    const on = (a, f) => root.querySelector(`[data-a=${a}]`)?.addEventListener('click', () => { close(); f(); });
    on('r', () => {});
    on('restart', () => restart());
    on('desc', () => describe());
    on('set', () => go('settings', true));
    on('modes', () => go('modes'));
    on('home', () => go('home'));
  });
}

/* ---------- boot ---------- */

async function loadData() {
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [levels, precision] = await Promise.all([get('data/levels.json'), get('data/precision.json')]);
  DATA = { levels, precision };
}

function boot(hotData) {
  if (hotData && hotData.save && !hasStoredSave()) S = adopt(hotData.save);
  applySettings();
  loadData().then(() => {
    const k = location.hash.slice(1);
    if (k && SCREENS[k] && !['game', 'resume'].includes(k)) go(k); else go('home');
  });
  const hot = window.claude?.hot;
  if (hot && !storageWorks()) hot.snapshot(() => ({ save: load() }));
  if ('serviceWorker' in navigator && !window.claude && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (here.screen === 'home') go('home'); });
}

window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
