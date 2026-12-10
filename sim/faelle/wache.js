'use strict';
// Wachbetrieb im Innendienst: Fundsachen (Eigentümer, Ausgabe, Fundbüro), Gewahrsam (Kontrollen), Fahrzeuge.
const K = require('../kalender.js');
const D = require('../daten.js');
const C = require('../kern.js');
const P = require('../pep.js');

const fehler = t => ({ fehler: t });

// ---------- Fundsachen
// Eigentümer kommt zum Tresen und fragt nach der Sache (oder wird über den Ausweis ermittelt und angeschrieben)
function abholerKommt(S, fs, eigentuemer) {
  const T = require('../tresen.js'); const r = C.R(S);
  const b = eigentuemer || T.neuerBuerger(S, r);
  fs.eigentuemer = b.id;
  const sache = fs.wahr.bez;
  const x = {
    eroeffnung: eigentuemer ? 'Ich habe einen Brief von Ihnen bekommen, wegen einer Fundsache. Ich möchte sie abholen.' : `Ich habe ${/Geldbörse/.test(sache) ? 'meine Geldbörse' : /Schlüssel/.test(sache) ? 'meinen Schlüsselbund' : /Smartphone/.test(sache) ? 'mein Handy' : 'meinen Rucksack'} verloren. Ist das vielleicht bei Ihnen abgegeben worden?`,
    titel: 'Fundsache abholen',
    fakten: { was: `Ich habe es ${fs.wahr.ort} verloren, glaube ich.`, wann: `Am ${K.datum(fs.z)}, ungefähr.`, wo: `${fs.wahr.ort[0].toUpperCase() + fs.wahr.ort.slice(1)}.`, sache: `Genau: ${sache}.`, wert: fs.wahr.wert ? `Da waren ${fs.wahr.wert} Euro drin.` : 'Für mich ist das viel wert.', nummer: /Smartphone/.test(sache) ? 'Die PIN kann ich Ihnen zeigen, das Display hat einen Sprung.' : '—', beweise: /Smartphone|Laptop/.test(sache) ? 'Ich kann es entsperren, wenn Sie wollen.' : '—', wer: '—', zeugen: '—', bescheinigung: 'Nein, ich will nur meine Sachen.', verletzt: '—' },
    wahr: { abholung: fs.id }, erwartet: { anzeige: false, ausgabe: fs.id, hinweise: [] },
  };
  T.ankunft(S, 'abholung', { b, x });
}
function fundAktion(S, { id, was, an, nachweis }) {
  const VV = require('../viva.js'); const T = require('../tresen.js');
  const fs = VV.V(S).fund.find(f => f.id === +id); if (!fs) return fehler('Fundsache nicht gefunden');
  if (fs.status !== 'verwahrt') return fehler('Die Fundsache ist nicht mehr in Verwahrung.');
  if (was === 'eigentuemer') {
    if (!fs.ermittelbar) { fs.log.push({ z: S.zeit, text: 'Kein Hinweis auf den Eigentümer (kein Ausweis, keine Anschrift).' }); return { ok: true, hinweis: 'Kein Hinweis auf den Eigentümer. Die Sache bleibt verwahrt, bis sich jemand meldet.' }; }
    if (!fs.eigentuemerBekannt) {
      const b = T.neuerBuerger(S, C.R(S)); fs.eigentuemerBekannt = b.id;
      fs.log.push({ z: S.zeit, text: `Laut Ausweis in der Geldbörse: ${b.v} ${b.n}, ${b.strasse}, ${b.plz} ${b.ort}. Bitte schriftlich benachrichtigen (Word › Benachrichtigung Fundsache).` });
    }
    return { ok: true };
  }
  if (was === 'ausgabe') {
    const v = T.aktiv(S); if (!v) return fehler('Ausgeben geht nur an jemanden, der gerade am Tresen steht.');
    if (!v.personalien) return fehler('Erst den Ausweis zeigen lassen, dann ausgeben.');
    fs.status = 'ausgegeben'; fs.ausgabe = { z: S.zeit, an: v.bid, text: String(an || '').slice(0, 120), nachweis: String(nachweis || '').slice(0, 200) };
    fs.log.push({ z: S.zeit, text: `Ausgegeben an ${C.person(S, 'b:' + v.bid).name}${nachweis ? ' (' + nachweis + ')' : ''}` });
    v.ausgegeben = fs.id;
    v.dialog.push({ von: 'MIL', text: 'Bitte hier unterschreiben, dass Sie die Sache zurückbekommen haben.', z: S.zeit });
    const richtig = v.wahr && v.wahr.abholung === fs.id;
    if (richtig) {
      v.dialog.push({ von: v.sprecher, text: C.R(S).pick(['Oh, wunderbar! Vielen, vielen Dank!', 'Da bin ich aber erleichtert. Danke!']), z: S.zeit });
      C.wert(S, { buerger: 1 }, 'Fundsache zurückgegeben');
      if (fs.finderlohn) fs.log.push({ z: S.zeit, text: 'Hinweis an Eigentümer: Finder hat Anspruch auf Finderlohn (§ 971 BGB).' });
    } else {
      v.dialog.push({ von: v.sprecher, text: 'Ähm … danke.', z: S.zeit });
      fs.falsch = true; C.wert(S, { buerger: -2, wachleitung: -2 }, 'Fundsache an die falsche Person ausgegeben');
      C.um(S, K.inDiensttagen(S.zeit, C.R(S).int(1, 3)) + 10 * 60, 'fall', { typ: 'fund_falsch', schritt: 'meldung', fund: fs.id });
    }
    require('../faelle.js').ereignis(S, { typ: 'fund_ausgabe', id: fs.id, richtig });
    return { ok: true };
  }
  if (was === 'fundbuero') {
    const alter = S.zeit - fs.z;
    fs.status = 'abgegeben'; fs.log.push({ z: S.zeit, text: 'An das Fundbüro der Stadt Siegburg abgegeben' });
    if (alter < 7 * K.TAG && !fs.ermittelbar) { /* früh abgegeben ist erlaubt, Eigentümer wird dorthin verwiesen */ }
    if (fs.ermittelbar && !fs.benachrichtigt) { fs.log.push({ z: S.zeit, text: 'Achtung: Eigentümer war ermittelbar, wurde aber nicht benachrichtigt.' }); C.wert(S, { buerger: -1 }, 'Eigentümer nicht benachrichtigt'); }
    return { ok: true };
  }
  return fehler('Unbekannte Aktion');
}

