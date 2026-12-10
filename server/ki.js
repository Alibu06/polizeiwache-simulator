'use strict';
// Gesprächs-KI über Ollama (lokal). Die KI formuliert nur Sprache; was passiert, entscheidet die Simulation.
const http = require('http');
const https = require('https');

const BEVORZUGT = ['qwen2.5:14b', 'qwen2.5:7b', 'qwen2.5:32b', 'llama3.1:8b', 'mistral-nemo', 'gemma2:9b'];

function anfrage(url, { method = 'GET', body = null, timeout = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url); const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request(u, { method, headers: body ? { 'Content-Type': 'application/json' } : {} }, res => {
      let d = ''; res.setEncoding('utf8'); res.on('data', c => d += c); res.on('end', () => { if (res.statusCode >= 400) return reject(new Error(`HTTP ${res.statusCode}: ${d.slice(0, 200)}`)); try { resolve(JSON.parse(d)); } catch { resolve(d); } });
    });
    req.on('error', reject); req.setTimeout(timeout, () => { req.destroy(new Error('Zeitüberschreitung')); });
    if (body) req.write(JSON.stringify(body)); req.end();
  });
}

class KI {
  constructor(einst) { this.einst = einst; this.status = { ok: false, modell: null, fehler: null, geprueft: 0 }; this.protokoll = []; }
  get url() { return (this.einst.get().ollama || 'http://127.0.0.1:11434').replace(/\/$/, ''); }
  async pruefen(erzwingen) {
    const e = this.einst.get();
    if (e.ki === false) { this.status = { ok: false, modell: null, fehler: 'ausgeschaltet', geprueft: Date.now() }; return this.status; }
    if (!erzwingen && Date.now() - this.status.geprueft < 60000) return this.status;
    try {
      const r = await anfrage(this.url + '/api/tags', { timeout: 3000 });
      const namen = (r.models || []).map(m => m.name);
      let modell = e.modell && namen.includes(e.modell) ? e.modell : BEVORZUGT.find(b => namen.includes(b)) || namen.find(n => !/embed/i.test(n)) || null;
      this.status = { ok: !!modell, modell, modelle: namen, fehler: modell ? null : 'Kein Modell installiert (z. B. ollama pull qwen2.5:7b)', geprueft: Date.now() };
    } catch (err) { this.status = { ok: false, modell: null, fehler: 'Ollama nicht erreichbar (' + err.message + ')', geprueft: Date.now() }; }
    return this.status;
  }
  async chat(messages, { json = false, temp = 0.7 } = {}) {
    const st = await this.pruefen(); if (!st.ok) throw new Error(st.fehler || 'KI aus');
    const t0 = Date.now();
    const r = await anfrage(this.url + '/api/chat', { method: 'POST', body: { model: st.modell, messages, stream: false, format: json ? 'json' : undefined, options: { temperature: temp, num_ctx: 4096 } }, timeout: 150000 });
    const text = (r.message && r.message.content || '').trim();
    this.protokoll.push({ z: new Date().toISOString(), ms: Date.now() - t0, frage: messages[messages.length - 1].content.slice(0, 300), antwort: text.slice(0, 300) }); if (this.protokoll.length > 40) this.protokoll.shift();
    return text;
  }
  // Freie Antwort des Spielers einer Option zuordnen
  async zuordnen(text, optionen, kontext) {
    const liste = optionen.map(o => `- ${o.id}: ${o.label}. Beispiel: "${(o.text || '').slice(0, 220)}"`).join('\n');
    const sys = 'Du ordnest die Antwort von Polizeikommissar Milovanovic (Polizeiwache Siegburg, Empfang und Geschäftszimmer) einer von mehreren Handlungsoptionen zu. Antworte nur mit JSON {"option":"<id>"} oder {"option":"keine"}, wenn die Antwort keiner Option inhaltlich entspricht (z. B. nur eine Rückfrage).';
    const user = `Situation: ${kontext}\n\nOptionen:\n${liste}\n\nSeine Antwort:\n"${text}"\n\nWelche Option passt inhaltlich?`;
    const out = await this.chat([{ role: 'system', content: sys }, { role: 'user', content: user }], { json: true, temp: 0 });
    try { const id = JSON.parse(out).option; return optionen.some(o => o.id === id) ? id : null; } catch { return null; }
  }
  // Antwort einer Spielfigur formulieren
  async antwort({ person, rolle, art, kanal, verlauf, mailText, text, abschied, fakten, ort, datum, du }) {
    const wie = kanal === 'teams' ? 'kurze Teams-Nachrichten' : kanal === 'anruf' ? 'gesprochene Sätze in einem laufenden Telefonat' : 'eine kurze E-Mail-Antwort ohne Betreffzeile';
    const sys = `Du spielst ${person} (${rolle}). Ort: ${ort || 'Polizeiwache Siegburg'}. Charakter: ${art || 'normal'}. Heute ist ${datum}. Dein Gegenüber ist Polizeikommissar Aleksandar Milovanovic von der Polizeiwache Siegburg (Empfang und Geschäftszimmer).${du ? ' Ihr seid Kollegen und duzt euch.' : ''} Du schreibst ${wie}.
Regeln: Deutsch. Höchstens 3 Sätze. Bleib in deiner Rolle und reagiere direkt und nur auf seinen letzten Beitrag. Sprich ihn so an, wie er dich anspricht (duzt er dich, duzt du ihn auch, sonst siezt du). Wenn seine Nachricht keine Frage, Bitte oder Information enthält, auf die du reagieren musst, antworte nur mit einem kurzen, natürlichen Dank (ein Satz). Erfinde keine neuen Tatsachen, Termine, Namen oder Entscheidungen, die nicht in den Fakten oder im Verlauf stehen. Wenn er etwas fragt, das du nicht wissen kannst, sag das. Wiederhole nichts, was du schon gesagt hast. Keine Anführungszeichen um die Antwort, kein Name davor.${kanal === 'anruf' ? ' Das Telefonat läuft bereits: begrüße ihn nicht noch einmal und tu nicht so, als hättest du etwas „gelesen“. Alles im Verlauf wurde gerade eben gesagt.' : ''}${kanal === 'mail' ? ' Beginne mit einer passenden Anrede und schließe mit Gruß und deinem Namen.' : ''}${abschied ? ' Er beendet gerade das Gespräch. Verabschiede dich in einem einzigen kurzen Satz, ohne neue Themen.' : ''}

Fakten zur Lage:
${fakten || '-'}`;
    const msgs = [{ role: 'system', content: sys }];
    if (verlauf && verlauf.length) {
      for (const r of verlauf) msgs.push({ role: r.ich ? 'assistant' : 'user', content: r.text });
      if (msgs[msgs.length - 1].role !== 'user') msgs.push({ role: 'user', content: text });
    } else msgs.push({ role: 'user', content: `${mailText ? `Deine Mail an ihn:\n${mailText}\n\n` : ''}Seine Antwort:\n${text}` });
    return (await this.chat(msgs, { temp: 0.5 })).replace(/^["„]|["“]$/g, '').replace(new RegExp('^' + person.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':\\s*'), '').trim();
  }

