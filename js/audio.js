// Small synthesised sound effects and haptics (no audio files). Both optional.

let ac = null;
let on = true;
let buzz = true;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31];

export function setSound(v) { on = v; }
export function setHaptics(v) { buzz = v; }

function ctx() {
  if (!on) return null;
  try {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
  } catch { ac = null; }
  return ac;
}

function tone(freq, dur = 0.12, vol = 0.06, type = 'sine', delay = 0) {
  const a = ctx();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

const note = (k) => 440 * 2 ** ((SCALE[Math.min(k, SCALE.length - 1)] - 9) / 12);

export const sfx = {
  dot(n) { tone(note(n), 0.14, 0.05, 'triangle'); },
  back() { tone(note(0) * 0.75, 0.08, 0.03, 'sine'); },
  loop() { [0, 4, 7].forEach((k, i) => tone(note(k + 5), 0.3, 0.045, 'sine', i * 0.04)); },
  clear(n) { tone(220 + n * 12, 0.18, 0.035, 'sine'); },
  win() { [0, 2, 4, 5, 7].forEach((k, i) => tone(note(k + 3), 0.28, 0.05, 'triangle', i * 0.08)); },
  lose() { [4, 2, 0].forEach((k, i) => tone(note(k), 0.3, 0.04, 'sine', i * 0.1)); },
  unlock() { ctx(); },
};

export function haptic(ms = 8) {
  if (!buzz) return;
  try { navigator.vibrate && navigator.vibrate(ms); } catch { /* not supported */ }
}
