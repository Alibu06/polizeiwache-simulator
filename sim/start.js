'use strict';
// Erster Tag: Begrüßung, Übergabe vom Vorgänger, zwei Krankmeldungen aus der Nacht, Kalender.
const K = require('./kalender.js');
const D = require('./daten.js');
const C = require('./kern.js');

function einrichten(S) {
  const heute = K.tagBeginn(S.zeit);
  const hb = S.welt.beamte.find(b => b.n === 'Hübner'), sc = S.welt.beamte.find(b => b.n === 'Schuster'), wi = S.welt.beamte.find(b => b.n === 'Wirtz');
  // Krankmeldungen aus der Nacht (DGr C hat diese Woche Nachtdienste)
  const a1 = { id: C.nid(S), b: hb.id, art: 'krank', von: heute, bis: heute + 5 * K.TAG, eingetragen: false, quelle: 'meldung', gemeldet: S.zeit - 50, angekuendigtBis: heute + 5 * K.TAG };
  const a2 = { id: C.nid(S), b: sc.id, art: 'kindkrank', von: heute, bis: heute + 2 * K.TAG, eingetragen: false, quelle: 'meldung', gemeldet: S.zeit - 50, angekuendigtBis: heute + 2 * K.TAG };
  S.abw.push(a1, a2);
  const F = require('./faelle.js');
  const f = C.neuerFall(S, 'krank', `Krankmeldungen DGr C: ${hb.n}, ${sc.n}`, { abw: a1.id, abw2: a2.id }, 'personal');
  C.mail(S, { von: 'kerkhoff', betreff: 'DGr C: 2 Krankmeldungen, Nachtdienste diese Woche knapp', fall: f.id, wichtig: true, kat: 'Krankmeldung', zeit: S.zeit - 53, text: `Moin Aleksandar,\n\nfür die Personaleinsatzplanung, Stand 05:45 Uhr:\n\nPK Jonas Hübner: krank seit heute, AU kommt per Post, voraussichtlich bis Fr.\nPOK'in Lena Schuster: Kind krank (§ 45 SGB V), heute und morgen.\n\nWir haben diese Woche Nachtdienst-Blöcke. Bitte schau im PEP, ob wir über der Mindeststärke bleiben, und hol notfalls jemanden aus DGr A oder E. Wer letzte Woche schon eingesprungen ist, steht in der Liste.\n\nThomas Wirtz hat übrigens bald einen Gerichtstermin, die Ladung müsste bei dir liegen.\n\nGruß\nSandra` });
  F.starte(S, 'gericht', { b: wi.id });
  C.mail(S, { von: 'steinbach', betreff: 'Willkommen im Geschäftszimmer', kat: 'Wachleitung', zeit: S.zeit - 900, text: `Herr Milovanovic,\n\nwillkommen auf der Wache. Ab heute übernehmen Sie Empfang und Geschäftszimmer: den Wachtresen, die Personaleinsatzplanung im PEP, die Post mit Justiz und Behörden und die Ansprechstelle für die Technik vor Ort.\n\nDrei Dinge sind mir wichtig:\n1. Jede Anzeige wird aufgenommen, und zwar ordentlich. Rückläufer von den Kommissariaten landen bei mir.\n2. Die Mindeststärke wird nicht unterschritten. Vor dem Wochenende schauen Sie bitte freitags auf Samstag und Sonntag.\n3. Fristen der Justiz sind heilig.\n\nFrau Lohmar ist vormittags im Geschäftszimmer und kennt jeden Ablauf. Fragen Sie sie.\n\nSteinbach\nEPHK, Leiter der Polizeiwache Siegburg` });
  C.teams(S, { von: 'lohmar', text: 'Guten Morgen und herzlich willkommen! 😊 Ich bin bis 12:30 da. Kaffee steht in der Küche, der Schlüssel für den Gewahrsam hängt im Kasten hinter dir. Wenn was ist, einfach schreiben.' });
  C.mail(S, { von: 'x:lzpd', betreff: 'Ankündigung: ViVA Release 26.4 – Clientupdate bis 22.12.', kat: 'IuK', zeit: S.zeit - 25, text: `Sehr geehrte IuK-Ansprechpartnerinnen und -Ansprechpartner,\n\nam 23.12.2026 zwischen 05:00 und 07:00 Uhr wird ViVA auf Release 26.4 aktualisiert. Die Arbeitsplatz-Clients müssen bis zum 22.12. den Clientstand 26.4 haben (Softwareverteilung läuft automatisch, Rechner bitte über Nacht eingeschaltet lassen).\n\nWährend des Wartungsfensters gilt an den Wachen das Notverfahren.\n\nIhr Service Desk LZPD NRW\nTel. 0203 4175-5555` });
  S.kalender.push({ id: C.nid(S), z: heute + 13 * 60, dauer: 30, titel: 'Kurze Einweisung mit Steinbach', ort: 'Büro Wachleitung', mit: ['steinbach'], antworten: { steinbach: 'zugesagt' }, status: 'geplant' });
  S.kalender.push({ id: C.nid(S), z: heute + 2 * K.TAG + 10 * 60, dauer: 60, titel: 'Dienstbesprechung Wachleitung / DGL', ort: 'Besprechungsraum 1.04', mit: ['steinbach', 'brueck', 'kerkhoff'], antworten: {}, status: 'geplant' });
}
module.exports = { einrichten };
