'use strict';
// Kalender (Outlook), Weiterleiten, Gesprächsgedächtnis.
const K = require('./kalender.js');
const C = require('./kern.js');

function kalenderNeu(S, { titel, z, dauer = 30, mit = [], ort = 'Geschäftszimmer PW Siegburg' }) {
  z = +z; if (!titel || !(z > S.zeit)) return { fehler: 'Titel und ein Zeitpunkt in der Zukunft sind nötig.' };
  const k = { id: C.nid(S), titel, z, dauer: +dauer || 30, mit: (mit || []).filter(Boolean), ort, antworten: {}, status: 'geplant' };
  S.kalender.push(k);
  const P = require('./pep.js');
  for (const key of k.mit) {
    const p = C.person(S, key); if (!p || p.typ !== 'kollege') { k.antworten[key] = 'zugesagt'; continue; }
    const b = p.b; let grund = '';
    if (P.abwesenheit(S, b.id, z, false)) grund = 'abwesend';
    else if (b.dgr) { const s = P.dienstAm(S, b.id, z, false).schicht; if (s === 'N') grund = 'hat Nachtdienst'; }
    k.antworten[key] = grund ? 'abgelehnt' : 'zugesagt'; if (grund) { k.gruende = k.gruende || {}; k.gruende[key] = grund; }
    C.spaeter(S, C.R(S).int(3, 40), 'teams', { von: key, text: grund ? `Zu „${titel}“ kann ich nicht, ${grund === 'abwesend' ? 'ich bin da nicht im Dienst' : 'ich habe die Nacht davor Dienst'}.` : `Termin „${titel}“ passt, bin dabei.` });
  }
  return { id: k.id };
}
function kalenderNotiz(S, { id, text = '' }) {
  if (id == null || id === '') return { fehler: 'Kein Termin gewählt.' };
  S.kalNotizen = S.kalNotizen || {}; text = String(text).slice(0, 4000).trim();
  if (text) S.kalNotizen[id] = { text, z: S.zeit }; else delete S.kalNotizen[id];
  return {};
}
function kalenderAnsicht(S, von, bis) {
  const eig = S.kalender.filter(k => k.z >= von && k.z < bis).map(k => ({ id: k.id, titel: k.titel, z: k.z, dauer: k.dauer, ort: k.ort, status: k.status, mit: k.mit.map(x => ({ name: C.person(S, x).name, antwort: k.antworten[x], grund: (k.gruende || {})[x] || null })), eigen: true }));
  const meine = S.kalNotizen || {};
  return eig.sort((a, b) => a.z - b.z).map(k => ({ ...k, meine: meine[k.id] ? meine[k.id].text : '', datum: K.datum(k.z), uhr: K.uhr(k.z), wt: K.wochentag(k.z) }));
}
function weiterleiten(S, { id, an, text }) {
  const m = S.mails.find(x => x.id === +id); if (!m) return { fehler: 'Mail nicht gefunden' };
  const p = C.person(S, an); if (!p || p.typ === 'unbekannt') return { fehler: 'Empfänger unbekannt' };
  const betreff = 'WG: ' + m.betreff.replace(/^(WG: )+/, '');
  C.gesendet(S, { an, betreff, text: `${text}\n\n---------- Weitergeleitete Nachricht ----------\nVon: ${m.vonName}\nBetreff: ${m.betreff}\n\n${m.text}`, fall: m.fall });
  require('./faelle.js').ereignis(S, { typ: 'mail_an', an, text: text + '\n' + m.text, betreff, weiter: m.id });
  return {};
}
module.exports = { kalenderNeu, kalenderNotiz, kalenderAnsicht, weiterleiten };
