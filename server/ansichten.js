'use strict';
// Daten für die Programme im Browser: jeweils nur das, was das Programm wirklich zeigt.
const K = require('../sim/kalender.js');
const D = require('../sim/daten.js');
const C = require('../sim/kern.js');
const P = require('../sim/pep.js');

// Prüfsummen: das Programm lädt neu, wenn sich seine Summe ändert
function signaturen(S) {
  const T = require('../sim/tresen.js').T(S); const V = require('../sim/viva.js').V(S);
  const a = T.aktuell && T.liste.find(v => v.id === T.aktuell);
  return {
    mail: S.mails.filter(m => m.z <= S.zeit).length + ':' + S.mails.filter(m => !m.gelesen).length + ':' + S.mails.filter(m => m.optionen).length,
    teams: S.chats.reduce((x, c) => x + c.nachrichten.length, 0) + ':' + S.chats.filter(c => c.optionen).length,
    anruf: S.anrufe.slice(-6).map(x => x.id + x.status + x.dialog.length + (x.optionen || []).length + (x.dialog.length ? x.dialog[x.dialog.length - 1].text.length : 0)).join(','),
    tresen: T.warte.join('.') + ':' + (S.gew && S.gew.aktiv ? S.gew.kontrollen.length + (S.zeit > S.gew.faellig ? 'u' : '') : '') + ':' + (a ? a.id + '/' + a.dialog.length + '/' + a.gegeben.length + (a.vorgang || '') + (a.fund || '') + (a.bescheinigung ? 'b' : '') + (a.dialog.length ? a.dialog[a.dialog.length - 1].text.length : 0) : '') + ':' + Math.floor(K.minDesTages(S.zeit) / 5),
    viva: V.vorgaenge.length + ':' + V.vorgaenge.filter(v => v.status !== 'entwurf').length + ':' + V.vorgaenge.reduce((x, v) => x + v.rueck.length, 0) + ':' + V.eingang.map(e => e.status[0]).join('') + ':' + V.fund.map(f => f.status[0]).join('') + ':' + (S.it && S.it.vivaAus ? 'aus' : '') + ':' + (a ? a.id + (a.vorgang || '') + Object.values(a.fakten).filter(f => f.bekannt).length + (a.personalien ? 'p' : '') : ''),
    pep: S.abw.filter(x => x.eingetragen).length + ':' + (S.pep ? S.pep.zu.length + ':' + S.pep.anfragen.map(x => x.status[0]).join('') + ':' + S.pep.hist.length : '') + ':' + K.tagIndex(S.zeit),
    word: (S.dokumente || []).length + ':' + (S.dokumente || []).filter(d => d.status === 'versendet').length,
  };
}

function sigDaten(S, key) {
  const p = C.person(S, key); if (!p || (p.typ !== 'kollege' && p.typ !== 'ich') || !p.mail) return null;
  if (key === 'MIL') return { n: D.ICH.name, r: D.ICH.rolle, einheit: D.WACHE.name, dw: D.WACHE.vorwahl + D.ICH.dw, mail: D.ICH.mail };
  const b = p.b; const einheit = b.fkt === 'ET' ? 'Ermittlungsdienst PW Siegburg' : b.fkt === 'BZD' ? 'Bezirksdienst Siegburg' : D.WACHE.name;
  return { n: `${b.v} ${b.n}`, r: b.rolle.replace(/^Wach- und Wechseldienst/, 'Wachdienst'), einheit, dw: b.dw ? D.WACHE.vorwahl + b.dw : null, mail: b.mail };
}
function personKarte(S, key) { const p = C.person(S, key); return { key, name: p.name, kurz: p.kurz, mail: p.mail, typ: p.typ, rolle: p.rolle || (p.typ === 'buerger' ? 'Bürger/in' : '') }; }

