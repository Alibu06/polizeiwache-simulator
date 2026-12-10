'use strict';
// Kleine IT vor Ort (IuK-Ansprechpartner der Wache): ViVA-Störung mit Notverfahren, gesperrte Smartcard, Drucker am Tresen.
// Kein Ticketsystem: Störungen meldet man beim LZPD-Servicedesk per Telefon oder Mail.
const K = require('../kalender.js');
const C = require('../kern.js');
const { opt } = require('../faelle.js');

const IT = S => S.it || (S.it = { vivaAus: false });
const WS = 'WA-SIE-02';

function tick(S) {
  const it = S.it; if (!it || !it.vivaAus || !it.ende) return;
  if (S.zeit >= it.ende) {
    it.vivaAus = false; it.ende = null;
    const f = it.fall && C.fall(S, it.fall);
    C.mail(S, { von: 'x:lzpd', betreff: 'Störung ViVA (Anwendungsserver) behoben', text: `Sehr geehrte Damen und Herren,\n\ndie Störung der Anwendung ViVA ist seit ${K.uhr(S.zeit)} Uhr behoben. Im Notverfahren aufgenommene Vorgänge sind zeitnah nachzuerfassen (Frist: 2 Arbeitstage).\n\nIhr Service Desk LZPD NRW`, kat: 'IuK', fall: f ? f.id : null });
    C.toast(S, 'viva', 'ViVA', 'Verbindung zum Anwendungsserver wiederhergestellt.', {});
    if (f && f.status === 'offen') {
      const d = f.daten; let w = 0;
      if (d.gemeldet) w += 1; if (d.informiert) w += 1;
      C.wert(S, { wachleitung: w ? w * 0.6 : -1, kollegen: d.informiert ? 0.8 : -0.8 }, 'ViVA-Störung');
      if (!d.gemeldet) C.mail(S, { von: 'steinbach', betreff: 'ViVA-Ausfall heute', text: 'Herr Milovanovic,\n\nViVA war heute lange weg. Laut LZPD ist die Störung aus Siegburg gar nicht gemeldet worden, die haben das erst über andere Wachen mitbekommen. Als IuK-Ansprechpartner melden Sie so etwas bitte sofort beim Servicedesk.\n\nSteinbach', fall: f.id });
      C.erledigt(S, f, 'Störung behoben');
    }
  }
}

const vivaStoerung = {
  typ: 'viva_stoerung', kat: 'it', pool: { gewicht: 0.8, abstand: 8, wenn: S => !IT(S).vivaAus },
  start(S, h) {
    const it = IT(S); if (it.vivaAus) return null;
    const f = C.neuerFall(S, 'viva_stoerung', 'ViVA: keine Verbindung zum Anwendungsserver', { ab: S.zeit }, 'it'); h = h.mit(f);
    it.vivaAus = true; it.fall = f.id; it.ende = S.zeit + h.r.int(70, 110) + 60; // ohne Meldung dauert es länger
    const dgl = S.welt.beamte.find(b => b.fkt === 'DGL' && b.dgr === require('../pep.js').gruppeIn(S.zeit, 'F')) || S.welt.beamte.find(b => b.fkt === 'DGL');
    f.daten.dgl = dgl.id;
    C.teams(S, { von: dgl.id, fall: f.id, text: 'Bei uns hängt ViVA komplett, „Verbindung zum Anwendungsserver wird hergestellt …“. Bei dir auch? Die Streife hat gleich eine Unfallaufnahme.' });
    C.toast(S, 'viva', 'ViVA', 'Verbindung zum Anwendungsserver unterbrochen.', {});
    h.auftrag('x:lzpd', { gruppen: [['viva'], ['siegburg', '260011', 'wache', WS.toLowerCase(), 'wa-sie', 'arbeitsplatz', 'rhein-sieg']], notiz: 'Störung beim LZPD gemeldet', dann: 'gemeldet', verzug: [1, 3] });
    h.auftrag('x:alle', { gruppen: [['viva'], ['notverfahren', 'vordruck', 'papier', 'nacherfass']], notiz: 'Wache über Notverfahren informiert', dann: 'informiert', verzug: [1, 2] });
    return f;
  },
  schritte: {
    gemeldet(S, f, h) { const it = IT(S); f.daten.gemeldet = S.zeit; if (it.vivaAus) it.ende = Math.min(it.ende, Math.max(S.zeit + 25, f.daten.ab + 50 + Math.min(40, S.zeit - f.daten.ab))); },
    informiert(S, f, h) { f.daten.informiert = S.zeit; C.teams(S, { von: f.daten.dgl, text: 'Danke, dann nehmen wir den Unfall auf Papier auf und du erfasst nach.' }); },
  },
  ereignis(S, f, h, ev) {
    // Telefonat mit dem Servicedesk: feste Antwort, keine KI
    if (ev.typ === 'anruf_sagen' && ev.an === 'x:lzpd') {
      const a = S.anrufe.find(x => x.id === ev.anruf); if (!a) return;
      const t = a.dialog.filter(x => x.von === 'MIL').map(x => x.text).join(' ').toLowerCase(); a.skript = true;
      if (a.lzpdFertig) { a.dialog.push({ von: 'x:lzpd', text: 'Gern. Sonst noch etwas? Dann einen schönen Tag noch.', z: S.zeit }); return; }
      if (!/viva/.test(t)) a.dialog.push({ von: 'x:lzpd', text: 'Welche Anwendung ist denn betroffen, und von welcher Dienststelle rufen Sie an?', z: S.zeit });
      else if (!/siegburg|260011|wache|wa-sie|arbeitsplatz|rhein-sieg/.test(t)) a.dialog.push({ von: 'x:lzpd', text: 'ViVA, okay. Von welcher Dienststelle und welchem Arbeitsplatz? Die Nummer steht auf dem Aufkleber am Rechner.', z: S.zeit });
      else { a.lzpdFertig = true; a.dialog.push({ von: 'x:lzpd', text: `Danke. Wir haben mehrere Meldungen aus dem Rhein-Sieg-Kreis, der Anwendungsserver wird gerade neu gestartet. Arbeiten Sie bitte im Notverfahren weiter und erfassen Sie später nach. Ich habe Ihre Meldung für ${WS} aufgenommen.`, z: S.zeit }); }
    }
  },
};

