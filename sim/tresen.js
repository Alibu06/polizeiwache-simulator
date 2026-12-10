'use strict';
// Wachtresen: Bürgerinnen und Bürger kommen, warten, werden angesprochen. Im Gespräch erfährt man nur, wonach man fragt.
// Die Wahrheit (Delikt, Nummern, Hinweise) bleibt verdeckt und wird später an der ViVA-Erfassung gemessen.
const K = require('./kalender.js');
const D = require('./daten.js');
const C = require('./kern.js');

const fehler = t => ({ fehler: t });
const T = S => S.tresen || (S.tresen = { warte: [], aktuell: null, liste: [], n: 0 });

// ---------- Fragen und Hinweise (Bausteine; frei formulierte Fragen werden per Stichwort zugeordnet)
const FRAGEN = {
  was: { label: 'Was ist passiert?', text: 'Erzählen Sie bitte der Reihe nach, was passiert ist.', stich: ['passiert', 'was ist', 'erzählen', 'genau', 'ablauf', 'hergang', 'worum geht'] },
  wann: { label: 'Wann?', text: 'Wann genau war das, also Datum und Uhrzeit?', stich: ['wann', 'uhrzeit', 'datum', 'zeitraum', 'welcher tag', 'seit wann', 'um wie viel'] },
  wo: { label: 'Wo?', text: 'Wo genau ist das passiert? Straße, Hausnummer oder Ort?', stich: ['wo ', 'wo?', 'ort', 'straße', 'adresse', 'stelle', 'tatort', 'wo genau', 'wo war'] },
  wer: { label: 'Täter / Verdacht?', text: 'Haben Sie jemanden gesehen oder einen Verdacht, wer das war?', stich: ['wer', 'täter', 'verdacht', 'gesehen', 'beschreib', 'person', 'aussehen', 'kennen sie'] },
  sache: { label: 'Was genau? Beschreibung', text: 'Beschreiben Sie bitte genau, worum es geht: Marke, Modell, Farbe, Besonderheiten.', stich: ['marke', 'modell', 'farbe', 'beschreib', 'was wurde', 'gegenstand', 'welches', 'was für ein'] },
  nummer: { label: 'Nummer (Rahmen/Serie/IMEI/Kennzeichen)', text: 'Gibt es eine Rahmennummer, Seriennummer, IMEI oder ein Kennzeichen?', stich: ['nummer', 'rahmen', 'serien', 'imei', 'kennzeichen', 'codier', 'fahrgestell'] },
  wert: { label: 'Schaden / Wert?', text: 'Wie hoch ist der Schaden ungefähr, beziehungsweise was war es wert?', stich: ['wert', 'schaden', 'kost', 'preis', 'euro', 'wie viel geld', 'betrag', 'bezahlt'] },
  zeugen: { label: 'Zeugen?', text: 'Gibt es Zeugen, die etwas gesehen haben?', stich: ['zeug', 'jemand gesehen', 'mitbekommen', 'dabei', 'beobachtet'] },
  beweise: { label: 'Belege, Fotos, Nachrichten?', text: 'Haben Sie Belege, Fotos, Screenshots oder Nachrichten dazu?', stich: ['beleg', 'foto', 'bild', 'screenshot', 'nachricht', 'chat', 'quittung', 'rechnung', 'beweis', 'kaufbeleg', 'kontoauszug'] },
  ausweis: { label: 'Ausweis zeigen lassen', text: 'Darf ich bitte Ihren Personalausweis sehen?', stich: ['ausweis', 'personalien', 'perso', 'geburtsdatum', 'wohnen sie', 'anschrift', 'dokument'] },
  kontakt: { label: 'Telefon / E-Mail?', text: 'Unter welcher Telefonnummer oder E-Mail-Adresse sind Sie erreichbar?', stich: ['telefon', 'handy', 'erreichbar', 'nummer erreich', 'e-mail', 'mail', 'kontakt'] },
  bescheinigung: { label: 'Bescheinigung gebraucht?', text: 'Brauchen Sie eine Bescheinigung über die Anzeige, zum Beispiel für die Versicherung?', stich: ['versicherung', 'bescheinigung', 'nachweis', 'bestätigung'] },
  verletzt: { label: 'Verletzungen?', text: 'Sind Sie verletzt worden? Waren Sie beim Arzt?', stich: ['verletz', 'arzt', 'schmerz', 'blut', 'krankenhaus', 'attest', 'weh'] },
};
const HINWEISE = {
  karte_sperren: { label: 'Karten sperren (116 116)', text: 'Bitte lassen Sie Ihre Bank- und Kreditkarten sofort über den Sperr-Notruf 116 116 sperren, falls noch nicht geschehen.' },
  bank: { label: 'Bank informieren', text: 'Informieren Sie bitte umgehend Ihre Bank. Manchmal lässt sich eine Überweisung noch zurückholen.' },
  nicht_kontakt: { label: 'Keinen Kontakt aufnehmen', text: 'Bitte nehmen Sie keinen eigenen Kontakt zum Täter oder Verkäufer auf und verabreden Sie nichts. Das übernehmen die Ermittler.' },
  schockanruf: { label: 'Schockanruf-Prävention', text: 'Die Polizei holt niemals Geld ab. Bitte sprechen Sie mit Ihrer Familie ein Codewort ab und legen Sie bei solchen Anrufen sofort auf. Die Täter rufen oft ein zweites Mal an.' },
  opferschutz: { label: 'Opferschutz / Weißer Ring', text: 'Hier ist das Merkblatt für Opfer einer Straftat mit den Kontaktdaten unserer Opferschutzbeauftragten und des Weißen Rings.' },
  strafantrag: { label: 'Strafantrag stellen', text: 'Das ist ein Antragsdelikt. Damit verfolgt wird, unterschreiben Sie bitte hier den Strafantrag. Die Frist beträgt drei Monate.' },
  arzt: { label: 'Verletzungen ärztlich dokumentieren', text: 'Lassen Sie Ihre Verletzungen bitte ärztlich dokumentieren und bringen Sie das Attest nach oder schicken Sie es uns.' },
  ausweis_neu: { label: 'Neuen Ausweis beim Bürgerbüro', text: 'Den neuen Ausweis beantragen Sie beim Bürgerbüro. Dort wird der alte auch als abhandengekommen gemeldet.' },
  codieren: { label: 'Fahrrad codieren lassen', text: 'Für das nächste Rad: Wir codieren Fahrräder kostenlos, Termine gibt es über die Homepage der Kreispolizeibehörde.' },
};
const VERWEISE = {
  buergerbuero: 'An das Bürgerbüro der Stadt verwiesen',
  zivil: 'Auf den Zivilrechtsweg / das Schiedsamt verwiesen',
  fundbuero: 'An das Fundbüro der Stadt verwiesen',
  bezirksdienst: 'An den Bezirksdienst verwiesen (Termin)',
};

