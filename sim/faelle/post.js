'use strict';
// Behördenpost im Geschäftszimmer: Ersuchen der Staatsanwaltschaft, Vorladungen für den Ermittlungsdienst, Anfragen von Anwälten.
// Gelöst wird nur durch echte Handlungen (Mails an die richtigen Stellen, Briefe in Word), nicht durch Knöpfe.
const K = require('../kalender.js');
const D = require('../daten.js');
const C = require('../kern.js');

const tagText = t => `${K.WT_LANG[K.wochentag(t)]}, ${K.datum(t)}`;
const datumStich = t => { const d = K.datum(t); return [d.slice(0, 6), d.replace(/^0/, '').slice(0, 5), `${+d.slice(0, 2)}.${+d.slice(3, 5)}.`]; };
function bekannterBuerger(S, r, o) { const b = require('../tresen.js').neuerBuerger(S, r, o); b.bekannt = true; return b; }

// ---------- Aufenthaltsermittlung für die Staatsanwaltschaft
const aufenthalt = {
  typ: 'aufenthalt', kat: 'post', pool: { gewicht: 1.2, abstand: 5 },
  start(S, h) {
    const r = h.r; const p = bekannterBuerger(S, r, { alter: r.int(19, 60) });
    const alt = `${p.strasse}, ${p.plz} ${p.ort}`;
    const umgezogen = r.chance(0.6);
    const neu = umgezogen ? { strasse: `${r.pick(D.STRASSEN)} ${r.int(1, 90)}`, ort: r.pick(D.ORTE) } : null;
    const az = `${r.int(100, 999)} Js ${r.int(1000, 9999)}/26`;
    const frist = K.inDiensttagen(S.zeit, 7);
    const f = C.neuerFall(S, 'aufenthalt', `StA Bonn: Aufenthalt ${p.n}, ${p.v} (${az})`, { p: p.id, az, alt, neu, umgezogen, frist }, 'post'); h = h.mit(f);
    h.mail('x:sta', `Ersuchen um Aufenthaltsermittlung – ${az}`, `Sehr geehrte Damen und Herren,\n\nim Ermittlungsverfahren ${az} wird um Ermittlung des derzeitigen Aufenthalts von\n\n${p.n}, ${p.v}, geb. ${p.geb},\nletzte bekannte Anschrift: ${alt},\n\ngebeten. Eine Ladung an diese Anschrift kam mit dem Vermerk „Empfänger unbekannt verzogen“ zurück.\n\nUm Erledigung bis ${tagText(frist)} wird gebeten.\n\nMit freundlichen Grüßen\nIm Auftrag\nKrämer, Justizbeschäftigte`, null, { kat: 'Justiz' });
    h.auftrag('x:buergerbuero', { gruppen: [[p.n.toLowerCase()], [p.geb, p.geb.slice(0, 6), p.v.toLowerCase()]], notiz: 'Melderegisterauskunft beim Bürgerbüro angefragt', dann: 'ewo', verzug: [60, 300] });
    h.um(frist + 9 * 60, 'frist');
    return f;
  },
  schritte: {
    ewo(S, f, h) {
      const d = f.daten; const p = C.buerger(S, d.p);
      const text = d.umgezogen ? `laut Melderegister ist ${p.v} ${p.n}, geb. ${p.geb}, seit dem ${K.datum(S.zeit - h.r.int(20, 80) * K.TAG)} gemeldet unter:\n\n${d.neu.strasse}, ${d.neu.ort[0]} ${d.neu.ort[1]}\n\n(Zuzug aus ${d.alt}).` : `${p.v} ${p.n}, geb. ${p.geb}, ist weiterhin gemeldet unter ${d.alt}. Eine Abmeldung liegt nicht vor.`;
      C.mail(S, { von: 'x:buergerbuero', betreff: `AW: Melderegisterauskunft ${p.n}`, text: `Guten Tag,\n\n${text}\n\nMit freundlichen Grüßen\nBürgerbüro der Kreisstadt Siegburg`, fall: f.id, kat: 'Justiz' });
      const stich = d.umgezogen ? [[d.neu.strasse.split(' ')[0].toLowerCase().slice(0, 8)], [d.neu.ort[1].toLowerCase()]] : [[d.alt.split(' ')[0].toLowerCase().slice(0, 8)], ['weiterhin', 'gemeldet', 'keine abmeldung', 'nicht abgemeldet', 'unverändert']];
      h.auftrag('x:sta', { gruppen: [[d.az.toLowerCase(), d.az.split(' ')[2]], ...stich], nicht: d.umgezogen ? [d.alt.split(',')[0].toLowerCase()] : [], notiz: 'Ergebnis an StA mitgeteilt', dann: 'fertig', falsch: 'falsch', verzug: [1, 5] });
    },
    fertig(S, f, h) { const spaet = S.zeit > f.daten.frist + 9 * 60; h.wert({ justiz: spaet ? 0.3 : 1.2 }, 'Aufenthaltsermittlung erledigt'); h.erledigt(spaet ? 'Erledigt, aber nach Frist' : 'Erledigt in Frist'); },
    falsch(S, f, h) { h.wert({ justiz: -2 }, 'Alte Anschrift an StA gemeldet'); C.um(S, K.inDiensttagen(S.zeit, 4) + 10 * 60, 'mail', { von: 'x:sta', betreff: `${f.data ? '' : ''}${f.daten.az}: Ladung erneut unzustellbar`, text: `Sehr geehrte Damen und Herren,\n\ndie von Ihnen mitgeteilte Anschrift ist offenbar nicht aktuell, die Ladung kam erneut zurück. Bitte prüfen Sie die Melderegisterauskunft noch einmal.\n\nIm Auftrag\nKrämer`, fall: f.id, kat: 'Justiz' }); h.eskaliert('Falsche Anschrift gemeldet'); },
    frist(S, f, h) { if (f.status !== 'offen') return; C.mail(S, { von: 'x:sta', betreff: `Erinnerung: ${f.daten.az}`, text: 'Sehr geehrte Damen und Herren,\n\ndas Ersuchen um Aufenthaltsermittlung ist noch nicht erledigt. Um umgehende Erledigung wird gebeten.\n\nIm Auftrag\nKrämer', fall: f.id, kat: 'Justiz', wichtig: true }); h.wert({ justiz: -1, wachleitung: -0.5 }, 'Frist StA versäumt'); },
  },
};

