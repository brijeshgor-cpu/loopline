// Level objectives: definitions, progress tracking and labels.
//
// Types:
//   collect  { color, n }            remove n dots of a colour
//   ice      { n }                   break n ice layers (normally every layer on the board)
//   loop     { kind, n }             complete n loops (kind: any | colour | capture | double)
//   long     { len, n }              make n connections of at least len dots
//   drop     { n }                   guide n drop objects to an exit
//   clear    {}                      remove every dot (fixed boards)
//   capture  { n }                   remove n dots enclosed by Capture or Double Loops
//   unlock   { n }                   fully unlock n locked dots
//   chain    { n }                   trigger n chain reactions (pulse or linked dots)
//   balance  { color, n, max }       collect at least n and at most max of a colour

import { COLOR_NAMES } from './constants.js';
import { countDots } from './board.js';

export function initObjectives(defs) {
  return defs.map((d) => ({ ...d, p: 0 }));
}

export function applyObjectives(objs, ev, board) {
  for (const o of objs) {
    switch (o.type) {
      case 'collect': case 'balance': o.p += ev.removed[o.color] || 0; break;
      case 'ice': o.p += ev.iceBroken; break;
      case 'loop':
        if (ev.type !== 'none' && (o.kind === 'any' || o.kind === ev.type)) o.p++;
        break;
      case 'long': if (ev.len >= o.len) o.p++; break;
      case 'drop': o.p += ev.anchors; break;
      case 'clear': o.p = countDots(board) === 0 ? 1 : 0; break;
      case 'capture': o.p += ev.enclosedRemoved; break;
      case 'unlock': o.p += ev.unlocked; break;
      case 'chain': o.p += ev.chains; break;
    }
  }
}

export const target = (o) => (o.type === 'clear' ? 1 : o.n);
export const objDone = (o) => o.p >= target(o) && !(o.type === 'balance' && o.p > o.max);
export const objBust = (o) => o.type === 'balance' && o.p > o.max;
export const allDone = (objs) => objs.length > 0 && objs.every(objDone);
export const anyBust = (objs) => objs.some(objBust);
export const remaining = (o) => Math.max(0, target(o) - o.p);

export function objLabel(o) {
  const cn = COLOR_NAMES[o.color];
  switch (o.type) {
    case 'collect': return `Collect ${o.n} ${cn} dots`;
    case 'balance': return `Collect ${o.n}–${o.max} ${cn} dots`;
    case 'ice': return `Break ${o.n} ice layers`;
    case 'loop': return `Make ${o.n} ${o.kind === 'any' ? 'loop' : o.kind === 'colour' ? 'Colour Loop' : o.kind === 'capture' ? 'Capture Loop' : 'Double Loop'}${o.n > 1 ? 's' : ''}`;
    case 'long': return `Make ${o.n} connection${o.n > 1 ? 's' : ''} of ${o.len}+ dots`;
    case 'drop': return `Guide ${o.n} drop${o.n > 1 ? 's' : ''} to the exit`;
    case 'clear': return 'Clear the board';
    case 'capture': return `Capture ${o.n} enclosed dots`;
    case 'unlock': return `Unlock ${o.n} dot${o.n > 1 ? 's' : ''}`;
    case 'chain': return `Trigger ${o.n} chain reaction${o.n > 1 ? 's' : ''}`;
  }
  return '';
}

export function objShort(o) {
  switch (o.type) {
    case 'collect': return COLOR_NAMES[o.color];
    case 'balance': return `${COLOR_NAMES[o.color]} ≤${o.max}`;
    case 'ice': return 'ice';
    case 'loop': return o.kind === 'any' ? 'loops' : o.kind;
    case 'long': return `${o.len}+ dots`;
    case 'drop': return 'drops';
    case 'clear': return 'clear';
    case 'capture': return 'captured';
    case 'unlock': return 'locks';
    case 'chain': return 'chains';
  }
  return '';
}
