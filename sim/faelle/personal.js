'use strict';
// Personal: Krankmeldungen, Kind krank, Urlaubsanträge, Ladungen als Zeuge. Alles landet erst im PEP, wenn der Spieler es einträgt.
const K = require('../kalender.js');
const D = require('../daten.js');
const C = require('../kern.js');
const P = require('../pep.js');
const { opt } = require('../faelle.js');

const DIENST_VON = 7 * 60, DIENST_BIS = 15 * 60 + 30;
const imDienst = (S, z) => K.istDiensttag(z) && K.minDesTages(z) >= DIENST_VON && K.minDesTages(z) < DIENST_BIS;
// Wann erfährt der Spieler davon? Im Dienst sofort, sonst am nächsten Diensttag 06:40 (Mail liegt dann im Postfach)
const bekanntAb = (S, z) => imDienst(S, z) ? z : (K.istDiensttag(z) && K.minDesTages(z) < DIENST_VON ? K.tagBeginn(z) + 6 * 60 + 40 : K.naechsterDiensttag(z) + 6 * 60 + 40);
const dgl = (S, g) => S.welt.beamte.find(b => b.dgr === g && b.fkt === 'DGL');
const bisText = (t) => `${K.WT_LANG[K.wochentag(t)]}, ${K.datumKurz(t)}`;

