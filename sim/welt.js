'use strict';
// Die Wache: Leitung, fünf Dienstgruppen, Ermittlungsdienst, Bezirksdienst, Geschäftszimmer. Dazu die Vorgeschichte (Abwesenheiten seit September) für Statistiken.
const D = require('./daten.js');
const K = require('./kalender.js');
const { rng } = require('./rng.js');

const mailVon = (v, n) => `${v}.${n}@polizei.nrw.de`.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/ć|č/g, 'c').replace(/\s+/g, '-');
const ARTEN = ['ruhig, zuverlässig', 'locker, hilfsbereit', 'direkt, manchmal knapp', 'freundlich, gesprächig', 'gewissenhaft, etwas pedantisch', 'humorvoll, entspannt', 'ehrgeizig, schnell genervt', 'besonnen, erfahren'];

// Feste Personen (aus den Mockups)
const FEST = [
  { id: 'steinbach', v: 'Ralf', n: 'Steinbach', g: 'm', dg: 'EPHK', rolle: 'Wachleiter', dgr: null, art: 'sachlich, fordernd, fair', dw: '3100', alter: 56 },
  { id: 'brueck', v: 'Martin', n: 'Brück', g: 'm', dg: 'PHK', rolle: 'Stellv. Wachleiter', dgr: null, art: 'ruhig, pragmatisch', dw: '3101', alter: 51 },
  { id: 'lohmar', v: 'Petra', n: 'Lohmar', g: 'w', dg: 'RBe', rolle: 'Geschäftszimmer (Tarifbeschäftigte, Teilzeit vormittags)', dgr: null, art: 'herzlich, kennt alle Abläufe, plaudert gern', dw: '3141', alter: 58, tarif: true },
  { id: 'kerkhoff', v: 'Sandra', n: 'Kerkhoff', g: 'w', dg: 'PHK\'in', rolle: 'Dienstgruppenleiterin DGr C', dgr: 'C', fkt: 'DGL', art: 'klar, organisiert, duzt alle', alter: 47 },
];
const DGL = { A: ['Hendrik', 'Wolter', 'm'], B: ['Andrea', 'Kessler', 'w'], C: null, D: ['Frank', 'Meurer', 'm'], E: ['Nicole', 'Thelen', 'w'] };
// feste Namen aus der Krankmeldung der Mockups
const FEST_DGR = { C: [['Jonas', 'Hübner', 'm', 'PK'], ['Lena', 'Schuster', 'w', 'POK\'in'], ['Thomas', 'Wirtz', 'm', 'POK']], A: [['Anna', 'Becker', 'w', 'PK\'in'], ['Murat', 'Demir', 'm', 'POK']], B: [['David', 'Okonkwo', 'm', 'PK'], ['Markus', 'Pohl', 'm', 'POK']], D: [['Sebastian', 'Ludwig', 'm', 'POK']] };

function erzeugeWelt(seed) {
  const r = rng(seed);
  const benutzt = new Set(['Milovanovic', 'Steinbach', 'Brück', 'Lohmar', 'Kerkhoff', 'Hübner', 'Schuster', 'Wirtz', 'Becker', 'Demir', 'Okonkwo', 'Pohl', 'Ludwig', 'Wolter', 'Kessler', 'Meurer', 'Thelen']);
  const nachname = () => { for (let i = 0; i < 200; i++) { const n = r.pick(D.NACHNAMEN); if (!benutzt.has(n)) { benutzt.add(n); return n; } } return r.pick(D.NACHNAMEN) + '-' + r.int(1, 9); };
  const beamte = [];
  const neu = (o) => { const b = { kinder: 0, gerecht: 0, frei: 0, ueber: r.int(10, 70), stimmung: r.int(55, 75), art: r.pick(ARTEN), alter: r.int(23, 59), ...o }; b.mail = mailVon(b.v, b.n); beamte.push(b); return b; };
  for (const f of FEST) neu({ ...f, kinder: f.id === 'kerkhoff' ? 2 : 0 });
  for (const g of D.DGR) {
    if (DGL[g]) { const [v, n, ge] = DGL[g]; neu({ id: n.toLowerCase(), v, n, g: ge, dg: ge === 'w' ? 'PHK\'in' : 'PHK', rolle: `Dienstgruppenleiter${ge === 'w' ? 'in' : ''} DGr ${g}`, dgr: g, fkt: 'DGL', alter: r.int(42, 58) }); }
    const fest = FEST_DGR[g] || [];
    const n = g === 'C' ? 9 : r.int(8, 9);
    for (let i = 0; i < n; i++) {
      let v, nn, ge, dg;
      if (fest[i]) [v, nn, ge, dg] = fest[i];
      else { ge = r.chance(0.36) ? 'w' : 'm'; v = r.pick(ge === 'w' ? D.VORNAMEN_W : D.VORNAMEN_M); nn = nachname(); const stufe = r.weighted([['PK', 4], ['POK', 4], ['PHK', 1]]); dg = stufe + (ge === 'w' ? '\'in' : ''); }
      const id = (nn + '_' + v).toLowerCase().replace(/[^a-zäöüß_]/g, '');
      neu({ id, v, n: nn, g: ge, dg, rolle: i === 0 ? `Stellv. DGL DGr ${g}` : `Wach- und Wechseldienst DGr ${g}`, dgr: g, fkt: i === 0 ? 'SDGL' : 'WWD', kinder: r.weighted([[0, 5], [1, 3], [2, 2]]), alter: dg.startsWith('PK') ? r.int(23, 34) : r.int(30, 59), tz: r.chance(0.08) });
    }
  }
  // Ermittlungsdienst und Bezirksdienst (Tagdienst, kein Schichtplan)
  for (let i = 0; i < 4; i++) { const ge = r.chance(0.4) ? 'w' : 'm'; const v = r.pick(ge === 'w' ? D.VORNAMEN_W : D.VORNAMEN_M); const n = nachname(); neu({ id: n.toLowerCase(), v, n, g: ge, dg: ge === 'w' ? 'KHK\'in' : 'KHK', rolle: i === 0 ? 'Leitung Ermittlungsdienst' : 'Ermittlungsdienst PW Siegburg', dgr: null, fkt: 'ET', alter: r.int(35, 60) }); }
  for (let i = 0; i < 3; i++) { const ge = r.chance(0.3) ? 'w' : 'm'; const v = r.pick(ge === 'w' ? D.VORNAMEN_W : D.VORNAMEN_M); const n = nachname(); neu({ id: n.toLowerCase(), v, n, g: ge, dg: ge === 'w' ? 'PHK\'in' : 'PHK', rolle: 'Bezirksdienst Siegburg', dgr: null, fkt: 'BZD', alter: r.int(45, 61) }); }
  // Gerechtigkeitsliste: Vorbelastung seit Jahresbeginn
  for (const b of beamte.filter(b => b.dgr && b.fkt !== 'DGL')) b.frei = r.weighted([[0, 3], [1, 4], [2, 3], [3, 2], [4, 1], [5, 1]]);
  return { seed, beamte, kfz: kfzListe(r) };
}

