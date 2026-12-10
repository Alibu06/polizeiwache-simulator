'use strict';
// Kern: Personen, Nachrichten (Outlook, Teams, Telefon), Termine, Vorgänge (Fälle), Werte.
const K = require('./kalender.js');
const D = require('./daten.js');
const { rng } = require('./rng.js');

function R(S) { const r = rng(1); r.set(S.rng); const wrap = (fn) => (...a) => { r.set(S.rng); const v = fn(...a); S.rng = r.state(); return v; }; const o = wrap(r); for (const k of ['int', 'pick', 'chance', 'shuffle', 'weighted']) o[k] = wrap(r[k]); return o; }

// ---------- Personen
// Schlüssel: Beamte/Beschäftigte per id ("steinbach"), Bürger "b:<id>", extern "x:<id>", ich "MIL"
const EXTERN = {
  alle: { name: 'PW Siegburg (alle)', kurz: 'PW', mail: 'pw-siegburg@polizei.nrw.de', art: 'Verteiler' },
  wachleitung: { name: 'Wachleitung PW Siegburg', kurz: 'WL', mail: 'wachleitung.pw-siegburg@polizei.nrw.de', art: 'Verteiler' },
  sta: { name: 'Staatsanwaltschaft Bonn', kurz: 'SB', mail: 'poststelle@sta-bonn.nrw.de', art: 'förmlich, juristisch, fristbewusst' },
  ag: { name: 'Amtsgericht Siegburg', kurz: 'AG', mail: 'poststelle@ag-siegburg.nrw.de', art: 'förmlich' },
  fundbuero: { name: 'Stadt Siegburg – Fundbüro', kurz: 'FS', mail: 'fundbuero@siegburg.de', art: 'freundlich, bürokratisch', vname: 'Herr Pütz' },
  buergerbuero: { name: 'Stadt Siegburg – Bürgerbüro', kurz: 'BB', mail: 'buergerbuero@siegburg.de', art: 'freundlich' },
  lzpd: { name: 'LZPD NRW – Service Desk', kurz: 'LZ', mail: 'servicedesk@lzpd.polizei.nrw.de', tel: '0203 4175-5555', art: 'Hotline, knapp, fragt nach Arbeitsplatznummer' },
  dsb: { name: 'Lehmann, Birgit (Datenschutz KPB)', kurz: 'BL', mail: 'birgit.lehmann@polizei.nrw.de', art: 'genau, vertraulich', vname: 'Birgit Lehmann' },
  pr: { name: 'Personalrat KPB Rhein-Sieg', kurz: 'PR', mail: 'personalrat.rhein-sieg@polizei.nrw.de', art: 'freundlich, bestimmt', vname: 'Jörg Wiemer' },
  zs: { name: 'ZS 2 – Fuhrpark KPB', kurz: 'FP', mail: 'fuhrpark.rhein-sieg@polizei.nrw.de', art: 'technisch, knapp', vname: 'Herr Gerhards' },
  leitstelle: { name: 'Leitstelle KPB Rhein-Sieg', kurz: 'LS', mail: 'leitstelle.rhein-sieg@polizei.nrw.de', art: 'knapp, unter Zeitdruck' },
  personal: { name: 'ZA 1 – Personal KPB', kurz: 'ZA', mail: 'za1.rhein-sieg@polizei.nrw.de', art: 'verwaltungsförmlich' },
  kk21: { name: 'KK 21 (Betrug)', kurz: '21', mail: 'kk21.rhein-sieg@polizei.nrw.de', art: 'sachlich, knapp' },
  kk13: { name: 'KK 13 (Rohheitsdelikte)', kurz: '13', mail: 'kk13.rhein-sieg@polizei.nrw.de', art: 'sachlich' },
  kk14: { name: 'KK 14 (Eigentum)', kurz: '14', mail: 'kk14.rhein-sieg@polizei.nrw.de', art: 'sachlich' },
  vk: { name: 'Verkehrskommissariat', kurz: 'VK', mail: 'vk.rhein-sieg@polizei.nrw.de', art: 'sachlich' },
  versicherung: { name: 'HUK-Coburg, Schadenbearbeitung', kurz: 'HU', mail: 'schaden@huk-beispiel.de', art: 'förmlich' },
  anwalt: { name: 'RA Dr. Hendrik Vossberg (Siegburg)', kurz: 'RA', mail: 'vossberg@vossberg-partner.de', art: 'förmlich, fordernd' },
  portal: { name: 'Polizei NRW – Internetwache', kurz: 'IW', mail: 'noreply@internetwache.polizei.nrw.de', art: 'System' },
  werkstatt: { name: 'Autohaus Kerp (Vertragswerkstatt)', kurz: 'AK', mail: 'service@autohaus-kerp.de', tel: '02241 98765-0', art: 'freundlich, terminlich eng' },
};
const STELLE_X = { ET: 'et', 'KK 13': 'kk13', 'KK 14': 'kk14', 'KK 21': 'kk21', VK: 'vk' };

