'use strict';
// Fall-Steuerung: Aufgaben mit verdeckter Lösung. Jedes Modul: typ, start, schritte, optionen, ereignis, tagesstart, pool.
const K = require('./kalender.js');
const C = require('./kern.js');

const opt = (id, label, text) => ({ id, label, text: text || '' });

function H(S, f, typ) {
  const fallId = f ? f.id : null;
  return {
    S, f,
    p: key => C.person(S, key),
    mail: (von, betreff, text, optionen, extra = {}) => C.mail(S, { von, betreff, text, fall: fallId, optionen, ...extra }),
    teams: (von, text, optionen, extra = {}) => C.teams(S, { von, text, fall: fallId, optionen, ...extra }),
    anruf: (von, start, optionen, extra = {}) => C.anruf(S, { von, start, optionen, fall: fallId, ...extra }),
    sag: (anruf, text, optionen) => { anruf.dialog.push({ von: anruf.von, text, z: S.zeit }); anruf.optionen = optionen || []; },
    spaeter: (min, schritt, daten = {}) => C.spaeter(S, min, 'fall', { fall: fallId, typ, schritt, ...daten }),
    um: (zeit, schritt, daten = {}) => C.um(S, zeit, 'fall', { fall: fallId, typ, schritt, ...daten }),
    naechsterTag: (minuten, schritt, daten = {}) => C.um(S, K.naechsterDiensttag(S.zeit) + minuten, 'fall', { fall: fallId, typ, schritt, ...daten }),
    inTagen: (tage, minuten, schritt, daten = {}) => C.um(S, K.inDiensttagen(S.zeit, tage) + minuten, 'fall', { fall: fallId, typ, schritt, ...daten }),
    wert: (d, grund) => C.wert(S, d, grund || (f && f.titel)),
    log: text => f && C.fallLog(S, f, text),
    // Stichwort-Auftrag: erfüllt, wenn der Spieler der Person schreibt (alle Gruppen müssen vorkommen, auch über mehrere Nachrichten)
    auftrag: (an, o) => { if (!f) return; f.daten.auftraege = f.daten.auftraege || []; f.daten.auftraege.push({ an: [].concat(an), gruppen: o.gruppen || [], nicht: o.nicht || [], dann: o.dann || null, falsch: o.falsch || null, verzug: o.verzug || [20, 90], notiz: o.notiz, wert: o.wert || null, erledigt: o.erledigt || null, offen: true, seit: S.zeit }); },
    erledigt: text => f && C.erledigt(S, f, text),
    eskaliert: text => f && C.eskaliert(S, f, text),
    r: C.R(S),
    uhr: () => K.uhr(S.zeit), datum: z => K.datum(z == null ? S.zeit : z), heute: () => K.tagBeginn(S.zeit),
    b: id => C.beamter(S, id),
    mit: f2 => H(S, f2, typ),
  };
}

let MODULE = null;
const mods = () => MODULE || (MODULE = [...require('./faelle/personal.js'), ...require('./faelle/post.js'), ...require('./faelle/it.js'), ...require('./faelle/wache.js'), require('./excel.js').MODUL]);
const MOD = () => Object.fromEntries(mods().map(m => [m.typ, m]));

function starte(S, typ, args = {}) {
  const m = MOD()[typ]; if (!m) throw new Error('Unbekannter Fall ' + typ);
  const f = m.start(S, H(S, null, typ), args);
  if (f && f.id) { f.kat = m.kat || f.kat; S.cooldown[typ] = S.zeit; }
  return f;
}
function spielstart(S) { for (const m of mods()) if (m.spielstart) m.spielstart(S, H(S, null, m.typ)); }

// Jeder Kalendertag (auch Wochenende): Hintergrund (Krankmeldungen in der Nacht usw.)
function tag(S, heute) { for (const m of mods()) if (m.jedenTag) m.jedenTag(S, H(S, null, m.typ), heute); }
// Diensttag des Spielers
function tagesstart(S, heute, erster) {
  if (!erster && !S.ohnePool) poolZiehen(S, heute);
  for (const m of mods()) if (m.tagesstart) m.tagesstart(S, H(S, null, m.typ), heute, erster);
}
// Zufallsaufgaben: je Diensttag 1–3, mit Abklingzeit
function poolZiehen(S, heute) {
  const r = C.R(S);
  const kand = mods().filter(m => m.pool && (!m.pool.wenn || m.pool.wenn(S, heute)) && (!S.cooldown[m.typ] || heute - S.cooldown[m.typ] >= (m.pool.abstand || 4) * K.TAG));
  const n = r.weighted([[1, 4], [2, 4], [3, 2]]);
  for (let i = 0; i < n && kand.length; i++) {
    const m = r.weighted(kand.map(x => [x, x.pool.gewicht || 1]));
    kand.splice(kand.indexOf(m), 1);
    C.um(S, heute + r.int(7 * 60 + 5, 14 * 60 + 30), 'start', { typ: m.typ });
    S.cooldown[m.typ] = heute;
  }
}
function tagesabschluss(S, heute) {
  for (const m of mods()) if (m.tagesabschluss) m.tagesabschluss(S, H(S, null, m.typ), heute);
  if (K.wochentag(heute) === 4) for (const f of S.faelle) if (f.status !== 'offen' && !f.kompakt && (f.ende || f.start) < heute - 30 * K.TAG) { f.kompakt = true; f.akte = (f.akte || []).map(e => e.text && e.text.length > 180 ? { ...e, text: e.text.slice(0, 177) + ' …' } : e); if (f.log.length > 8) f.log = f.log.slice(-8); }
  if (K.wochentag(heute) === 4) { const offen = new Set(S.faelle.filter(f => f.status === 'offen').map(f => f.id)); for (const m of S.mails) if (!m.kurzarchiv && m.z < heute - 60 * K.TAG && !(m.fall && offen.has(m.fall))) { m.kurzarchiv = true; delete m.verlauf; if (m.text && m.text.length > 700) m.text = m.text.slice(0, 697) + ' …'; } }
}

