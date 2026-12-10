'use strict';
// Alles, was der Spieler in den Programmen tut, läuft hier durch.
const K = require('./kalender.js');
const C = require('./kern.js');
const F = require('./faelle.js');
const G = require('./spiel.js');
const P = require('./pep.js');
const T = require('./tresen.js');
const VV = require('./viva.js');
const B = require('./buero.js');
const OL = require('./outlookneu.js');

const fehler = t => ({ fehler: t });
function antwortVermerken(S, quelle, ref) {
  if (quelle === 'mail') { const m = S.mails.find(x => x.id === ref); if (m) { m.optionen = null; m.beantwortet = S.zeit; } }
  if (quelle === 'teams') { const c = S.chats.find(x => x.id === ref); if (c) c.optionen = null; }
  if (quelle === 'anruf') { const a = S.anrufe.find(x => x.id === ref); if (a) a.optionen = []; }
}
// Bürgerin/Bürger am Telefon: woher kennt die Person ihren Fall?
function buergerFall(S, bid) {
  const t = T.T(S).liste.slice().reverse().find(v => v.sprecher === bid || v.bid === bid);
  if (t) return { fakten: t.fakten, quelle: t };
  const e = VV.V(S).eingang.slice().reverse().find(x => x.bid === bid);
  if (e) { e.fakten = Object.fromEntries(Object.entries(e.fakten).map(([k, v]) => [k, typeof v === 'string' ? { text: v, bekannt: true } : v])); return { fakten: e.fakten, quelle: e }; }
  return null;
}