function beamter(S, id) { return S.welt.beamte.find(b => b.id === id); }
function buerger(S, id) { return (S.buerger || []).find(b => b.id === +id); }
function person(S, key) {
  if (!key) return null;
  if (key === 'MIL') return { key, name: D.ICH.name, anrede: 'Herr', nachname: D.ICH.n, mail: D.ICH.mail, typ: 'ich', kurz: 'AM', rolle: D.ICH.rolle };
  if (key.startsWith('x:')) { const x = EXTERN[key.slice(2)]; if (!x) return { key, name: key, typ: 'unbekannt', kurz: '?' }; return { key, name: x.name, mail: x.mail, tel: x.tel, art: x.art, typ: 'extern', kurz: x.kurz, vname: x.vname }; }
  if (key.startsWith('b:')) { const b = buerger(S, key.slice(2)); if (!b) return { key, name: key, typ: 'unbekannt', kurz: '?' }; return { key, name: `${b.v} ${b.n}`, anrede: b.g === 'w' ? 'Frau' : 'Herr', nachname: b.n, vorname: b.v, mail: b.mail, tel: b.tel, art: b.art, typ: 'buerger', kurz: (b.v[0] + b.n[0]).toUpperCase(), b }; }
  const b = beamter(S, key);
  if (b) return { key, name: `${b.v} ${b.n}`, anzeige: `${b.n}, ${b.v}, ${b.dg}`, anrede: b.g === 'w' ? 'Frau' : 'Herr', nachname: b.n, vorname: b.v, mail: b.mail, art: b.art, typ: 'kollege', kurz: (b.v[0] + b.n[0]).toUpperCase(), rolle: b.rolle, b };
  return { key, name: key, mail: '', typ: 'unbekannt', kurz: '?' };
}
const anredeZeile = p => p.typ === 'buerger' || p.typ === 'kollege' ? `${p.anrede === 'Frau' ? 'Sehr geehrte Frau' : 'Sehr geehrter Herr'} ${p.nachname}` : 'Sehr geehrte Damen und Herren';

// ---------- IDs, Protokoll, Werte
const nid = S => ++S.nextId;
function log(S, text, fall) { S.protokoll.push({ z: S.zeit, text, fall: fall || null }); if (S.protokoll.length > 600) S.protokoll.splice(0, S.protokoll.length - 600); }
// Werte 0..100: wachleitung (Vertrauen Steinbach), kollegen, buerger, justiz (StA/KK)
function wert(S, delta, grund) {
  for (const [k, v] of Object.entries(delta)) { if (!(k in S.werte) || !v) continue; const x = S.werte[k]; const f = v > 0 ? Math.min(1, (100 - x) / 45) : Math.min(1, x / 45); S.werte[k] = Math.round(Math.max(0, Math.min(100, x + v * f)) * 10) / 10; }
  S.wertLog.push({ z: S.zeit, delta, grund }); if (S.wertLog.length > 800) S.wertLog.shift();
}
function toast(S, app, titel, text, ref) { S.toasts.push({ id: nid(S), z: S.zeit, app, titel, text: text.length > 160 ? text.slice(0, 157) + '…' : text, ref }); if (S.toasts.length > 40) S.toasts.shift(); }

