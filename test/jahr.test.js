'use strict';
const test = require('node:test');
const assert = require('node:assert');
const G = require('../sim/spiel.js'), A = require('../sim/aktionen.js'), K = require('../sim/kalender.js'), T = require('../sim/tresen.js');
const B = require('../tools/testbot.js');

test('ein Jahr mit dem Testroboter: Tresen fehlerfrei, Spielstand klein genug', () => {
  const S = G.neuesSpiel(3); S.ohneExcel = true;
  while (K.jahr(S.zeit) < 2028) B.tag(S);
  assert.ok(S.bot.tresen > 1500, 'genug Besucher: ' + S.bot.tresen);
  assert.deepStrictEqual(S.bot.maengel, []);
  assert.ok(S.werte.buerger > 80 && S.werte.justiz > 70, JSON.stringify(S.werte));
  assert.ok(JSON.stringify(S).length < 6e6);
  const S2 = G.migriere(JSON.parse(JSON.stringify(S))); B.tag(S2);
});

test('Tresen: Anzeige ohne Aufnahme und ohne Hinweise zählt als Mangel', () => {
  const S = G.neuesSpiel(4); S.ohneTresen = true; G.vorspulen(S, 30);
  const v = T.ankunft(S, 'schockanruf');
  A.aktion(S, 'tresen_ansprechen', { id: v.id });
  const r = A.aktion(S, 'tresen_ende', { id: v.id });
  assert.ok(r.maengel.includes('keine Anzeige aufgenommen'));
  assert.ok(r.maengel.some(m => /Schockanruf/.test(m)));
});

test('Feierabend erst ab 15 Uhr, nicht mitten im Gespräch', () => {
  const S = G.neuesSpiel(4); S.ohneTresen = true; G.vorspulen(S, 60);
  assert.ok(A.aktion(S, 'feierabend', {}).fehler);
});