// ---------- Smartcard gesperrt (PIN dreimal falsch)
const smartcard = {
  typ: 'smartcard', kat: 'it', pool: { gewicht: 1, abstand: 6 },
  start(S, h) {
    const b = h.r.pick(S.welt.beamte.filter(x => x.dgr && x.fkt !== 'DGL'));
    const f = C.neuerFall(S, 'smartcard', `Smartcard gesperrt: ${b.n}, ${b.v}`, { b: b.id }, 'it'); h = h.mit(f);
    h.teams(b.id, `Hi Aleksandar, du bist doch IuK bei uns? Meine Smartcard ist gesperrt, PIN dreimal falsch eingegeben. Ohne die komme ich nicht an den Rechner und nicht ins ViVA. Kannst du mir die PIN zurücksetzen oder mir einfach eine neue schicken?`, [
      opt('puk', 'Mit PUK vor Ort entsperren', 'Komm bitte mit deinem Dienstausweis kurz bei mir am Tresen vorbei. Ich entsperre die Karte mit der PUK am Kartenleser, die neue PIN gibst du selbst ein.'),
      opt('pin', 'Neue PIN per Teams schicken', 'Klar, ich setz sie zurück und schick dir die neue PIN hier rein.'),
      opt('lzpd', 'An den LZPD-Servicedesk verweisen', 'Das muss der Servicedesk beim LZPD machen, ruf da bitte an: 0203 4175-5555.'),
    ]);
    return f;
  },
  optionen: {
    puk(S, f, h) { h.spaeter(h.r.int(30, 120), 'vorbei'); },
    pin(S, f, h) { h.wert({ wachleitung: -1.5 }, 'PIN über Teams verschickt'); C.mail(S, { von: 'x:dsb', betreff: 'PIN-Versand über Teams', text: 'Hallo Herr Milovanovic,\n\nmir wurde zugetragen, dass Sie eine Smartcard-PIN über Teams verschicken wollten. PIN und Karte gehören nie auf denselben Weg, und eine PIN kennt nur die Karteninhaberin oder der Karteninhaber selbst. Das Zurücksetzen läuft mit der PUK am Kartenleser, die PIN vergibt die Person selbst.\n\nViele Grüße\nBirgit Lehmann\nDatenschutz KPB Rhein-Sieg-Kreis', fall: f.id }); h.eskaliert('PIN-Versand'); },
    lzpd(S, f, h) { h.wert({ kollegen: -0.6 }, 'Kollege zum Servicedesk geschickt'); C.spaeter(S, h.r.int(60, 200), 'teams', { von: f.daten.b, text: 'Der Servicedesk sagt, das macht der IuK-Ansprechpartner vor Ort mit der PUK. Also doch du 🙃 Ich komm nachher vorbei.' }); h.spaeter(h.r.int(220, 320), 'vorbei'); },
  },
  schritte: {
    vorbei(S, f, h) { if (f.status !== 'offen') return; const b = h.b(f.daten.b); C.toast(S, 'teams', b.n, 'steht kurz mit Dienstausweis am Tresen. Karte entsperrt, neue PIN selbst vergeben.', {}); C.teams(S, { von: b.id, text: 'Läuft wieder, danke dir!' }); h.wert({ kollegen: 0.6 }, 'Smartcard entsperrt'); h.erledigt('Mit PUK entsperrt'); },
  },
};

