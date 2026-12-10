'use strict';
// Excel: eigene Arbeitsmappen (S.xl), Daten abrufen aus den Schulprogrammen, Auswertungsaufträge mit Zahlenprüfung.
const K = require('./kalender.js');
const C = require('./kern.js');
const D = require('./daten.js');
const F = require('../web/js/formel.js');
const { rng } = require('./rng.js');

const fehler = t => ({ fehler: t });
const xl = S => S.xl || (S.xl = { dateien: [], n: 0 });
const isoZuText = iso => { const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; };
const textZuIso = t => { const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(t || '').trim()); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };

// ---------- Dateien
function liste(S) { return xl(S).dateien.map(d => ({ id: d.id, name: d.name, geaendert: d.geaendert, geaendertText: K.datum(d.geaendert) + ' ' + K.uhr(d.geaendert), blaetter: d.blaetter.length })).sort((a, b) => b.geaendert - a.geaendert); }
function datei(S, id) { return xl(S).dateien.find(d => d.id === +id) || null; }
function saeubern(blaetter) {
  if (!Array.isArray(blaetter) || !blaetter.length) return null;
  return blaetter.slice(0, 20).map((b, i) => {
    const z = {}; for (const [k, v] of Object.entries(b.z || {})) if (F.adr(k) && v !== '' && v != null) z[k.toUpperCase()] = typeof v === 'number' ? v : String(v).slice(0, 2000);
    const fmt = {}; for (const [k, v] of Object.entries(b.fmt || {})) if (F.adr(k) && typeof v === 'string') fmt[k.toUpperCase()] = v.slice(0, 10);
    const fett = {}; for (const [k, v] of Object.entries(b.fett || {})) if (F.adr(k) && v) fett[k.toUpperCase()] = 1;
    const breite = {}; for (const [k, v] of Object.entries(b.breite || {})) if (/^\d+$/.test(k)) breite[k] = Math.max(20, Math.min(600, +v || 90));
    return { name: String(b.name || 'Tabelle' + (i + 1)).slice(0, 31), z, fmt, fett, breite, filter: b.filter || null, dia: Array.isArray(b.dia) ? b.dia.slice(0, 10) : [] };
  });
}
function speichern(S, { id, name, blaetter }) {
  const bl = saeubern(blaetter); if (!bl) return fehler('Leere Arbeitsmappe');
  if (JSON.stringify(bl).length > 3e6) return fehler('Die Datei ist zu groß.');
  const x = xl(S); let d = id ? datei(S, id) : null;
  const nm = String(name || 'Mappe').replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 80) || 'Mappe';
  if (!d) { x.n++; d = { id: 7000 + x.n, name: nm, angelegt: S.zeit }; x.dateien.push(d); }
  d.name = nm; d.blaetter = bl; d.geaendert = S.zeit;
  return { id: d.id, name: d.name };
}
function loeschen(S, { id }) { const x = xl(S); const i = x.dateien.findIndex(d => d.id === +id); if (i >= 0) x.dateien.splice(i, 1); return {}; }
const dateiName = n => /\.xlsx$/i.test(n) ? n : n + '.xlsx';
// beim Versand eine Kopie einfrieren (spätere Änderungen gehen nicht mit)
function anhaengen(S, ids) { return (ids || []).map(id => datei(S, id)).filter(Boolean).slice(0, 5).map(d => ({ name: dateiName(d.name), blaetter: JSON.parse(JSON.stringify(d.blaetter)) })); }

