// Rechenkern für Excel (läuft im Browser und im Server: dort per require).
// Zellen speichern den Rohtext wie eingegeben ("=SUMME(A1:A3)", "12,5", "01.09.2026", "Text") oder Zahlen.
(function (g) {
  'use strict';
  const FEHL = t => ({ e: t });
  const istF = v => v && typeof v === 'object' && 'e' in v;
  const BUCH = n => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const SPNR = s => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const name = (c, r) => BUCH(c) + (r + 1);
  const adr = s => { const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(s); return m ? { c: SPNR(m[1]), r: +m[2] - 1 } : null; };

  // ---------- Datum (Excel-Seriennummer: Tage seit 30.12.1899)
  const EPOCHE = Date.UTC(1899, 11, 30);
  const datumZuZahl = (t, m, j) => Math.round((Date.UTC(j, m - 1, t) - EPOCHE) / 864e5);
  const zahlZuDatum = n => { const d = new Date(EPOCHE + Math.round(n) * 864e5); return { t: d.getUTCDate(), m: d.getUTCMonth() + 1, j: d.getUTCFullYear() }; };
  const datumText = n => { const d = zahlZuDatum(n); return `${String(d.t).padStart(2, '0')}.${String(d.m).padStart(2, '0')}.${d.j}`; };
  const DATUM_RE = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;
  const ZAHL_RE = /^[-+]?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$|^[-+]?,\d+$/;
  function zahlAus(t) {
    if (typeof t === 'number') return t;
    const s = String(t).trim(); if (!s) return null;
    if (ZAHL_RE.test(s)) return +s.replace(/\./g, '').replace(',', '.');
    if (/^[-+]?\d+(\.\d+)?$/.test(s)) return +s;
    const d = DATUM_RE.exec(s); if (d) return datumZuZahl(+d[1], +d[2], +d[3]);
    return null;
  }

  // Eingabe deuten: { v: Wert, fmt: vorgeschlagenes Format }
  function deute(roh) {
    if (roh == null || roh === '') return { v: null };
    if (typeof roh === 'number') return { v: roh };
    if (typeof roh === 'boolean') return { v: roh };
    const s = String(roh);
    if (s[0] === '=') return { formel: s };
    if (s[0] === "'") return { v: s.slice(1) };
    const t = s.trim();
    if (/^-?[\d.,]+\s*%$/.test(t)) { const z = zahlAus(t.replace('%', '').trim()); if (z != null) return { v: z / 100, fmt: 'pct' }; }
    if (ZAHL_RE.test(t) || /^[-+]?\d+(\.\d+)?$/.test(t) && !/^\d+\.\d{3}$/.test(t)) { const z = zahlAus(t); if (z != null) return { v: z }; }
    const d = DATUM_RE.exec(t); if (d) return { v: datumZuZahl(+d[1], +d[2], +d[3]), fmt: 'datum' };
    if (/^wahr$/i.test(t)) return { v: true }; if (/^falsch$/i.test(t)) return { v: false };
    return { v: s };
  }

  // ---------- Anzeige
  const zahlText = (n, dez) => {
    if (!isFinite(n)) return '#ZAHL!';
    if (dez == null) { const r = Math.round(n * 1e10) / 1e10; const s = String(r); if (s.includes('e')) return r.toLocaleString('de-DE', { maximumFractionDigits: 6 }); return r.toLocaleString('de-DE', { maximumFractionDigits: 10, useGrouping: false }); }
    return n.toLocaleString('de-DE', { minimumFractionDigits: dez, maximumFractionDigits: dez, useGrouping: true });
  };
  function anzeige(v, fmt) {
    if (v == null) return '';
    if (istF(v)) return v.e;
    if (typeof v === 'boolean') return v ? 'WAHR' : 'FALSCH';
    if (typeof v === 'number') {
      if (fmt === 'datum') return datumText(v);
      if (fmt === 'pct') return zahlText(v * 100, 1) + ' %';
      if (fmt === 'pct0') return zahlText(v * 100, 0) + ' %';
      if (fmt === 'dez2') return zahlText(v, 2);
      if (fmt === 'dez1') return zahlText(v, 1);
      if (fmt === 'ganz') return zahlText(v, 0);
      return zahlText(v);
    }
    return String(v);
  }

  // ---------- Bezüge verschieben (Kopieren/Ausfüllen)
  const REF_RE = /('(?:[^']|'')+'!|[A-Za-zÄÖÜäöüß_][\wÄÖÜäöüß.]*!)?(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?![\w(])/g;
  function verschieben(roh, dr, dc) {
    if (typeof roh !== 'string' || roh[0] !== '=') return roh;
    let out = '', i = 0; const s = roh;
    // Texte in Anführungszeichen nicht anfassen
    const teile = s.split(/("(?:[^"]|"")*")/);
    for (const t of teile) {
      if (t[0] === '"') { out += t; continue; }
      out += t.replace(REF_RE, (m, bl, d1, sp, d2, z) => {
        let c = SPNR(sp), r = +z - 1;
        if (!d1) c += dc; if (!d2) r += dr;
        if (c < 0 || r < 0) return '#BEZUG!';
        return (bl || '') + d1 + BUCH(c) + d2 + (r + 1);
      });
    }
    void i; return out;
  }

  // ---------- Zerlegen
  function tokens(s) {
    const t = []; let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '"') { let j = i + 1, v = ''; while (j < s.length) { if (s[j] === '"') { if (s[j + 1] === '"') { v += '"'; j += 2; continue; } break; } v += s[j++]; } if (j >= s.length) throw FEHL('#NAME?'); t.push({ t: 'str', v }); i = j + 1; continue; }
      if (ch === "'") { const j = s.indexOf("'!", i + 1); if (j < 0) throw FEHL('#BEZUG!'); t.push({ t: 'blatt', v: s.slice(i + 1, j).replace(/''/g, "'") }); i = j + 2; continue; }
      const zw = /^(<>|<=|>=)/.exec(s.slice(i)); if (zw) { t.push({ t: 'op', v: zw[1] }); i += 2; continue; }
      if ('+-*/^&=<>%'.includes(ch)) { t.push({ t: 'op', v: ch }); i++; continue; }
      if (ch === '(' || ch === ')' || ch === ';' || ch === ':' || ch === ',') { t.push({ t: ch === ',' ? ';' : ch }); i++; continue; }
      const z = /^\d+(,\d+)?(?![A-Za-z])/.exec(s.slice(i)) || /^\d+(\.\d+)?(?![A-Za-z\d])/.exec(s.slice(i));
      if (z && !/^\d+:/.test(s.slice(i))) { t.push({ t: 'num', v: +z[0].replace(',', '.') }); i += z[0].length; continue; }
      const w = /^[A-Za-zÄÖÜäöüß_$][\wÄÖÜäöüß.$]*/.exec(s.slice(i)) || /^\d+/.exec(s.slice(i));
      if (w) {
        i += w[0].length;
        if (s[i] === '!') { t.push({ t: 'blatt', v: w[0] }); i++; continue; }
        t.push({ t: 'wort', v: w[0] }); continue;
      }
      throw FEHL('#NAME?');
    }
    return t;
  }
  function parse(s) {
    const T = tokens(s); let p = 0;
    const sieh = () => T[p]; const nimm = () => T[p++];
    const opIst = (...o) => sieh() && sieh().t === 'op' && o.includes(sieh().v);
    function vergleich() { let a = verkettung(); while (opIst('=', '<>', '<', '>', '<=', '>=')) { const o = nimm().v; a = { k: 'bin', o, a, b: verkettung() }; } return a; }
    function verkettung() { let a = summe(); while (opIst('&')) { nimm(); a = { k: 'bin', o: '&', a, b: summe() }; } return a; }
    function summe() { let a = produkt(); while (opIst('+', '-')) { const o = nimm().v; a = { k: 'bin', o, a, b: produkt() }; } return a; }
    function produkt() { let a = potenz(); while (opIst('*', '/')) { const o = nimm().v; a = { k: 'bin', o, a, b: potenz() }; } return a; }
    function potenz() { let a = einstellig(); while (opIst('^')) { nimm(); a = { k: 'bin', o: '^', a, b: einstellig() }; } return a; }
    function einstellig() { if (opIst('-')) { nimm(); return { k: 'neg', a: einstellig() }; } if (opIst('+')) { nimm(); return einstellig(); } let a = atom(); while (opIst('%')) { nimm(); a = { k: 'bin', o: '/', a, b: { k: 'z', v: 100 } }; } return a; }
    function ref(blatt) {
      const x = nimm(); if (!x || (x.t !== 'wort' && x.t !== 'num')) throw FEHL('#BEZUG!');
      const v = x.t === 'num' ? String(x.v) : x.v;
      if (sieh() && sieh().t === ':') {
        nimm(); const y = nimm(); const v2 = y.t === 'num' ? String(y.v) : y.v;
        const a = adr(v), b = adr(v2);
        if (a && b) return { k: 'ber', blatt, c1: Math.min(a.c, b.c), r1: Math.min(a.r, b.r), c2: Math.max(a.c, b.c), r2: Math.max(a.r, b.r) };
        const sa = /^\$?([A-Za-z]{1,3})$/.exec(v), sb = /^\$?([A-Za-z]{1,3})$/.exec(v2);
        if (sa && sb) { const c1 = SPNR(sa[1]), c2 = SPNR(sb[1]); return { k: 'ber', blatt, c1: Math.min(c1, c2), c2: Math.max(c1, c2), r1: 0, r2: -1 }; }
        throw FEHL('#BEZUG!');
      }
      const a = adr(v); if (a) return { k: 'zel', blatt, c: a.c, r: a.r };
      return { k: 'name', v, blatt };
    }
    function atom() {
      const x = sieh(); if (!x) throw FEHL('#NAME?');
      if (x.t === 'num') { if (T[p + 1] && T[p + 1].t === ':') return ref(null); nimm(); return { k: 'z', v: x.v }; }
      if (x.t === 'str') { nimm(); return { k: 's', v: x.v }; }
      if (x.t === '(') { nimm(); const a = vergleich(); if (!sieh() || nimm().t !== ')') throw FEHL('#NAME?'); return a; }
      if (x.t === 'blatt') { nimm(); return ref(x.v); }
      if (x.t === 'wort') {
        if (T[p + 1] && T[p + 1].t === '(') {
          nimm(); nimm(); const args = [];
          if (sieh() && sieh().t === ')') { nimm(); return { k: 'fn', n: x.v.toUpperCase(), args }; }
          for (; ;) { if (sieh() && (sieh().t === ';' || sieh().t === ')')) args.push({ k: 'leer' }); else args.push(vergleich()); const y = nimm(); if (!y) throw FEHL('#NAME?'); if (y.t === ')') break; if (y.t !== ';') throw FEHL('#NAME?'); }
          return { k: 'fn', n: x.v.toUpperCase(), args };
        }
        if (/^wahr$|^true$/i.test(x.v)) { nimm(); return { k: 'b', v: true }; }
        if (/^falsch$|^false$/i.test(x.v)) { nimm(); return { k: 'b', v: false }; }
        return ref(null);
      }
      throw FEHL('#NAME?');
    }
    const baum = vergleich(); if (p < T.length) throw FEHL('#NAME?');
    return baum;
  }

  // ---------- Hilfen für Werte
  const alsZahl = v => { if (istF(v)) throw v; if (v == null || v === '') return 0; if (typeof v === 'number') return v; if (typeof v === 'boolean') return v ? 1 : 0; const z = zahlAus(v); if (z == null) throw FEHL('#WERT!'); return z; };
  const alsText = v => { if (istF(v)) throw v; if (v == null) return ''; if (typeof v === 'boolean') return v ? 'WAHR' : 'FALSCH'; if (typeof v === 'number') return anzeige(v); return String(v); };
  const alsBool = v => { if (istF(v)) throw v; if (typeof v === 'boolean') return v; if (typeof v === 'number') return v !== 0; if (v == null || v === '') return false; if (/^wahr$/i.test(v)) return true; if (/^falsch$/i.test(v)) return false; throw FEHL('#WERT!'); };
  const flach = a => a && a.ber ? a.ber.flat() : [a];
  function vergl(a, b, o) {
    let x = a, y = b;
    if (x == null) x = typeof y === 'number' ? 0 : typeof y === 'boolean' ? false : '';
    if (y == null) y = typeof x === 'number' ? 0 : typeof x === 'boolean' ? false : '';
    let c;
    if (typeof x === 'number' && typeof y === 'number') c = x - y;
    else if (typeof x === 'string' && typeof y === 'string') c = x.toLowerCase().localeCompare(y.toLowerCase(), 'de');
    else { const r = v => typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2; c = r(x) - r(y); }
    return { '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[o];
  }
  // Kriterium wie in ZÄHLENWENN: ">5", "<>Entfall", "Mathe*", 3
  function kriterium(k) {
    if (istF(k)) throw k;
    if (typeof k === 'number' || typeof k === 'boolean') return v => typeof v === typeof k ? v === k : (typeof k === 'number' && zahlAus(v) === k && typeof v === 'string' && v.trim() !== '');
    const s = String(k == null ? '' : k);
    const m = /^(<>|<=|>=|=|<|>)?(.*)$/s.exec(s); const o = m[1] || '='; const rest = m[2];
    const z = rest.trim() === '' ? null : zahlAus(rest);
    if (z != null) return v => typeof v === 'number' ? vergl(v, z, o) : o === '<>';
    if (o === '=' || o === '<>') {
      if (rest === '') return o === '=' ? v => v == null || v === '' : v => !(v == null || v === '');
      const re = new RegExp('^' + rest.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/~\*/g, '\u0001').replace(/~\?/g, '\u0002').replace(/\*/g, '.*').replace(/\?/g, '.').replace(/\u0001/g, '\\*').replace(/\u0002/g, '\\?') + '$', 'is');
      return o === '=' ? v => v != null && typeof v !== 'number' && re.test(alsText(v)) : v => !(v != null && typeof v !== 'number' && re.test(alsText(v)));
    }
    return v => typeof v === 'string' && vergl(v, rest, o);
  }
  const rund = (x, n, art) => { const f = Math.pow(10, n); const y = x * f; const r = art === 'ab' ? Math.trunc(y) : art === 'auf' ? (y < 0 ? Math.floor(y) : Math.ceil(y)) : Math.sign(y) * Math.round(Math.abs(y) + 1e-9); return r / f; };

  // ---------- Funktionen (deutsche Namen, englische als Zweitname)
  const zahlen = args => { const out = []; for (const a of args) for (const v of flach(a)) { if (istF(v)) throw v; if (a && a.ber) { if (typeof v === 'number') out.push(v); } else out.push(alsZahl(v)); } return out; };
  function wennS(args, mitWert) {
    const off = mitWert ? 1 : 0; const paare = [];
    for (let i = off; i < args.length; i += 2) { const b = args[i]; if (!b || !b.ber) throw FEHL('#WERT!'); paare.push([b.ber, kriterium(args[i + 1])]); }
    const h = paare[0][0].length, w = paare[0][0][0] ? paare[0][0][0].length : 0;
    for (const [b] of paare) if (b.length !== h || (b[0] ? b[0].length : 0) !== w) throw FEHL('#WERT!');
    const treffer = [];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (paare.every(([b, f]) => f(b[r][c]))) treffer.push([r, c]);
    return treffer;
  }
  const FN = {
    SUMME: args => zahlen(args).reduce((a, b) => a + b, 0),
    PRODUKT: args => zahlen(args).reduce((a, b) => a * b, 1),
    MITTELWERT: args => { const z = zahlen(args); if (!z.length) throw FEHL('#DIV/0!'); return z.reduce((a, b) => a + b, 0) / z.length; },
    MEDIAN: args => { const z = zahlen(args).sort((a, b) => a - b); if (!z.length) throw FEHL('#ZAHL!'); const m = z.length >> 1; return z.length % 2 ? z[m] : (z[m - 1] + z[m]) / 2; },
    MIN: args => { const z = zahlen(args); return z.length ? Math.min(...z) : 0; },
    MAX: args => { const z = zahlen(args); return z.length ? Math.max(...z) : 0; },
    ANZAHL: args => { let n = 0; for (const a of args) for (const v of flach(a)) if (typeof v === 'number' || (!(a && a.ber) && zahlAus(v) != null)) n++; return n; },
    ANZAHL2: args => { let n = 0; for (const a of args) for (const v of flach(a)) if (v != null && v !== '') n++; return n; },
    ANZAHLLEEREZELLEN: args => { let n = 0; for (const v of flach(args[0])) if (v == null || v === '') n++; return n; },
    'ZÄHLENWENN': args => { if (!args[0] || !args[0].ber) throw FEHL('#WERT!'); const f = kriterium(args[1]); return flach(args[0]).filter(f).length; },
    'ZÄHLENWENNS': args => wennS(args, false).length,
    SUMMEWENN: args => { const b = args[0]; if (!b || !b.ber) throw FEHL('#WERT!'); const s = args[2] && args[2].ber ? args[2].ber : b.ber; const f = kriterium(args[1]); let x = 0; b.ber.forEach((z, r) => z.forEach((v, c) => { if (f(v)) { const w = s[r] && s[r][c]; if (typeof w === 'number') x += w; } })); return x; },
    SUMMEWENNS: args => { const s = args[0]; if (!s || !s.ber) throw FEHL('#WERT!'); let x = 0; for (const [r, c] of wennS(args, true)) { const w = s.ber[r] && s.ber[r][c]; if (typeof w === 'number') x += w; } return x; },
    MITTELWERTWENN: args => { const b = args[0]; if (!b || !b.ber) throw FEHL('#WERT!'); const s = args[2] && args[2].ber ? args[2].ber : b.ber; const f = kriterium(args[1]); let x = 0, n = 0; b.ber.forEach((z, r) => z.forEach((v, c) => { if (f(v)) { const w = s[r] && s[r][c]; if (typeof w === 'number') { x += w; n++; } } })); if (!n) throw FEHL('#DIV/0!'); return x / n; },
    MITTELWERTWENNS: args => { const s = args[0]; if (!s || !s.ber) throw FEHL('#WERT!'); let x = 0, n = 0; for (const [r, c] of wennS(args, true)) { const w = s.ber[r] && s.ber[r][c]; if (typeof w === 'number') { x += w; n++; } } if (!n) throw FEHL('#DIV/0!'); return x / n; },
    RUNDEN: args => rund(alsZahl(args[0]), alsZahl(args[1] ?? 0)),
    ABRUNDEN: args => rund(alsZahl(args[0]), alsZahl(args[1] ?? 0), 'ab'),
    AUFRUNDEN: args => rund(alsZahl(args[0]), alsZahl(args[1] ?? 0), 'auf'),
    GANZZAHL: args => Math.floor(alsZahl(args[0])),
    ABS: args => Math.abs(alsZahl(args[0])),
    REST: args => { const b = alsZahl(args[1]); if (!b) throw FEHL('#DIV/0!'); const a = alsZahl(args[0]); return a - b * Math.floor(a / b); },
    'LÄNGE': args => alsText(args[0]).length,
    VERKETTEN: args => args.map(a => flach(a).map(alsText).join('')).join(''),
    LINKS: args => alsText(args[0]).slice(0, args[1] == null ? 1 : alsZahl(args[1])),
    RECHTS: args => { const s = alsText(args[0]); const n = args[1] == null ? 1 : alsZahl(args[1]); return n ? s.slice(-n) : ''; },
    'GROSS': args => alsText(args[0]).toUpperCase(),
    KLEIN: args => alsText(args[0]).toLowerCase(),
    'GLÄTTEN': args => alsText(args[0]).trim().replace(/\s+/g, ' '),
    TAG: args => zahlZuDatum(alsZahl(args[0])).t,
    MONAT: args => zahlZuDatum(alsZahl(args[0])).m,
    JAHR: args => zahlZuDatum(alsZahl(args[0])).j,
    DATUM: args => datumZuZahl(alsZahl(args[2]), alsZahl(args[1]), alsZahl(args[0])),
    ISTLEER: args => args[0] == null || args[0] === '',
    ISTZAHL: args => typeof args[0] === 'number',
    ISTFEHLER: args => istF(args[0]),
    UND: args => args.every(a => flach(a).every(alsBool)),
    ODER: args => args.some(a => flach(a).some(alsBool)),
    NICHT: args => !alsBool(args[0]),
  };
  // Funktionen, die Fehler selbst behandeln oder Argumente faul auswerten
  const FAUL = {
    WENN: (args, ev) => { const b = alsBool(einzel(ev(args[0]))); const x = b ? args[1] : args[2]; if (!x || x.k === 'leer') return b ? (args.length > 1 ? 0 : true) : false; return einzel(ev(x)); },
    WENNFEHLER: (args, ev) => { let v; try { v = einzel(ev(args[0])); } catch (e) { if (istF(e)) v = e; else throw e; } return istF(v) ? einzel(ev(args[1])) : v; },
    ISTFEHLER: (args, ev) => { try { return istF(einzel(ev(args[0]))); } catch (e) { if (istF(e)) return true; throw e; } },
    SVERWEIS: (args, ev) => {
      const such = einzel(ev(args[0])); const m = ev(args[1]); if (!m || !m.ber) throw FEHL('#WERT!');
      const sp = alsZahl(einzel(ev(args[2]))); if (sp < 1 || !m.ber[0] || sp > m.ber[0].length) throw FEHL('#BEZUG!');
      const genau = args[3] && args[3].k !== 'leer' ? !alsBool(einzel(ev(args[3]))) : false;
      if (genau) { const f = kriterium(typeof such === 'string' ? '=' + such : such); const z = m.ber.find(zz => typeof such === 'number' ? zz[0] === such : f(zz[0])); if (!z) throw FEHL('#NV'); return z[sp - 1]; }
      let tr = null; for (const z of m.ber) { if (z[0] == null) continue; if (vergl(z[0], such, '<=')) tr = z; else break; } if (!tr) throw FEHL('#NV'); return tr[sp - 1];
    },
    HEUTE: () => Formel.heute != null ? Formel.heute : datumZuZahl(new Date().getDate(), new Date().getMonth() + 1, new Date().getFullYear()),
  };
  const ALIAS = { SUM: 'SUMME', AVERAGE: 'MITTELWERT', COUNT: 'ANZAHL', COUNTA: 'ANZAHL2', COUNTBLANK: 'ANZAHLLEEREZELLEN', COUNTIF: 'ZÄHLENWENN', COUNTIFS: 'ZÄHLENWENNS', ZAEHLENWENN: 'ZÄHLENWENN', ZAEHLENWENNS: 'ZÄHLENWENNS', SUMIF: 'SUMMEWENN', SUMIFS: 'SUMMEWENNS', AVERAGEIF: 'MITTELWERTWENN', AVERAGEIFS: 'MITTELWERTWENNS', IF: 'WENN', IFERROR: 'WENNFEHLER', AND: 'UND', OR: 'ODER', NOT: 'NICHT', ROUND: 'RUNDEN', ROUNDDOWN: 'ABRUNDEN', ROUNDUP: 'AUFRUNDEN', INT: 'GANZZAHL', MOD: 'REST', LEN: 'LÄNGE', LAENGE: 'LÄNGE', CONCATENATE: 'VERKETTEN', CONCAT: 'VERKETTEN', LEFT: 'LINKS', RIGHT: 'RECHTS', UPPER: 'GROSS', LOWER: 'KLEIN', TRIM: 'GLÄTTEN', GLAETTEN: 'GLÄTTEN', DAY: 'TAG', MONTH: 'MONAT', YEAR: 'JAHR', DATE: 'DATUM', ISBLANK: 'ISTLEER', ISNUMBER: 'ISTZAHL', ISERROR: 'ISTFEHLER', VLOOKUP: 'SVERWEIS', TODAY: 'HEUTE', PRODUCT: 'PRODUKT' };
  const FUNKTIONEN = [...Object.keys(FN), ...Object.keys(FAUL)].filter((x, i, a) => a.indexOf(x) === i).sort((a, b) => a.localeCompare(b, 'de'));
  const einzel = v => { if (v && v.ber) { const r = v.ber[0] && v.ber[0][0]; return r === undefined ? null : r; } return v; };

  // ---------- Arbeitsmappe: { blaetter: [{ name, z: { A1: roh }, fmt: { A1: 'pct' } }] }
  class Mappe {
    constructor(m) { this.m = m; this.cache = new Map(); this.baeume = new Map(); this.laeuft = new Set(); }
    neu() { this.cache.clear(); }
    blattNr(n) { if (n == null) return null; const i = this.m.blaetter.findIndex(b => b.name.toLowerCase() === n.toLowerCase()); if (i < 0) throw FEHL('#BEZUG!'); return i; }
    maxZeile(b) { const bl = this.m.blaetter[b]; if (bl._max != null) return bl._max; let m = -1; for (const k of Object.keys(bl.z)) { const a = adr(k); if (a && a.r > m) m = a.r; } bl._max = m; return m; }
    geaendert() { for (const b of this.m.blaetter) delete b._max; this.cache.clear(); }
    roh(b, c, r) { const bl = this.m.blaetter[b]; return bl ? bl.z[name(c, r)] : undefined; }
    wert(b, c, r) {
      const k = b + ':' + c + ':' + r; if (this.cache.has(k)) return this.cache.get(k);
      const roh = this.roh(b, c, r); const d = deute(roh); let v;
      if (d.formel) {
        if (this.laeuft.has(k)) return FEHL('#ZIRKEL!');
        this.laeuft.add(k);
        try { let baum = this.baeume.get(d.formel); if (!baum) { try { baum = parse(d.formel.slice(1)); } catch (e) { baum = { k: 'fehler', e: istF(e) ? e : FEHL('#NAME?') }; } this.baeume.set(d.formel, baum); } v = einzel(this.rechne(baum, b)); if (v == null) v = 0; }
        catch (e) { if (istF(e)) v = e; else throw e; }
        finally { this.laeuft.delete(k); }
      } else v = d.v;
      this.cache.set(k, v); return v;
    }
    format(b, c, r) { const bl = this.m.blaetter[b]; const f = bl && bl.fmt && bl.fmt[name(c, r)]; if (f) return f; const d = deute(this.roh(b, c, r)); if (d.fmt) return d.fmt; if (d.formel) return this.formelFormat(b, d.formel); return null; }
    formelFormat(b, f) { // Datum übernehmen, wenn die Formel nur auf Datumszellen verweist (z. B. =A2)
      const m = /^=\$?([A-Z]{1,3})\$?(\d+)$/.exec(f.toUpperCase()); if (!m) return null; const a = adr(m[1] + m[2]); return a ? this.format(b, a.c, a.r) : null;
    }
    rechne(n, b) {
      switch (n.k) {
        case 'z': case 's': case 'b': return n.v;
        case 'leer': return null;
        case 'fehler': throw n.e;
        case 'neg': return -alsZahl(einzel(this.rechne(n.a, b)));
        case 'zel': { const bb = n.blatt ? this.blattNr(n.blatt) : b; const v = this.wert(bb, n.c, n.r); if (istF(v)) throw v; return v; }
        case 'ber': {
          const bb = n.blatt ? this.blattNr(n.blatt) : b; const r2 = n.r2 < 0 ? this.maxZeile(bb) : n.r2;
          if ((r2 - n.r1 + 1) * (n.c2 - n.c1 + 1) > 200000) throw FEHL('#ZAHL!');
          const ber = []; for (let r = n.r1; r <= r2; r++) { const z = []; for (let c = n.c1; c <= n.c2; c++) z.push(this.wert(bb, c, r)); ber.push(z); }
          if (!ber.length) ber.push(Array(n.c2 - n.c1 + 1).fill(null));
          return { ber };
        }
        case 'name': throw FEHL('#NAME?');
        case 'bin': {
          const a = einzel(this.rechne(n.a, b)), c = einzel(this.rechne(n.b, b));
          if (istF(a)) throw a; if (istF(c)) throw c;
          switch (n.o) {
            case '+': return alsZahl(a) + alsZahl(c);
            case '-': return alsZahl(a) - alsZahl(c);
            case '*': return alsZahl(a) * alsZahl(c);
            case '/': { const d = alsZahl(c); if (d === 0) throw FEHL('#DIV/0!'); return alsZahl(a) / d; }
            case '^': return Math.pow(alsZahl(a), alsZahl(c));
            case '&': return alsText(a) + alsText(c);
            default: return vergl(a, c, n.o);
          }
        }
        case 'fn': {
          const nm = ALIAS[n.n] || n.n;
          if (FAUL[nm]) return FAUL[nm](n.args, x => this.rechne(x, b));
          const f = FN[nm]; if (!f) throw FEHL('#NAME?');
          const args = n.args.map(a => { const v = this.rechne(a, b); return v; });
          for (const a of args) if (istF(a)) throw a;
          return f(args);
        }
      }
      throw FEHL('#NAME?');
    }
    // Alle Werte eines Blatts als Text-Raster (für die Prüfung von Auswertungen)
    raster(b) {
      const bl = this.m.blaetter[b]; let mr = -1, mc = -1;
      for (const k of Object.keys(bl.z)) { const a = adr(k); if (a) { mr = Math.max(mr, a.r); mc = Math.max(mc, a.c); } }
      const out = []; for (let r = 0; r <= mr; r++) { const z = []; for (let c = 0; c <= mc; c++) z.push(this.wert(b, c, r)); out.push(z); }
      return out;
    }
  }

  const Formel = { Mappe, deute, anzeige, verschieben, adr, name, BUCH, SPNR, zahlAus, datumText, datumZuZahl, zahlZuDatum, kriterium, FUNKTIONEN, istF, parse, heute: null };
  if (typeof module !== 'undefined' && module.exports) module.exports = Formel;
  g.Formel = Formel;
})(typeof globalThis !== 'undefined' ? globalThis : this);
