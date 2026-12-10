'use strict';
// Spielablauf: neues Spiel, Uhr, Tageswechsel, Ansicht für die Taskleiste.
const K = require('./kalender.js');
const D = require('./daten.js');
const C = require('./kern.js');
const P = require('./pep.js');
const F = require('./faelle.js');
const { erzeugeWelt, vorgeschichte } = require('./welt.js');

const VERSION = 1;
const START = K.zeitVon('2026-12-14') + 6 * 60 + 45;
const DIENST_BEGINN = 7 * 60, DIENST_ENDE = 15 * 60 + 30;

function neuesSpiel(seed = 20261214, opt = {}) {
  const welt = erzeugeWelt(seed);
  const S = {
    version: VERSION, seed, rng: (seed * 7919) >>> 0, zeit: START, tempo: 1 / 60, pause: true, nextId: 1000,
    welt, abw: [], buerger: [], mails: [], chats: [], anrufe: [], faelle: [], termine: [], protokoll: [], toasts: [], wertLog: [], kalender: [],
    werte: { wachleitung: 60, kollegen: 62, buerger: 60, justiz: 60 },
    cooldown: {}, tage: 0, ki: { anfragen: 0 }, gedaechtnis: {}, ...opt,
  };
  vorgeschichte(S, K.tagBeginn(START));
  require('./start.js').einrichten(S);
  F.spielstart(S);
  // Schichten und Hintergrund ab heute
  P.tagPlanen(S, K.tagBeginn(START));
  F.tag(S, K.tagBeginn(START));
  S.letzterKalendertag = K.tagBeginn(START);
  tagesstart(S, true);
  faellige(S);
  return S;
}

function faellige(S) { const f = S.termine.filter(t => t.z <= S.zeit).sort((a, b) => a.z - b.z || a.id - b.id); S.termine = S.termine.filter(t => t.z > S.zeit); for (const t of f) F.termin(S, t); }

function vorspulen(S, minuten) {
  const ziel = S.zeit + minuten;
  while (S.zeit < ziel) { S.zeit++; schritt(S); }
}
function schritt(S) {
  const m = K.minDesTages(S.zeit); const heute = K.tagBeginn(S.zeit);
  if (m === 0 && S.letzterKalendertag !== heute) { S.letzterKalendertag = heute; P.tagPlanen(S, heute); F.tag(S, heute); }
  if (S.termine.length) { const fl = S.termine.filter(t => t.z <= S.zeit); if (fl.length) { S.termine = S.termine.filter(t => t.z > S.zeit); fl.sort((a, b) => a.z - b.z || a.id - b.id); for (const t of fl) F.termin(S, t); } }
  if (m === DIENST_BEGINN - 20 && K.istDiensttag(S.zeit)) tagesstart(S, false);
  for (const a of S.anrufe) if (a.status === 'klingelt' && S.zeit - a.z >= 2) { a.status = 'verpasst'; F.anrufVerpasst(S, a); }
  require('./tresen.js').tick(S);
  require('./faelle/wache.js').gewahrsamTick(S);
  require('./faelle/it.js').tick(S);
  if (m === DIENST_ENDE && K.istDiensttag(S.zeit)) tagesabschluss(S);
}

// Feierabend: springt zum nächsten Diensttag 06:45. Die Wache läuft im Hintergrund weiter (Schichten, Meldungen).
function feierabend(S) {
  const m = K.minDesTages(S.zeit);
  if (K.istDiensttag(S.zeit) && m < DIENST_BEGINN - 15) { vorspulen(S, DIENST_BEGINN - 15 - m); return; }
  if (K.istDiensttag(S.zeit) && m < DIENST_ENDE) vorspulen(S, DIENST_ENDE - m + 1);
  const ziel = K.naechsterDiensttag(S.zeit) + DIENST_BEGINN - 15;
  // schnell springen, Termine unterwegs abarbeiten
  while (S.zeit < ziel) {
    const naechst = Math.min(ziel, S.termine.reduce((a, t) => Math.min(a, t.z), Infinity), K.tagBeginn(S.zeit) + K.TAG);
    S.zeit = Math.max(S.zeit + 1, naechst);
    schritt(S);
  }
  tagesstart(S, false);
}

function tagesstart(S, erster) {
  const heute = K.tagBeginn(S.zeit);
  if (S.letzterDiensttag === heute) return; S.letzterDiensttag = heute; S.tage++;
  for (const c of S.chats) if (c.nachrichten.length > 60) c.nachrichten.splice(0, c.nachrichten.length - 60);
  require('./tresen.js').tagPlanen(S, heute);
  F.tagesstart(S, heute, erster);
}
function tagesabschluss(S) {
  const heute = K.tagBeginn(S.zeit);
  F.tagesabschluss(S, heute);
  for (const k in S.werte) S.werte[k] = Math.round((S.werte[k] + (60 - S.werte[k]) * 0.015) * 10) / 10;
  for (const b of S.welt.beamte) b.stimmung = Math.min(85, b.stimmung + 0.4);
}

function imDienst(S) { const m = K.minDesTages(S.zeit); return K.istDiensttag(S.zeit) && m >= DIENST_BEGINN - 20 && m < DIENST_ENDE; }

function sicht(S) {
  const T = require('./tresen.js').T(S); const VV = require('./viva.js').V(S);
  return {
    zeit: S.zeit, uhr: K.uhr(S.zeit), datum: K.datum(S.zeit), datumLang: K.datumLang(S.zeit), iso: K.iso(S.zeit), wt: K.wochentag(S.zeit), kw: K.kw(S.zeit),
    diensttag: K.istDiensttag(S.zeit), feiertag: K.feiertag(S.zeit), imDienst: imDienst(S), tempo: S.tempo, pause: S.pause,
    zaehler: {
      mails: S.mails.filter(m => m.ordner === 'posteingang' && !m.gelesen && m.z <= S.zeit).length,
      teams: S.chats.reduce((a, c) => a + c.ungelesen, 0),
      anruf: S.anrufe.find(a => a.status === 'klingelt' || a.status === 'aktiv') || null,
      tresen: T.warte.length, gespraech: T.aktuell || null,
      viva: VV.eingang.filter(e => e.status === 'neu').length + VV.vorgaenge.filter(v => v.status === 'zurueck').length,
      faelle: S.faelle.filter(f => f.status === 'offen').length,
    },
    toasts: S.toasts.filter(t => t.z >= S.zeit - 3),
    werte: S.werte,
  };
}

function migriere(S) { S.kalender = S.kalender || []; S.gedaechtnis = S.gedaechtnis || {}; if (S.version === VERSION) return S; S.version = VERSION; return S; }

module.exports = { VERSION, START, DIENST_BEGINN, DIENST_ENDE, neuesSpiel, migriere, vorspulen, feierabend, sicht, tagesstart, imDienst };