// ---------- Nachrichten
function mail(S, { von, an = 'MIL', cc = [], betreff, text, fall, optionen, anh, ordner = 'posteingang', zeit, wichtig, still, kat }) {
  const p = person(S, von);
  const m = { id: nid(S), ordner, von, vonName: p.name, vonMail: p.mail, kurz: p.kurz, an, cc, betreff, text, z: zeit != null ? zeit : S.zeit, gelesen: false, fall: fall || null, optionen: optionen || null, anh: anh || [], wichtig: !!wichtig, verlauf: [] };
  if (kat) m.kat = [].concat(kat);
  S.mails.push(m);
  if (m.fall) akteEintrag(S, m.fall, { art: 'eingang', von, titel: betreff, text, mail: m.id });
  if (!still && m.z <= S.zeit + 1) toast(S, 'outlook', p.name, `${betreff}\n${text.replace(/<[^>]+>/g, ' ').slice(0, 120)}`, { mail: m.id });
  return m;
}
function gesendet(S, { an, betreff, text, fall, bezug, xl }) { const m = { id: nid(S), ordner: 'gesendet', von: 'MIL', vonName: D.ICH.name, vonMail: D.ICH.mail, an, cc: [], betreff, text, z: S.zeit, gelesen: true, fall: fall || null, bezug: bezug || null, verlauf: [] }; if (xl && xl.length) { m.xl = xl; m.anh = xl.map(x => x.name); } S.mails.push(m); if (fall) akteEintrag(S, fall, { art: 'ausgang', von: 'MIL', titel: betreff, text, mail: m.id }); gedaechtnis(S, an, `Mail von dir: ${betreff}`); return m; }
function akteEintrag(S, fid, e) { const f = S.faelle.find(x => x.id === fid); if (!f) return; f.akte = f.akte || []; if (e.mail && f.akte.some(a => a.mail === e.mail)) return; f.akte.push({ z: S.zeit, ...e, text: (e.text || '').slice(0, 1500) }); }
function gedaechtnis(S, key, text) { if (!key || key === 'MIL') return; S.gedaechtnis = S.gedaechtnis || {}; const g = S.gedaechtnis[key] = S.gedaechtnis[key] || []; g.push({ z: S.zeit, text: String(text).slice(0, 200) }); if (g.length > 12) g.shift(); }

function chat(S, mit) { let c = S.chats.find(c => c.mit === mit); if (!c) { const p = person(S, mit); c = { id: nid(S), mit, name: p.name, kurz: p.kurz, nachrichten: [], ungelesen: 0, optionen: null, fall: null }; S.chats.push(c); } return c; }
function teams(S, { von, text, fall, optionen, gruppe }) {
  const c = chat(S, gruppe || von);
  c.nachrichten.push({ von, text, z: S.zeit }); c.ungelesen++; c.letzte = S.zeit;
  if (optionen) { c.optionen = optionen; c.fall = fall || c.fall; } else if (fall) c.fall = fall;
  if (fall) akteEintrag(S, fall, { art: 'teams', von, titel: 'Teams-Nachricht', text });
  toast(S, 'teams', gruppe ? `${person(S, von).name} in ${c.name}` : c.name, text, { chat: c.id });
  return c;
}
function teamsIch(S, mit, text) { const c = chat(S, mit); c.nachrichten.push({ von: 'MIL', text, z: S.zeit }); c.letzte = S.zeit; gedaechtnis(S, mit, `Teams von dir: ${text}`); return c; }

// Anruf: klingelt; wird nicht abgenommen -> nach 1 Minute verpasst (Anrufbeantworter/Rückrufbitte)
function anruf(S, { von, fall, start, optionen, nummer, fakten }) {
  const p = person(S, von);
  const a = { id: nid(S), von, name: p.name, nummer: nummer || p.tel || '', z: S.zeit, status: 'klingelt', art: 'telefon', fall: fall || null, dialog: [{ von, text: start, z: S.zeit }], optionen: optionen || [], fakten: fakten || null };
  S.anrufe.push(a); if (S.anrufe.length > 120) S.anrufe.splice(0, S.anrufe.length - 120);
  return a;
}

// ---------- Termine (zeitgesteuert, speicherbar)
function spaeter(S, minuten, typ, daten = {}) { S.termine.push({ id: nid(S), z: S.zeit + minuten, typ, daten }); }
function um(S, zeit, typ, daten = {}) { S.termine.push({ id: nid(S), z: zeit, typ, daten }); }

// ---------- Fälle (Aufgaben mit verdeckter Lösung)
function neuerFall(S, typ, titel, daten = {}, kat = 'allgemein') { const f = { id: nid(S), typ, titel, kat, status: 'offen', start: S.zeit, daten, gewaehlt: [], log: [], akte: [] }; S.faelle.push(f); log(S, `Neue Aufgabe: ${titel}`, f.id); return f; }
const fall = (S, id) => S.faelle.find(f => f.id === id);
function fallLog(S, f, text) { f.log.push({ z: S.zeit, text }); }
function erledigt(S, f, text) { if (f.status !== 'offen') return; f.status = 'erledigt'; f.ende = S.zeit; if (text) fallLog(S, f, text); log(S, `Erledigt: ${f.titel}`, f.id); }
function eskaliert(S, f, text) { if (f.status !== 'offen') return; f.status = 'eskaliert'; f.ende = S.zeit; if (text) fallLog(S, f, text); log(S, `Eskaliert: ${f.titel}`, f.id); }

module.exports = { R, EXTERN, STELLE_X, beamter, buerger, person, anredeZeile, nid, log, wert, toast, mail, gesendet, akteEintrag, gedaechtnis, chat, teams, teamsIch, anruf, spaeter, um, neuerFall, fall, fallLog, erledigt, eskaliert };