// ---------- Krankmeldungen (jeden Kalendertag, auch am Wochenende)
const krank = {
  typ: 'krank', kat: 'personal',
  jedenTag(S, h, heute) {
    if (S.ohneKrank) return;
    const r = h.r; const winter = [11, 12, 1, 2].includes(K.monat(heute)) ? 1.5 : 1;
    const neu = [];
    for (const b of S.welt.beamte.filter(b => b.dgr)) {
      if (P.abwesenheit(S, b.id, heute, false)) continue;
      const s = P.schichtVon(b.dgr, heute); if (!s) continue; // gemeldet wird vor dem eigenen Dienst
      if (r() < 0.0075 * winter) neu.push([b, 'krank', s]);
      else if (b.kinder && r() < 0.004 * winter) neu.push([b, 'kindkrank', s]);
    }
    // höchstens zwei neue Meldungen am Tag, damit es spielbar bleibt
    for (const [b, art, s] of neu.slice(0, 2)) {
      const dauer = art === 'kindkrank' ? r.int(1, 3) : r.weighted([[1, 2], [2, 3], [3, 4], [5, 3], [10, 1]]);
      const angekuendigt = art === 'krank' && dauer >= 5 && r.chance(0.5) ? Math.max(2, dauer - r.int(2, 4)) : dauer; // Verlängerung kommt später
      const meldung = heute + D.SCHICHTEN[s].von - r.int(60, 180);
      const a = { id: C.nid(S), b: b.id, art, von: heute, bis: heute + dauer * K.TAG, eingetragen: false, quelle: 'meldung', gemeldet: bekanntAb(S, meldung), angekuendigtBis: heute + angekuendigt * K.TAG };
      S.abw.push(a);
      C.um(S, Math.max(S.zeit, a.gemeldet), 'start', { typ: 'krank', abw: a.id, meldung });
    }
  },
  auchFrei: true,
  start(S, h, d) {
    const a = S.abw.find(x => x.id === d.abw); if (!a) return null;
    const b = h.b(a.b); const leiter = dgl(S, b.dgr);
    const f = C.neuerFall(S, 'krank', `${D.ABW[a.art].name}: ${b.n}, ${b.v} (DGr ${b.dgr})`, { abw: a.id }, 'personal'); h = h.mit(f);
    const bis = a.angekuendigtBis - K.TAG;
    const wann = K.uhr(d.meldung);
    const grund = a.art === 'krank' ? `${b.dg} ${b.v} ${b.n} hat sich um ${wann} Uhr krank gemeldet, AU ${a.angekuendigtBis - a.von > 3 * K.TAG ? 'liegt vor' : 'kommt per Post'}, voraussichtlich bis ${bisText(bis)}.` : `${b.dg} ${b.v} ${b.n} fällt wegen Kind krank (§ 45 SGB V) aus, voraussichtlich bis ${bisText(bis)}.`;
    const nacht = !imDienst(S, d.meldung);
    const text = `Moin Aleksandar,\n\nfür die Personaleinsatzplanung${nacht ? ` (Stand ${wann} Uhr)` : ''}:\n\n${grund}\n\n${nacht && K.tagBeginn(d.meldung) + D.SCHICHTEN[P.schichtVon(b.dgr, a.von)].von < S.zeit ? 'Den ersten Dienst habe ich intern abgefangen. Ab jetzt bitte über dich planen.' : 'Bitte trag es ein und schau, ob wir damit noch über der Mindeststärke sind.'}\n\nGruß\n${leiter.v}`;
    const m = h.mail(leiter.id, `DGr ${b.dgr}: ${a.art === 'krank' ? 'Krankmeldung' : 'Kind krank'} ${b.n}`, text, null, { kat: 'Krankmeldung', wichtig: P.besetzung(S, a.von, P.schichtVon(b.dgr, a.von) || 'F', true).ist - 1 < D.SCHICHTEN[P.schichtVon(b.dgr, a.von) || 'F'].min });
    if (nacht) m.z = Math.min(m.z, S.zeit);
    // Verlängerung: AU-Folgebescheinigung
    if (a.bis > a.angekuendigtBis) C.um(S, Math.max(S.zeit + 60, bekanntAb(S, a.angekuendigtBis - K.TAG + 9 * 60)), 'fall', { fall: f.id, typ: 'krank', schritt: 'verlaengert' });
    h.log('Meldung eingegangen');
    return f;
  },
  ereignis(S, f, h, ev) {
    if (ev.typ !== 'pep_abw') return; const alle = [f.daten.abw, f.daten.abw2].filter(Boolean).map(id => S.abw.find(x => x.id === id));
    if (!alle.some(a => a && a.b === ev.b)) return;
    if (alle.every(a => a && a.eingetragen)) { h.erledigt('Im PEP eingetragen'); h.wert({ kollegen: 0.2 }, 'Krankmeldung zügig eingetragen'); }
  },
  schritte: {
    verlaengert: Object.assign((S, f, h) => {
      const a = S.abw.find(x => x.id === f.daten.abw); const b = h.b(a.b); const leiter = dgl(S, b.dgr);
      f.status = 'offen'; a.eingetragen = false; a.planBis = a.planBis || a.angekuendigtBis; // Plan endet am alten Datum: neu eintragen
      h.mail(leiter.id, `Verlängerung AU ${b.n}`, `Hi Aleksandar,\n\n${b.v} ${b.n} hat eine Folgebescheinigung geschickt: weiterhin dienstunfähig bis einschließlich ${bisText(a.bis - K.TAG)}. Bitte im PEP verlängern.\n\n${leiter.v}`, null, { kat: 'Krankmeldung' });
    }, { auchErledigt: true }),
  },
};

