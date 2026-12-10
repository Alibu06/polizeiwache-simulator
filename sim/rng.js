'use strict';
// Reproduzierbarer Zufall (mulberry32). Der Zustand liegt im Spielstand, damit Laden/Speichern deterministisch bleibt.
function rng(seed) {
  let s = (seed >>> 0) || 1;
  const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  r.shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  r.weighted = items => { const sum = items.reduce((a, [, w]) => a + w, 0); let x = r() * sum; for (const [v, w] of items) { if ((x -= w) < 0) return v; } return items[items.length - 1][0]; };
  r.state = () => s;
  r.set = v => { s = v >>> 0; };
  return r;
}
module.exports = { rng };