const fund = {
  typ: 'fund', kat: 'wache',
  // Hintergrund ohne eigene Aufgabe: Eigentümer melden sich, Briefe an Eigentümer werden gelesen
  immer(S, h, ev) {
    if (ev.typ === 'brief' && ev.an && ev.an.startsWith('b:')) {
      const VV = require('../viva.js'); const id = +ev.an.slice(2);
      const fs = VV.V(S).fund.find(f => f.status === 'verwahrt' && f.eigentuemerBekannt === id && !f.benachrichtigt);
      if (fs) { fs.benachrichtigt = S.zeit; fs.log.push({ z: S.zeit, text: 'Eigentümer schriftlich benachrichtigt' }); C.um(S, K.inDiensttagen(S.zeit, h.r.int(2, 4)) + h.r.int(8 * 60, 14 * 60), 'fall', { typ: 'fund', schritt: 'abholen', fund: fs.id }); }
    }
  },
  schritte: {
    abholen: Object.assign((S, f, h, d) => { const fs = require('../viva.js').V(S).fund.find(x => x.id === d.fund); if (fs && fs.status === 'verwahrt') abholerKommt(S, fs, C.buerger(S, fs.eigentuemerBekannt)); }, { auchErledigt: true }),
  },
  // jeden Diensttag: Fundsachen älter als 4 Wochen anmahnen
  tagesstart(S, h, heute) {
    const VV = require('../viva.js'); const alt = VV.V(S).fund.filter(f => f.status === 'verwahrt' && heute - f.z > 28 * K.TAG && !f.gemahnt);
    if (alt.length) { alt.forEach(f => f.gemahnt = true); C.teams(S, { von: 'lohmar', text: `Aleksandar, im Fundschrank liegen ${alt.length} Sachen, die älter als vier Wochen sind (${alt.map(f => f.nr).join(', ')}). Die müssten eigentlich ans Fundbüro der Stadt.` }); }
  },
};
// Eigentümer ohne Ausweis meldet sich selbst (Termin aus viva.fundAnnehmen)
function eigentuemerTermin(S, d) {
  const fs = require('../viva.js').V(S).fund.find(f => f.id === d.id); if (!fs || fs.status !== 'verwahrt') return;
  if (!K.istDiensttag(S.zeit) || K.minDesTages(S.zeit) > 14 * 60) { C.um(S, K.naechsterDiensttag(S.zeit) + 8 * 60 + C.R(S).int(0, 300), 'viva', { was: 'eigentuemer', id: d.id }); return; }
  abholerKommt(S, fs, null);
}
const fundFalsch = {
  typ: 'fund_falsch', kat: 'wache',
  schritte: {
    meldung: Object.assign((S, f, h, d) => {
      const fs = require('../viva.js').V(S).fund.find(x => x.id === d.fund); if (!fs) return;
      const T = require('../tresen.js'); const echt = T.neuerBuerger(S, h.r);
      const f2 = C.neuerFall(S, 'fund_falsch', `Beschwerde: Fundsache ${fs.nr} falsch ausgegeben`, { fund: fs.id }, 'wache');
      C.mail(S, { von: 'steinbach', betreff: `Fundsache ${fs.nr}`, text: `Herr Milovanovic,\n\nbei mir war eben ${echt.g === 'w' ? 'Frau' : 'Herr'} ${echt.n}. ${echt.g === 'w' ? 'Sie' : 'Er'} hat nachweislich ${fs.bez} verloren, und laut Fundbuch haben wir das an jemand anderen ausgegeben. Wie konnte das passieren? Ich erwarte bis morgen eine kurze Stellungnahme, wie Sie die Berechtigung geprüft haben.\n\nSteinbach`, fall: f2.id, wichtig: true });
      h.mit(f2).auftrag('steinbach', { gruppen: [['ausweis', 'beschreibung', 'geprüft', 'nachweis', 'fehler', 'versehen', 'entschuldig']], notiz: 'Stellungnahme an Steinbach', erledigt: 'Stellungnahme abgegeben' });
    }, { auchErledigt: true }),
  },
};