function personStatus(S, p) {
  if (p.typ === 'kollege') {
    const b = p.b; const abw = P.abwesenheit(S, b.id, S.zeit, false);
    if (abw) return { st: 'r', text: `Abwesend · ${D.ABW[abw.art].name}` };
    if (b.dgr) { const m = K.minDesTages(S.zeit); const s = P.schichtVon(b.dgr, S.zeit); const def = s && D.SCHICHTEN[s]; const gestern = P.schichtVon(b.dgr, S.zeit - K.TAG); if (def && m >= def.von && m < Math.min(def.bis, 1440)) return { st: 'g', text: `Im Dienst · ${def.name}` }; if (gestern === 'N' && m < 6 * 60) return { st: 'g', text: 'Im Dienst · Nachtdienst' }; return { st: 'o', text: 'Dienstfrei' }; }
    if (b.tarif) return K.istDiensttag(S.zeit) && K.minDesTages(S.zeit) >= 7 * 60 + 30 && K.minDesTages(S.zeit) < 12 * 60 + 30 ? { st: 'g', text: 'Verfügbar' } : { st: 'o', text: 'Offline' };
    return K.istDiensttag(S.zeit) && K.minDesTages(S.zeit) >= 7 * 60 && K.minDesTages(S.zeit) < 16 * 60 ? { st: 'g', text: 'Verfügbar' } : { st: 'o', text: 'Offline' };
  }
  return { st: 'o', text: 'Status unbekannt' };
}
function kontaktKarte(S, key) {
  const p = C.person(S, key); if (!p || p.typ === 'unbekannt') return { fehler: 'Person nicht gefunden' };
  const k = { key, name: p.name, kurz: p.kurz, typ: p.typ, ...personStatus(S, p), titel: [], kontakt: [], org: [], extern: false, hinweis: '' };
  const wl = { key: 'steinbach', name: 'Ralf Steinbach', kurz: 'RS', rolle: 'Wachleiter', st: personStatus(S, C.person(S, 'steinbach')).st };
  if (p.typ === 'kollege') {
    const b = p.b; k.titel.push(`${b.dg} · ${b.rolle}`);
    k.kontakt.push(['mail', 'E-Mail', b.mail, 1]);
    if (b.dw) k.kontakt.push(['phone', 'Telefon (Durchwahl)', D.WACHE.vorwahl + b.dw]); else if (b.dgr) k.kontakt.push(['phone', 'Telefon (Wachdienst)', D.WACHE.vorwahl + '3150']);
    if (b.dgr) { const heute = K.tagBeginn(S.zeit); const plan = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = P.dienstAm(S, b.id, heute + i * K.TAG, true); return d.abw ? D.ABW[d.abw.art].kurz : d.schicht || '–'; }).join(' '); k.kontakt.push(['clock', 'Dienstplan 7 Tage (PEP)', plan]); }
    if (b.id !== 'steinbach') { const dgl = b.dgr && b.fkt !== 'DGL' ? S.welt.beamte.find(x => x.dgr === b.dgr && x.fkt === 'DGL') : null; k.org = [wl, ...(dgl ? [{ key: dgl.id, name: `${dgl.v} ${dgl.n}`, kurz: (dgl.v[0] + dgl.n[0]).toUpperCase(), rolle: dgl.rolle, st: personStatus(S, C.person(S, dgl.id)).st }] : []), { key, name: p.name, kurz: p.kurz, rolle: b.rolle, st: k.st, ich: true }]; }
  } else if (p.typ === 'buerger') {
    k.extern = true; k.titel.push('Bürgerin/Bürger'); if (p.mail) k.kontakt.push(['mail', 'E-Mail', p.mail, 1]); if (p.tel) k.kontakt.push(['mobile', 'Telefon', p.tel]);
    k.hinweis = 'Nicht in Ihrer Organisation.';
  } else if (p.typ === 'extern') {
    k.extern = true; k.titel.push(p.art === 'Verteiler' ? 'Verteilerliste' : 'Externe Stelle'); k.kontakt.push(['mail', 'E-Mail', p.mail, 1]); if (p.tel) k.kontakt.push(['phone', 'Telefon', p.tel]); if (p.vname) k.kontakt.push(['people', 'Ansprechperson', p.vname]);
    k.hinweis = p.art === 'Verteiler' ? 'Verteiler.' : 'Externe Stelle.';
  }
  return k;
}

