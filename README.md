# Polizeiwache-Simulator

Du bist PK Aleksandar Milovanovic, **Empfang und Geschäftszimmer der Polizeiwache Siegburg** (KPB Rhein-Sieg-Kreis). Du bist nie draußen im Einsatz. Dein Tag: Wachtresen, Geschäftszimmer, Behördenpost und die kleine IT der Wache. Los geht es am Montag, 14.12.2026, um 06:45 Uhr. Tagdienst 07:00 bis 15:30 Uhr.

Das Spiel läuft lokal auf deinem PC im Browser. Ein kleiner Spielserver (Node.js) rechnet die Wache. Die Oberfläche sieht aus wie ein Windows-11-Desktop:

| Programm | Wofür |
|---|---|
| Wachtresen | Bürgerinnen und Bürger: Anzeigen, Fundsachen, Auskünfte, Verweise. Eigene Fragen, Hinweise, Notizzettel |
| ViVA | Vorgänge erfassen und abgeben, Prüfung, Rückläufer, Internetwache, Fundbuch |
| PEP (Edge) | Dienstplan der Dienstgruppen A–E, Abwesenheiten, Gerechtigkeitsliste, Protokoll |
| Outlook | Mails von Wachleitung, Staatsanwaltschaft, Gericht, LZPD, Werkstatt, Anwälten, Bürgern; Kalender |
| Teams | Kolleginnen und Kollegen, DGL, Wachleitung; Anrufe |
| Word | Briefe auf dem Briefkopf der KPB (Vorladung, Fundsache, Schreiben an die StA) |
| Excel | Statistiken für die Wachleitung (Daten aus PEP und ViVA abrufen) |

Was es zu tun gibt, u. a.: Krankmeldungen und Lücken im Dienstplan, Gerichtstermine, Gewahrsam mit Kontrollen alle 30 Minuten, Fundsachen bis zur Ausgabe, defekte Streifenwagen, Aufenthaltsermittlungen für die StA, Vorladungen, Anwaltsanfragen, ViVA-Störung mit Notverfahren, gesperrte Smartcards, Drucker.

## Installation (einmalig)

1. **Node.js LTS** installieren (nodejs.org, Version 18 oder neuer). Sonst braucht das Spiel nichts.
2. Dieses Repository einmal herunterladen (auf GitHub: *Code › Download ZIP*) und entpacken, z. B. nach `C:\Spiele\Polizeiwache`.
3. **`Spiel starten.cmd`** doppelklicken. Der Browser öffnet sich mit `http://localhost:4620` (der Schulverwaltung-Simulator nutzt 4610, beide können gleichzeitig laufen).

## Updates

Im Spiel: **Startmenü › Nach Updates suchen**. Beim ersten Mal ein GitHub-Token eintragen: fine-grained Token, nur für dieses Repository, Berechtigung **Contents: Read-only**. Spielstände und Einstellungen bleiben erhalten. Ohne Spiel: **Update.cmd**.

## Gesprächs-KI (optional)

Mit [Ollama](https://ollama.com) antworten Bürger, Kollegen und Behörden frei auf deinen Text (z. B. `ollama pull qwen2.5:14b`). Die KI formuliert nur, was passiert entscheidet die Simulation. Ohne KI funktioniert alles mit festen Antworten.

## Entwicklung

```
npm start      # Server starten
npm test       # Tests, u. a. ein ganzes Jahr mit dem Testroboter
```

Aufbau: `sim/` Simulation (Wache, Personal/PEP, Tresen, ViVA, Fälle in `sim/faelle/`), `server/` lokaler Spielserver, KI und Updater, `web/` Oberfläche ohne Abhängigkeiten.