// ---------- Vorladung für den Ermittlungsdienst (Brief in Word)
const vorladung = {
  typ: 'vorladung', kat: 'post', pool: { gewicht: 1.2, abstand: 4 },
  start(S, h) {
    const r = h.r; const et = r.pick(S.welt.beamte.filter(b => b.fkt === 'ET'));
    const p = bekannterBuerger(S, r, {});
    const t = K.inDiensttagen(S.zeit, r.int(4, 8)); const uhr = r.pick(['09:00', '09:30', '10:00', '11:00', '13:30', '14:00']);
    const sache = r.pick(['Sachbeschädigung an einem Pkw in der Holzgasse', 'Körperverletzung vor einer Gaststätte am Markt', 'Diebstahl aus einem Kellerraum', 'Unfallflucht auf dem Parkplatz am Bahnhof']);
    const f = C.neuerFall(S, 'vorladung', `Vorladung ${p.n}, ${p.v} für ${et.n} (ET)`, { et: et.id, p: p.id, t, uhr, sache }, 'post'); h = h.mit(f);
    h.teams(et.id, `Hi Aleksandar, kannst du mir bitte ${p.g === 'w' ? 'Frau' : 'Herrn'} ${p.v} ${p.n}, ${p.strasse}, ${p.plz} ${p.ort} als ${p.g === 'w' ? 'Zeugin' : 'Zeugen'} vorladen? Sache: ${sache}. Termin bei mir: ${tagText(t)} um ${uhr} Uhr. Brief reicht, danke!`);
    h.um(K.tagBeginn(t) - K.TAG + 9 * 60 > S.zeit ? K.vorigerDiensttag(t) + 9 * 60 : t + 7 * 60, 'pruefen');
    return f;
  },
  immer: null,
  ereignis(S, f, h, ev) {
    if (ev.typ !== 'brief' || ev.an !== 'b:' + f.daten.p || f.daten.gesendet) return;
    const d = f.daten; const t = ev.text.toLowerCase();
    d.gesendet = S.zeit;
    const datumOk = datumStich(d.t).some(x => t.includes(x)); const uhrOk = t.includes(d.uhr) || t.includes(d.uhr.replace(':', '.')) || (d.uhr.endsWith(':00') && t.includes(String(+d.uhr.slice(0, 2)) + ' uhr'));
    if (datumOk && uhrOk) { d.ok = true; h.log('Vorladung mit richtigem Termin verschickt'); }
    else { d.ok = false; h.log('Vorladung verschickt, Termin falsch oder fehlt'); }
  },
  schritte: {
    pruefen(S, f, h) {
      const d = f.daten; const et = h.b(d.et);
      if (!d.gesendet) { C.teams(S, { von: et.id, text: `Ist die Vorladung für ${C.buerger(S, d.p).n} eigentlich raus? Der Termin ist ${tagText(d.t)}.` }); h.wert({ kollegen: -0.5 }, 'Vorladung nicht verschickt'); h.um(d.t + 10 * 60, 'termin'); return; }
      h.um(d.t + 10 * 60, 'termin');
    },
    termin(S, f, h) {
      const d = f.daten; const et = h.b(d.et);
      if (d.ok) { C.teams(S, { von: et.id, text: `${C.buerger(S, d.p).n} war pünktlich da, Vernehmung ist durch. Danke!` }); h.wert({ kollegen: 0.6, justiz: 0.4 }, 'Vorladung korrekt'); h.erledigt('Zeuge erschienen'); }
      else if (d.gesendet) { C.teams(S, { von: et.id, text: `Komisch, ${C.buerger(S, d.p).n} ist nicht gekommen. In deinem Brief stand ein anderer Termin oder gar keiner, hat ${C.buerger(S, d.p).g === 'w' ? 'sie' : 'er'} mir am Telefon gesagt. Kannst du beim nächsten Mal bitte genau schauen?` }); h.wert({ kollegen: -1 }, 'Vorladung mit falschem Termin'); h.eskaliert('Falscher Termin'); }
      else { C.teams(S, { von: et.id, text: `${C.buerger(S, d.p).n} ist nicht da, weil nie eine Vorladung kam. Ich hab umsonst gewartet.` }); h.wert({ kollegen: -1.5 }, 'Vorladung vergessen'); h.eskaliert('Nicht verschickt'); }
    },
  },
};