// ---------- Bürgerinnen und Bürger
function neuerBuerger(S, r, o = {}) {
  const g = o.g || (r.chance(0.5) ? 'w' : 'm');
  const v = o.v || r.pick(g === 'w' ? D.BUERGER_W : D.BUERGER_M); const n = o.n || r.pick(D.BUERGER_N);
  const alter = o.alter || r.int(19, 82); const [plz, ort] = o.ort || r.pick(D.ORTE);
  const geb = `${String(r.int(1, 28)).padStart(2, '0')}.${String(r.int(1, 12)).padStart(2, '0')}.${2026 - alter}`;
  const b = { id: C.nid(S), g, v, n, alter, geb, strasse: `${o.strasse || r.pick(D.STRASSEN)} ${r.int(1, 120)}`, plz, ort, tel: `0${r.pick(['151', '160', '170', '176', '2241'])} ${r.int(1000000, 9999999)}`, mail: `${v}.${n}${r.int(1, 99)}@${r.pick(['gmx.de', 'web.de', 't-online.de', 'gmail.com'])}`.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss'), art: o.art || r.pick(['aufgeregt, redet viel', 'ruhig, sachlich', 'misstrauisch, etwas ungeduldig', 'freundlich, unsicher', 'verärgert, will Ergebnisse', 'älter, braucht Zeit']) };
  S.buerger = S.buerger || []; S.buerger.push(b); if (S.buerger.length > 1500) S.buerger.splice(0, S.buerger.length - 1500);
  return b;
}
const adr = b => `${b.strasse}, ${b.plz} ${b.ort}`;
const gestern = (S, h, m) => { const t = K.tagBeginn(S.zeit) - K.TAG * (h || 1) + (m || 0); return t; };
const zt = z => `${K.WT_LANG[K.wochentag(z)]}, ${K.datum(z)}`;

// ---------- Anliegen (Vorlagen). Jede liefert: eroeffnung, fakten{schluessel: Antwort}, wahr, erwartet
const ANLIEGEN = {
  fahrrad(S, r, b) {
    const tag = gestern(S, r.int(1, 2)); const [marke, modell] = r.pick([['Cube', 'Kathmandu Hybrid'], ['Gazelle', 'Ultimate C8'], ['Kalkhoff', 'Endeavour 5'], ['Trek', 'Allant+ 7'], ['Riese & Müller', 'Charger4']]);
    const farbe = r.pick(['schwarz', 'dunkelgrün', 'grau matt', 'weiß', 'petrolblau']); const nr = `${r.pick(['WCU', 'GZ', 'KH', 'WTU', 'RM'])}${r.int(10, 99)}${r.pick(['K', 'M', 'X', 'H'])}${r.int(10000, 99999)}`;
    const wert = r.pick([2499, 2899, 3199, 3599, 4290]); const ort = r.pick(['Fahrradständer am Bahnhof Siegburg (Europaplatz)', 'Fahrradbügel vor der Stadtbibliothek, Griesgasse', 'Hinterhof Holzgasse 14, unverschlossen', 'Fahrradparkhaus am Bahnhof, Ebene 1']);
    const von = tag + r.int(7, 9) * 60, bis = tag + r.int(17, 21) * 60 + r.int(0, 50);
    return {
      eroeffnung: `Guten Morgen. Mir ist gestern mein Pedelec geklaut worden. Ich möchte das anzeigen.`, titel: 'Pedelec gestohlen',
      fakten: {
        was: `Ich hab das Rad morgens abgestellt und mit dem Kettenschloss angeschlossen. Als ich abends zurückkam, war es weg, nur das Schloss lag durchgeknipst daneben.`,
        wann: `Abgestellt um ${K.uhr(von)} Uhr, weg war es um ${K.uhr(bis)} Uhr. Das war ${zt(tag)}.`, wo: `${ort}.`,
        wer: 'Nein, gesehen habe ich niemanden.', sache: `Ein ${marke} ${modell}, Farbe ${farbe}, mit Gepäckträger und Korb vorne.`,
        nummer: `Ja, ich hab ein Foto vom Rahmen gemacht. Die Rahmennummer ist ${nr}.`, wert: `Ich hab es letztes Jahr für ${wert.toLocaleString('de-DE')} Euro gekauft, den Kaufbeleg habe ich dabei.`,
        zeugen: 'Nein, keine Zeugen.', beweise: 'Kaufbeleg und das Foto mit der Rahmennummer.', bescheinigung: 'Ja, unbedingt, das Rad ist über die Hausrat versichert.', verletzt: 'Nein, mir geht es gut, nur ärgerlich.',
      },
      wahr: { delikt: 'diebstahl_fahrrad', deliktOk: ['diebstahl'], ort: ort.split(/[ ,(]/)[0] === 'Fahrradständer' ? 'Bahnhof' : ort.split(',')[0].split(' ').pop(), ortStich: ort.includes('Bahnhof') ? ['bahnhof'] : [ort.split(/[,(]/)[0].split(' ').slice(-1)[0].toLowerCase()], tag, nummer: nr, fahndung: true, wert, stich: ['schloss', 'pedelec', 'fahrrad', 'rad', marke.toLowerCase(), 'abgestellt'], sache: `${marke} ${modell}` },
      erwartet: { anzeige: true, bescheinigung: true, hinweise: [] },
    };
  },
  taschendieb(S, r, b) {
    const tag = r.chance(0.6) ? K.tagBeginn(S.zeit) : gestern(S, 1); const ort = r.pick(['Wochenmarkt am Marktplatz', 'Bäckerei in der Kaiserstraße', 'Bus 529 Richtung Lohmar', 'Discounter in der Zeithstraße']);
    const bar = r.int(30, 260); const karte = r.chance(0.7); const gesperrt = karte && r.chance(0.4);
    const zeit = tag + r.int(8, 12) * 60 + r.int(0, 59);
    return {
      eroeffnung: `Mir hat jemand das Portemonnaie aus der Tasche gezogen! ${tag === K.tagBeginn(S.zeit) ? 'Eben gerade' : 'Gestern'}.`, titel: 'Geldbörse gestohlen',
      fakten: {
        was: `Ich war ${ort.startsWith('Bus') ? 'im ' : 'am/im '}${ort}, die Handtasche hing über der Schulter. Da hat mich jemand angerempelt, und kurz danach war die Börse weg. Die Tasche war offen.`,
        wann: `${zt(tag)}, so gegen ${K.uhr(zeit)} Uhr.`, wo: `${ort}.`, wer: r.pick(['Da war ein junger Mann, dunkle Jacke, vielleicht 20, der mich angerempelt hat. Genauer weiß ich es nicht.', 'Ich habe niemanden bemerkt.']),
        sache: `Eine rote Lederbörse. Drin waren ${bar} Euro Bargeld${karte ? ', meine Girocard und eine Kreditkarte' : ''} und mein Personalausweis.`, nummer: 'Nummern? Nein, nur die Karten halt.', wert: `${bar} Euro Bargeld, die Börse selbst vielleicht 40 Euro.`,
        zeugen: 'Nein.', beweise: 'Nein, leider nichts.', bescheinigung: 'Ja, für die Bank vielleicht.', verletzt: 'Nein.',
        karten: karte ? (gesperrt ? 'Die Karten habe ich schon sperren lassen.' : 'Oh Gott, die Karten! Daran habe ich noch gar nicht gedacht.') : 'Karten waren keine drin.',
      },
      wahr: { delikt: 'taschendiebstahl', deliktOk: ['diebstahl'], ortStich: [ort.split(' ')[0].toLowerCase()], tag, wert: bar + 40, wertTol: 0.3, stich: ['börse', 'portemonnaie', 'geldbörse', 'tasche', 'angerempelt', 'bargeld'] },
      erwartet: { anzeige: true, bescheinigung: false, hinweise: [...(karte && !gesperrt ? ['karte_sperren'] : []), 'ausweis_neu'], hinweisPflicht: karte && !gesperrt ? ['karte_sperren'] : [] },
    };
  },
  warenbetrug(S, r, b) {
    const tag = gestern(S, r.int(3, 9)); const was = r.pick([['eine PlayStation 5', 380], ['ein iPhone 14', 520], ['einen Kinderwagen von Joolz', 340], ['zwei Konzertkarten', 190], ['eine Waschmaschine', 260]]);
    const iban = `DE${r.int(10, 99)} ${r.int(1000, 9999)} ${r.int(1000, 9999)} ${r.int(1000, 9999)} ${r.int(1000, 9999)} ${r.int(10, 99)}`; const name = `${r.pick(D.VORNAMEN_M)} ${r.pick(D.NACHNAMEN)}`;
    return {
      eroeffnung: 'Ich bin im Internet betrogen worden. Ich habe was bezahlt und nie bekommen.', titel: 'Online-Kauf nicht geliefert',
      fakten: {
        was: `Ich habe auf Kleinanzeigen ${was[0]} gekauft. Der Verkäufer wollte Vorkasse per Überweisung, ich habe bezahlt, und seitdem meldet er sich nicht mehr. Das Inserat ist auch gelöscht.`,
        wann: `Überwiesen habe ich am ${K.datum(tag)}. Versprochen war Versand am nächsten Tag.`, wo: 'Von zu Hause aus, online. Ich wohne hier in Siegburg.',
        wer: `Der Verkäufer nannte sich „${name}“. Ob das stimmt, weiß ich nicht.`, sache: `${was[0][0].toUpperCase() + was[0].slice(1)}, angeblich neuwertig.`, nummer: `Ich habe auf das Konto ${iban} überwiesen, Empfänger ${name}.`,
        wert: `${was[1]} Euro.`, zeugen: 'Nein.', beweise: 'Ich habe Screenshots vom Chat und vom Inserat und den Kontoauszug, hier auf dem Handy.', bescheinigung: 'Ja, für die Bank.', verletzt: 'Nein.',
      },
      wahr: { delikt: 'warenbetrug', deliktOk: ['betrug'], ortStich: ['online', 'internet', 'kleinanzeigen', 'siegburg'], tag, nummer: iban.replace(/\s/g, ''), nummerArt: 'iban', wert: was[1], stich: ['überwies', 'kleinanzeigen', 'vorkasse', 'verkäufer', 'bezahlt', 'inserat'] },
      erwartet: { anzeige: true, bescheinigung: true, hinweise: ['bank', 'nicht_kontakt'], hinweisPflicht: ['bank'] },
    };
  },
  schockanruf(S, r, b) {
    const tag = gestern(S, 1); const betrag = r.pick([6000, 8000, 12000, 15000]);
    return {
      eroeffnung: `Mein Vater ist gestern um ${betrag.toLocaleString('de-DE')} Euro betrogen worden. Wir wollen Anzeige erstatten.`, titel: 'Schockanruf', begleitung: true,
      fakten: {
        was: `Er bekam einen Anruf, eine weinende Frau, die sich als seine Tochter ausgab. Sie habe einen Unfall verursacht, jemand sei gestorben. Dann übernahm ein „Kommissar Becker von der Polizei Köln“ und verlangte eine Kaution, sonst komme die Tochter ins Gefängnis. Er ist zur Bank, hat das Geld abgehoben und es einem Boten an der Haustür gegeben.`,
        wann: `${zt(tag)}. Der Anruf kam gegen 11 Uhr, das Geld wurde gegen 13:40 Uhr abgeholt.`, wo: `Bei ihm zu Hause, ${adr(b)}.`,
        wer: 'Der Abholer war ein junger Mann, etwa 20, dunkle Jacke, Mütze, sprach akzentfrei. Er sagte, er komme „vom Gericht“.', sache: 'Bargeld in einem Briefumschlag.', nummer: 'Die Nummer war unterdrückt.',
        wert: `${betrag.toLocaleString('de-DE')} Euro.`, zeugen: 'Die Nachbarin hat den jungen Mann an der Tür gesehen, glaube ich.', beweise: 'Der Mann hat einen Zettel dagelassen, „Amtsgericht Köln“ steht drauf. Und den Auszahlungsbeleg der Bank.',
        bescheinigung: 'Ja, bitte.', verletzt: 'Nein, aber er ist völlig fertig.',
      },
      wahr: { delikt: 'callcenterbetrug', deliktOk: ['betrug'], ortStich: [b.strasse.split(' ')[0].toLowerCase()], tag, wert: betrag, stich: ['anruf', 'tochter', 'kaution', 'abgeholt', 'bote', 'unfall', 'kommissar'] },
      erwartet: { anzeige: true, bescheinigung: true, hinweise: ['schockanruf', 'opferschutz'], hinweisPflicht: ['schockanruf'] },
      geschaedigterAlter: r.int(78, 89),
    };
  },
  zerkratzt(S, r, b) {
    const tag = gestern(S, 1); const kz = `SU-${String.fromCharCode(65 + r.int(0, 25))}${String.fromCharCode(65 + r.int(0, 25))} ${r.int(100, 9999)}`;
    const auto = r.pick(['VW Golf', 'Skoda Octavia', 'BMW 1er', 'Opel Corsa', 'Toyota Yaris']); const ort = r.pick(['Parkplatz am Rhein-Sieg-Forum', 'vor meinem Haus', 'Parkhaus Kaufland, Ebene 2']);
    return {
      eroeffnung: 'Jemand hat mein Auto rundherum zerkratzt. Ich will, dass das verfolgt wird.', titel: 'Auto zerkratzt',
      fakten: {
        was: 'Auf der Fahrerseite zieht sich ein langer Kratzer über beide Türen, wie mit einem Schlüssel. Auf der Motorhaube auch.', wann: `Zwischen ${zt(tag)} abends 19 Uhr und heute früh 7 Uhr.`, wo: `${ort === 'vor meinem Haus' ? 'Vor meinem Haus, ' + adr(b) : ort}.`,
        wer: r.pick(['Ich habe den Nachbarn im Verdacht, mit dem gibt es Streit wegen der Parkplätze. Gesehen habe ich es aber nicht.', 'Keine Ahnung.']), sache: `Mein ${auto}, silber.`, nummer: `Mein Kennzeichen ist ${kz}.`,
        wert: 'Die Werkstatt sagt, etwa 1.800 Euro.', zeugen: 'Nein.', beweise: 'Fotos vom Schaden habe ich gemacht.', bescheinigung: 'Ja, für die Teilkasko.', verletzt: 'Nein.',
      },
      wahr: { delikt: 'sachbeschaedigung', ortStich: [ort.split(' ')[0].toLowerCase(), b.strasse.split(' ')[0].toLowerCase()], tag, wert: 1800, nummer: kz.replace(/[\s-]/g, ''), nummerArt: 'kennzeichen', antrag: true, stich: ['kratz', 'auto', 'fahrzeug', auto.split(' ')[0].toLowerCase(), 'lack'] },
      erwartet: { anzeige: true, bescheinigung: true, hinweise: ['strafantrag'], hinweisPflicht: ['strafantrag'] },
    };
  },
  beleidigung(S, r, b) {
    const tag = gestern(S, r.int(1, 4));
    return {
      eroeffnung: 'Ich möchte meinen Nachbarn anzeigen. Der hat mich übelst beschimpft, vor allen Leuten.', titel: 'Beschimpft vom Nachbarn',
      fakten: {
        was: `Er hat mich im Treppenhaus angeschrien und mich vor den anderen Nachbarn als „dreckige Schlampe“${b.g === 'm' ? ' – nein, als „Penner“ und „Assi“' : ''} bezeichnet. Angefasst hat er mich nicht.`, wann: `${zt(tag)}, gegen 18:15 Uhr.`, wo: `Im Treppenhaus, ${adr(b)}.`,
        wer: `Herr ${r.pick(D.BUERGER_N)}, wohnt über mir im zweiten Stock.`, sache: 'Es geht um die Beleidigung, es wurde nichts beschädigt.', nummer: 'Nein.', wert: 'Kein Geldschaden.',
        zeugen: 'Frau Kraus aus dem Erdgeschoss hat alles gehört.', beweise: 'Nein, nur die Zeugin.', bescheinigung: 'Nein, brauche ich nicht.', verletzt: 'Nein, nur gekränkt.',
      },
      wahr: { delikt: 'beleidigung', ortStich: [b.strasse.split(' ')[0].toLowerCase(), 'treppenhaus'], tag, antrag: true, stich: ['beschimpf', 'beleidig', 'treppenhaus', 'nachbar', 'angeschrien'] },
      erwartet: { anzeige: true, bescheinigung: false, hinweise: ['strafantrag'], hinweisPflicht: ['strafantrag'] },
    };
  },
  ohrfeige(S, r, b) {
    const tag = gestern(S, 1); const tritt = r.chance(0.35);
    return {
      eroeffnung: 'Ich bin gestern Nacht in der Altstadt geschlagen worden.', titel: 'Geschlagen worden',
      fakten: {
        was: tritt ? 'Vor der Kneipe gab es Streit, ein Typ hat mich umgeschubst und als ich am Boden lag, hat er mir mit dem Stiefel gegen den Kopf getreten.' : 'Vor der Kneipe gab es Streit, ein Typ hat mir mit der flachen Hand ins Gesicht geschlagen und ist dann weggegangen.',
        wann: `${zt(tag)}, kurz nach 23:30 Uhr.`, wo: 'Vor der Kneipe „Zum Stadttor“ in der Holzgasse.', wer: 'Etwa 30, groß, Glatze, schwarze Bomberjacke. Er war mit zwei Kumpels da.',
        sache: '—', nummer: 'Nein.', wert: 'Meine Brille ist kaputt, etwa 250 Euro.', zeugen: 'Mein Kumpel Leon war dabei, der kann das bestätigen.', beweise: 'Fotos von meinem Gesicht.',
        bescheinigung: 'Nein.', verletzt: tritt ? 'Ich hatte eine Platzwunde am Kopf, war heute Nacht in der Notaufnahme, die haben genäht.' : 'Die Wange war rot und geschwollen, ist aber nicht so schlimm. Beim Arzt war ich nicht.',
      },
      wahr: { delikt: tritt ? 'gef_koerperverletzung' : 'koerperverletzung', ortStich: ['holzgasse', 'stadttor', 'kneipe'], tag, antrag: !tritt, stich: ['schlag', 'geschlagen', 'getreten', 'kneipe', 'streit', 'gesicht'] },
      erwartet: { anzeige: true, bescheinigung: false, hinweise: ['arzt', 'opferschutz', ...(tritt ? [] : ['strafantrag'])], hinweisPflicht: tritt ? ['arzt'] : ['strafantrag'] },
    };
  },
  parkrempler(S, r, b) {
    const tag = gestern(S, r.int(0, 1)); const kz = `${r.pick(['SU', 'BN', 'K', 'GL'])}-${String.fromCharCode(65 + r.int(0, 25))}${String.fromCharCode(65 + r.int(0, 25))} ${r.int(10, 999)}`;
    return {
      eroeffnung: 'Mir ist jemand ins Auto gefahren und einfach abgehauen. Eine Frau hat sich aber das Kennzeichen aufgeschrieben.', titel: 'Unfallflucht',
      fakten: {
        was: 'Ich stand korrekt geparkt, beim Zurückkommen war die hintere Stoßstange eingedrückt. Unter dem Scheibenwischer steckte ein Zettel von einer Zeugin mit Kennzeichen und Telefonnummer.', wann: `${zt(tag)}, zwischen 14:00 und 15:30 Uhr.`, wo: 'Auf dem Parkplatz des REWE an der Luisenstraße.',
        wer: `Laut Zettel ein dunkler Kombi mit dem Kennzeichen ${kz}.`, sache: 'Mein Fiat 500, weiß.', nummer: `Das Kennzeichen des Verursachers ist ${kz}. Meins ist SU-${r.pick(['MK', 'LP', 'RS'])} ${r.int(100, 999)}.`,
        wert: 'Schätzungsweise 1.200 Euro.', zeugen: 'Die Frau vom Zettel, Telefon 0171 4458213, Name steht drauf: Petra Klein.', beweise: 'Den Zettel und Fotos.', bescheinigung: 'Ja, für meine Versicherung.', verletzt: 'Nein, ich saß ja nicht drin.',
      },
      wahr: { delikt: 'unfallflucht', ortStich: ['rewe', 'luisenstraße', 'luisenstr'], tag, nummer: kz.replace(/[\s-]/g, ''), nummerArt: 'kennzeichen', wert: 1200, stich: ['stoßstange', 'parkplatz', 'zettel', 'kennzeichen', 'geparkt', 'eingedrückt'] },
      erwartet: { anzeige: true, bescheinigung: true, hinweise: [] },
    };
  },
  hecke(S, r, b) {
    return {
      eroeffnung: 'Ich will meinen Nachbarn anzeigen. Seine Hecke wächst seit Jahren auf mein Grundstück und er schneidet sie nicht.', titel: 'Streit um Hecke',
      fakten: { was: 'Die Thujahecke ragt fast einen Meter rüber, mein Rasen ist im Schatten. Ich habe ihn dreimal gebeten, er macht nichts.', wann: 'Das geht seit zwei Jahren so.', wo: `${adr(b)}, Grenze zum Nachbargrundstück.`, wer: 'Herr Böhm, der Nachbar.', sache: 'Die Hecke.', nummer: 'Nein.', wert: 'Weiß nicht.', zeugen: 'Meine Frau.', beweise: 'Fotos.', bescheinigung: 'Nein.', verletzt: 'Nein.', drohung: 'Nein, bedroht hat er mich nicht, er ignoriert mich einfach.' },
      wahr: { kein: true }, erwartet: { anzeige: false, verweis: 'zivil', hinweise: [] },
    };
  },
  ausweisverlust(S, r, b) {
    return {
      eroeffnung: 'Ich habe meinen Personalausweis verloren. Muss ich das hier melden?', titel: 'Ausweis verloren',
      fakten: { was: 'Ich weiß nicht genau, wo. Wahrscheinlich beim Einkaufen aus der Jackentasche gefallen. Geklaut wurde nichts, die Geldbörse habe ich ja noch.', wann: 'Irgendwann letzte Woche.', wo: 'Keine Ahnung.', wer: 'Niemand, ich glaube, ich hab ihn verloren.', sache: 'Der Personalausweis.', nummer: 'Die Ausweisnummer weiß ich nicht.', wert: '—', zeugen: '—', beweise: '—', bescheinigung: 'Brauche ich eine Bescheinigung?', verletzt: 'Nein.' },
      wahr: { kein: true }, erwartet: { anzeige: false, verweis: 'buergerbuero', hinweise: ['ausweis_neu'] },
    };
  },
  fund(S, r, b) {
    const was = r.pick([['eine Geldbörse mit 85 Euro und einem Ausweis', 85, 'Geldbörse, braun, mit 85 € und Personalausweis', true], ['einen Schlüsselbund mit Autoschlüssel (VW)', 0, 'Schlüsselbund mit VW-Autoschlüssel und 3 Schlüsseln', false], ['ein Smartphone, Samsung, mit Sprung im Display', 0, 'Smartphone Samsung, Displaysprung', false], ['einen Rucksack mit Laptop', 0, 'Rucksack, grau, mit Laptop Lenovo', false]]);
    const ort = r.pick(['an der Bushaltestelle am Bahnhof', 'im Michaelsberg-Park auf einer Bank', 'auf dem Gehweg in der Kaiserstraße', 'im Bus Linie 508']);
    return {
      eroeffnung: `Ich habe ${was[0]} gefunden. Ich wollte das abgeben.`, titel: 'Fundsache abgeben', fund: true,
      fakten: { was: `Lag einfach so ${ort}. Ich habe es mitgenommen, damit es nicht wegkommt.`, wann: `Heute, so gegen ${K.uhr(K.tagBeginn(S.zeit) + r.int(6, 8) * 60 + r.int(0, 59))} Uhr.`, wo: `${ort[0].toUpperCase() + ort.slice(1)}.`, wer: '—', sache: `${was[2]}.`, nummer: '—', wert: was[1] ? `Es sind ${was[1]} Euro drin, ich habe nachgezählt.` : 'Keine Ahnung, was das wert ist.', zeugen: '—', beweise: '—', bescheinigung: 'Eine Quittung wäre nett.', verletzt: '—', finderlohn: r.chance(0.5) ? 'Ja, wenn mir Finderlohn zusteht, hätte ich den gern.' : 'Nein, Finderlohn will ich nicht. Hauptsache, es kommt zurück.' },
      wahr: { fund: true, bez: was[2], ort, ausweis: was[3], wert: was[1] }, erwartet: { anzeige: false, fund: true, bescheinigung: true, hinweise: [] },
    };
  },
};
const GEWICHTE = [['fahrrad', 4], ['taschendieb', 3], ['warenbetrug', 3], ['schockanruf', 1], ['zerkratzt', 2], ['beleidigung', 2], ['ohrfeige', 2], ['parkrempler', 2], ['hecke', 1], ['ausweisverlust', 1.5], ['fund', 3]];

// ---------- Ablauf
function ankunft(S, typ, vorg) {
  const r = C.R(S); typ = typ || r.weighted(GEWICHTE);
  const b = vorg ? vorg.b : neuerBuerger(S, r, typ === 'schockanruf' ? { g: 'w', alter: r.int(45, 58) } : {});
  const x = vorg ? vorg.x : ANLIEGEN[typ](S, r, b);
  let mit = null; if (x.begleitung) { const v = neuerBuerger(S, r, { g: 'm', n: b.n, alter: x.geschaedigterAlter || 81, strasse: b.strasse.split(' ').slice(0, -1).join(' '), art: 'älter, erschüttert, leise' }); v.strasse = b.strasse; mit = v.id; }
  const fakten = {}; for (const [k, t] of Object.entries(x.fakten)) fakten[k] = { text: t, bekannt: false };
  const v = { id: C.nid(S), typ, titel: x.titel, bid: mit || b.id, sprecher: b.id, mit: mit ? [b.id, mit] : [b.id], z: S.zeit, geduld: r.int(18, 40), status: 'wartet', dialog: [], fakten, wahr: x.wahr, erwartet: x.erwartet, eroeffnung: x.eroeffnung, gegeben: [], verweis: null, vorgang: null, fund: null, personalien: false, kontakt: false, stimmung: 60, fragen: 0 };
  const t = T(S); t.liste.push(v); t.warte.push(v.id); if (t.liste.length > 300) t.liste.splice(0, t.liste.length - 300);
  C.toast(S, 'tresen', 'Wachtresen', `${C.person(S, 'b:' + b.id).name} wartet am Tresen.`, { tresen: v.id });
  return v;
}
const besucher = (S, id) => T(S).liste.find(v => v.id === +id);
const aktiv = S => { const t = T(S); return t.aktuell ? besucher(S, t.aktuell) : null; };

function ansprechen(S, { id }) {
  const t = T(S); if (t.aktuell) return fehler('Sie sprechen noch mit jemandem. Erst verabschieden oder kurz warten lassen.');
  const v = besucher(S, id || t.warte[0]); if (!v || v.status === 'gegangen' || v.status === 'fertig') return fehler('Niemand wartet.');
  t.warte = t.warte.filter(x => x !== v.id); t.aktuell = v.id; v.status = 'gespraech';
  if (!v.dialog.length) { v.dialog.push({ von: 'MIL', text: 'Guten Tag, was kann ich für Sie tun?', z: S.zeit }); v.dialog.push({ von: v.sprecher, text: v.eroeffnung, z: S.zeit }); v.gewartet = S.zeit - v.z; if (v.gewartet > 25) { v.stimmung -= 8; v.dialog.push({ von: v.sprecher, text: `Ich warte hier übrigens schon ${v.gewartet} Minuten.`, z: S.zeit }); } }
  else v.dialog.push({ von: 'MIL', text: 'So, da bin ich wieder. Danke fürs Warten.', z: S.zeit });
  return { ok: true, id: v.id };
}
function wartenLassen(S, { id }) {
  const t = T(S); const v = besucher(S, id || t.aktuell); if (!v || t.aktuell !== v.id) return fehler('Kein laufendes Gespräch.');
  v.dialog.push({ von: 'MIL', text: 'Einen Moment bitte, ich bin gleich wieder bei Ihnen.', z: S.zeit });
  t.aktuell = null; v.status = 'wartet'; t.warte.unshift(v.id); v.zurueck = S.zeit; v.stimmung -= 3;
  return { ok: true };
}
// Stichwort-Zuordnung einer frei formulierten Frage
function zuordnen(text) {
  const t = ' ' + String(text || '').toLowerCase() + ' ';
  const keys = []; for (const [k, f] of Object.entries(FRAGEN)) if (f.stich.some(s => t.includes(s))) keys.push(k);
  if (/karte|gesperrt|sperr/.test(t)) keys.push('karten'); if (/finderlohn/.test(t)) keys.push('finderlohn'); if (/bedroh|gedroht/.test(t)) keys.push('drohung');
  return [...new Set(keys)];
}
// Frage stellen (Baustein oder frei). Antwort aus den Fakten; ohne Treffer eine Rückfrage.
function fragen(S, { id, frage, text }) {
  const v = besucher(S, id || T(S).aktuell); if (!v || v.status !== 'gespraech') return fehler('Kein laufendes Gespräch.');
  const q = text && text.trim() ? text.trim() : (FRAGEN[frage] || {}).text; if (!q) return fehler('Leere Frage.');
  v.dialog.push({ von: 'MIL', text: q, z: S.zeit }); v.fragen++;
  const keys = frage ? [frage] : zuordnen(q);
  const antworten = []; const neu = [];
  for (const k of keys) {
    if (k === 'ausweis') { if (!v.personalien) neu.push('ausweis'); v.personalien = true; const p = C.buerger(S, v.bid); antworten.push(v.bid !== v.sprecher ? `Hier ist der Ausweis von meinem Vater. ${p.v} ${p.n}, geboren ${p.geb}, wohnt ${adr(p)}.` : `Hier, bitte. (${p.v} ${p.n}, geb. ${p.geb}, ${adr(p)})`); continue; }
    if (k === 'kontakt') { v.kontakt = true; const p = C.buerger(S, v.sprecher); antworten.push(`Handy ${p.tel}, E-Mail ${p.mail}.`); neu.push('kontakt'); continue; }
    const f = v.fakten[k]; if (!f) continue;
    if (!f.bekannt) { f.bekannt = true; neu.push(k); }
    antworten.push(f.text);
  }
  const antwort = antworten.length ? antworten.join(' ') : C.R(S).pick(['Wie meinen Sie das?', 'Das verstehe ich nicht ganz. Was wollen Sie wissen?', 'Hm, dazu kann ich nichts sagen.']);
  const e = { von: v.sprecher, text: antwort, z: S.zeit, ki: !!text, keys }; v.dialog.push(e);
  if (v.fragen > 18) v.stimmung -= 1;
  return { ok: true, antwort, neu, ki: !!text && antworten.length > 0, eintrag: v.dialog.length - 1 };
}
function hinweisGeben(S, { id, hinweis }) {
  const v = besucher(S, id || T(S).aktuell); if (!v || v.status !== 'gespraech') return fehler('Kein laufendes Gespräch.');
  const h = HINWEISE[hinweis]; if (!h) return fehler('Unbekannter Hinweis');
  if (v.gegeben.includes(hinweis)) return fehler('Den Hinweis haben Sie schon gegeben.');
  v.gegeben.push(hinweis); v.dialog.push({ von: 'MIL', text: h.text, z: S.zeit });
  const passt = (v.erwartet.hinweise || []).includes(hinweis);
  const re = hinweis === 'karte_sperren' && v.fakten.karten && /noch gar nicht/.test(v.fakten.karten.text) ? 'Oh je, ja! Das mache ich sofort. Danke!' : passt ? C.R(S).pick(['Gut, danke für den Hinweis.', 'Okay, das mache ich.', 'Danke, das wusste ich nicht.']) : C.R(S).pick(['Ähm, okay. Aber was hat das mit meinem Fall zu tun?', 'Ja … okay.']);
  v.dialog.push({ von: v.sprecher, text: re, z: S.zeit }); if (!passt) v.stimmung -= 2; else v.stimmung += 2;
  return { ok: true };
}
function verweisen(S, { id, ziel }) {
  const v = besucher(S, id || T(S).aktuell); if (!v || v.status !== 'gespraech') return fehler('Kein laufendes Gespräch.');
  if (!VERWEISE[ziel]) return fehler('Unbekanntes Ziel');
  v.verweis = ziel;
  const txt = { buergerbuero: 'Dafür ist das Bürgerbüro der Stadt zuständig, im Rathaus am Nogenter Platz. Dort melden Sie den Verlust und beantragen direkt einen neuen Ausweis.', zivil: 'Das ist leider keine Straftat, sondern eine zivilrechtliche Sache. Wenden Sie sich an das Schiedsamt der Stadt oder an einen Anwalt. Wir können da nicht tätig werden.', fundbuero: 'Fundsachen nimmt auch das Fundbüro der Stadt im Rathaus entgegen.', bezirksdienst: 'Darum kümmert sich unser Bezirksdienst. Ich gebe Ihnen die Durchwahl, und ich sage den Kollegen Bescheid.' }[ziel];
  v.dialog.push({ von: 'MIL', text: txt, z: S.zeit });
  const richtig = v.erwartet.verweis === ziel;
  v.dialog.push({ von: v.sprecher, text: richtig ? C.R(S).pick(['Ach so, okay. Dann gehe ich da hin. Danke.', 'Na gut, wenn das so ist. Danke für die Auskunft.']) : 'Wie bitte? Ich will hier Anzeige erstatten, deswegen bin ich doch hier!', z: S.zeit });
  if (!richtig) v.stimmung -= 10;
  return { ok: true };
}
// Gespräch beenden: Bilanz für Bürgerzufriedenheit und Folgen
function verabschieden(S, { id }) {
  const t = T(S); const v = besucher(S, id || t.aktuell); if (!v || v.status !== 'gespraech') return fehler('Kein laufendes Gespräch.');
  const e = v.erwartet; const maengel = [];
  const vg = v.vorgang && require('./viva.js').vorgang(S, v.vorgang);
  if (e.anzeige && !vg) maengel.push('keine Anzeige aufgenommen');
  if (!e.anzeige && vg && vg.art === 'Strafanzeige') maengel.push('Anzeige ohne Straftat');
  if (e.verweis && v.verweis !== e.verweis) maengel.push('nicht an die richtige Stelle verwiesen');
  if (e.fund && !v.fund) maengel.push('Fundsache nicht angenommen');
  if (e.bescheinigung && !v.bescheinigung) maengel.push('keine Bescheinigung mitgegeben');
  if (e.ausgabe && !v.ausgegeben) maengel.push('Fundsache nicht ausgegeben');
  if (v.ausgegeben && !v.personalien) maengel.push('Fundsache ohne Ausweisprüfung ausgegeben');
  for (const hw of e.hinweisPflicht || []) if (!v.gegeben.includes(hw)) maengel.push(`Hinweis fehlt: ${HINWEISE[hw].label}`);
  v.dialog.push({ von: 'MIL', text: 'Dann wären wir fertig. Alles Gute für Sie.', z: S.zeit });
  v.dialog.push({ von: v.sprecher, text: maengel.length ? C.R(S).pick(['Hm. Na gut. Wiedersehen.', 'Okay … tschüss.']) : C.R(S).pick(['Vielen Dank, Sie waren sehr freundlich.', 'Danke für Ihre Hilfe!', 'Danke schön, auf Wiedersehen.']), z: S.zeit });
  v.status = 'fertig'; v.ende = S.zeit; v.maengel = maengel; t.aktuell = null;
  const gut = !maengel.length;
  C.wert(S, { buerger: gut ? 1 + Math.max(0, (v.stimmung - 60) / 20) : -1.2 * maengel.length }, `Tresen: ${v.titel}`);
  // Folgen: wer etwas Wichtiges nicht bekommen hat, meldet sich wieder
  if (e.bescheinigung && !v.bescheinigung && vg) C.um(S, K.inDiensttagen(S.zeit, 1) + 9 * 60 + C.R(S).int(0, 300), 'tresen', { was: 'bescheinigungNach', id: v.id });
  if (e.anzeige && !vg) C.um(S, K.inDiensttagen(S.zeit, C.R(S).int(2, 4)) + 10 * 60, 'tresen', { was: 'beschwerde', id: v.id });
  if (e.hinweisPflicht && e.hinweisPflicht.includes('karte_sperren') && !v.gegeben.includes('karte_sperren')) C.um(S, K.inDiensttagen(S.zeit, 1) + 11 * 60, 'tresen', { was: 'karte', id: v.id });
  if (e.hinweisPflicht && e.hinweisPflicht.includes('strafantrag') && !v.gegeben.includes('strafantrag') && vg) vg.ohneAntrag = true;
  require('./faelle.js').ereignis(S, { typ: 'tresen_ende', id: v.id, maengel });
  return { ok: true, maengel };
}
// Bürger gibt Personalien preis, wenn nach Ausweis gefragt wurde
function personalien(S, v) { if (!v.personalien) return null; const p = C.buerger(S, v.bid); return { name: `${p.n}, ${p.v}`, geb: p.geb, anschrift: adr(p), tel: v.kontakt ? C.buerger(S, v.sprecher).tel : '', mail: v.kontakt ? C.buerger(S, v.sprecher).mail : '' }; }

function termin(S, d) {
  const v = besucher(S, d.id);
  if (d.was === 'ankunft') { if (!S.ohneTresen) ankunft(S, d.typ); return; }
  if (!v) return;
  const p = C.person(S, 'b:' + v.sprecher);
  if (d.was === 'bescheinigungNach') C.anruf(S, { von: 'b:' + v.sprecher, start: `Guten Tag, ${p.name} hier. Ich war gestern bei Ihnen am Tresen wegen ${v.titel.toLowerCase()}. Meine Versicherung will eine Bescheinigung über die Anzeige mit Aktenzeichen, die habe ich gar nicht bekommen. Können Sie mir die schicken?`, fakten: v.id });
  if (d.was === 'beschwerde') { C.mail(S, { von: 'steinbach', betreff: `Beschwerde: ${p.name}`, text: `Herr Milovanovic,\n\nFrau/Herr ${p.nachname} hat sich bei mir beschwert: Am Tresen sei eine Anzeige (${v.titel}) nicht aufgenommen worden. Bitte rufen Sie ${p.anrede === 'Frau' ? 'sie' : 'ihn'} zurück (${p.tel}) und nehmen Sie die Anzeige nachträglich auf.\n\nJede Anzeige wird aufgenommen. Das ist nicht verhandelbar.\n\nSteinbach`, wichtig: true }); C.wert(S, { wachleitung: -2, buerger: -2 }, 'Anzeige nicht aufgenommen'); }
  if (d.was === 'karte') { C.mail(S, { von: 'b:' + v.sprecher, betreff: 'Meine Karte wurde benutzt!', text: `Guten Tag,\n\nich war gestern bei Ihnen wegen meiner gestohlenen Geldbörse. Jetzt sehe ich, dass mit meiner Karte 640 Euro an Geldautomaten in Köln abgehoben wurden! Warum hat mir niemand gesagt, dass ich die Karte sofort sperren muss?\n\n${p.name}` }); C.wert(S, { buerger: -3, wachleitung: -1 }, 'Kartensperre nicht empfohlen'); }
}

// Jeden Diensttag: Ankünfte planen (Andrang vormittags)
function tagPlanen(S, heute) {
  if (S.ohneTresen) return; const r = C.R(S);
  let z = heute + 7 * 60 + r.int(10, 40); const ende = heute + 15 * 60;
  while (z < ende) { C.um(S, z, 'tresen', { was: 'ankunft' }); z += r.int(38, 85); }
}
// Uhr: Geduld der Wartenden
function tick(S) {
  const t = T(S);
  for (const id of t.warte.slice()) { const v = besucher(S, id); if (!v) continue; const seit = S.zeit - (v.zurueck || v.z); if (seit > v.geduld + (v.zurueck ? 10 : 0)) { v.status = 'gegangen'; v.ende = S.zeit; t.warte = t.warte.filter(x => x !== id); C.wert(S, { buerger: -2 }, `Am Tresen gegangen: ${v.titel}`); if (v.erwartet.anzeige && !v.vorgang) C.um(S, K.inDiensttagen(S.zeit, 1) + 10 * 60, 'mail', { von: 'x:portal', betreff: `Anzeige über die Internetwache – ${v.titel}`, text: `Eingang über die Internetwache der Polizei NRW. Die Anzeige liegt im ViVA-Eingang „Onlinewache“.\n\nHinweis der anzeigenden Person: „War gestern auf der Wache, habe ${seit} Minuten gewartet und bin dann gegangen.“` }); } }
  // abends: alle gehen
  if (K.minDesTages(S.zeit) === 15 * 60 + 45) { for (const id of t.warte) { const v = besucher(S, id); if (v) { v.status = 'gegangen'; v.ende = S.zeit; } } t.warte = []; }
}

// ---------- Ansicht (Tresen-Szene)
function ansicht(S) {
  const t = T(S); const a = aktiv(S);
  const wartend = t.warte.map(id => besucher(S, id)).filter(Boolean).map(v => ({ id: v.id, name: C.person(S, 'b:' + v.sprecher).name, mit: v.mit.length, seit: S.zeit - v.z, titel: v.titel, satz: v.eroeffnung, personen: v.mit.map(i => { const p = C.person(S, 'b:' + i); return { key: 'b:' + i, kurz: p.kurz, name: p.name, g: C.buerger(S, i).g, alter: C.buerger(S, i).alter }; }), zurueck: !!v.zurueck, ungeduldig: S.zeit - (v.zurueck || v.z) > v.geduld * 0.7 }));
  let g = null;
  if (a) {
    g = { id: a.id, titel: a.titel, typ: a.typ, personen: a.mit.map(id => { const p = C.person(S, 'b:' + id); return { key: 'b:' + id, name: p.name, kurz: p.kurz, alter: C.buerger(S, id).alter, g: C.buerger(S, id).g, sprecher: id === a.sprecher }; }), dialog: a.dialog.map(d => ({ ...d, name: d.von === 'MIL' ? 'Sie' : C.person(S, 'b:' + d.von).name, uhr: K.uhr(d.z) })), fakten: Object.entries(a.fakten).filter(([, f]) => f.bekannt).map(([k, f]) => ({ k, label: (FRAGEN[k] || {}).label || k, text: f.text })), personalien: personalien(S, a), gegeben: a.gegeben, verweis: a.verweis, vorgang: a.vorgang, fund: a.fund, bescheinigung: !!a.bescheinigung, stimmung: a.stimmung };
  }
  return { wartend, gespraech: g, fragen: Object.entries(FRAGEN).map(([k, f]) => ({ k, label: f.label })), hinweise: Object.entries(HINWEISE).map(([k, h]) => ({ k, label: h.label })), verweise: Object.entries(VERWEISE).map(([k, l]) => ({ k, label: l })), heute: T(S).liste.filter(v => K.tagBeginn(v.z) === K.tagBeginn(S.zeit)).length, vivaAus: !!(S.it && S.it.vivaAus), gewahrsam: require('./faelle/wache.js').gewahrsamAnsicht(S), fundOffen: (S.viva ? S.viva.fund : []).filter(f => f.status === 'verwahrt').length, klingelt: S.anrufe.find(x => x.status === 'klingelt') ? S.anrufe.find(x => x.status === 'klingelt').name : null, min: K.minDesTages(S.zeit), imDienst: K.istDiensttag(S.zeit) && K.minDesTages(S.zeit) >= 7 * 60 && K.minDesTages(S.zeit) < 15 * 60 + 30, uhr: K.uhr(S.zeit), datum: K.datumLang(S.zeit) };
}

module.exports = { FRAGEN, HINWEISE, VERWEISE, ANLIEGEN, T, ankunft, besucher, aktiv, ansprechen, wartenLassen, fragen, zuordnen, hinweisGeben, verweisen, verabschieden, personalien, termin, tagPlanen, tick, ansicht, neuerBuerger, adr };