// ---------- Gewahrsam: Person in der Zelle, Kontrolle alle 30 Minuten (Gewahrsamsbuch)
const GEWAHRSAM_GRUENDE = [
  ['stark alkoholisiert, hilflos aufgefunden (Ausnüchterung)', 'schläft, atmet ruhig', 'krank'],
  ['Unterbindungsgewahrsam nach Streit in einer Gaststätte', 'aggressiv, schlägt gegen die Tür', 'unruhig'],
  ['Durchsetzung eines Platzverweises, uneinsichtig', 'sitzt ruhig auf der Pritsche', 'ruhig'],
];
const gewahrsam = {
  typ: 'gewahrsam', kat: 'wache', pool: { gewicht: 1.2, abstand: 3 },
  start(S, h) {
    if (S.gew && S.gew.aktiv) return null;
    const r = h.r; const T = require('../tresen.js'); const g = r.pick(GEWAHRSAM_GRUENDE);
    const p = T.neuerBuerger(S, r, { g: 'm', alter: r.int(19, 55) });
    const dgr = P.gruppeIn(S.zeit, 'F') || 'A'; const dgl = S.welt.beamte.find(b => b.dgr === dgr && b.fkt === 'DGL') || S.welt.beamte.find(b => b.fkt === 'DGL');
    const dauer = r.int(150, 330);
    const f = C.neuerFall(S, 'gewahrsam', `Gewahrsam Zelle 2: ${p.n}, ${p.v}`, { p: p.id, grund: g[0], zustand: g[1], art: g[2], ende: S.zeit + dauer, dgl: dgl.id }, 'wache'); h = h.mit(f);
    S.gew = { aktiv: true, fall: f.id, p: p.id, ab: S.zeit, faellig: S.zeit + 15, kontrollen: [], verpasst: 0 };
    C.teams(S, { von: dgl.id, fall: f.id, text: `Aleksandar, wir haben eben ${p.v} ${p.n} (${p.alter}) in Zelle 2 gebracht: ${g[0]}. Richterliche Entscheidung ist beantragt. Bitte Kontrollen alle 30 Minuten übernehmen und ins Gewahrsamsbuch, erste jetzt gleich. Wir sind wieder draußen.` });
    C.toast(S, 'tresen', 'Gewahrsam', `Zelle 2 belegt: ${p.v} ${p.n}. Erste Kontrolle fällig.`, {});
    return f;
  },
  schritte: {
    ende(S, f, h) {
      const g = S.gew; if (!g || g.fall !== f.id) return; g.aktiv = false; g.bis = S.zeit;
      const n = g.kontrollen.length;
      if (!g.verpasst) { h.wert({ wachleitung: 1 }, 'Gewahrsam lückenlos kontrolliert'); h.erledigt(`Entlassen, ${n} Kontrollen ohne Lücke`); }
      else { h.wert({ wachleitung: -1.5 * g.verpasst }, 'Gewahrsamskontrollen versäumt'); C.mail(S, { von: 'steinbach', betreff: 'Gewahrsamsbuch Zelle 2', text: `Herr Milovanovic,\n\nim Gewahrsamsbuch fehlen heute ${g.verpasst} Kontrolle(n), der Abstand war teilweise deutlich über 30 Minuten. Das ist kein Formalkram: Wenn in der Zelle etwas passiert, steht die Wache dafür gerade. Bitte stellen Sie sich einen Wecker.\n\nSteinbach` }); h.eskaliert('Kontrollen versäumt'); }
      C.teams(S, { von: f.daten.dgl, text: `Zelle 2 ist wieder frei, ${C.person(S, 'b:' + f.daten.p).name} ist entlassen. Danke fürs Aufpassen.` });
    },
  },
  tagesabschluss(S, h) { const g = S.gew; if (g && g.aktiv) { const f = C.fall(S, g.fall); if (f) gewahrsam.schritte.ende(S, f, h.mit(f)); } },
};
// Wird jede Spielminute aufgerufen (aus spiel.js über it.tick); hier für den Gewahrsam
function gewahrsamTick(S) {
  const g = S.gew; if (!g || !g.aktiv) return;
  const f = C.fall(S, g.fall); if (!f) { g.aktiv = false; return; }
  if (S.zeit >= f.daten.ende) { gewahrsam.schritte.ende(S, f, require('../faelle.js').H(S, f, 'gewahrsam')); return; }
  if (S.zeit === g.faellig) C.toast(S, 'tresen', 'Gewahrsam', 'Kontrolle Zelle 2 ist fällig.', {});
  if (S.zeit === g.faellig + 10) { g.verpasst++; C.toast(S, 'tresen', 'Gewahrsam', 'Kontrolle Zelle 2 ist überfällig!', {}); if (g.verpasst === 1) C.wert(S, { wachleitung: -0.5 }, 'Gewahrsamskontrolle überfällig'); }
}
function gewahrsamKontrolle(S, { zustand, bemerkung }) {
  const g = S.gew; if (!g || !g.aktiv) return fehler('Zelle 2 ist nicht belegt.');
  const f = C.fall(S, g.fall);
  const z = String(zustand || ''); const b = String(bemerkung || '').trim();
  if (b.length < 4) return fehler('Bitte kurz eintragen, was Sie gesehen haben (Zustand, Atmung, Verhalten).');
  g.kontrollen.push({ z: S.zeit, zustand: z, bemerkung: b.slice(0, 200) }); g.faellig = S.zeit + 30;
  // Wer bei einer hilflosen Person nur „ruhig“ einträgt, ohne Atmung/Ansprache zu prüfen, merkt nichts
  if (f && f.daten.art === 'krank' && !/atm|ansprech|weck|reagier/i.test(b) && !f.daten.gewarnt && g.kontrollen.length >= 2) {
    f.daten.gewarnt = true; C.teams(S, { von: f.daten.dgl, text: 'Kurzer Hinweis: Bei Ausnüchterung bitte bei jeder Kontrolle ansprechen und Atmung prüfen und das auch so ins Buch. Nicht nur reingucken.' });
  }
  return { ok: true, text: f ? f.daten.zustand : '' };
}
function gewahrsamAnsicht(S) {
  const g = S.gew; if (!g || !g.aktiv) return null; const f = C.fall(S, g.fall); const p = C.person(S, 'b:' + g.p);
  return { name: p.name, grund: f ? f.daten.grund : '', seit: K.uhr(g.ab), faellig: K.uhr(g.faellig), ueberfaellig: S.zeit > g.faellig, kontrollen: g.kontrollen.map(k => ({ ...k, uhr: K.uhr(k.z) })), eindruck: f ? f.daten.zustand : '' };
}

