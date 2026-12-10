'use strict';
// Feste Daten: Wache, Schichten, Delikte, Namen.

const WACHE = {
  name: 'Polizeiwache Siegburg', behoerde: 'Kreispolizeibehörde Rhein-Sieg-Kreis', kurz: 'PW Siegburg',
  strasse: 'Frankfurter Str. 12–18', ort: '53721 Siegburg', tel: '02241 541-3140', vorwahl: '02241 541-', domain: 'polizei.nrw.de',
  dienststellennr: '260011',
};
const ICH = { key: 'MIL', name: 'Aleksandar Milovanovic', v: 'Aleksandar', n: 'Milovanovic', dg: 'PK', mail: 'aleksandar.milovanovic@polizei.nrw.de', rolle: 'Empfang und Geschäftszimmer', dw: '3140' };

// Schichtdienst: 5 Dienstgruppen, 10-Tage-Rhythmus. Jeden Tag hat je eine Gruppe Früh, Spät und Nacht.
const SCHICHTEN = {
  F: { name: 'Frühdienst', kurz: 'F', von: 6 * 60, bis: 14 * 60, soll: 9, min: 7 },
  S: { name: 'Spätdienst', kurz: 'S', von: 14 * 60, bis: 22 * 60, soll: 9, min: 7 },
  N: { name: 'Nachtdienst', kurz: 'N', von: 22 * 60, bis: 30 * 60, soll: 8, min: 6 },
};
const RHYTHMUS = ['F', 'F', 'S', 'S', 'N', 'N', '', '', '', ''];
const DGR = ['A', 'B', 'C', 'D', 'E'];
const VERSATZ = { A: 0, B: 8, C: 6, D: 4, E: 2 };

const ABW = {
  krank: { name: 'Krank (Dienstunfähigkeit)', kurz: 'K', farbe: '#c4314b' },
  kindkrank: { name: 'Kind krank (§ 45 SGB V)', kurz: 'KK', farbe: '#d97a2b' },
  urlaub: { name: 'Erholungsurlaub', kurz: 'U', farbe: '#2f7d32' },
  fortbildung: { name: 'Fortbildung', kurz: 'FB', farbe: '#5b5fc7' },
  gericht: { name: 'Gerichtstermin (Zeuge)', kurz: 'G', farbe: '#8a6d1d' },
  ausgleich: { name: 'Freizeitausgleich', kurz: 'FZA', farbe: '#3a7ca5' },
  sonder: { name: 'Sonderurlaub', kurz: 'SU', farbe: '#6b7a8a' },
};

// Delikte für ViVA. abgabe = zuständige Stelle
const DELIKTE = {
  diebstahl_fahrrad: { name: 'Diebstahl eines Fahrrads / Pedelecs', par: '§ 242 StGB', gruppe: 'Diebstahl', abgabe: 'ET' },
  diebstahl: { name: 'Diebstahl (einfach)', par: '§ 242 StGB', gruppe: 'Diebstahl', abgabe: 'ET' },
  taschendiebstahl: { name: 'Taschendiebstahl', par: '§ 242 StGB', gruppe: 'Diebstahl', abgabe: 'ET' },
  kfz_aufbruch: { name: 'Diebstahl aus Kfz (besonders schwerer Fall)', par: '§ 243 StGB', gruppe: 'Diebstahl', abgabe: 'ET' },
  wohnungseinbruch: { name: 'Wohnungseinbruchdiebstahl', par: '§ 244 Abs. 4 StGB', gruppe: 'Diebstahl', abgabe: 'KK 14' },
  sachbeschaedigung: { name: 'Sachbeschädigung', par: '§ 303 StGB', gruppe: 'Sachbeschädigung', abgabe: 'ET' },
  koerperverletzung: { name: 'Körperverletzung', par: '§ 223 StGB', gruppe: 'Rohheit', abgabe: 'ET' },
  gef_koerperverletzung: { name: 'Gefährliche Körperverletzung', par: '§ 224 StGB', gruppe: 'Rohheit', abgabe: 'KK 13' },
  bedrohung: { name: 'Bedrohung', par: '§ 241 StGB', gruppe: 'Rohheit', abgabe: 'ET' },
  beleidigung: { name: 'Beleidigung', par: '§ 185 StGB', gruppe: 'Rohheit', abgabe: 'ET' },
  nachstellung: { name: 'Nachstellung', par: '§ 238 StGB', gruppe: 'Rohheit', abgabe: 'KK 13' },
  betrug: { name: 'Betrug', par: '§ 263 StGB', gruppe: 'Vermögen', abgabe: 'KK 21' },
  warenbetrug: { name: 'Warenbetrug (Internet)', par: '§ 263 StGB', gruppe: 'Vermögen', abgabe: 'KK 21' },
  computerbetrug: { name: 'Computerbetrug (Kartenmissbrauch)', par: '§ 263a StGB', gruppe: 'Vermögen', abgabe: 'KK 21' },
  callcenterbetrug: { name: 'Betrug z. N. eines Seniors (Schockanruf)', par: '§ 263 StGB', gruppe: 'Vermögen', abgabe: 'KK 21' },
  unfallflucht: { name: 'Unerlaubtes Entfernen vom Unfallort', par: '§ 142 StGB', gruppe: 'Verkehr', abgabe: 'VK' },
  btm_besitz: { name: 'Besitz von Betäubungsmitteln', par: '§ 29 BtMG', gruppe: 'Rauschgift', abgabe: 'ET' },
};
const STELLEN = {
  ET: 'Ermittlungsdienst PW Siegburg', 'KK 13': 'KK 13 (Rohheitsdelikte)', 'KK 14': 'KK 14 (Eigentum/Einbruch)', 'KK 21': 'KK 21 (Betrug)', VK: 'Verkehrskommissariat', BZD: 'Bezirksdienst Siegburg',
};