// ---------- Urlaubsantrag (über die DGL, Geschäftszimmer prüft die Besetzung)
const urlaub = {
  typ: 'urlaub', kat: 'personal', pool: { gewicht: 2, abstand: 3 },
  start(S, h, args = {}) {
    const r = h.r; const kand = S.welt.beamte.filter(b => b.dgr && b.fkt !== 'DGL' && !S.abw.some(a => a.b === b.id && a.bis > S.zeit && a.von < S.zeit + 40 * K.TAG));
    if (!kand.length) return null;
    const b = args.b ? h.b(args.b) : r.pick(kand);
    let von = K.tagBeginn(S.zeit) + r.int(6, 26) * K.TAG; while (K.wochentag(von) !== 1 && r.chance(0.7)) von += K.TAG;
    const tage = r.weighted([[2, 2], [3, 3], [5, 3], [7, 2], [12, 1]]);
    const bis = von + tage * K.TAG;
    const f = C.neuerFall(S, 'urlaub', `Urlaubsantrag ${b.n}, ${b.v}: ${K.datumKurz(von)}–${K.datumKurz(bis - K.TAG)}`, { b: b.id, von, bis }, 'personal'); h = h.mit(f);
    const leiter = dgl(S, b.dgr);
    const grund = r.pick(['Familienfeier', 'Umzug', 'Kurzurlaub mit der Familie', 'Hochzeit eines Freundes', 'Kita-Schließtage', 'Arzttermine und Erholung']);
    h.mail(leiter.id, `Urlaubsantrag ${b.n} (${K.datumKurz(von)}–${K.datumKurz(bis - K.TAG)})`, `Hallo Aleksandar,\n\n${b.v} ${b.n} möchte vom ${bisText(von)} bis ${bisText(bis - K.TAG)} Urlaub nehmen (${grund}). Von mir aus ja, wenn die Besetzung es hergibt. Kannst du das im PEP prüfen und entscheiden? Sag ${b.g === 'w' ? 'ihr' : 'ihm'} bitte direkt Bescheid.\n\nDanke\n${leiter.v}`, [opt('ja', 'Genehmigen', `Hallo ${leiter.v},\n\nich habe es im PEP geprüft: Der Urlaub von ${b.v} ${b.n} geht. Ich trage ihn ein und gebe ${b.g === 'w' ? 'ihr' : 'ihm'} Bescheid.\n\nGruß\nAleksandar`), opt('nein', 'Ablehnen', `Hallo ${leiter.v},\n\nden Urlaub von ${b.v} ${b.n} kann ich so nicht genehmigen, weil die Besetzung in dem Zeitraum zu knapp ist.\n\nGruß\nAleksandar`)], { kat: 'Personal' });
    h.inTagen(3, 9 * 60, 'nachfrage');
    return f;
  },
  optionen: {
    ja(S, f, h) {
      const d = f.daten; d.genehmigt = true;
      S.abw.push({ id: C.nid(S), b: d.b, art: 'urlaub', von: d.von, bis: d.bis, eingetragen: false, quelle: 'antrag', gemeldet: S.zeit, fall: f.id });
      // Lücke, die ohne Ersatz entsteht?
      let knapp = 0; for (let t = d.von; t < d.bis; t += K.TAG) { const s = P.schichtVon(h.b(d.b).dgr, t); if (s) { const b = P.besetzung(S, t, s, false); if (b.ist < b.min) knapp++; } }
      d.knapp = knapp; h.log(`Genehmigt${knapp ? ` (${knapp} Schichten unter Mindeststärke)` : ''}`);
      h.b(d.b).stimmung = Math.min(95, h.b(d.b).stimmung + 4);
      h.auftrag(d.b, { gruppen: [['urlaub'], ['genehmigt', 'geht klar', 'passt', 'ok', 'okay', 'freigegeben', 'eingetragen']], notiz: 'Kollegin/Kollege informiert', dann: 'dank', verzug: [5, 40] });
      h.spaeter(1, 'pruefen');
    },
    nein(S, f, h) {
      const d = f.daten; d.genehmigt = false; const b = h.b(d.b);
      let frei = true; for (let t = d.von; t < d.bis; t += K.TAG) { const s = P.schichtVon(b.dgr, t); if (s) { const x = P.besetzung(S, t, s, false); if (x.ist - 1 < x.min) frei = false; } }
      if (frei) { b.stimmung = Math.max(10, b.stimmung - 12); h.wert({ kollegen: -1.5 }, 'Urlaub ohne Not abgelehnt'); C.spaeter(S, h.r.int(40, 200), 'teams', { von: d.b, text: `Ich hab gehört, mein Urlaub ist abgelehnt? Ich hab im PEP geschaut, da sind wir die ganze Zeit über der Mindeststärke. Verstehe ich nicht.` }); }
      else { h.wert({ wachleitung: 0.5 }, 'Urlaub wegen Mindeststärke abgelehnt'); C.spaeter(S, h.r.int(40, 200), 'teams', { von: d.b, text: 'Schade wegen dem Urlaub, aber ich hab gesehen, dass es eng ist. Ich such mir was anderes.' }); }
      h.erledigt('Abgelehnt');
    },
  },
  ereignis(S, f, h, ev) { if (ev.typ === 'pep_abw' && ev.b === f.daten.b && ev.art === 'urlaub' && f.daten.genehmigt) { f.daten.eingetragen = true; if (!f.daten.auftraege || !f.daten.auftraege.some(a => a.offen)) h.erledigt('Genehmigt und eingetragen'); } },
  schritte: {
    pruefen() { },
    dank(S, f, h) { C.teams(S, { von: f.daten.b, text: h.r.pick(['Super, danke dir!', 'Danke! 🙏', 'Klasse, danke für die schnelle Rückmeldung.']) }); if (f.daten.eingetragen) h.erledigt('Genehmigt, eingetragen, Bescheid gegeben'); },
    nachfrage(S, f, h) { if (f.daten.genehmigt != null) return; const b = h.b(f.daten.b); C.teams(S, { von: f.daten.b, fall: f.id, text: `Hi Aleksandar, ist mein Urlaubsantrag (${K.datumKurz(f.daten.von)}–${K.datumKurz(f.daten.bis - K.TAG)}) schon durch? Ich müsste langsam buchen.` }); b.stimmung -= 3; h.inTagen(2, 10 * 60, 'verfallen'); },
    verfallen(S, f, h) { if (f.daten.genehmigt != null) return; h.wert({ kollegen: -1.5 }, 'Urlaubsantrag liegen gelassen'); C.teams(S, { von: dgl(S, h.b(f.daten.b).dgr).id, text: `Der Urlaubsantrag von ${h.b(f.daten.b).n} liegt immer noch. Ich hab ${h.b(f.daten.b).g === 'w' ? 'ihr' : 'ihm'} jetzt erstmal gesagt, dass es nicht geht. Bitte nicht so lange liegen lassen.` }); h.eskaliert('Nicht bearbeitet'); },
  },
};