function outlook(S) {
  const OL = require('../sim/outlookneu.js');
  return S.mails.filter(m => m.z <= S.zeit).map(m => ({ m, x: OL.sicht(S, m) })).sort((a, b) => b.x.sortZ - a.x.sortZ || b.m.id - a.m.id).map(({ m, x }) => ({
    ...x, id: m.id, von: m.von, vonName: m.vonName, vonMail: m.vonMail, kurz: m.kurz, an: m.an, anName: m.ordner === 'gesendet' ? C.person(S, m.an).name : 'Milovanovic, Aleksandar', anMail: m.ordner === 'gesendet' ? C.person(S, m.an).mail : null, cc: m.cc, bezug: m.bezug || null,
    betreff: m.betreff, text: m.text, z: m.z, zeit: K.uhr(m.z), datum: K.datum(m.z), wt: K.WT[K.wochentag(m.z)], heute: K.tagBeginn(m.z) === K.tagBeginn(S.zeit), gestern: K.tagBeginn(m.z) === K.tagBeginn(S.zeit) - K.TAG,
    gelesen: m.gelesen, az: null, optionen: m.optionen, anh: (m.anh || []).map(a => typeof a === 'string' ? a : a.name), wichtig: m.wichtig, beantwortet: !!m.beantwortet, fall: m.fall, xlAnh: !!(m.xl && m.xl.length), verlauf: (m.verlauf || []).map(v => ({ ...v, zeit: K.uhr(v.z), datum: K.datum(v.z) })),
  }));
}
function teams(S) {
  return S.chats.slice().sort((a, b) => (b.letzte || 0) - (a.letzte || 0)).map(c => ({ ...c, karte: personKarte(S, c.mit), st: c.mit.startsWith('x:') ? 'o' : personStatus(S, C.person(S, c.mit)).st, nachrichten: c.nachrichten.map(n => ({ ...n, name: n.von === 'MIL' ? 'Sie' : C.person(S, n.von).name, uhr: K.uhr(n.z), datum: K.datum(n.z), heute: K.tagBeginn(n.z) === K.tagBeginn(S.zeit) })) }));
}
function anrufe(S) { return S.anrufe.filter(a => a.status === 'klingelt' || a.status === 'aktiv' || (S.zeit - a.z < 600)).map(a => ({ ...a, karte: personKarte(S, a.von), uhr: K.uhr(a.z) })); }
function anrufliste(S) { return S.anrufe.slice(-40).reverse().map(a => ({ id: a.id, name: a.name, status: a.status, uhr: K.uhr(a.z), datum: K.datum(a.z), ausgehend: !!a.ausgehend, von: a.von, nummer: a.nummer })); }
function personen(S) {
  const out = [];
  for (const b of S.welt.beamte) out.push({ key: b.id, name: `${b.v} ${b.n}`, mail: b.mail, info: `${b.dg} · ${b.rolle}`, typ: 'kollege', anrede: b.g === 'w' ? 'Frau' : 'Herr' });
  for (const [id, x] of Object.entries(C.EXTERN)) out.push({ key: 'x:' + id, name: x.name, mail: x.mail, info: 'extern', typ: 'extern' });
  // Bürger, mit denen es Kontakt gab (letzte 300)
  const ids = new Set(); for (const v of (S.tresen ? S.tresen.liste : []).slice(-150)) v.mit.forEach(i => ids.add(i)); for (const e of (S.viva ? S.viva.eingang : []).slice(-80)) ids.add(e.bid); for (const m of S.mails.slice(-300)) if (m.von.startsWith('b:')) ids.add(+m.von.slice(2)); for (const f of (S.viva ? S.viva.fund : [])) if (f.eigentuemerBekannt) ids.add(f.eigentuemerBekannt); for (const b of (S.buerger || []).slice(-400)) if (b.bekannt) ids.add(b.id);
  for (const id of ids) { const b = C.buerger(S, id); if (b) out.push({ key: 'b:' + id, name: `${b.v} ${b.n}`, mail: b.mail, tel: b.tel, info: 'Bürger/in', typ: 'buerger', anrede: b.g === 'w' ? 'Frau' : 'Herr', anschrift: `${b.strasse}, ${b.plz} ${b.ort}` }); }
  return out;
}
function kalender(S, von) {
  von = +von || K.montagDerWoche(S.zeit);
  const tage = [0, 1, 2, 3, 4, 5, 6].map(i => { const z = von + i * K.TAG; const fe = K.feiertag(z); return { z, wt: K.WT[K.wochentag(z)], datum: K.datumKurz(z), tag: +K.iso(z).slice(8, 10), frei: !K.istDiensttag(z), ganztag: [fe && { titel: fe, art: 'feiertag' }].filter(Boolean) }; });
  return { von, bis: von + 7 * K.TAG, jetzt: S.zeit, heute: K.tagBeginn(S.zeit), eintraege: require('../sim/buero.js').kalenderAnsicht(S, von, von + 7 * K.TAG), brenner: [], tage };
}
function word(S) { return { dokumente: (S.dokumente || []).slice().reverse().map(d => ({ ...d, datum: K.datum(d.z) + ' ' + K.uhr(d.z) })), wache: D.WACHE, ich: D.ICH, heute: K.datum(S.zeit), heuteLang: K.datumLang(S.zeit).replace(/^\w+, /, '') }; }

module.exports = { signaturen, sigDaten, personKarte, personStatus, kontaktKarte, outlook, teams, anrufe, anrufliste, personen, kalender, word };