// ---------- Datenquellen (Navigator: Daten abrufen)
const QUELLEN = [
  { id: 'abwesenheiten', gruppe: 'PEP', name: 'Abwesenheiten (Export)', zeitraum: true },
  { id: 'gerecht', gruppe: 'PEP', name: 'Gerechtigkeitsliste (aus Frei geholt)' },
  { id: 'schichten', gruppe: 'PEP', name: 'Schichtbesetzung (Ist/Soll/Min)', zeitraum: true },
  { id: 'vorgaenge', gruppe: 'ViVA', name: 'Vorgänge der Wache', zeitraum: true },
  { id: 'fundbuch', gruppe: 'ViVA', name: 'Fundbuch' },
];
const tageIm = (a, von, bis) => { let t = 0; for (let z = Math.max(a.von, K.zeitVon(von)); z < Math.min(a.bis, K.zeitVon(bis) + K.TAG); z += K.TAG) t++; return t; };
function quelle(S, q = {}) {
  const def = QUELLEN.find(x => x.id === q.q); if (!def) return fehler('Unbekannte Quelle');
  const heuteIso = K.iso(S.zeit);
  const von = textZuIso(q.von) || (def.zeitraum ? `${K.jahr(S.zeit)}-01-01` : null); const bis = textZuIso(q.bis) || heuteIso;
  const name = id => { const b = C.beamter(S, id); return b ? `${b.n}, ${b.v}` : id; };
  let spalten = [], zeilen = [];
  switch (def.id) {
    case 'abwesenheiten': {
      spalten = ['Name', 'Dienstgruppe', 'Art', 'Von', 'Bis', 'Kalendertage'];
      for (const a of S.abw) { if (!a.eingetragen || a.storniert) continue; const av = a.planVon != null ? a.planVon : a.von, ab = a.planBis != null ? a.planBis : a.bis; if (K.iso(ab - K.TAG) < von || K.iso(av) > bis) continue; const b = C.beamter(S, a.b); zeilen.push([name(a.b), b.dgr ? 'DGr ' + b.dgr : '', D.ABW[a.art].name, K.datum(av), K.datum(ab - K.TAG), tageIm({ von: av, bis: ab }, von, bis)]); }
      zeilen.sort((x, y) => textZuIso(x[3]).localeCompare(textZuIso(y[3])));
      break;
    }
    case 'gerecht':
      spalten = ['Name', 'Dienstgruppe', 'Aus Frei geholt (Jahr)', 'Überstunden'];
      zeilen = S.welt.beamte.filter(b => b.dgr && b.fkt !== 'DGL').map(b => [`${b.n}, ${b.v}`, 'DGr ' + b.dgr, b.frei, b.ueber]);
      break;
    case 'schichten':
      spalten = ['Datum', 'Schicht', 'Dienstgruppe', 'Ist', 'Soll', 'Mindeststärke', 'unterschritten'];
      zeilen = (S.pep ? S.pep.hist : []).filter(h => K.iso(h.tag) >= von && K.iso(h.tag) <= bis).map(h => [K.datum(h.tag), h.schicht, 'DGr ' + h.dgr, h.ist, h.soll, h.min, h.unter ? 'ja' : 'nein']);
      break;
    case 'vorgaenge': {
      spalten = ['Vorgangsnummer', 'Datum', 'Art', 'Delikt', 'Deliktsgruppe', 'Abgabe an', 'Status'];
      const V = require('./viva.js').V(S);
      zeilen = V.vorgaenge.filter(v => K.iso(v.angelegt) >= von && K.iso(v.angelegt) <= bis).map(v => { const d = D.DELIKTE[v.f.delikt] || {}; return [v.nr, K.datum(v.angelegt), v.art, d.name || '', d.gruppe || '', v.f.abgabe || '', v.status]; });
      break;
    }
    case 'fundbuch': {
      spalten = ['Fundnummer', 'Datum', 'Bezeichnung', 'Fundort', 'Status'];
      zeilen = require('./viva.js').V(S).fund.map(f => [f.nr, K.datum(f.z), f.bez, f.fundort, f.status]);
      break;
    }
  }
  return { id: def.id, name: def.name, spalten, zeilen, von: von ? isoZuText(von) : null, bis: isoZuText(bis) };
}
function quellenAnsicht(S) { return { quellen: QUELLEN, klassen: [], jahrgaenge: [], sjBeginn: `01.01.${K.jahr(S.zeit)}`, heute: K.datum(S.zeit) }; }

// ---------- Statistikaufträge der Wachleitung (erwartete Zeilen: label + Zahlen)
const quartalsBeginn = z => K.zeitVon(`${K.jahr(z)}-${String((K.quartal(z) - 1) * 3 + 1).padStart(2, '0')}-01`);
const ARTEN = {
  krank_dgr: {
    titel: p => `Krankheitstage je Dienstgruppe ${isoZuText(p.von)}–${isoZuText(p.bis)}`,
    text: p => `die Behördenleitung will den Krankenstand der Wachen sehen. Bitte stellen Sie mir aus dem PEP je Dienstgruppe (A bis E) die Krankheitstage zusammen, Zeitraum ${isoZuText(p.von)} bis ${isoZuText(p.bis)}. Je Dienstgruppe bitte zwei Zahlen: Kalendertage „Krank“ und Kalendertage „Kind krank“.`,
    moeglich: (S) => ({ von: K.iso(quartalsBeginn(S.zeit)), bis: K.iso(K.tagBeginn(S.zeit) - K.TAG) }),
    erwartet: (S, p) => D.DGR.map(g => { let k = 0, kk = 0; for (const a of S.abw.filter(a => a.eingetragen && !a.storniert && (C.beamter(S, a.b) || {}).dgr === g)) { const av = a.planVon != null ? a.planVon : a.von, ab = a.planBis != null ? a.planBis : a.bis; if (K.iso(ab - K.TAG) < p.von || K.iso(av) > p.bis) continue; const t = tageIm({ von: av, bis: ab }, p.von, p.bis); if (a.art === 'krank') k += t; if (a.art === 'kindkrank') kk += t; } return { label: 'DGr ' + g, alias: [g, 'Dienstgruppe ' + g], werte: [k, kk] }; }),
  },
  frei_dgr: {
    titel: () => 'Aus dem Frei geholt je Dienstgruppe',
    text: () => `für das Gespräch mit dem Personalrat brauche ich eine Übersicht: Wie oft wurden die Kolleginnen und Kollegen dieses Jahr aus dem Frei geholt? Bitte je Dienstgruppe (A bis E) die Summe und den höchsten Einzelwert.`,
    moeglich: () => ({}),
    erwartet: (S) => D.DGR.map(g => { const l = S.welt.beamte.filter(b => b.dgr === g && b.fkt !== 'DGL'); return { label: 'DGr ' + g, alias: [g, 'Dienstgruppe ' + g], werte: [l.reduce((a, b) => a + b.frei, 0), Math.max(...l.map(b => b.frei))] }; }),
  },
};