function kfzListe(r) {
  const k = [];
  for (let i = 1; i <= 6; i++) k.push({ id: `SU-3${i}${r.int(10, 99)}`, funk: `Siegburg 11/${20 + i}`, typ: i <= 4 ? 'BMW 318d Touring' : i === 5 ? 'VW T6.1 (Gruppenwagen)' : 'Opel Astra (zivil)', km: r.int(40000, 190000), hu: K.zeitVon(`2027-0${r.int(1, 9)}-${String(r.int(1, 28)).padStart(2, '0')}`), status: 'einsatzbereit' });
  return k;
}

// Vorgeschichte: Abwesenheiten 01.09. bis Spielbeginn (für PEP-Export und Statistik)
function vorgeschichte(S, bis) {
  const r = rng(S.seed ^ 0x1234);
  const schicht = S.welt.beamte.filter(b => b.dgr);
  for (let t = K.zeitVon('2026-09-01'); t < bis; t += K.TAG) {
    for (const b of schicht) {
      if (S.abw.some(a => a.b === b.id && a.von <= t && a.bis > t)) continue;
      const winter = K.monat(t) >= 11 ? 1.6 : 1;
      if (r() < 0.0055 * winter) S.abw.push({ id: ++S.nextId, b: b.id, art: 'krank', von: t, bis: t + r.int(1, 6) * K.TAG, eingetragen: true, quelle: 'alt' });
      else if (b.kinder && r() < 0.0025 * winter) S.abw.push({ id: ++S.nextId, b: b.id, art: 'kindkrank', von: t, bis: t + r.int(1, 2) * K.TAG, eingetragen: true, quelle: 'alt' });
      else if (r() < 0.004 && K.monat(t) !== 12) S.abw.push({ id: ++S.nextId, b: b.id, art: 'urlaub', von: t, bis: t + r.int(4, 12) * K.TAG, eingetragen: true, quelle: 'alt' });
      else if (r() < 0.0012) S.abw.push({ id: ++S.nextId, b: b.id, art: 'fortbildung', von: t, bis: t + r.int(1, 3) * K.TAG, eingetragen: true, quelle: 'alt' });
    }
  }
  // Weihnachtsurlaub (längst genehmigt): je Dienstgruppe zwei Leute zwischen den Jahren
  for (const g of D.DGR) { const l = schicht.filter(b => b.dgr === g && b.fkt === 'WWD' && !S.abw.some(a => a.b === b.id && a.bis > bis)); r.shuffle(l); for (const b of l.slice(0, 2)) { const v = K.zeitVon(r.pick(['2026-12-21', '2026-12-23', '2026-12-28'])); S.abw.push({ id: ++S.nextId, b: b.id, art: 'urlaub', von: v, bis: v + r.int(5, 9) * K.TAG, eingetragen: true, quelle: 'alt' }); } }
}

module.exports = { erzeugeWelt, vorgeschichte, mailVon };
