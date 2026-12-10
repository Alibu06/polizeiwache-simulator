'use strict';
// Spielzeit = Minuten seit 31.08.2026 00:00. Ohne Zeitzonen/Sommerzeit.
// Die Wache arbeitet rund um die Uhr; der Spieler hat Tagdienst im Geschäftszimmer (Mo–Fr, ohne Feiertage).
const BASIS = Date.UTC(2026, 7, 31);
const TAG = 1440;
const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const WT_LANG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

const dateOf = z => new Date(BASIS + Math.floor(z / TAG) * 86400000);
const iso = z => dateOf(z).toISOString().slice(0, 10);
const zeitVon = isoStr => Math.round((Date.parse(isoStr + 'T00:00:00Z') - BASIS) / 60000);
const tagIndex = z => Math.floor(z / TAG);
const tagBeginn = z => tagIndex(z) * TAG;
const minDesTages = z => ((z % TAG) + TAG) % TAG;
const wochentag = z => dateOf(z).getUTCDay();
const uhr = z => { const m = minDesTages(z); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const datum = z => { const d = dateOf(z); return String(d.getUTCDate()).padStart(2, '0') + '.' + String(d.getUTCMonth() + 1).padStart(2, '0') + '.' + d.getUTCFullYear(); };
const datumKurz = z => datum(z).slice(0, 6);
const datumLang = z => { const d = dateOf(z); return `${WT_LANG[d.getUTCDay()]}, ${d.getUTCDate()}. ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const kw = z => { const d = dateOf(z); const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const n = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - n); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y) / 86400000 + 1) / 7); };
const jahr = z => dateOf(z).getUTCFullYear();
const monat = z => dateOf(z).getUTCMonth() + 1;
const quartal = z => Math.floor((monat(z) - 1) / 3) + 1;

// ---------- Feiertage NRW (aus dem Osterdatum berechnet)
const isoD = d => d.toISOString().slice(0, 10);
const plus = (d, n) => new Date(d.getTime() + n * 86400000);
function ostern(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return new Date(Date.UTC(y, mo - 1, da)); }
const FEIERTAGE = {};
for (let y = 2026; y <= 2090; y++) {
  const E = ostern(y);
  Object.assign(FEIERTAGE, { [`${y}-01-01`]: 'Neujahr', [isoD(plus(E, -2))]: 'Karfreitag', [isoD(plus(E, 1))]: 'Ostermontag', [`${y}-05-01`]: 'Tag der Arbeit', [isoD(plus(E, 39))]: 'Christi Himmelfahrt', [isoD(plus(E, 50))]: 'Pfingstmontag', [isoD(plus(E, 60))]: 'Fronleichnam', [`${y}-10-03`]: 'Tag der Deutschen Einheit', [`${y}-11-01`]: 'Allerheiligen', [`${y}-12-25`]: '1. Weihnachtstag', [`${y}-12-26`]: '2. Weihnachtstag' });
}
// Heiligabend und Silvester: Dienstfrei für den Tagdienst (Regelung der Behörde)
const DIENSTFREI = d => /-12-24$|-12-31$/.test(d);
function feiertag(z) { return FEIERTAGE[iso(z)] || null; }
const cache = new Map();
function istDiensttag(z) { const t = tagIndex(z); const c = cache.get(t); if (c !== undefined) return c; const w = wochentag(z); const d = iso(z); const r = w >= 1 && w <= 5 && !FEIERTAGE[d] && !DIENSTFREI(d); cache.set(t, r); return r; }
function naechsterDiensttag(z) { let t = tagBeginn(z) + TAG; for (let i = 0; i < 30; i++, t += TAG) if (istDiensttag(t)) return t; return t; }
function vorigerDiensttag(z) { let t = tagBeginn(z) - TAG; for (let i = 0; i < 30; i++, t -= TAG) if (istDiensttag(t)) return t; return t; }
// n Diensttage nach z (Frist)
function inDiensttagen(z, n) { let t = tagBeginn(z); for (let i = 0; i < n; i++) t = naechsterDiensttag(t); return t; }
const wochentagAb = (z, wt) => { let t = tagBeginn(z); while (wochentag(t) !== wt) t += TAG; return t; };
const montagDerWoche = z => { let t = tagBeginn(z); while (wochentag(t) !== 1) t -= TAG; return t; };
const wtDatum = z => `${WT_LANG[wochentag(z)]}, ${datumKurz(z)}`;

module.exports = { BASIS, TAG, WT, WT_LANG, MON, dateOf, iso, zeitVon, tagIndex, tagBeginn, minDesTages, wochentag, uhr, datum, datumKurz, datumLang, kw, jahr, monat, quartal, feiertag, istDiensttag, naechsterDiensttag, vorigerDiensttag, inDiensttagen, wochentagAb, montagDerWoche, wtDatum };