const VORNAMEN_M = ['Thomas', 'Jonas', 'Markus', 'Daniel', 'Stefan', 'Tobias', 'Jan', 'Michael', 'Florian', 'Sebastian', 'Dennis', 'Kevin', 'Patrick', 'Marco', 'Christian', 'Philipp', 'Niklas', 'Lukas', 'David', 'Murat', 'Emre', 'Lars', 'Sven', 'Hendrik', 'Timo', 'Benedikt', 'Moritz', 'Fabian', 'Kai', 'Andreas', 'Dominik', 'Robin', 'Erik', 'Volker', 'Achim'];
const VORNAMEN_W = ['Sandra', 'Lena', 'Julia', 'Katharina', 'Anna', 'Nina', 'Sarah', 'Laura', 'Christina', 'Jana', 'Melanie', 'Stefanie', 'Vanessa', 'Lisa', 'Nicole', 'Aylin', 'Merve', 'Carina', 'Miriam', 'Svenja', 'Kerstin', 'Tanja', 'Sabine', 'Franziska', 'Johanna'];
const NACHNAMEN = ['Wirtz', 'Hübner', 'Schuster', 'Becker', 'Demir', 'Okonkwo', 'Ludwig', 'Pohl', 'Kerkhoff', 'Lindner', 'Brück', 'Schäfer', 'Klein', 'Weber', 'Wagner', 'Hoffmann', 'Krämer', 'Schmitz', 'Neumann', 'Busch', 'Richter', 'Kurt', 'Fuchs', 'Engels', 'Arslan', 'Jansen', 'Vogt', 'Kühn', 'Hartmann', 'Simon', 'Berger', 'Roth', 'Peters', 'Lohmar', 'Stein', 'Kaiser', 'Franke', 'Zimmer', 'Winkler', 'Heinen', 'Esser', 'Kemper', 'Nowak', 'Sauer', 'Wolff', 'Brandt', 'Thelen', 'Moll', 'Graf', 'Dahmen', 'Pütz', 'Kessler', 'Meurer', 'Sieben', 'Kaya', 'Yilmaz', 'Petrović', 'Kowalczyk', 'Bauer', 'Otten'];
const BUERGER_M = ['Werner', 'Klaus', 'Heinz', 'Peter', 'Jürgen', 'Uwe', 'Ralf', 'Detlef', 'Bernd', 'Günter', 'Ahmet', 'Ivan', 'Rolf', 'Norbert', 'Mario', 'Ben', 'Leon', 'Paul', 'Elias', 'Yusuf', 'Hakan', 'Gerd', 'Manfred', 'Holger', 'Karl'];
const BUERGER_W = ['Melanie', 'Renate', 'Ursula', 'Monika', 'Petra', 'Gabriele', 'Heike', 'Ingrid', 'Birgit', 'Sabine', 'Elif', 'Fatma', 'Olga', 'Marion', 'Doris', 'Mia', 'Emma', 'Hannah', 'Lea', 'Zeynep', 'Andrea', 'Elke', 'Hildegard', 'Christa', 'Bettina'];
const BUERGER_N = ['Ostermann', 'Kallmeyer', 'Müller', 'Schmidt', 'Schneider', 'Fischer', 'Meyer', 'Schulz', 'Koch', 'Bauer', 'Wolf', 'Schröder', 'Lange', 'Krüger', 'Lorenz', 'Kraus', 'Böhm', 'Herrmann', 'Walter', 'König', 'Huber', 'Kaiser', 'Fuchs', 'Peters', 'Lang', 'Scholz', 'Möller', 'Weiß', 'Jung', 'Hahn', 'Schubert', 'Vogel', 'Friedrich', 'Keller', 'Günther', 'Frank', 'Berger', 'Winkler', 'Roth', 'Beck', 'Lehmann', 'Kaya', 'Öztürk', 'Popescu', 'Nowak', 'Bergmann', 'Zimmermann', 'Braun', 'Hofmann', 'Hartmann'];
const STRASSEN = ['Kaiserstraße', 'Holzgasse', 'Luisenstraße', 'Zeithstraße', 'Wilhelmstraße', 'Bonner Straße', 'Ringstraße', 'Mühlenstraße', 'Bahnhofstraße', 'Elisabethstraße', 'Humperdinckstraße', 'Alleestraße', 'Siegfeldstraße', 'Aulgasse', 'Kronprinzenstraße', 'Neue Poststraße', 'Mahlstraße', 'Hohenzollernstraße', 'Jakob-Krebs-Straße', 'Brückberg'];
const ORTE = [['53721', 'Siegburg'], ['53721', 'Siegburg'], ['53721', 'Siegburg'], ['53719', 'Siegburg-Kaldauen'], ['53757', 'Sankt Augustin'], ['53797', 'Lohmar'], ['53773', 'Hennef']];

module.exports = { WACHE, ICH, SCHICHTEN, RHYTHMUS, DGR, VERSATZ, ABW, DELIKTE, STELLEN, VORNAMEN_M, VORNAMEN_W, NACHNAMEN, BUERGER_M, BUERGER_W, BUERGER_N, STRASSEN, ORTE };