// ---------- Fahrzeuge: Streifenwagen fällt aus, Werkstatt und DGL informieren
const KFZ = [['SU-3141', 'VW Passat Variant'], ['SU-3142', 'VW Passat Variant'], ['SU-3147', 'BMW 318d Touring'], ['SU-3150', 'Mercedes Vito (Gruppenwagen)']];
const fahrzeug = {
  typ: 'fahrzeug', kat: 'wache', pool: { gewicht: 1, abstand: 6 },
  start(S, h) {
    const r = h.r; const [kz, modell] = r.pick(KFZ);
    const schaden = r.pick(['Reifendruckwarnung, hinten links platt (Schraube drin)', 'Blaulicht-Balken vorne ohne Funktion', 'Motorkontrollleuchte an, Wagen geht in den Notlauf', 'Heckklappe schließt nicht mehr (Schloss defekt)']);
    const dgr = P.gruppeIn(S.zeit, 'F') || 'A'; const dgl = S.welt.beamte.find(b => b.dgr === dgr && b.fkt === 'DGL');
    const f = C.neuerFall(S, 'fahrzeug', `Streifenwagen ${kz} defekt`, { kz, modell, schaden, dgl: dgl.id }, 'wache'); h = h.mit(f);
    C.teams(S, { von: dgl.id, fall: f.id, text: `Moin, die ${kz} (${modell}) steht hinten auf dem Hof: ${schaden}. Kannst du das mit der Werkstatt und dem Fuhrpark klären? Wir fahren solange mit einem Wagen weniger.` });
    h.auftrag('x:werkstatt', { gruppen: [[kz.toLowerCase(), kz.replace('-', ' ').toLowerCase(), kz.replace('-', '').toLowerCase()], ['termin', 'reparatur', 'werkstatt', 'vorbei', 'abholen', 'bringen', 'heute', 'morgen']], notiz: 'Werkstatttermin angefragt', dann: 'werkstatt', verzug: [30, 120] });
    h.auftrag('x:zs', { gruppen: [[kz.toLowerCase(), kz.replace('-', ' ').toLowerCase(), kz.replace('-', '').toLowerCase()]], notiz: 'Fuhrpark (ZS 2) informiert', dann: 'fuhrpark', verzug: [20, 90] });
    h.inTagen(2, 9 * 60, 'nachfrage');
    return f;
  },
  schritte: {
    werkstatt(S, f, h) { f.daten.werkstatt = true; const t = K.inDiensttagen(S.zeit, 1); C.mail(S, { von: 'x:werkstatt', betreff: `AW: ${f.daten.kz}`, text: `Guten Tag Herr Milovanovic,\n\nwir können den ${f.daten.kz} am ${K.WT_LANG[K.wochentag(t)]}, ${K.datum(t)}, um 07:30 Uhr annehmen. Bitte Fahrzeugschein und Schlüssel mitgeben. Voraussichtlich fertig am Nachmittag.\n\nMit freundlichen Grüßen\nAutohaus Kerp, Serviceannahme`, fall: f.id }); f.daten.termin = t;
      h.auftrag(f.daten.dgl, { gruppen: [[f.daten.kz.toLowerCase(), 'wagen', 'auto', 'fahrzeug'], ['werkstatt', 'termin', 'kerp'], [K.datum(t).slice(0, 6), K.datum(t).replace(/^0/, '').slice(0, 5), K.WT_LANG[K.wochentag(t)].toLowerCase(), K.WT[K.wochentag(t)].toLowerCase() + ' ']], notiz: 'DGL über Werkstatttermin informiert', dann: 'dglOk', verzug: [3, 30] });
      fertig(S, f, h); },
    fuhrpark(S, f, h) { f.daten.fuhrpark = true; C.mail(S, { von: 'x:zs', betreff: `AW: ${f.daten.kz}`, text: `Danke für die Meldung. Wir haben den Schaden zum ${f.daten.kz} im Fuhrparkprogramm erfasst. Ein Ersatzfahrzeug haben wir gerade nicht, frühestens nächste Woche.\n\nGerhards, ZS 2`, fall: f.id }); fertig(S, f, h); },
    dglOk(S, f, h) { f.daten.dgl_ok = true; C.teams(S, { von: f.daten.dgl, text: 'Top, danke. Dann bringt die Frühschicht den Wagen hin.' }); fertig(S, f, h); },
    nachfrage(S, f, h) { if (f.status !== 'offen') return; if (!f.daten.werkstatt) { C.teams(S, { von: f.daten.dgl, text: `Und, gibt es schon einen Termin für die ${f.daten.kz}? Wir sind jetzt den dritten Tag mit einem Wagen weniger unterwegs.` }); h.wert({ kollegen: -1 }, 'Streifenwagen steht'); } h.inTagen(2, 10 * 60, 'spaet'); },
    spaet(S, f, h) { if (f.status !== 'offen') return; h.wert({ wachleitung: -1.5, kollegen: -1 }, 'Defekter Streifenwagen nicht organisiert'); C.mail(S, { von: 'steinbach', betreff: `${f.daten.kz}`, text: `Herr Milovanovic,\n\ndie ${f.daten.kz} steht seit Tagen auf dem Hof. Bitte heute Werkstatt und Fuhrpark klären, die Dienstgruppen brauchen den Wagen.\n\nSteinbach`, fall: f.id }); },
  },
};
function fertig(S, f, h) { if (f.daten.werkstatt && f.daten.fuhrpark && f.daten.dgl_ok) { h.wert({ kollegen: 1, wachleitung: 0.5 }, 'Fahrzeugausfall organisiert'); h.erledigt('Werkstatt, Fuhrpark und DGL erledigt'); } }

module.exports = [fund, fundFalsch, gewahrsam, fahrzeug];
module.exports.fundAktion = fundAktion;
module.exports.eigentuemerTermin = eigentuemerTermin;
module.exports.gewahrsamTick = gewahrsamTick;
module.exports.gewahrsamKontrolle = gewahrsamKontrolle;
module.exports.gewahrsamAnsicht = gewahrsamAnsicht;