// ---------- Ladung als Zeuge vor Gericht
const gericht = {
  typ: 'gericht', kat: 'personal', pool: { gewicht: 1.5, abstand: 4 },
  start(S, h, args = {}) {
    const r = h.r; const kand = S.welt.beamte.filter(b => b.dgr && b.fkt !== 'DGL'); const b = args.b ? h.b(args.b) : r.pick(kand);
    let t = K.inDiensttagen(S.zeit, r.int(4, 12));
    const az = `${r.int(20, 45)} Ds ${r.int(100, 899)}/26`; const uhr = r.pick(['09:00', '09:30', '10:15', '11:00', '13:30']);
    const sache = r.pick(['wegen Widerstands gegen Vollstreckungsbeamte', 'wegen Trunkenheit im Verkehr', 'wegen gefährlicher Körperverletzung', 'wegen Diebstahls', 'wegen Fahrens ohne Fahrerlaubnis']);
    const f = C.neuerFall(S, 'gericht', `Zeugenladung ${b.n}, ${b.v}: AG Siegburg ${K.datumKurz(t)}`, { b: b.id, tag: t, az, uhr }, 'personal'); h = h.mit(f);
    h.mail('x:ag', `Ladung Zeuge ${b.dg} ${b.n} – Az. ${az}`, `Sehr geehrte Damen und Herren,\n\nin der Strafsache gegen ${r.pick(D.BUERGER_M)} ${r.pick(D.BUERGER_N)} ${sache}, Az. ${az}, wird\n\n${b.dg} ${b.v} ${b.n}, Polizeiwache Siegburg,\n\nals Zeuge zur Hauptverhandlung am ${bisText(t)}, ${uhr} Uhr, Saal 1.${r.int(10, 30)}, Amtsgericht Siegburg, Neue Poststraße 16, geladen.\n\nWir bitten, den Zeugen zu unterrichten und die Dienstbefreiung sicherzustellen. Eine Verhinderung ist dem Gericht unverzüglich mitzuteilen.\n\nMit freundlichen Grüßen\nAuf Anordnung\nGeschäftsstelle Abt. ${az.split(' ')[0]}`, null, { kat: 'Justiz' });
    h.auftrag(b.id, { gruppen: [['gericht', 'ladung', 'zeuge', 'verhandlung'], [K.datumKurz(t).slice(0, 5), K.datumKurz(t).replace(/^0/, '').slice(0, 5), String(+K.datum(t).slice(0, 2)) + '.' + String(+K.datum(t).slice(3, 5)) + '.']], notiz: 'Zeuge informiert', dann: 'informiert', verzug: [1, 3] });
    h.um(t + 8 * 60, 'termin');
    return f;
  },
  schritte: {
    informiert(S, f, h) {
      const d = f.daten; d.informiert = true;
      const plan = S.abw.find(a => a.b === d.b && a.art === 'gericht' && a.nurPlan && a.von <= d.tag && a.bis > d.tag);
      if (plan) { plan.nurPlan = false; plan.quelle = 'ladung'; } else S.abw.push({ id: C.nid(S), b: d.b, art: 'gericht', von: d.tag, bis: d.tag + K.TAG, eingetragen: false, quelle: 'ladung', gemeldet: S.zeit, fall: f.id });
      C.teams(S, { von: d.b, text: h.r.pick(['Danke, hab ich mir eingetragen.', 'Oh Mann, schon wieder AG. Danke für die Info.', 'Alles klar, danke!']) });
      fertig(S, f, h);
    },
    termin(S, f, h) {
      const d = f.daten; const b = h.b(d.b);
      if (!d.informiert) { h.wert({ justiz: -3, wachleitung: -2 }, 'Zeuge nicht erschienen'); C.um(S, S.zeit + 240, 'mail', { von: 'x:ag', betreff: `Az. ${d.az} – Zeuge nicht erschienen`, text: `Sehr geehrte Damen und Herren,\n\nder ordnungsgemäß geladene Zeuge ${b.dg} ${b.n} ist zur heutigen Hauptverhandlung nicht erschienen. Die Verhandlung musste ausgesetzt werden. Das Gericht prüft die Auferlegung der durch das Ausbleiben verursachten Kosten.\n\nWir bitten um Stellungnahme, wie es dazu kam.\n\nGeschäftsstelle` }); C.um(S, S.zeit + 260, 'mail', { von: 'steinbach', betreff: `WG: Zeuge ${b.n} nicht erschienen`, text: `Herr Milovanovic,\n\ndie Ladung lag im Geschäftszimmer. Wie kann es sein, dass ${b.n} davon nichts wusste? Bitte klären Sie das und sorgen Sie dafür, dass Ladungen künftig sofort weitergegeben und im PEP eingetragen werden.\n\nSteinbach`, wichtig: true }); h.eskaliert('Zeuge nicht informiert'); return; }
      if (!d.eingetragen) h.wert({ kollegen: -0.5 }, 'Gerichtstermin nicht im PEP');
      h.erledigt('Termin wahrgenommen');
    },
  },
  ereignis(S, f, h, ev) { if (ev.typ === 'pep_abw' && ev.b === f.daten.b && ev.art === 'gericht' && ev.von <= f.daten.tag && ev.bis > f.daten.tag) { f.daten.eingetragen = true; fertig(S, f, h); } },
};
function fertig(S, f, h) { if (f.daten.informiert && f.daten.eingetragen) { h.wert({ justiz: 0.5, kollegen: 0.3 }, 'Ladung sauber bearbeitet'); f.daten.sauber = true; } }

module.exports = [krank, urlaub, gericht];
