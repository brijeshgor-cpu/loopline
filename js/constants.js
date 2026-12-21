// Shared constants: versions, palettes, scoring tables.

// App version shown in Settings. Bump it with every update (1.0 → 1.1 → …) and add a CHANGELOG entry.
export const APP_VERSION = '1.2';
export const GEN_VERSION = 'g1';   // level generator version, stored with every level id
export const CAL_VERSION = 2;      // calibration rules version (2: loops from level 1, no loop colour in the refill)
export const SAVE_VERSION = 1;     // save format version

export const COLOR_NAMES = ['coral', 'sage', 'sky', 'mustard', 'lavender', 'clay'];
export const SYMBOLS = ['circle', 'triangle', 'square', 'diamond', 'plus', 'star'];
export const LINK_SYMBOLS = ['diamond', 'triangle', 'square', 'star'];

// Cosmetic themes. Colours only; no theme changes rules. `unlock` names the requirement.
export const PALETTES = {
  loopline: { name: 'Loopline', dots: ['#E77979', '#78A995', '#719FCB', '#E5BD69', '#A68AC5', '#A07856'] },
  clear: { name: 'Clear view', note: 'Colour-blind safe', symbols: true,
    dots: ['#D55E00', '#009E73', '#0072B2', '#E6A700', '#CC79A7', '#56B4E9'] },
  pastel: { name: 'Pastel', unlock: 'level:10', dots: ['#F2A3A3', '#9FCDB5', '#9DC1E6', '#F2D58E', '#C5AEE0', '#BF9A7C'] },
  ocean: { name: 'Ocean', unlock: 'ach:full-circle', dots: ['#F07F6B', '#3FA796', '#2F7FC1', '#F2C14E', '#9A5FC8', '#9C7236'] },
  sunset: { name: 'Sunset', unlock: 'level:25', dots: ['#E4572E', '#8AA05B', '#5C7FB8', '#F3A712', '#B5649E', '#2E9C95'] },
  botanical: { name: 'Botanical', unlock: 'level:50', dots: ['#D9644A', '#5E9A62', '#5A8FB0', '#D8A93A', '#9278B6', '#E888B0'] },
  retro: { name: 'Retro', unlock: 'ach:inside-lines', dots: ['#E05A47', '#5B9E6F', '#3D7DCA', '#F0B33B', '#9C5BC2', '#96723C'] },
  midnight: { name: 'Midnight', unlock: 'ach:daily-ritual', dots: ['#FF7A85', '#5FD3A2', '#6FA8FF', '#FFD166', '#C39BFF', '#F6904E'] },
  neon: { name: 'Neon', unlock: 'ach:in-the-flow', dots: ['#FF4F79', '#2BE38D', '#33A1FF', '#FFE14D', '#B65CFF', '#FF8A1F'] },
  aurora: { name: 'Aurora', unlock: 'ach:double-trouble', dots: ['#EF6F8E', '#4FC08D', '#5B8DEF', '#F2C94C', '#B06FD8', '#DE722A'] },
  mono: { name: 'Monochrome', unlock: 'level:100', symbols: true, dots: ['#3A3F47', '#6B717A', '#9AA0A8', '#C4C8CD', '#575D66', '#848A92'] },
};

// High-contrast replacement colours (used when the accessibility toggle is on).
export const HIGH_CONTRAST = ['#C8102E', '#00843D', '#0047AB', '#E0A100', '#7A2E9E', '#00838F'];

export const FLOW = [
  { name: 'Normal', m: 1 },
  { name: 'Flow', m: 1.5 },
  { name: 'Super Flow', m: 2 },
  { name: 'Ultra Flow', m: 3 },
  { name: 'Perfect Flow', m: 4 },
];

export const LOOP_MULT = { none: 1, colour: 2, capture: 3, double: 4 };
export const LOOP_LABEL = { none: '', colour: 'Colour Loop', capture: 'Capture Loop', double: 'Double Loop' };

export const UNUSED_MOVE_BONUS = 50;
export const EXTRA_DOT_POINTS = 10;
export const LEVEL_COMPLETE_BONUS = 500;

export const DIFFICULTIES = ['easy', 'normal', 'challenging', 'hard', 'expert'];
export const DIFF_LABEL = { easy: 'Easy', normal: 'Normal', challenging: 'Challenging', hard: 'Hard', expert: 'Expert' };