const norm = s => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
// Prüft die Arbeitsmappen gegen die erwarteten Zeilen. Gesucht wird je Zeile eine Tabellenzeile mit dem Namen und allen Zahlen.
function pruefen(S, erwartet, mappen) {
  const zeilen = [];
  for (const m of mappen) {
    const M = new F.Mappe({ blaetter: m.blaetter });
    m.blaetter.forEach((b, i) => { for (const z of M.raster(i)) zeilen.push(z); });
  }
  const ergebnis = { richtig: [], falsch: [], fehlt: [] };
  for (const e of erwartet) {
    const namen = [e.label, ...(e.alias || [])].map(norm);
    const kand = zeilen.filter(z => z.some(v => typeof v === 'string' && namen.includes(norm(v))));
    if (!kand.length) { ergebnis.fehlt.push(e.label); continue; }
    const tol = e.toleranz != null ? e.toleranz : 0.001;
    const passt = z => e.werte.filter(w => z.some(v => typeof v === 'number' && Math.abs(v - w) <= tol)).length;
    // mehrfach gleiche Werte (z. B. 12 Mädchen und 12 Jungen) zählen nur einmal, das genügt hier
    const best = Math.max(...kand.map(passt));
    if (best === e.werte.length) ergebnis.richtig.push(e.label); else ergebnis.falsch.push(e.label);
  }
  return ergebnis;
}