function termin(S, t) {
  const d = t.daten;
  switch (t.typ) {
    case 'start': if (K.istDiensttag(S.zeit) || (MOD()[d.typ] || {}).auchFrei) starte(S, d.typ, d); break;
    case 'fall': {
      const f = d.fall ? C.fall(S, d.fall) : null; const m = MOD()[d.typ || (f && f.typ)];
      if (!m || !m.schritte || !m.schritte[d.schritt]) break;
      if (f && f.status !== 'offen' && !m.schritte[d.schritt].auchErledigt) break;
      m.schritte[d.schritt](S, f, H(S, f, m.typ), d);
      break;
    }
    case 'mail': C.mail(S, d); break;
    case 'teams': C.teams(S, d); break;
    case 'anruf': C.anruf(S, d); break;
    case 'pep': require('./pep.js').termin(S, d); break;
    case 'tresen': require('./tresen.js').termin(S, d); break;
    case 'viva': require('./viva.js').termin(S, d); break;
  }
}

function option(S, fallId, optId, ctx = {}) {
  const f = C.fall(S, fallId); if (!f) return { fehler: 'Aufgabe nicht gefunden' };
  const m = MOD()[f.typ]; const fn = m.optionen && m.optionen[optId];
  if (!fn) return { fehler: 'Option unbekannt' };
  f.gewaehlt.push(optId); C.fallLog(S, f, `Entscheidung: ${optId}`);
  fn(S, f, H(S, f, f.typ), ctx);
  return { ok: true };
}

function auftraegePruefen(S, ev) {
  if (!['mail_an', 'teams_an', 'anruf_sagen'].includes(ev.typ) || !ev.an) return;
  const t = `${ev.betreff || ''} ${ev.text || ''}`.toLowerCase();
  for (const f of S.faelle.filter(f => f.status === 'offen' && f.daten.auftraege)) for (const a of f.daten.auftraege.filter(a => a.offen && a.an.includes(ev.an))) {
    if (a.nicht.length && a.nicht.some(w => t.includes(String(w).toLowerCase())) && a.falsch) { a.offen = false; C.fallLog(S, f, 'Falsch: ' + a.notiz); C.spaeter(S, C.R(S).int(a.verzug[0], a.verzug[1]), 'fall', { fall: f.id, typ: f.typ, schritt: a.falsch }); continue; }
    a.treffer = a.treffer || []; a.gruppen.forEach((g, i) => { if (!a.treffer.includes(i) && [].concat(g).some(w => typeof w === 'function' ? w(t) : t.includes(String(w).toLowerCase()))) a.treffer.push(i); });
    if (a.treffer.length < a.gruppen.length) continue;
    a.offen = false; a.am = S.zeit; C.fallLog(S, f, 'Erledigt: ' + a.notiz);
    if (a.wert) C.wert(S, a.wert, f.titel);
    if (a.dann) C.spaeter(S, C.R(S).int(a.verzug[0], a.verzug[1]), 'fall', { fall: f.id, typ: f.typ, schritt: a.dann });
    if (a.erledigt) C.erledigt(S, f, a.erledigt);
  }
}
function ereignis(S, ev) {
  auftraegePruefen(S, ev);
  for (const f of S.faelle.filter(f => f.status === 'offen')) { const m = MOD()[f.typ]; if (m && m.ereignis) m.ereignis(S, f, H(S, f, f.typ), ev); }
  for (const m of mods()) if (m.immer) m.immer(S, H(S, null, m.typ), ev);
}
function anrufVerpasst(S, a) {
  const f = a.fall && C.fall(S, a.fall); const m = f && MOD()[f.typ];
  if (m && m.verpasst) return m.verpasst(S, f, H(S, f, f.typ), a);
  const p = C.person(S, a.von);
  if (p.typ === 'kollege') C.teams(S, { von: a.von, text: 'Hatte versucht, dich anzurufen. Meld dich mal kurz.' });
  else C.mail(S, { von: 'x:portal', betreff: `Anruf in Abwesenheit: ${p.name}`, text: `Sie haben einen Anruf verpasst.\n\nVon: ${p.name}${a.nummer ? ' (' + a.nummer + ')' : ''}\nZeit: ${K.uhr(a.z)} Uhr\n\nNachricht auf der Mailbox: „${a.dialog[0].text.slice(0, 220)}“`, still: false });
  a.rueckruf = true;
}

module.exports = { H, opt, mods, MOD, starte, spielstart, tag, tagesstart, tagesabschluss, termin, option, ereignis, anrufVerpasst };