// ---------- Anwalt will Akteneinsicht / Auskunft
const anwalt = {
  typ: 'anwalt', kat: 'post', pool: { gewicht: 0.8, abstand: 7 },
  start(S, h) {
    const r = h.r; const m = bekannterBuerger(S, r, { g: 'm', alter: r.int(20, 45) });
    const f = C.neuerFall(S, 'anwalt', `RA Vossberg: Auskunft zu ${m.n}`, { m: m.id }, 'post'); h = h.mit(f);
    h.mail('x:anwalt', `Ermittlungsverfahren gegen meinen Mandanten ${m.v} ${m.n}`, `Sehr geehrte Damen und Herren,\n\nich zeige an, dass ich Herrn ${m.v} ${m.n}, ${m.strasse}, ${m.plz} ${m.ort}, anwaltlich vertrete. Vollmacht anbei.\n\nMein Mandant wurde nach eigenen Angaben in der vergangenen Woche auf Ihrer Wache angezeigt. Ich beantrage Akteneinsicht und bitte bis Ende der Woche um Mitteilung des Tatvorwurfs, der Tagebuchnummer und des Namens der anzeigenden Person.\n\nMit freundlichen Grüßen\nDr. Hendrik Vossberg\nRechtsanwalt`, null, { kat: 'Justiz', anh: ['Vollmacht_Vossberg.pdf'] });
    h.auftrag('x:anwalt', { gruppen: [['staatsanwaltschaft', 'sta ', 'sta.', 'sta bonn']], nicht: ['anzeigende person ist', 'angezeigt von', 'angezeigt hat', 'tagebuchnummer lautet', 'tagebuchnummer:', 'anbei die akte', 'im anhang'], notiz: 'An die StA verwiesen (Akteneinsicht § 147 StPO)', dann: 'ok', falsch: 'falsch', verzug: [60, 300] });
    h.inTagen(4, 10 * 60, 'nachhaken');
    return f;
  },
  schritte: {
    ok(S, f, h) { C.mail(S, { von: 'x:anwalt', betreff: 'AW: Ermittlungsverfahren', text: 'Sehr geehrter Herr Milovanovic,\n\nvielen Dank, dann wende ich mich an die Staatsanwaltschaft Bonn.\n\nMit freundlichen Grüßen\nDr. Vossberg', fall: f.id }); h.wert({ justiz: 0.5 }, 'Anwalt korrekt an StA verwiesen'); h.erledigt('An StA verwiesen'); },
    falsch(S, f, h) { h.wert({ justiz: -2, wachleitung: -2 }, 'Daten an Anwalt herausgegeben'); C.mail(S, { von: 'x:dsb', betreff: 'Auskunft an RA Vossberg', text: 'Hallo Herr Milovanovic,\n\nAuskünfte aus laufenden Ermittlungsverfahren, insbesondere Namen von Anzeigenden, gibt allein die Staatsanwaltschaft im Rahmen der Akteneinsicht (§ 147 StPO). Die Polizei darf das nicht. Bitte melden Sie den Vorgang an mich, damit wir prüfen, ob eine Datenpanne vorliegt.\n\nBirgit Lehmann\nDatenschutz KPB', fall: f.id, wichtig: true }); h.eskaliert('Daten herausgegeben'); },
    nachhaken(S, f, h) { if (f.status !== 'offen') return; C.mail(S, { von: 'x:anwalt', betreff: 'Erinnerung: Akteneinsicht', text: 'Sehr geehrte Damen und Herren,\n\nauf mein Schreiben habe ich bisher keine Antwort erhalten. Ich bitte um umgehende Bearbeitung, andernfalls werde ich mich an Ihre Behördenleitung wenden.\n\nDr. Vossberg', fall: f.id }); h.wert({ wachleitung: -0.5 }, 'Anwaltsschreiben liegen gelassen'); },
  },
};

module.exports = [aufenthalt, vorladung, anwalt];