// ---------- Drucker am Tresen
const drucker = {
  typ: 'drucker', kat: 'it', pool: { gewicht: 1, abstand: 5 },
  start(S, h) {
    const hw = h.r.chance(0.4);
    const meldung = hw ? '„Fehler 13.A2.D2 – Fixiereinheit. Gerät aus- und einschalten.“ Hab ich schon zweimal gemacht.' : h.r.pick(['„Papierstau Fach 2“. Ich sehe aber kein Papier.', '„Toner schwarz leer“.']);
    const f = C.neuerFall(S, 'drucker', 'Drucker am Tresen streikt', { hw, meldung }, 'it'); h = h.mit(f);
    h.teams('lohmar', `Aleksandar, der Drucker am Tresen druckt nicht mehr. Im Display steht ${meldung} Ich muss gleich die Post fertig machen.`, [
      opt('selbst', 'Selbst nachsehen', hw ? 'Ich schau es mir an.' : 'Ich schau mal: Fach 2 aufmachen / Toner aus dem Schrank im Geschäftszimmer wechseln.'),
      opt('lzpd', 'Beim LZPD melden', 'Das melde ich beim Servicedesk vom LZPD, die schicken jemanden. Druck so lange auf dem Drucker im Wachraum.'),
    ]);
    return f;
  },
  optionen: {
    selbst(S, f, h) { if (f.daten.hw) { C.spaeter(S, 20, 'teams', { von: 'lohmar', text: 'Hm, geht immer noch nicht, gleicher Fehler. Ist das nicht was für den Servicedesk?' }); f.daten.versucht = true; h.auftrag('x:lzpd', { gruppen: [['drucker'], ['13.a2', 'fixier', 'fehler']], notiz: 'Defekt beim LZPD gemeldet', dann: 'techniker', verzug: [60, 200] }); } else { C.spaeter(S, 10, 'teams', { von: 'lohmar', text: 'Läuft wieder 👍 Danke!' }); h.wert({ kollegen: 0.3 }, 'Drucker selbst repariert'); h.erledigt('Selbst behoben'); } },
    lzpd(S, f, h) { if (!f.daten.hw) { h.wert({ wachleitung: -0.3 }, 'Kleinigkeit beim LZPD gemeldet'); C.spaeter(S, h.r.int(90, 200), 'mail', { von: 'x:lzpd', betreff: 'Ihre Meldung: Drucker Wachtresen', text: 'Sehr geehrte Damen und Herren,\n\nPapierstau und Tonerwechsel sind Aufgaben vor Ort und werden vom LZPD nicht bearbeitet. Bitte wenden Sie sich an Ihren IuK-Ansprechpartner.\n\nService Desk LZPD NRW', kat: 'IuK', fall: f.id }); C.spaeter(S, 30, 'teams', { von: 'lohmar', text: 'Ich hab eben einfach Fach 2 aufgemacht, da hing ein Blatt quer. Geht wieder.' }); h.erledigt('Lohmar hat es selbst gelöst'); } else { h.auftrag('x:lzpd', { gruppen: [['drucker'], ['13.a2', 'fixier', 'fehler']], notiz: 'Defekt beim LZPD gemeldet', dann: 'techniker', verzug: [60, 200] }); } },
  },
  schritte: {
    techniker(S, f, h) { C.mail(S, { von: 'x:lzpd', betreff: 'Ihre Meldung: Drucker Wachtresen PW Siegburg', text: 'Sehr geehrte Damen und Herren,\n\nein Techniker unseres Vertragspartners tauscht die Fixiereinheit morgen zwischen 08:00 und 12:00 Uhr. Bitte Zugang zum Gerät ermöglichen.\n\nService Desk LZPD NRW', kat: 'IuK', fall: f.id }); h.wert({ kollegen: 0.3 }, 'Druckerdefekt gemeldet'); h.erledigt('Techniker bestellt'); },
  },
};

module.exports = [vivaStoerung, smartcard, drucker];
module.exports.tick = tick;