const AKTIONEN = {
  // ---------- Zeit
  tempo(S, { tempo, pause }) { if (tempo != null) S.tempo = Math.max(1 / 60, Math.min(30, +tempo)); if (pause != null) S.pause = !!pause; return {}; },
  warten(S, { min }) { G.vorspulen(S, Math.max(1, Math.min(240, +min || 1))); return {}; },
  feierabend(S) { if (K.istDiensttag(S.zeit) && K.minDesTages(S.zeit) < 15 * 60 && K.minDesTages(S.zeit) >= 6 * 60 + 30) return fehler('Feierabend ist frühestens um 15:00 Uhr.'); if (T.T(S).aktuell) return fehler('Am Tresen läuft noch ein Gespräch.'); G.feierabend(S); return {}; },

  // ---------- Outlook
  mail_gelesen(S, { id, gelesen = true }) { const m = S.mails.find(x => x.id === id); if (m) m.gelesen = gelesen; return {}; },
  mail_ordner(S, { id, ordner }) { const m = S.mails.find(x => x.id === id); if (m) m.ordner = ordner; return {}; },
  mail_markieren(S, d) { return OL.markieren(S, d); },
  mail_regel(S, d) { return OL.regel(S, d); },
  mail_kategorien(S, d) { return OL.kategorien(S, d); },
  mail_antwort(S, { id, text, opt, anh, cc, wichtig, kat }) {
    const m = S.mails.find(x => x.id === id); if (!m) return fehler('Mail nicht gefunden');
    const xl = require('./excel.js').anhaengen(S, anh);
    const g = C.gesendet(S, { an: m.von, betreff: 'AW: ' + m.betreff.replace(/^(AW: )+/, ''), text, fall: m.fall, bezug: m.id, xl });
    OL.zusatz(S, g, { cc, wichtig, kat });
    m.verlauf.push({ von: 'MIL', text, z: S.zeit }); m.beantwortet = S.zeit;
    const optionen = m.optionen; antwortVermerken(S, 'mail', id);
    if (opt && m.fall) F.option(S, m.fall, opt, { quelle: 'mail', ref: id, text });
    else if (optionen && !opt) m.optionen = optionen;
    F.ereignis(S, { typ: 'mail_an', an: m.von, text, betreff: m.betreff, bezug: m.id, opt: opt || null, xl });
    OL.ccEreignisse(S, g, { text, betreff: m.betreff, xl });
    return { gesendet: g.id };
  },
  mail_neu(S, { an, betreff, text, anh, cc, wichtig, kat }) {
    if (!an) return fehler('Kein Empfänger');
    const xl = require('./excel.js').anhaengen(S, anh);
    const g = C.gesendet(S, { an, betreff, text, xl }); OL.zusatz(S, g, { cc, wichtig, kat });
    F.ereignis(S, { typ: 'mail_an', an, text, betreff, xl });
    OL.ccEreignisse(S, g, { text, betreff, xl });
    return { gesendet: g.id };
  },
  mail_weiterleiten(S, d) { return B.weiterleiten(S, d); },
  geplant_loeschen() { return {}; },
  kalender_neu(S, d) { return B.kalenderNeu(S, d); },
  kalender_notiz(S, d) { return B.kalenderNotiz(S, d); },

  // ---------- Teams
  teams_gelesen(S, { chat }) { const c = S.chats.find(x => x.id === chat); if (c) c.ungelesen = 0; return {}; },
  teams_senden(S, { chat, an, text, opt }) {
    const c = chat ? S.chats.find(x => x.id === chat) : C.chat(S, an); if (!c) return fehler('Chat nicht gefunden');
    C.teamsIch(S, c.mit, text); c.ungelesen = 0;
    if (opt && c.optionen && c.optionen.some(o => o.id === opt)) { const fall = c.fall; antwortVermerken(S, 'teams', c.id); if (fall) F.option(S, fall, opt, { quelle: 'teams', ref: c.id, text }); }
    F.ereignis(S, { typ: 'teams_an', an: c.mit, text });
    return { chat: c.id };
  },

  // ---------- Telefon
  anruf_annehmen(S, { id }) { const a = S.anrufe.find(x => x.id === id); if (!a || a.status !== 'klingelt') return fehler('Kein Anruf'); a.status = 'aktiv'; a.beginn = S.zeit; return {}; },
  anruf_ablehnen(S, { id }) { const a = S.anrufe.find(x => x.id === id); if (a && a.status === 'klingelt') { a.status = 'verpasst'; F.anrufVerpasst(S, a); } return {}; },
  anruf_sagen(S, { id, text, opt }) {
    const a = S.anrufe.find(x => x.id === id); if (!a || a.status !== 'aktiv') return fehler('Kein aktives Gespräch');
    a.dialog.push({ von: 'MIL', text, z: S.zeit }); C.gedaechtnis(S, a.von, `Telefonat, du sagtest: ${text}`);
    F.ereignis(S, { typ: 'anruf_sagen', an: a.von, text, anruf: a.id });
    if (opt && a.optionen.some(o => o.id === opt) && a.fall) { a.optionen = []; F.option(S, a.fall, opt, { quelle: 'anruf', ref: a.id, anruf: a, text }); return {}; }
    // Bürgerinnen und Bürger antworten aus ihrem Fall (Fakten), die Formulierung macht ggf. die KI
    if (a.von.startsWith('b:')) {
      const bf = buergerFall(S, +a.von.slice(2));
      if (bf) { const keys = T.zuordnen(text); const ant = []; for (const k of keys) { const f = bf.fakten[k]; if (f) { f.bekannt = true; ant.push(f.text); } } if (ant.length) { a.dialog.push({ von: a.von, text: ant.join(' '), z: S.zeit, fakt: true }); a.skript = true; return { fakt: true }; } }
      a.skript = false;
    }
    return {};
  },
  anruf_beenden(S, { id }) { const a = S.anrufe.find(x => x.id === id); if (a) { a.status = 'beendet'; a.ende = S.zeit; F.ereignis(S, { typ: 'anruf_ende', an: a.von, anruf: a.id }); } return {}; },
  anruf_starten(S, { an }) {
    const p = C.person(S, an); if (!p || !p.name || p.typ === 'unbekannt') return fehler('Unbekannt');
    const handled = F.ereignis(S, { typ: 'anruf_an', an, text: '' });
    const vorher = S.anrufe.find(a => a.von === an && a.status === 'aktiv' && a.ausgehend); if (vorher) return { anruf: vorher.id };
    let erreichbar = C.R(S).chance(p.typ === 'buerger' ? 0.75 : 0.9);
    if (p.typ === 'kollege') { const d = p.b.dgr ? P.dienstAm(S, p.b.id, S.zeit, false) : null; if (P.abwesenheit(S, p.b.id, S.zeit, false)) erreichbar = C.R(S).chance(0.3); else if (d && d.schicht === 'N' && K.minDesTages(S.zeit) < 14 * 60) erreichbar = C.R(S).chance(0.35); }
    const melde = p.typ === 'extern' ? (an === 'x:lzpd' ? 'LZPD Service Desk, guten Tag. Was kann ich für Sie tun?' : `${p.name}, guten Tag?`) : p.typ === 'buerger' ? `${p.nachname}?` : `${p.vorname || p.name}, hallo?`;
    const a = { id: C.nid(S), von: an, name: p.name, nummer: p.tel || '', z: S.zeit, beginn: S.zeit, status: erreichbar ? 'aktiv' : 'beendet', ausgehend: true, fall: null, art: 'telefon', dialog: [{ von: an, text: erreichbar ? melde : '(Mailbox) Der Teilnehmer ist zurzeit nicht erreichbar.', z: S.zeit }], optionen: [] };
    S.anrufe.push(a);
    return { anruf: a.id };
  },

  // ---------- PEP
  pep_eintragen(S, d) { return P.eintragen(S, d); },
  pep_austragen(S, d) { return P.austragen(S, d); },
  pep_anfragen(S, d) { return P.anfragen(S, d); },
  pep_anordnen(S, d) { return P.anordnen(S, d); },
  pep_zu_loeschen(S, d) { return P.zuteilungLoeschen(S, d); },

  // ---------- Wachtresen
  tresen_ansprechen(S, d) { return T.ansprechen(S, d); },
  tresen_warten(S, d) { return T.wartenLassen(S, d); },
  tresen_fragen(S, d) { return T.fragen(S, d); },
  tresen_hinweis(S, d) { return T.hinweisGeben(S, d); },
  tresen_verweis(S, d) { return T.verweisen(S, d); },
  tresen_ende(S, d) { return T.verabschieden(S, d); },

  // ---------- ViVA
  viva_neu(S, d) { return VV.neu(S, d); },
  viva_aendern(S, d) { return VV.aendern(S, d); },
  viva_abschliessen(S, d) { return VV.abschliessen(S, d); },
  viva_bescheinigung(S, d) { return VV.bescheinigung(S, d); },
  viva_eingang_ablehnen(S, d) { return VV.eingangAblehnen(S, d); },
  viva_eingang_nachfragen(S, d) { return VV.eingangNachfragen(S, d); },
  viva_fund(S, d) { return VV.fundAnnehmen(S, d); },
  viva_fund_aktion(S, d) { return require('./faelle/wache.js').fundAktion(S, d); },
  gewahrsam_kontrolle(S, d) { return require('./faelle/wache.js').gewahrsamKontrolle(S, d); },

  // ---------- Excel / Word
  xl_speichern(S, d) { return require('./excel.js').speichern(S, d); },
  xl_loeschen(S, d) { return require('./excel.js').loeschen(S, d); },
  dokument(S, { id, titel, vorlage, an, inhalt, senden, vorgang }) {
    S.dokumente = S.dokumente || [];
    let d = id && S.dokumente.find(x => x.id === id);
    if (!d) { d = { id: C.nid(S), titel, vorlage, an: an || null, inhalt, z: S.zeit, status: 'entwurf', vorgang: vorgang || null }; S.dokumente.push(d); }
    else Object.assign(d, { titel, inhalt, an: an || d.an });
    if (senden && d.status !== 'versendet') { d.status = 'versendet'; d.gesendet = S.zeit; F.ereignis(S, { typ: 'brief', vorlage: d.vorlage, an: d.an, dok: d.id, text: String(inhalt || '').replace(/<[^>]+>/g, ' ') }); }
    return { id: d.id };
  },

  // Freitext wurde (KI oder Stichworte) einer Option zugeordnet
  ki_option(S, { quelle, ref, opt, text }) {
    let fall = null, optionen = null, anruf = null;
    if (quelle === 'mail') { const m = S.mails.find(x => x.id === ref); if (m) { fall = m.fall; optionen = m.optionen; } }
    if (quelle === 'teams') { const c = S.chats.find(x => x.id === ref); if (c) { fall = c.fall; optionen = c.optionen; } }
    if (quelle === 'anruf') { anruf = S.anrufe.find(x => x.id === ref); if (anruf) { fall = anruf.fall; optionen = anruf.optionen; } }
    if (!optionen || !optionen.some(o => o.id === opt)) return {};
    antwortVermerken(S, quelle, ref);
    if (fall) F.option(S, fall, opt, { quelle, ref, anruf, text });
    return {};
  },
  npc_antwort(S, { kanal, ref, text }) {
    if (kanal === 'teams') { const c = S.chats.find(x => x.id === ref); if (c) C.spaeter(S, C.R(S).int(1, 6), 'teams', { von: c.mit, text }); }
    if (kanal === 'mail') { const m = S.mails.find(x => x.id === ref); if (m) C.spaeter(S, C.R(S).int(8, 40), 'mail', { von: m.von, betreff: 'AW: ' + m.betreff.replace(/^(AW: )+/, ''), text, fall: m.fall }); }
    if (kanal === 'anruf') { const a = S.anrufe.find(x => x.id === ref); if (a) a.dialog.push({ von: a.von, text, z: S.zeit }); }
    if (kanal === 'tresen') { const v = T.besucher(S, ref.id); if (v && v.dialog[ref.i]) v.dialog[ref.i].text = text; }
    return {};
  },
};

function aktion(S, typ, daten = {}) {
  const fn = AKTIONEN[typ]; if (!fn) return fehler('Unbekannte Aktion ' + typ);
  return fn(S, daten) || {};
}
module.exports = { aktion, AKTIONEN, buergerFall };