// ---------- Fall-Modul
const offen = S => S.faelle.find(f => f.typ === 'auswertung' && f.status === 'offen');
function auftragStarten(S, art, p) {
  const A = ARTEN[art]; const titel = 'Auswertung: ' + A.titel(p);
  const f = C.neuerFall(S, 'auswertung', titel, { art, p, versuche: 0, nachgefragt: 0 }, 'statistik');
  const frist = K.inDiensttagen(S.zeit, 3);
  f.daten.frist = frist + 12 * 60;
  C.mail(S, { von: 'steinbach', betreff: titel, fall: f.id, kat: 'Statistik', text: `Herr Milovanovic,\n\n${A.text(p)}\n\nBis ${K.WT_LANG[K.wochentag(frist)]}, ${K.datumKurz(frist)}, 12 Uhr. Bitte als Excel-Datei im Anhang.\n\nSteinbach` });
  C.um(S, f.daten.frist, 'fall', { fall: f.id, typ: 'auswertung', schritt: 'frist' });
  return f;
}
const MODUL = {
  typ: 'auswertung', kat: 'allgemein',
  start(S, h, args = {}) {
    const r = C.R(S); const arten = args.art ? [args.art] : Object.keys(ARTEN);
    for (const a of r.shuffle ? r.shuffle(arten.slice()) : arten) { const p = args.p || ARTEN[a].moeglich(S, r); if (p) return auftragStarten(S, a, p); }
    return null;
  },
  tagesstart(S, h, heute, erster) {
    if (erster || S.ohneExcel || offen(S)) return;
    const R = rng(Math.imul((S.welt.seed || 1) * 53 + heute, 2654435761));
    R(); if (R() > 0.1) return;
    const arten = Object.keys(ARTEN); const a = arten[Math.floor(R() * arten.length)];
    const loc = { pick: l => l[Math.floor(R() * l.length)] };
    const p = ARTEN[a].moeglich(S, loc); if (!p) return;
    C.um(S, heute + 8 * 60 + Math.floor(R() * 300), 'fall', { typ: 'auswertung', schritt: 'neu', art: a, p });
  },
  ereignis(S, f, h, ev) {
    if (ev.typ !== 'mail_an' || ev.an !== 'steinbach') return;
    if (!ev.xl || !ev.xl.length) {
      if (/auswert|tabelle|excel|anhang|datei/i.test(`${ev.betreff || ''} ${ev.text || ''}`) && !f.daten.ohneAnhang) { f.daten.ohneAnhang = true; h.spaeter(15, 'ohneAnhang'); }
      return;
    }
    const erg = pruefen(S, ARTEN[f.daten.art].erwartet(S, f.daten.p), ev.xl);
    f.daten.versuche++; f.daten.letztes = erg; f.daten.ohneAnhang = false;
    h.log(`Auswertung geschickt: ${erg.richtig.length} richtig, ${erg.falsch.length} abweichend, ${erg.fehlt.length} fehlen`);
    h.spaeter(20 + (f.id * 7 + f.daten.versuche * 13) % 41, 'rueckmeldung', { erg });
  },
  schritte: {
    neu: (S, f, h, d) => { if (!offen(S)) auftragStarten(S, d.art, d.p); },
    ohneAnhang: (S, f, h) => { C.mail(S, { von: 'steinbach', betreff: 'AW: ' + f.titel, fall: f.id, text: 'Herr Milovanovic,\n\nda war keine Datei dran. Bitte noch einmal mit Anhang.\n\nSteinbach' }); },
    rueckmeldung: (S, f, h, d) => {
      const e = d.erg; const ok = !e.falsch.length && !e.fehlt.length;
      if (ok) {
        C.mail(S, { von: 'steinbach', betreff: 'AW: ' + f.titel, fall: f.id, text: `Herr Milovanovic,\n\ndanke, passt. Ich habe stichprobenartig im PEP nachgesehen, die Zahlen stimmen.\n\nSteinbach` });
        h.wert({ wachleitung: f.daten.versuche === 1 ? 1.5 : 0.5 }, 'Auswertung sauber geliefert'); h.erledigt('Auswertung abgegeben');
        return;
      }
      const teile = [];
      if (e.falsch.length) teile.push(`Bei ${e.falsch.slice(0, 4).join(', ')}${e.falsch.length > 4 ? ' und weiteren' : ''} komme ich auf andere Zahlen.`);
      if (e.fehlt.length) teile.push(`Es fehlen: ${e.fehlt.slice(0, 6).join(', ')}${e.fehlt.length > 6 ? ' …' : ''}.`);
      if (f.daten.versuche >= 3) {
        C.mail(S, { von: 'steinbach', betreff: 'AW: ' + f.titel, fall: f.id, text: `Herr Milovanovic,\n\n${teile.join(' ')} Ich lasse das jetzt von ZA 1 machen, sonst wird es zu knapp.\n\nSteinbach` });
        h.wert({ wachleitung: -1.5 }, 'Auswertung mehrfach fehlerhaft'); h.eskaliert('Wachleitung hat die Auswertung abgegeben');
        return;
      }
      C.mail(S, { von: 'steinbach', betreff: 'AW: ' + f.titel, fall: f.id, text: `Herr Milovanovic,\n\n${teile.join(' ')} Bitte prüfen Sie Zeitraum und Formeln und schicken Sie mir eine korrigierte Fassung.\n\nSteinbach` });
      h.wert({ wachleitung: -0.3 }, 'Auswertung mit Fehlern');
    },
    frist: (S, f, h) => {
      if (f.daten.nachgefragt >= 1) { C.teams(S, { von: 'steinbach', fall: f.id, text: `Die Statistik „${f.titel.replace('Auswertung: ', '')}“ ist jetzt überfällig. Ich habe der Behördenleitung gesagt, dass sie später kommt. Das ist ärgerlich.` }); h.wert({ wachleitung: -1.5 }, 'Auswertung nicht geliefert'); h.eskaliert('Frist verstrichen'); return; }
      f.daten.nachgefragt++;
      C.teams(S, { von: 'steinbach', fall: f.id, text: `Wie weit sind Sie mit der Statistik „${f.titel.replace('Auswertung: ', '')}“? Ich brauche sie spätestens morgen Mittag.` });
      h.naechsterTag(12 * 60, 'frist');
    },
  },
};

// Für den Testroboter: eine Mappe mit den richtigen Zahlen
function loesungMappe(S, f) {
  const e = ARTEN[f.daten.art].erwartet(S, f.daten.p); const z = { A1: 'Bezeichnung' };
  e.forEach((x, i) => { z['A' + (i + 2)] = x.label; x.werte.forEach((w, j) => { z[F.name(j + 1, i + 1)] = w; }); });
  return speichern(S, { name: f.titel.replace(/[:]/g, ''), blaetter: [{ name: 'Auswertung', z }] });
}

module.exports = { liste, datei, speichern, loeschen, anhaengen, dateiName, quelle, quellenAnsicht, QUELLEN, ARTEN, pruefen, MODUL, loesungMappe, auftragStarten };
