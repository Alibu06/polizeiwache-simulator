'use strict';
// Testroboter: spielt Tage durch und erledigt den Tresen so, wie es ein sorgfältiger Spieler täte.
// Er „schummelt“ und liest die Wahrheit der Besucher, damit Tests prüfen können, dass richtige Arbeit auch als richtig zählt.
const G = require('../sim/spiel.js'), A = require('../sim/aktionen.js'), K = require('../sim/kalender.js'), D = require('../sim/daten.js');
const T = require('../sim/tresen.js'), VV = require('../sim/viva.js');

function tresen(S) {
  const t = T.T(S); if (t.aktuell || !t.warte.length) return false;
  const v = T.besucher(S, t.warte[0]); if (!v) { t.warte.shift(); return true; }
  if (A.aktion(S, 'tresen_ansprechen', { id: v.id }).fehler) return false;
  for (const k of ['was', 'wann', 'wo', 'wer', 'sache', 'nummer', 'wert', 'ausweis', 'kontakt']) A.aktion(S, 'tresen_fragen', { frage: k });
  const e = v.erwartet, w = v.wahr || {};
  for (const hw of e.hinweise || []) A.aktion(S, 'tresen_hinweis', { hinweis: hw });
  if (e.verweis) A.aktion(S, 'tresen_verweis', { ziel: e.verweis });
  if (e.fund) A.aktion(S, 'viva_fund', { besucher: v.id, bez: w.bez, fundort: w.ort, wert: w.wert ? w.wert + ' €' : '' });
  if (e.ausgabe) A.aktion(S, 'viva_fund_aktion', { id: e.ausgabe, was: 'ausgabe', an: 'Eigentümer', nachweis: 'Personalausweis geprüft, Beschreibung stimmt' });
  if (e.anzeige && w.delikt) {
    const { id } = A.aktion(S, 'viva_neu', { besucher: v.id });
    const del = D.DELIKTE[w.delikt];
    let sv = `Die anzeigende Person gibt an: ${(w.stich || []).join(', ')}. ${v.fakten.was ? v.fakten.was.text : ''}`; while (sv.length < 140) sv += ' Weitere Angaben siehe oben.';
    A.aktion(S, 'viva_aendern', { id, f: {
      delikt: w.delikt, tatzeit: w.tag != null ? K.datum(w.tag) : K.datum(S.zeit), tatort: (w.ortStich || [w.ort || 'Siegburg']).join(' ') + ' Siegburg',
      sachverhalt: sv, abgabe: del.abgabe, schaden: w.wert ? String(w.wert) : '', fahndung: !!w.fahndung, strafantrag: !!w.antrag || (e.hinweise || []).includes('strafantrag'),
      sachen: w.nummer || w.sache ? [{ bez: w.sache || 'Sache', nummer: w.nummer || '', wert: w.wert ? String(w.wert) : '' }] : [],
    } });
    if (!S.it || !S.it.vivaAus) A.aktion(S, 'viva_abschliessen', { id });
    if (e.bescheinigung) A.aktion(S, 'viva_bescheinigung', { id });
  } else if (e.bescheinigung && e.fund) A.aktion(S, 'viva_bescheinigung', { id: v.vorgang });
  const r = A.aktion(S, 'tresen_ende', { id: v.id });
  S.bot = S.bot || { tresen: 0, maengel: [] }; S.bot.tresen++; if (r.maengel && r.maengel.length) S.bot.maengel.push(`${v.titel}: ${r.maengel.join(', ')}`);
  return true;
}
function gewahrsam(S) { const g = S.gew; if (g && g.aktiv && S.zeit >= g.faellig - 3) A.aktion(S, 'gewahrsam_kontrolle', { zustand: 'schläft', bemerkung: 'angesprochen, reagiert, Atmung ruhig' }); }
function anrufe(S) { for (const a of S.anrufe.filter(x => x.status === 'klingelt' || x.status === 'aktiv')) { if (a.status === 'klingelt') A.aktion(S, 'anruf_annehmen', { id: a.id }); A.aktion(S, 'anruf_beenden', { id: a.id }); } }

// Ein Diensttag (oder freier Tag) bis Feierabend
function tag(S) {
  const start = K.tagBeginn(S.zeit);
  if (K.istDiensttag(S.zeit)) {
    while (K.tagBeginn(S.zeit) === start && K.minDesTages(S.zeit) < 15 * 60 + 30) {
      anrufe(S); gewahrsam(S); while (tresen(S));
      G.vorspulen(S, 5);
    }
  }
  if (K.tagBeginn(S.zeit) === start) A.aktion(S, 'feierabend', {}).fehler && G.feierabend(S);
}
module.exports = { tresen, tag, gewahrsam };
