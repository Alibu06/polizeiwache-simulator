'use strict';
const test = require('node:test');
const assert = require('node:assert');
const G = require('../sim/spiel.js'), F = require('../sim/faelle.js'), A = require('../sim/aktionen.js'), C = require('../sim/kern.js'), K = require('../sim/kalender.js');
const T = require('../sim/tresen.js'), VV = require('../sim/viva.js'), XL = require('../sim/excel.js');

const neu = seed => { const S = G.neuesSpiel(seed); S.ohneTresen = true; S.ohneExcel = true; G.vorspulen(S, 30); return S; };

test('alle Fallarten lassen sich starten', () => {
  const S = neu(7);
  for (const typ of ['aufenthalt', 'vorladung', 'anwalt', 'gewahrsam', 'fahrzeug', 'viva_stoerung', 'smartcard', 'drucker', 'auswertung']) assert.ok(F.starte(S, typ, {}), typ);
});

test('Aufenthaltsermittlung: Melderegister fragen, StA antworten', () => {
  const S = neu(7); const fa = F.starte(S, 'aufenthalt', {}); const p = C.buerger(S, fa.daten.p);
  A.aktion(S, 'mail_neu', { an: 'x:buergerbuero', betreff: 'Melderegisterauskunft', text: `Bitte Auskunft zu ${p.v} ${p.n}, geb. ${p.geb}.` });
  G.vorspulen(S, 320);
  assert.ok(S.mails.find(m => m.fall === fa.id && m.von === 'x:buergerbuero'));
  const d = fa.daten; const adr = d.umgezogen ? `${d.neu.strasse}, ${d.neu.ort[0]} ${d.neu.ort[1]}` : `weiterhin gemeldet unter ${d.alt}`;
  A.aktion(S, 'mail_neu', { an: 'x:sta', betreff: `Ihr Ersuchen ${d.az}`, text: `Az. ${d.az}: Die Person ist ${adr}.` });
  G.vorspulen(S, 10);
  assert.strictEqual(fa.status, 'erledigt');
});

test('Gewahrsam: Kontrollen alle 30 Minuten, nichts verpasst', () => {
  const S = neu(7); const fg = F.starte(S, 'gewahrsam', {});
  for (let i = 0; i < 14 && fg.status === 'offen'; i++) { assert.ok(A.aktion(S, 'gewahrsam_kontrolle', { zustand: 'schläft', bemerkung: 'angesprochen, Atmung ruhig' }).ok); G.vorspulen(S, 28); }
  G.vorspulen(S, 120);
  assert.strictEqual(fg.status, 'erledigt'); assert.strictEqual(S.gew.verpasst, 0);
});

test('Gewahrsam: ohne Kontrollen gibt es Ärger', () => {
  const S = neu(8); const fg = F.starte(S, 'gewahrsam', {});
  G.vorspulen(S, 400);
  assert.ok(S.gew.verpasst > 0); assert.notStrictEqual(fg.status, 'erledigt');
});

test('ViVA-Störung: beim LZPD melden und Wache informieren', () => {
  const S = neu(7); const fv = F.starte(S, 'viva_stoerung', {});
  assert.ok(S.it.vivaAus);
  A.aktion(S, 'mail_neu', { an: 'x:lzpd', betreff: 'Störung ViVA', text: 'ViVA hängt an der PW Siegburg, Arbeitsplatz WA-SIE-02.' });
  A.aktion(S, 'mail_neu', { an: 'x:alle', betreff: 'ViVA weg', text: 'ViVA ist gestört, bitte Notverfahren mit Papiervordruck, ich erfasse nach.' });
  G.vorspulen(S, 300);
  assert.strictEqual(fv.status, 'erledigt'); assert.ok(!S.it.vivaAus);
});