  // Wachtresen: die Simulation hat entschieden, WAS die Person sagt (Fakten). Die KI macht daraus einen natürlichen Satz.
  async tresen({ person, alter, art, stimmung, anliegen, frage, fakten, datum }) {
    const sys = `Du spielst ${person}${alter ? ` (${alter} Jahre)` : ''}, eine Bürgerin oder einen Bürger am Wachtresen der Polizeiwache Siegburg. Anliegen: ${anliegen}. Charakter: ${art || 'normal'}. Stimmung: ${stimmung < 35 ? 'genervt, ungeduldig' : stimmung < 60 ? 'aufgeregt' : 'ruhig, kooperativ'}. Heute ist ${datum}.
Der Polizeibeamte am Tresen hat dich gerade etwas gefragt. Antworte in gesprochener Alltagssprache, höchstens 3 Sätze.
WICHTIG: Sag nur, was in den Fakten steht. Erfinde keine weiteren Angaben (keine Namen, Nummern, Uhrzeiten, Orte, Beträge), lass keine Zahl weg und ändere keine. Wenn die Fakten leer sind, sag, dass du dazu nichts weißt oder die Frage nicht verstehst. Keine Anführungszeichen, kein Name davor.`;
    const user = `Frage des Beamten: "${frage}"\n\nFakten, die du nennen sollst:\n${fakten.length ? fakten.map(f => '- ' + f).join('\n') : '- (keine passenden Fakten)'}`;
    return (await this.chat([{ role: 'system', content: sys }, { role: 'user', content: user }], { temp: 0.6 })).replace(/^["„]|["“]$/g, '').trim();
  }
}

// Ohne KI: einfache Zuordnung über gemeinsame Wörter
function zuordnenOhneKI(text, optionen) {
  const w = s => new Set((s || '').toLowerCase().normalize('NFD').replace(/[^a-zäöüß ]/g, ' ').split(/\s+/).filter(x => x.length > 4));
  const t = w(text); let best = null, bs = 0;
  for (const o of optionen) { const ow = w(o.label + ' ' + o.text); let n = 0; for (const x of t) if (ow.has(x)) n++; if (n > bs) { bs = n; best = o.id; } }
  return bs >= 3 ? best : null;
}

module.exports = { KI, zuordnenOhneKI, anfrage };