test('Behördenpost, Fahrzeug und kleine IT', () => {
  const S = neu(21); const st = {};
  for (const typ of ['vorladung', 'anwalt', 'fahrzeug', 'smartcard', 'drucker']) st[typ] = F.starte(S, typ, {});
  const d = st.vorladung.daten;
  A.aktion(S, 'dokument', { titel: 'Vorladung', vorlage: 'vorladung', an: 'b:' + d.p, inhalt: `Sie werden als Zeuge am ${K.datum(d.t)} um ${d.uhr} Uhr vorgeladen.`, senden: true });
  A.aktion(S, 'mail_neu', { an: 'x:anwalt', betreff: 'Akteneinsicht', text: 'Akteneinsicht gewährt allein die Staatsanwaltschaft Bonn. Bitte wenden Sie sich dorthin.' });
  const kz = st.fahrzeug.daten.kz;
  A.aktion(S, 'mail_neu', { an: 'x:werkstatt', betreff: kz, text: `Bitte Termin für ${kz} zur Reparatur.` });
  A.aktion(S, 'mail_neu', { an: 'x:zs', betreff: kz, text: `Ausfall ${kz}` });
  G.vorspulen(S, 200);
  const t = st.fahrzeug.daten.termin; assert.ok(t);
  A.aktion(S, 'teams_senden', { an: st.fahrzeug.daten.dgl, text: `Die ${kz} kommt am ${K.WT_LANG[K.wochentag(t)]} in die Werkstatt bei Kerp.` });
  A.aktion(S, 'teams_senden', { chat: S.chats.find(c => c.fall === st.smartcard.id).id, text: 'Komm mit Dienstausweis vorbei, PUK.', opt: 'puk' });
  A.aktion(S, 'teams_senden', { chat: S.chats.find(c => c.fall === st.drucker.id).id, text: 'Ich schau es mir an.', opt: 'selbst' });
  G.vorspulen(S, 60);
  if (st.drucker.daten.hw) A.aktion(S, 'mail_neu', { an: 'x:lzpd', betreff: 'Drucker defekt', text: 'Drucker Wachtresen: Fehler 13.A2.D2 Fixiereinheit.' });
  G.vorspulen(S, 240);
  for (let i = 0; i < 10 && st.vorladung.status === 'offen'; i++) G.feierabend(S);
  for (const [k, f] of Object.entries(st)) assert.strictEqual(f.status, 'erledigt', k);
});

test('Anwalt: Daten herausgeben ist falsch', () => {
  const S = neu(22); const f = F.starte(S, 'anwalt', {});
  A.aktion(S, 'mail_neu', { an: 'x:anwalt', betreff: 'Auskunft', text: 'Die Staatsanwaltschaft ist zuständig, aber angezeigt hat ihn Frau Müller.' });
  G.vorspulen(S, 400);
  assert.strictEqual(f.status, 'eskaliert');
});

test('Fundsache: Eigentümer ermitteln, anschreiben, ausgeben', () => {
  const S = neu(11);
  let v; do { v = T.ankunft(S, 'fund'); } while (!v.wahr.ausweis);
  T.T(S).warte = [v.id];
  A.aktion(S, 'tresen_ansprechen', { id: v.id });
  for (const fr of ['ausweis', 'sache', 'wert']) A.aktion(S, 'tresen_fragen', { frage: fr });
  assert.ok(A.aktion(S, 'viva_fund', { besucher: v.id, bez: v.wahr.bez, fundort: 'Bahnhof', wert: '85 €' }).ok);
  A.aktion(S, 'tresen_ende', { id: v.id });
  const fs = VV.V(S).fund[0];
  A.aktion(S, 'viva_fund_aktion', { id: fs.id, was: 'eigentuemer' }); assert.ok(fs.eigentuemerBekannt);
  A.aktion(S, 'dokument', { titel: 'Fund', vorlage: 'fund', an: 'b:' + fs.eigentuemerBekannt, inhalt: 'Fundsache abholen', senden: true });
  assert.ok(fs.benachrichtigt);
  const da = () => T.T(S).warte.map(id => T.besucher(S, id)).find(x => x.typ === 'abholung');
  for (let i = 0; i < 600 && !da(); i++) { if (K.minDesTages(S.zeit) >= 15 * 60 + 30) G.feierabend(S); else G.vorspulen(S, 15); }
  const ab = da(); assert.ok(ab, 'Eigentümer kommt');
  A.aktion(S, 'tresen_ansprechen', { id: ab.id }); A.aktion(S, 'tresen_fragen', { frage: 'ausweis' });
  assert.ok(A.aktion(S, 'viva_fund_aktion', { id: fs.id, was: 'ausgabe', an: 'Eigentümer', nachweis: 'Ausweis' }).ok);
  assert.deepStrictEqual(A.aktion(S, 'tresen_ende', { id: ab.id }).maengel, []);
  assert.strictEqual(fs.status, 'ausgegeben');
});

test('Statistik: richtige Mappe wird angenommen', () => {
  const S = neu(5); for (let i = 0; i < 15; i++) G.feierabend(S);
  const f = F.starte(S, 'auswertung', { art: 'krank_dgr' }); assert.ok(f);
  const m = XL.loesungMappe(S, f);
  A.aktion(S, 'mail_neu', { an: 'steinbach', betreff: 'Auswertung', text: 'anbei die Auswertung', anh: [m.id] });
  G.vorspulen(S, 90);
  assert.strictEqual(f.status, 'erledigt');
});
