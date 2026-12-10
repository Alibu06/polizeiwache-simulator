// Outlook (neu, dunkel) wie das neue Outlook für Windows: Kopfzeile mit Suche, App-Leiste, vereinfachtes Menüband,
// Favoriten/Ordner, Relevant/Sonstige, Unterhaltungen als Karten, Antworten im Lesebereich mit Kontakt-Pillen,
// Rechtsklick-Menü (Kategorien, Kennzeichnen, Zurückstellen, Regeln), Entwürfe, Geplant, Kontakte und Kalender.
import { App, api, esc, absatz, av, $ } from '../lib.js';
import { sigHtml, mitSig } from './signatur.js';
import { kontaktKarten } from '../kontakt.js';
import { i } from './ol-icons.js';

const ORD = {
  posteingang: ['Posteingang', 'inbox'], entwuerfe: ['Entwürfe', 'draft'], gesendet: ['Gesendete Elemente', 'send'], geplant: ['Geplant', 'sched'],
  zurueckgestellt: ['Zurückgestellt', 'clock'], geloescht: ['Gelöschte Elemente', 'del'], junk: ['Junk-E-Mail', 'junk'], archiv: ['Archiv', 'arch'],
  notizen: ['Notizen', 'note'], verlauf: ['Unterhaltungsverlauf', 'hist'],
};
const VERSCHIEBBAR = ['posteingang', 'archiv', 'junk', 'geloescht'];
const K_WT = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const BASIS = Date.UTC(2026, 7, 31);
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const KAT_FARBEN = ['#e8a33a', '#e05252', '#56b06a', '#4f9bea', '#b07de0', '#d9cb4a', '#4fc1c1', '#e07fb0', '#8a8f99'];
const norm = b => String(b || '').replace(/^((AW|WG|RE|FW|Fwd?):\s*)+/i, '').trim().toLowerCase();
const kurzVon = n => String(n || '?').replace(/^(Dr\.|Prof\.)\s*/g, '').split(/[\s,()]+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase();
const ANSICHT_STD = { lese: 'rechts', relevant: true, vorschau: true, ordner: true, kompakt: false };
export const grussFormel = duzen => duzen ? 'Viele Grüße\nAleksandar' : 'Mit freundlichen Grüßen';
const ls = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };

export default class Outlook extends App {
  constructor(shell, opt) {
    super(shell); kontaktKarten(this.el, shell);
    this.ordner = 'posteingang'; this.sel = null; this.filter = 'alle'; this.comp = null; this.suche = ''; this.personen = null; this.start = opt;
    this.tab = 'relevant'; this.rtab = 'start'; this.zu = new Set(); this.offen = new Set(); this.menu = null; this.suchOffen = false;
    this.sf = { ordner: 'alle', feld: null, anl: false, datum: 'alle' }; this.ans = { ...ANSICHT_STD, ...ls('ol-ansicht', {}) };
    this.meta = { kategorien: [], regeln: [] }; this.geplant = [];
    this.el.addEventListener('contextmenu', e => this.rechtsklick(e));
    this.el.addEventListener('mousedown', e => {
      if (this.menu && !e.target.closest('.olx-menu') && !e.target.closest('[data-menu]')) { this.menu = null; this.render(); }
      if (this.suchOffen && !e.target.closest('.olx-such') && !e.target.closest('.olx-sd')) { this.suchOffen = false; this.render(); }
      if (this.comp && this.comp.pq && !e.target.closest('.olx-pf') && !e.target.closest('.olx-vk')) { this.comp.pq = null; this.render(); }
    });
  }
  sigKey() { return 'mail'; }
  async aktualisieren() {
    const [d, meta, g] = await Promise.all([api.get('/api/outlook'), api.get('/api/outlookmeta'), api.get('/api/geplant')]);
    this.daten = d; this.meta = meta; this.geplant = g.liste || []; if (!this.ich) this.ich = await api.get('/api/signatur');
    if (this.modus === 'kalender') await this.ladeKalender(true);
    if (this.start) { const o = this.start; this.start = null; this.oeffnen(o); return; }
    this.render();
  }
  oeffnen(opt) {
    if (opt.neu) { this.modus = null; this.neu(opt.neu); return; }
    if (opt.modus === 'kalender') { this.modus = 'kalender'; this.kalVon = null; this.ladeKalender(); return; }
    if (opt.kalender) { this.modus = 'kalender'; this.kalVon = null; this.ladeKalender().then(() => this.neuerTermin(opt.kalender)); return; }
    if (opt.mail) { const m = this.daten && this.daten.find(x => x.id === opt.mail); if (m) { this.modus = null; this.ordner = m.ordner === 'zurueckgestellt' ? 'zurueckgestellt' : m.ordner; this.suche = ''; if (m.ordner === 'posteingang') this.tab = m.sonst && this.ans.relevant ? 'sonstige' : 'relevant'; this.waehle(m.id); return; } }
    this.render();
  }
  ansSetzen(k, v) { this.ans[k] = v; lsSet('ol-ansicht', this.ans); this.render(); }
  katFarbe(n) { const k = this.meta.kategorien.find(x => x.n === n); return k ? k.f : '#8a8f99'; }
  chip(n) { const f = this.katFarbe(n); return `<span class="olx-chip" style="background:${f}2e;color:${f};border-color:${f}55">${esc(n)}</span>`; }

  // ---------- Daten für Liste
  entwuerfe() { return ls('ol-entwuerfe', []); }
  imOrdner(m, o) {
    if (o.startsWith('kat:')) return m.ordner !== 'geloescht' && (m.kat || []).includes(o.slice(4));
    if (o === 'grp:kollegium') return m.ordner !== 'geloescht' && (m.an === 'x:alle' || m.von === 'x:alle');
    if (o === 'grp:leitung') return m.ordner !== 'geloescht' && (['steinbach', 'brueck'].includes(m.von) || ['steinbach', 'brueck'].includes(m.an) || m.von === 'x:wachleitung' || m.an === 'x:wachleitung');
    return m.ordner === o;
  }
  liste() {
    if (!this.daten) return [];
    let l;
    if (this.suche) {
      const q = this.suche.toLowerCase(); const sf = this.sf;
      l = this.daten.filter(m => sf.ordner === 'alle' ? m.ordner !== 'geloescht' : this.imOrdner(m, this.ordner)).filter(m => {
        const von = (m.vonName + ' ' + (m.vonMail || '')).toLowerCase(); const an = ((m.anName || '') + ' ' + (m.cc || []).join(' ')).toLowerCase();
        if (sf.feld === 'von') return von.includes(q); if (sf.feld === 'an') return an.includes(q); if (sf.feld === 'betreff') return m.betreff.toLowerCase().includes(q);
        return (m.betreff + ' ' + von + ' ' + an + ' ' + m.text + ' ' + (m.anh || []).join(' ')).toLowerCase().includes(q);
      });
      if (sf.anl) l = l.filter(m => m.anh && m.anh.length);
      if (sf.datum !== 'alle') { const t = this.shell.stand.zeit; const tage = { heute: 0, woche: 7, monat: 31 }[sf.datum]; l = l.filter(m => m.heute || (tage && t - m.z <= tage * 1440)); }
      return l;
    }
    l = this.daten.filter(m => this.imOrdner(m, this.ordner));
    if (this.ordner === 'posteingang' && this.ans.relevant) l = l.filter(m => this.tab === 'sonstige' ? m.sonst : !m.sonst);
    if (this.filter === 'ungelesen') l = l.filter(m => !m.gelesen);
    if (this.filter === 'flag') l = l.filter(m => m.flag && !m.flag.ok);
    if (this.filter === 'anl') l = l.filter(m => m.anh && m.anh.length);
    if (this.filter === 'mich') l = l.filter(m => !m.cc || !m.cc.length);
    return l;
  }
  zaehl(o) { if (!this.daten) return 0; if (o === 'entwuerfe') return this.entwuerfe().length; if (o === 'geplant') return this.geplant.length; return this.daten.filter(m => this.imOrdner(m, o) && !m.gelesen && (o !== 'posteingang' || !this.ans.relevant || !m.sonst)).length; }

  // ---------- Gesamtaufbau
  render() {
    if (!this.daten) return;
    const k = this.modus === 'kalender', kt = this.modus === 'kontakte';
    const comp = this.comp && !k && !kt;
    const tabs = [['start', 'Start'], ['ansicht', 'Ansicht'], ['hilfe', 'Hilfe']].concat(comp ? [['nachricht', 'Nachricht'], ['einfuegen', 'Einfügen'], ['format', 'Text formatieren'], ['zeichnen', 'Zeichnen'], ['optionen', 'Optionen']] : []);
    if (!comp && !tabs.some(t => t[0] === this.rtab)) this.rtab = 'start';
    const rib = k && this.rtab === 'start' ? `<div class="olx-rib olx-kr">${this.kalRibbon()}</div>` : this.ribbon();
    const cols = k ? `<div class="olx-cols olx-kal">${this.kalenderHtml()}</div>` : kt ? this.kontakteHtml() : `<div class="olx-cols">${this.ans.ordner ? this.ordnerHtml() : ''}${this.listeHtml()}${this.ans.lese === 'aus' && !this.comp ? '' : `<div class="olx-rd" data-s="lesen">${this.leseHtml()}</div>`}</div>`;
    this.zeichne(`<div class="olx ${this.ans.kompakt ? 'kompakt' : ''}" tabindex="-1">
      ${this.kopfHtml()}
      <div class="olx-body">${this.railHtml()}<div class="olx-panel"><div class="olx-tabs">${tabs.map(([v, n]) => `<span class="${this.rtab === v ? 'on' : ''}" data-a="rtab" data-v="${v}">${n}</span>`).join('')}</div>${rib}${cols}</div></div>
      ${this.menu ? this.menuHtml() : ''}${this.suchOffen && this.suche ? this.suchDropdown() : ''}</div>`);
  }
  kopfHtml() {
    const fae = this.daten.filter(m => m.flag && !m.flag.ok && /heute|Überfällig/.test(m.flag.txt)).length;
    return `<div class="olx-top"><div class="olx-lg"><span class="olx-waf" data-a="modus" data-v="mail" title="Apps">${i('grid')}</span><span class="olx-oi">O</span>Outlook</div>
      <div class="olx-such ${this.suchOffen ? 'on' : ''}">${i('search')}<input data-k="suche" placeholder="Suchen" value="${esc(this.suche)}" autocomplete="off">${this.suche ? `<span data-a="sucheWeg" title="Suche beenden">${i('x', null, 16)}</span>` : ''}</div>
      <div class="olx-tr"><span data-a="app" data-v="teams" title="Microsoft Teams">${i('teams')}</span><span data-a="glocke" data-menu title="Benachrichtigungen">${i('bell')}${fae ? `<b class="olx-dot">${fae}</b>` : ''}</span><span data-a="einstellungen" title="Einstellungen">${i('gear')}</span><span class="olx-me" data-karte="MIL">${av('AM', 'MIL')}</span></div></div>`;
  }
  railHtml() {
    const m = this.modus || 'mail';
    const b = (v, ic, t) => `<span class="${m === v ? 'on' : ''}" data-a="modus" data-v="${v}" title="${t}">${i(ic)}</span>`;
    return `<div class="olx-rail">${b('mail', 'mail', 'E-Mail')}${b('kalender', 'cal', 'Kalender')}${b('kontakte', 'ppl', 'Kontakte')}<span data-a="gruppe" data-v="grp:kollegium" title="Gruppen">${i('grp')}</span>
      <span data-a="app" data-v="word" title="Word">${i('word')}</span><span data-a="app" data-v="excel" title="Excel">${i('excel')}</span><span data-a="app" data-v="explorer" title="OneDrive / Dateien">${i('od')}</span><span title="Weitere Apps" style="color:#888">${i('grid')}</span></div>`;
  }

  // ---------- Menüband
  ribbon() {
    const B = (a, ic, t, o = {}) => `<span class="olx-b ${o.on ? 'on' : ''} ${o.dis ? 'dis' : ''} ${o.kl ? 'kl' : ''}" ${a && !o.dis ? `data-a="${a}"` : ''} ${o.v ? `data-v="${esc(o.v)}"` : ''} ${o.menu ? 'data-menu' : ''} title="${esc(o.title || t || '')}">${ic ? i(ic, o.farbe) : ''}${t ? `<span>${t}</span>` : ''}${o.menu ? i('chev', null, 14) : ''}</span>`;
    const sep = '<span class="olx-sep"></span>';
    const c = this.comp; let inner = '';
    if (this.rtab === 'start') inner = `<span class="olx-b olx-pri" data-a="neu">${i('newmail')}<span>Neue E-Mail</span><span class="olx-dd" data-a="rmenu" data-v="neu" data-menu>${i('chev', null, 14)}</span></span>${sep}${B('loeschen', 'del', 'Löschen')}${B('archiv', 'arch', 'Archivieren')}${B('rmenu', 'junk', 'Melden', { v: 'melden', menu: 1 })}${B('rmenu', 'move', 'Verschieben nach', { v: 'verschieben', menu: 1 })}${sep}${B('antworten', 'rep', 'Antworten', { kl: 1 })}${B('allen', 'repa', 'Allen antworten', { kl: 1 })}${B('weiterleiten', 'fwd', 'Weiterleiten', { kl: 1 })}${sep}${B('ungelesen', 'read', 'Ungelesen/Gelesen', { kl: 1 })}${B('rmenu', 'tag', 'Kategorisieren', { v: 'kat', menu: 1 })}${B('rmenu', 'flag', 'Kennzeichnen', { v: 'flag', menu: 1 })}${B('rmenu', 'more', '', { v: 'weitere', title: 'Weitere Optionen' })}`;
    if (this.rtab === 'ansicht') inner = `${B('einstellungen', 'gear', 'Ansichtseinstellungen')}${sep}${B('rmenu', 'layout', 'Layout', { v: 'layout', menu: 1 })}${B('ans', 'inbox', 'Relevanter Posteingang', { v: 'relevant', on: this.ans.relevant })}${B('ans', 'eye', 'Nachrichtenvorschau', { v: 'vorschau', on: this.ans.vorschau })}${B('ans', 'fold', 'Ordnerbereich', { v: 'ordner', on: this.ans.ordner })}${B('ans', 'filt', 'Kompakt', { v: 'kompakt', on: this.ans.kompakt })}${sep}${B('zuklappen', 'up', 'Alle zuklappen')}${B('aufklappen', 'chev', 'Alle aufklappen')}${sep}${B('alleGelesen', 'check', 'Alle als gelesen markieren')}`;
    if (this.rtab === 'hilfe') inner = `${B('hilfe', 'info', 'Hilfe')}${B('tasten', 'key', 'Tastenkombinationen')}${B('neues', 'sum', 'Neuigkeiten')}`;
    if (this.rtab === 'nachricht' && c) inner = `${B('rmenu', 'clip', 'Datei anfügen', { v: 'anfuegen', menu: 1 })}${B('rmenu', 'sig', 'Signatur', { v: 'signatur', menu: 1 })}${sep}${B('', 'bold', '', { dis: 1, title: 'Fett (im Nur-Text-Format nicht verfügbar)' })}${B('', 'ital', '', { dis: 1, title: 'Kursiv (Nur-Text)' })}${B('', 'und', '', { dis: 1, title: 'Unterstrichen (Nur-Text)' })}${B('', '', '<b style="color:#e05252">A</b>', { dis: 1, title: 'Schriftfarbe (Nur-Text)' })}${B('liste', 'list', '', { title: 'Aufzählung einfügen' })}${sep}${B('', 'link', 'Link', { dis: 1 })}${B('', 'img', 'Bild', { dis: 1 })}${B('rmenu', 'tag', 'Kategorisieren', { v: 'compkat', menu: 1 })}${B('compWichtig', 'imp', 'Wichtigkeit hoch', { on: c.wichtig })}${B('compLese', 'read', 'Lesebestätigung', { on: c.lese })}`;
    if (this.rtab === 'einfuegen' && c) inner = `${B('rmenu', 'clip', 'Datei anfügen', { v: 'anfuegen', menu: 1 })}${B('', 'table', 'Tabelle', { dis: 1 })}${B('', 'img', 'Bilder', { dis: 1 })}${B('', 'link', 'Link', { dis: 1 })}${sep}${B('rmenu', 'sig', 'Signatur', { v: 'signatur', menu: 1 })}${B('datumEinf', 'datum', 'Datum und Uhrzeit')}${B('liste', 'list', 'Aufzählung')}`;
    if (this.rtab === 'format' && c) inner = `<span class="olx-hint">${i('info')}Diese Nachricht hat das Format <b>Nur-Text</b>. Schriftarten, Farben und Formatierungen stehen nicht zur Verfügung.</span>`;
    if (this.rtab === 'zeichnen' && c) inner = `<span class="olx-hint">${i('pen')}Zeichnen ist im Nur-Text-Format nicht verfügbar.</span>`;
    if (this.rtab === 'optionen' && c) inner = `${B('compWichtig', 'imp', 'Wichtigkeit hoch', { on: c.wichtig })}${B('compLese', 'read', 'Lesebestätigung anfordern', { on: c.lese })}${sep}${B('planen', 'sched', 'Senden planen', { v: c.modus === 'neu' ? 'neu' : '' })}${sep}${B('', 'nm', 'Format: Nur-Text', { on: 1, dis: 1 })}`;
    return `<div class="olx-rib">${inner}<span class="olx-b" style="margin-left:auto" title="Menüband">${i('chev')}</span></div>`;
  }

  // ---------- Ordnerbereich
  ordnerHtml() {
    const o = this.suche ? null : this.ordner;
    const f = (k, n, ic, ein, farbe) => { const z = this.zaehl(k); const klammer = k === 'entwuerfe' || k === 'geplant' || k === 'junk';
      return `<div class="olx-f ${ein ? 'in' : ''} ${k === o ? 'on' : ''}" data-a="ordner" data-v="${esc(k)}">${i(ic, farbe)}<span class="ell">${esc(n)}</span>${z ? (klammer ? `<em>[${z}]</em>` : `<b>${z}</b>`) : ''}</div>`; };
    const zur = this.daten.some(m => m.ordner === 'zurueckgestellt');
    const kats = this.meta.kategorien.filter(k => this.favKat().includes(k.n));
    return `<div class="olx-fo" data-s="ordner"><div class="olx-fh" data-a="fz" data-v="fav">${i(this.zu.has('fav') ? 'chevr' : 'chev')}Favoriten</div>
      ${this.zu.has('fav') ? '' : f('posteingang', 'Posteingang', 'inbox') + f('gesendet', 'Gesendete Elemente', 'send') + f('entwuerfe', 'Entwürfe', 'draft') + kats.map(k => f('kat:' + k.n, 'Kategorie: ' + k.n, 'tag', false, k.f)).join('')}
      <div class="olx-fh" data-a="fz" data-v="konto">${i(this.zu.has('konto') ? 'chevr' : 'chev')}<span class="ell">aleksandar.milovanovic@polizei.nrw.de</span></div>
      ${this.zu.has('konto') ? '' : ['posteingang', 'entwuerfe', 'gesendet', 'geplant'].concat(zur ? ['zurueckgestellt'] : []).concat(['geloescht', 'junk', 'archiv', 'notizen', 'verlauf']).map(k => f(k, ORD[k][0], ORD[k][1], true)).join('') + `<div class="olx-f in olx-lnk" data-a="neuerOrdner">Neuer Ordner</div>`}
      <div class="olx-fh" data-a="fz" data-v="grp">${i(this.zu.has('grp') ? 'chevr' : 'chev')}Gruppen</div>
      ${this.zu.has('grp') ? '' : f('grp:leitung', 'Wachleitung PW Siegburg', 'grp', true) + f('grp:kollegium', 'Alle PW Siegburg', 'grp', true)}
      <div class="olx-fh olx-lnk" data-a="kontoHinzu">Konto hinzufügen</div></div>`;
  }
  favKat() { return ls('ol-favkat', ['Krankmeldung']); }

  // ---------- Nachrichtenliste
  ordnerName() { const o = this.ordner; if (o.startsWith('kat:')) return 'Kategorie: ' + o.slice(4); if (o === 'grp:kollegium') return 'Alle PW Siegburg'; if (o === 'grp:leitung') return 'Wachleitung PW Siegburg'; return ORD[o] ? ORD[o][0] : o; }
  listeHtml() {
    const o = this.ordner;
    let kopf;
    if (this.suche) {
      const c = (k, t, on) => `<span class="olx-sc ${on ? 'on' : ''}" data-a="sf" data-v="${k}">${t}</span>`;
      kopf = `<div class="olx-lh">${i('search')}<span>Suchergebnisse</span><span class="olx-lic"><span data-a="sucheWeg" title="Suche beenden">${i('x')}</span></span></div><div class="olx-scs">${c('ordner', this.sf.ordner === 'alle' ? 'Alle Ordner' : 'Aktueller Ordner', 0)}${c('anl', 'Hat Anlagen', this.sf.anl)}${this.sf.feld ? c('feld', { von: 'Von', an: 'An', betreff: 'Betreff' }[this.sf.feld] + ' ✕', 1) : ''}${this.sf.datum !== 'alle' ? c('datum', { heute: 'Heute', woche: 'Letzte 7 Tage', monat: 'Letzte 31 Tage' }[this.sf.datum] + ' ✕', 1) : ''}</div>`;
    } else {
      const rel = o === 'posteingang' && this.ans.relevant;
      kopf = `<div class="olx-lh"><span data-a="favStern" title="Zu Favoriten">${i('star')}</span><span class="ell">${esc(this.ordnerName())}</span><span class="olx-lic"><span data-a="alleGelesen" title="Alle als gelesen markieren">${i('sel')}</span><span data-a="rmenu" data-v="filter" data-menu title="Filter" class="${this.filter !== 'alle' ? 'on' : ''}">${i('filt')}</span></span></div>${rel ? `<div class="olx-lt"><span class="${this.tab === 'relevant' ? 'on' : ''}" data-a="tab" data-v="relevant">Relevant</span><span class="${this.tab === 'sonstige' ? 'on' : ''}" data-a="tab" data-v="sonstige">Sonstige${this.sonstNeu() ? ` <b>${this.sonstNeu()}</b>` : ''}</span></div>` : '<div class="olx-lt olx-lt0"></div>'}`;
    }
    let items = '';
    if (!this.suche && o === 'entwuerfe') items = this.entwuerfe().slice().reverse().map(d => this.itemHtml({ id: 'd' + d.dId, entwurf: d, vonName: '[Entwurf] ' + ((d.an || [])[0] ? d.an.map(p => p.name).join('; ') : '(kein Empfänger)'), betreff: d.betreff || '(kein Betreff)', text: d.text || '', zeit: d.gespeichert || '', gelesen: true, kurz: 'AM', von: 'MIL' })).join('');
    else if (!this.suche && o === 'geplant') items = this.geplant.map(g => this.itemHtml({ id: 'g' + g.id, geplant: g, vonName: this.personName(g.an), betreff: g.betreff || (g.typ === 'mail_antwort' ? 'Antwort' : '(kein Betreff)'), text: g.text || '', zeit: zeitText(g.z), gelesen: true, kurz: kurzVon(this.personName(g.an)), von: g.an })).join('');
    else {
      const l = this.liste(); const pins = l.filter(m => m.pin && !this.suche); const rest = l.filter(m => !m.pin || this.suche);
      const grpN = m => m.heute ? 'Heute' : m.gestern ? 'Gestern' : (this.shell.stand.zeit - m.z < 7 * 1440 ? 'Diese Woche' : 'Älter');
      const gruppen = []; if (pins.length) gruppen.push(['Angeheftet', pins]);
      for (const m of rest) { const g = grpN(m); const last = gruppen[gruppen.length - 1]; if (last && last[0] === g) last[1].push(m); else gruppen.push([g, [m]]); }
      items = gruppen.map(([g, ms]) => `<div class="olx-gr" data-a="gz" data-v="${g}">${i(this.zu.has('g:' + g) ? 'chevr' : 'chev')}${g}</div>${this.zu.has('g:' + g) ? '' : ms.map(m => this.itemHtml(m)).join('')}`).join('');
    }
    const leer = this.suche ? 'Keine Ergebnisse. Versuchen Sie andere Suchbegriffe oder Filter.' : o === 'entwuerfe' ? 'Keine Entwürfe.' : o === 'geplant' ? 'Keine geplanten Nachrichten.' : o === 'notizen' ? 'Keine Notizen.' : o === 'verlauf' ? 'Kein Unterhaltungsverlauf.' : this.filter !== 'alle' ? 'Keine Elemente für diesen Filter.' : 'Hier ist nichts.';
    return `<div class="olx-lst">${kopf}<div class="olx-ls" data-s="liste">${items || `<div class="olx-leer2">${leer}</div>`}</div></div>`;
  }
  sonstNeu() { return this.daten.filter(m => m.ordner === 'posteingang' && m.sonst && !m.gelesen).length; }
  personName(k) { const p = (this.personen || []).find(x => x.key === k); if (p) return p.name; const m = this.daten.find(x => x.von === k); return m ? m.vonName : (k || ''); }
  itemHtml(m) {
    const gesendet = m.ordner === 'gesendet';
    const wer = gesendet ? (m.anName || '') : m.vonName;
    const zeit = m.geplant || m.entwurf ? m.zeit : m.heute ? m.zeit : `${m.wt} ${m.datum.slice(0, 5)}`;
    const icons = [m.wichtig ? i('imp') : '', m.anh && m.anh.length ? i('clip') : '', m.beantwortet ? i('rep', '#9aa') : '', m.optionen && m.ordner === 'posteingang' && !m.beantwortet ? '<i class="olx-pt" title="Antwort erwartet"></i>' : '', m.pin ? i('pin', '#9ab') : '', m.flag ? i(m.flag.ok ? 'check' : 'flagf', m.flag.ok ? '#56b06a' : null) : ''].join('');
    const kats = (m.kat || []).map(k => this.chip(k)).join('');
    const sel = String(m.id) === String(this.sel);
    const hov = m.entwurf || m.geplant ? '' : `<div class="olx-hov"><span data-a="hov" data-v="loeschen:${m.id}" title="Löschen">${i('del')}</span><span data-a="hov" data-v="archiv:${m.id}" title="Archivieren">${i('arch')}</span><span data-a="hov" data-v="flag:${m.id}" title="Kennzeichnen">${i(m.flag && !m.flag.ok ? 'flagf' : 'flag')}</span><span data-a="hov" data-v="pin:${m.id}" title="${m.pin ? 'Lösen' : 'Anheften'}">${i('pin')}</span></div>`;
    return `<div class="olx-m ${m.gelesen ? '' : 'u'} ${sel ? 'on' : ''}" data-a="mail" data-v="${m.id}" data-mid="${m.id}">${av(m.kurz || kurzVon(wer), m.von === 'MIL' && gesendet ? m.an : m.von)}<div class="olx-tx"><div class="olx-von"><span class="ell">${esc(wer)}</span><span class="olx-z">${esc(zeit)}</span></div><div class="olx-be"><span class="ell">${esc(m.betreff)}</span><span class="olx-ics">${icons}</span></div>${this.ans.vorschau ? `<div class="olx-vs">${kats}${kats ? ' ' : ''}${esc(String(m.text || '').replace(/\s+/g, ' ').slice(0, 120))}</div>` : kats ? `<div class="olx-vs">${kats}</div>` : ''}</div>${hov}</div>`;
  }

  // ---------- Lesebereich
  leseHtml() {
    if (this.comp && this.comp.modus !== 'antwort' && this.comp.modus !== 'fwd') return this.compHtml(null);
    const sel = String(this.sel || '');
    if (sel.startsWith('g')) return this.geplantHtml(this.geplant.find(g => 'g' + g.id === sel));
    const m = this.daten.find(x => x.id === this.sel);
    if (!m) return `<div class="olx-nix">${i('mail', '#555', 56)}<div>Wählen Sie ein Element aus, um es zu lesen.</div><small>Nichts ausgewählt</small></div>`;
    if (this.comp && this.comp.id === m.id) return this.compHtml(m);
    const conv = this.unterhaltung(m);
    const kats = (m.kat || []).map(k => this.chip(k)).join(' ');
    return `<div class="olx-rh"><span class="ell">${esc(m.betreff)}</span>${kats}<span class="olx-ric"><span data-a="zusammenfassen" title="Zusammenfassung">${i('sum')}</span><span data-a="ctxSel" data-menu title="Weitere Aktionen">${i('more')}</span></span></div>
      ${m.az ? `<div class="ol-az olx-az" data-a="vorgang" data-v="${m.fall}">Vorgang Az. ${esc(m.az)} · in To Do öffnen</div>` : ''}
      ${m.ordner === 'junk' ? `<div class="olx-warn">${i('junk')}Diese Nachricht wurde als Junk-E-Mail eingestuft. Links und Anlagen sind deaktiviert. <span class="olx-lnk" data-a="hov" data-v="posteingang:${m.id}">Kein Junk</span></div>` : ''}
      ${this.zusammenfassung === m.id ? this.zusHtml(conv) : ''}
      ${conv.map(x => this.karte(x, x.id === m.id)).join('')}`;
  }
  unterhaltung(m) {
    const partner = m.von === 'MIL' ? m.an : m.von; const n = norm(m.betreff);
    const l = this.daten.filter(x => x.ordner !== 'geloescht' && norm(x.betreff) === n && (x.von === partner || x.an === partner || x.id === m.id || (m.bezug && x.id === m.bezug)));
    return l.sort((a, b) => a.z - b.z || a.id - b.id);
  }
  zusHtml(conv) {
    const an = conv.filter(x => x.von !== 'MIL'); const ich = conv.filter(x => x.von === 'MIL');
    const erste = an[0] || conv[0]; const satz = String(erste.text).replace(/\s+/g, ' ').replace(/^(Hallo|Guten Tag|Sehr geehrte[^,]*|Liebe[^,]*)[^,]*,\s*/i, '').split(/(?<=[.?!])\s/).slice(0, 2).join(' ');
    return `<div class="olx-sum">${i('sum')}<div><b>Zusammenfassung</b><br>${conv.length} Nachricht${conv.length > 1 ? 'en' : ''} in dieser Unterhaltung, ${an.length} von ${esc(erste.vonName)}${ich.length ? `, ${ich.length} von Ihnen` : ''}. ${esc(satz.slice(0, 260))}${erste.optionen && !erste.beantwortet ? ' <b>Eine Antwort steht noch aus.</b>' : ''}<div class="olx-kl">Die Zusammenfassung kann Fehler enthalten. Lesen Sie die Nachricht selbst.</div></div><span data-a="zusammenfassen">${i('x', null, 16)}</span></div>`;
  }
  karte(m, auf) {
    const ich = m.von === 'MIL'; const key = `${m.id}`;
    const an = ich ? `An: ${esc(m.anName || '')}` : `An: Aleksandar Milovanovic`;
    const cc = m.cc && m.cc.length ? `&nbsp;&nbsp;Cc: ${esc(m.cc.join('; '))}` : '';
    if (!auf && !this.offen.has(key)) return `<div class="olx-card zu" data-a="aufklappen1" data-v="${key}">${av(m.kurz || kurzVon(m.vonName), ich ? 'MIL' : m.von)}<div class="olx-wer"><b>${esc(ich ? 'Aleksandar Milovanovic' : m.vonName)}</b><span class="mu">${an}</span><div class="olx-kz ell">${esc(String(m.text).replace(/\s+/g, ' ').slice(0, 160))}</div></div><span class="olx-dt">${m.wt} ${m.datum.slice(0, 6)} ${m.zeit}</span></div>`;
    const vorschlaege = m.optionen && m.ordner !== 'gesendet' && !this.comp ? `<div class="olx-sg"><div class="mu">Vorgeschlagene Antworten</div><div class="ol-sugg">${m.optionen.map(o => `<span data-a="vorschlag" data-v="${o.id}" data-mid="${m.id}">${esc(o.label)}</span>`).join('')}</div></div>` : '';
    const anh = m.anh && m.anh.length ? `<div class="olx-anh">${m.anh.map((a, k) => `<div data-a="${m.ordner === 'junk' ? '' : 'anhang'}" data-v="${m.id}:${k}" title="Öffnen">${/pdf$/i.test(a) ? i('pdf', null, 22) : /xlsx?$/i.test(a) ? i('xl', null, 22) : i('draft', null, 22)}<span>${esc(a)}</span></div>`).join('')}</div>` : '';
    return `<div class="olx-card" data-mid="${m.id}"><div class="olx-kopf">${av(m.kurz || kurzVon(m.vonName), ich ? 'MIL' : m.von)}<div class="olx-wer"><b><span data-karte="${esc(ich ? 'MIL' : m.von)}" class="kk-link">${esc(ich ? 'Aleksandar Milovanovic' : m.vonName)}</span></b> <span class="mu">&lt;${esc(ich ? 'aleksandar.milovanovic@polizei.nrw.de' : m.vonMail || '')}&gt;</span><br><span class="mu">${an}${cc}</span></div>
      <div class="olx-acts">${ich ? '' : `<span data-a="antworten" data-v="${m.id}" title="Antworten">${i('rep')}</span><span data-a="allen" data-v="${m.id}" title="Allen antworten">${i('repa')}</span>`}<span data-a="weiterleiten" data-v="${m.id}" title="Weiterleiten">${i('fwd')}</span><span data-a="ctxKarte" data-v="${m.id}" data-menu title="Weitere Aktionen">${i('more')}</span><span class="olx-dt" style="margin-left:6px">${m.wt} ${m.datum} ${m.zeit}</span></div></div>
      ${m.flag ? `<div class="olx-fl ${m.flag.ueber ? 'ueber' : ''}">${i(m.flag.ok ? 'check' : 'flagf', m.flag.ok ? '#56b06a' : null, 15)} ${esc(m.flag.txt)}</div>` : ''}${m.wichtig ? `<div class="olx-fl">${i('imp', null, 15)} Diese Nachricht wurde mit hoher Wichtigkeit gesendet.</div>` : ''}
      ${anh}<div class="olx-txt ol-body">${mitSig(m.text, m.sig, absatz)}</div>${vorschlaege}
      ${ich || this.comp ? '' : `<div class="olx-kn"><span data-a="antworten" data-v="${m.id}">${i('rep')}Antworten</span><span data-a="allen" data-v="${m.id}">${i('repa')}Allen antworten</span><span data-a="weiterleiten" data-v="${m.id}">${i('fwd')}Weiterleiten</span></div>`}</div>`;
  }
  geplantHtml(g) {
    if (!g) return '';
    return `<div class="olx-rh"><span class="ell">${esc(g.betreff || '(kein Betreff)')}</span></div><div class="olx-card"><div class="olx-fl">${i('sched', null, 15)} Diese Nachricht wird am ${esc(zeitText(g.z))} gesendet.</div><div class="olx-kopf"><div class="olx-wer"><span class="mu">An: ${esc(this.personName(g.an))}</span></div></div><div class="olx-txt">${absatz(g.text || '')}${(g.text || '').length >= 80 ? ' …' : ''}</div><div class="olx-kn"><span data-a="geplantWeg" data-v="${g.id}">${i('x')}Senden abbrechen</span></div></div>`;
  }

  // ---------- Verfassen (im Lesebereich)
  compHtml(m) {
    const c = this.comp; const gesp = c.gespeichert ? `Entwurf gespeichert um ${c.gespeichert}` : '';
    const zeile = (feld, label) => { const ps = c[feld] || []; const fest = c.modus === 'antwort' && feld === 'an';
      return `<div class="olx-cm olx-pf"><span class="olx-cl">${label}</span><div class="olx-pills">${ps.map(p => `<span class="olx-pill" data-karte="${esc(p.key)}">${av(p.kurz || kurzVon(p.name), p.key)}${esc(p.name)}${fest ? '' : `<span class="x" data-a="pillWeg" data-v="${feld}|${esc(p.key)}">${i('x', null, 12)}</span>`}</span>`).join('')}${fest ? '' : `<input data-k="p_${feld}" class="olx-pin" autocomplete="off" placeholder="${ps.length ? '' : 'Name oder E-Mail-Adresse'}">`}</div>${feld === 'an' && !c.ccZeigen ? `<span class="olx-ccb" data-a="ccZeigen">Cc&nbsp;&nbsp;Bcc</span>` : ''}${c.pq && c.pq.feld === feld ? this.vorschlagHtml(c.pq.q, feld) : ''}</div>`; };
    const betreff = c.modus === 'antwort' || c.modus === 'fwd' ? `<div class="olx-cm"><span style="font-size:15px;color:#fff">${esc((c.modus === 'fwd' ? 'WG: ' : 'AW: ') + m.betreff.replace(/^((AW|WG):\s*)+/i, ''))}</span></div>` : `<div class="olx-cm"><input data-k="betreff" class="olx-bt" placeholder="Betreff hinzufügen" value="${esc(c.betreff || '')}"></div>`;
    const sugg = m && m.optionen && c.modus === 'antwort' ? `<div class="ol-sugg" style="margin:10px 0 2px">${m.optionen.map(o => `<span class="${c.opt === o.id ? 'on' : ''}" data-a="vorschlag" data-v="${o.id}" data-mid="${m.id}">${esc(o.label)}</span>`).join('')}</div>` : '';
    const anh = (c.anh || []).map(a => `<div>${i('xl', null, 22)}<span>${esc(a.name)}.xlsx</span><span class="x" data-a="anhWeg" data-v="${a.id}" title="Entfernen">${i('x', null, 14)}</span></div>`).join('');
    const wahl = c.waehlen ? `<div class="olx-wahl"><div class="mu">Zuletzt verwendet (OneDrive)</div>${(this.xlListe || []).length ? this.xlListe.map(d => `<div data-a="anhDazu" data-v="${d.id}">${i('xl', null, 20)}${esc(d.name)}.xlsx</div>`).join('') : '<div class="mu" style="cursor:default">Keine Excel-Dateien. Lege sie in Excel an.</div>'}</div>` : '';
    return `${c.modus === 'neu' ? '' : `<div class="olx-rh"><span class="ell">${esc(m.betreff)}</span></div>`}<div class="olx-card olx-comp">
      <div class="olx-cbar"><span class="olx-send" data-a="senden">${i('send')}<span>Senden</span><span class="olx-dd" data-a="rmenu" data-v="senden" data-menu>${i('chev', null, 14)}</span></span><span class="olx-btn" data-a="verwerfen">Verwerfen</span>${c.wichtig ? `<span class="olx-tagi">${i('imp', null, 14)}Wichtigkeit hoch</span>` : ''}${c.lese ? `<span class="olx-tagi">${i('read', null, 14)}Lesebestätigung</span>` : ''}${c.kat ? this.chip(c.kat) : ''}<span class="mu olx-gesp">${gesp}</span></div>
      <div class="olx-cm"><span class="olx-cl">Von</span><span>aleksandar.milovanovic@polizei.nrw.de</span></div>
      ${zeile('an', 'An')}${c.ccZeigen ? zeile('cc', 'Cc') + zeile('bcc', 'Bcc') : ''}${betreff}${sugg}
      <textarea data-k="text" data-neu class="olx-ta" spellcheck="true">${esc(c.text || '')}</textarea>
      ${c.sig === false || c.modus === 'fwd' ? '' : sigHtml(this.ich, false)}
      ${anh || wahl ? `<div class="olx-anh" style="margin-left:0">${anh}</div>${wahl}` : ''}
      <div class="mu olx-chint">${c.opt ? 'Vorschlag übernommen. Sie können den Text frei ändern.' : c.modus === 'antwort' ? 'Eigener Text. Mit Gesprächs-KI wird er verstanden, sonst bleibt der Vorgang offen, bis eine passende Antwort kommt.' : ''}</div>
      ${m ? `<div class="olx-orig" data-a="origZeigen">— Ursprüngliche Nachricht von ${esc(m.vonName)}, ${m.wt} ${m.datum.slice(0, 6)} ${m.zeit} ${c.orig ? '' : '(ausgeblendet) ···'}</div>${c.orig ? `<div class="olx-txt ol-body olx-zit">${mitSig(m.text, m.sig, absatz)}</div>` : ''}` : ''}</div>`;
  }
  vorschlagHtml(q, feld) {
    const s = String(q || '').toLowerCase().trim(); if (!s) return '';
    const schon = new Set([...(this.comp.an || []), ...(this.comp.cc || []), ...(this.comp.bcc || [])].map(p => p.key));
    const l = (this.personen || []).filter(p => !schon.has(p.key) && (p.name + ' ' + p.mail + ' ' + (p.info || '') + ' ' + (p.such || '') + ' ' + p.key).toLowerCase().includes(s)).sort((a, b) => (b.name.toLowerCase().split(/\s+/).some(w => w.startsWith(s)) ? 1 : 0) - (a.name.toLowerCase().split(/\s+/).some(w => w.startsWith(s)) ? 1 : 0)).slice(0, 6);
    return `<div class="olx-vk olx-menu" style="left:${feld === 'an' ? 60 : 60}px;top:38px;width:400px"><div class="olx-mk">Vorgeschlagene Kontakte</div>${l.length ? l.map((p, k) => `<div class="${k === 0 ? 'on' : ''}" data-a="pill" data-v="${feld}|${esc(p.key)}">${av(kurzVon(p.name), p.key)}<span>${esc(p.name)}<br><small class="mu">${esc(p.mail || '')}${p.info ? ' · ' + esc(p.info) : ''}</small></span></div>`).join('') : '<div class="mu" style="cursor:default">Keine Kontakte gefunden. Eltern erreichen Sie über SVWS oder den Schulmanager.</div>'}</div>`;
  }

  // ---------- Kontakte
  kontakteHtml() {
    const q = (this.kq || '').toLowerCase(); const l = (this.personen || []).filter(p => !q || (p.name + ' ' + p.mail + ' ' + (p.info || '') + ' ' + (p.such || '')).toLowerCase().includes(q));
    const grp = [['lehrer', 'Kollegium'], ['personal', 'Verwaltung und Personal'], ['extern', 'Extern']];
    const p = (this.personen || []).find(x => x.key === this.kSel);
    const mails = p ? this.daten.filter(m => m.von === p.key || m.an === p.key).slice(0, 8) : [];
    return `<div class="olx-cols"><div class="olx-fo"><div class="olx-fh">${i('chev')}Kontakte</div><div class="olx-f in on">${i('contact')}<span>Alle Kontakte</span><b style="color:#9a9a9a;font-weight:400">${(this.personen || []).length}</b></div><div class="olx-f in" data-a="gruppe" data-v="grp:kollegium">${i('grp')}<span>Alle PW Siegburg</span></div><div class="olx-f in" data-a="gruppe" data-v="grp:leitung">${i('grp')}<span>Wachleitung</span></div></div>
      <div class="olx-lst"><div class="olx-lh">${i('contact')}<span>Kontakte</span></div><div style="padding:0 12px 8px"><input data-k="kq" class="olx-kq" placeholder="Kontakte durchsuchen" value="${esc(this.kq || '')}"></div><div class="olx-ls" data-s="kontakte">${grp.map(([t, n]) => { const g = l.filter(x => x.typ === t); return g.length ? `<div class="olx-gr">${n}</div>` + g.map(x => `<div class="olx-m ${x.key === this.kSel ? 'on' : ''}" data-a="kSel" data-v="${esc(x.key)}">${av(kurzVon(x.name), x.key)}<div class="olx-tx"><div class="olx-von"><span class="ell">${esc(x.name)}</span></div><div class="olx-vs">${esc(x.info || x.mail)}</div></div></div>`).join('') : ''; }).join('')}</div></div>
      <div class="olx-rd">${p ? `<div class="olx-kk">${av(kurzVon(p.name), p.key)}<div><h2>${esc(p.name)}</h2><div class="mu">${esc(p.info || '')}</div><div class="olx-kkb"><span class="olx-btn" data-a="kMail" data-v="${esc(p.key)}">${i('mail')}E-Mail senden</span>${p.typ !== 'extern' ? `<span class="olx-btn" data-a="kChat" data-v="${esc(p.key)}">${i('teams')}Chat</span>` : ''}<span class="olx-btn" data-karte="${esc(p.key)}">${i('contact')}Kontaktkarte</span></div></div></div>
        <div class="olx-card"><b>Kontaktinformationen</b><div class="olx-ki"><span class="mu">E-Mail</span><span>${esc(p.mail || '–')}</span>${p.typ === 'lehrer' ? `<span class="mu">Kürzel</span><span>${esc(p.key)}</span>` : ''}</div></div>
        <div class="olx-card"><b>Letzte E-Mails</b>${mails.length ? mails.map(m => `<div class="olx-km" data-a="kZuMail" data-v="${m.id}">${i('mail')}<span class="ell">${esc(m.betreff)}</span><span class="mu">${m.heute ? m.zeit : m.datum.slice(0, 6)}</span></div>`).join('') : '<div class="mu" style="margin-top:8px">Keine E-Mails mit dieser Person.</div>'}</div>` : `<div class="olx-nix">${i('contact', '#555', 56)}<div>Wählen Sie einen Kontakt aus.</div></div>`}</div></div>`;
  }
  a_kSel(v) { this.kSel = v; this.render(); }
  a_kMail(v) { const p = this.personen.find(x => x.key === v); this.modus = null; this.neu({ an: v, name: p.name, mail: p.mail }); }
  a_kChat(v) { this.shell.oeffne('teams', { mit: v }); }
  a_kZuMail(v) { this.modus = null; this.oeffnen({ mail: +v }); }

  // ---------- Suche
  suchDropdown() {
    const q = this.suche.toLowerCase(); const sf = this.sf;
    const pers = []; const seen = new Set();
    for (const m of this.daten) { for (const [k, n, mail] of [[m.von, m.vonName, m.vonMail], [m.an, m.anName, m.anMail]]) { if (!k || k === 'MIL' || seen.has(k) || !n) continue; if ((n + ' ' + (mail || '')).toLowerCase().includes(q)) { seen.add(k); pers.push({ k, n, info: mail || '' }); } } if (pers.length >= 3) break; }
    for (const p of this.personen || []) { if (pers.length >= 3) break; if (!seen.has(p.key) && (p.name + ' ' + p.mail).toLowerCase().includes(q)) { seen.add(p.key); pers.push({ k: p.key, n: p.name, info: p.info || p.mail }); } }
    const mails = this.liste().slice(0, 4); const anl = []; for (const m of this.daten) for (const a of m.anh || []) if (a.toLowerCase().includes(q) && anl.length < 3) anl.push([m, a]);
    const c = (k, t, on) => `<span class="olx-sc ${on ? 'on' : ''}" data-a="sf" data-v="${k}">${t}</span>`;
    return `<div class="olx-sd olx-menu"><div class="olx-scs" style="padding:4px 6px 8px">${c('ordner', 'Ordner: ' + (sf.ordner === 'alle' ? 'Alle Ordner' : this.ordnerName()) + ' ▾', 0)}${c('von', 'Von', sf.feld === 'von')}${c('an', 'An', sf.feld === 'an')}${c('betreff', 'Betreff', sf.feld === 'betreff')}${c('anl', 'Hat Anlagen', sf.anl)}${c('datum', 'Datum: ' + { alle: 'Beliebig', heute: 'Heute', woche: 'Letzte 7 Tage', monat: 'Letzte 31 Tage' }[sf.datum] + ' ▾', sf.datum !== 'alle')}</div>
      ${pers.length ? `<div class="olx-mk">Personen</div>${pers.map(p => `<div data-a="suchPerson" data-v="${esc(p.n)}">${av(kurzVon(p.n), p.k)}<span>${esc(p.n)}<br><small class="mu">${esc(p.info)}</small></span></div>`).join('')}` : ''}
      ${mails.length ? `<div class="olx-mk">E-Mails</div>${mails.map(m => `<div data-a="suchMail" data-v="${m.id}">${i('mail')}<span class="ell">${esc(m.betreff)} <span class="mu">· ${m.heute ? 'heute ' + m.zeit : m.datum.slice(0, 6)}</span></span></div>`).join('')}` : ''}
      ${anl.length ? `<div class="olx-mk">Anlagen</div>${anl.map(([m, a]) => `<div data-a="suchMail" data-v="${m.id}">${i('clip')}<span>${esc(a)} <span class="mu">· ${m.datum.slice(0, 6)}</span></span></div>`).join('')}` : ''}
      <div class="olx-mk" style="border-top:1px solid #454545;padding-top:8px">Eingabetaste: alle Ergebnisse anzeigen</div></div>`;
  }
  a_sf(v) {
    const sf = this.sf;
    if (v === 'ordner') sf.ordner = sf.ordner === 'alle' ? 'aktuell' : 'alle';
    else if (v === 'anl') sf.anl = !sf.anl;
    else if (v === 'datum') sf.datum = { alle: 'heute', heute: 'woche', woche: 'monat', monat: 'alle' }[sf.datum];
    else if (v === 'feld') sf.feld = null;
    else sf.feld = sf.feld === v ? null : v;
    this.sel = null; this.render();
  }
  a_suchPerson(v) { this.suche = v; this.sf.feld = 'von'; this.suchOffen = false; this.sel = null; this.render(); }
  a_suchMail(v) { this.suchOffen = false; this.waehle(+v); }
  a_sucheWeg() { this.suche = ''; this.suchOffen = false; this.sf = { ordner: 'alle', feld: null, anl: false, datum: 'alle' }; this.sel = null; this.render(); }

  // ---------- Kontextmenü und Dropdowns
  rechtsklick(e) {
    const it = e.target.closest('.olx-m[data-mid], .olx-card[data-mid]'); if (!it || /^[dg]/.test(it.dataset.mid)) return;
    e.preventDefault(); const id = +it.dataset.mid; if (it.classList.contains('olx-m') && this.sel !== id) { this.sel = id; this.comp = null; }
    this.menuAuf('ctx', e, id);
  }
  menuAuf(art, e, id, anker) {
    const root = $('.olx', this.el).getBoundingClientRect(); let x, y;
    if (anker) { const r = anker.getBoundingClientRect(); x = r.left - root.left; y = r.bottom - root.top + 4; } else { x = e.clientX - root.left; y = e.clientY - root.top; }
    x = Math.min(x, root.width - 270); y = Math.min(y, root.height - 120);
    this.menu = { art, id: id != null ? id : this.sel, x: Math.max(4, x), y: Math.max(4, y), sub: null, h: root.height, w: root.width }; this.render();
  }
  menuEintraege(art) {
    const m = this.daten.find(x => x.id === this.menu.id); const st = this.shell.stand;
    const t0 = st.zeit - st.zeit % 1440; const wt = st.wt;
    const E = (ic, t, a, o = {}) => ({ ic, t, a, ...o });
    if (art === 'ctx' || art === 'weitere') return [
      ...(m && m.von !== 'MIL' ? [E('rep', 'Antworten', 'antworten'), E('repa', 'Allen antworten', 'allen')] : []), E('fwd', 'Weiterleiten', 'weiterleiten'), '-',
      E('del', 'Löschen', 'loeschen', { k: 'Entf' }), E('arch', 'Archivieren', 'archiv'), E('move', 'Verschieben nach', 'sub:verschieben', { sub: 1 }), '-',
      E('read', m && m.gelesen ? 'Als ungelesen markieren' : 'Als gelesen markieren', 'ungelesen'), E('tag', 'Kategorisieren', 'sub:kat', { sub: 1 }), E('flag', 'Kennzeichnen', 'sub:flag', { sub: 1 }), E('pin', m && m.pin ? 'Lösen' : 'Anheften', 'pin'), E('clock', 'Zurückstellen', 'sub:zurueck', { sub: 1 }), '-',
      E('filt', 'Regeln', 'sub:regeln', { sub: 1 }), E('junk', 'Ignorieren', 'ignorieren'), E('more', 'Weitere Aktionen', 'sub:mehr', { sub: 1 })];
    if (art === 'verschieben') return VERSCHIEBBAR.filter(o => !m || m.ordner !== o).map(o => E(ORD[o][1], ORD[o][0], 'ordner:' + o));
    if (art === 'kat') return [...this.meta.kategorien.map(k => E('tag', k.n, 'kat:' + k.n, { farbe: k.f, check: m && (m.kat || []).includes(k.n) })), '-', E('', 'Neue Kategorie', 'katNeu'), E('', 'Kategorien verwalten', 'katVerw'), ...(m && m.kat && m.kat.length ? [E('x', 'Alle Kategorien entfernen', 'katWeg')] : [])];
    if (art === 'compkat') return [...this.meta.kategorien.map(k => E('tag', k.n, 'compkat:' + k.n, { farbe: k.f, check: this.comp && this.comp.kat === k.n })), '-', E('x', 'Keine Kategorie', 'compkat:')];
    if (art === 'flag') return [E('flag', 'Heute', 'flag:heute'), E('flag', 'Morgen', 'flag:morgen'), E('flag', 'Diese Woche', 'flag:woche'), E('flag', 'Nächste Woche', 'flag:naechste'), E('flag', 'Kein Datum', 'flag:ohne'), '-', E('check', 'Als erledigt markieren', 'flag:erledigt'), E('x', 'Kennzeichnung löschen', 'flag:loeschen')];
    if (art === 'zurueck') { const mo = t0 + ((8 - wt) % 7 || 7) * 1440 + 8 * 60; const morgen = t0 + 1440 + 8 * 60;
      return [E('clock', 'Später heute', 'zur:' + (st.zeit + 180), { k: zeitText(st.zeit + 180).slice(-5) }), E('clock', 'Morgen', 'zur:' + morgen, { k: zeitText(morgen).slice(0, 2) + ' 08:00' }), E('clock', 'Nächste Woche', 'zur:' + mo, { k: 'Mo 08:00' })]; }
    if (art === 'regeln') return [E('filt', `Immer Nachrichten verschieben von: ${m ? m.vonName : ''}`, 'regelNeu'), E('gear', 'Regeln verwalten', 'regelVerw')];
    if (art === 'mehr') return [m && m.ordner === 'posteingang' ? E('inbox', m.sonst ? 'In „Relevant“ verschieben' : 'In „Sonstige“ verschieben', 'relevant:' + (m.sonst ? 1 : 0)) : null, m && m.ordner === 'posteingang' ? E('inbox', m.sonst ? 'Immer in „Relevant“ verschieben' : 'Immer in „Sonstige“ verschieben', 'immer:' + (m.sonst ? 1 : 0)) : null, E('info', 'Nachrichtendetails anzeigen', 'details'), E('print', 'Drucken', 'drucken')].filter(Boolean);
    if (art === 'melden') return [E('junk', 'Junk-E-Mail melden', 'ordner:junk'), E('junk', 'Phishing melden', 'phishing'), m && m.ordner === 'junk' ? E('inbox', 'Kein Junk', 'ordner:posteingang') : null].filter(Boolean);
    if (art === 'neu') return [E('mail', 'E-Mail', 'neuMail'), E('cal', 'Ereignis', 'neuTermin')];
    if (art === 'filter') return [['alle', 'Alle'], ['ungelesen', 'Ungelesen'], ['flag', 'Gekennzeichnet'], ['mich', 'An mich'], ['anl', 'Hat Dateien']].map(([v, t]) => E(this.filter === v ? 'check' : '', t, 'filter:' + v));
    if (art === 'layout') return [E(this.ans.lese === 'rechts' ? 'check' : '', 'Lesebereich rechts', 'lese:rechts'), E(this.ans.lese === 'aus' ? 'check' : '', 'Lesebereich ausblenden', 'lese:aus')];
    if (art === 'signatur') return [E(this.comp && this.comp.sig !== false ? 'check' : '', 'Polizei NRW Standard', 'sig:1'), E(this.comp && this.comp.sig === false ? 'check' : '', 'Keine Signatur', 'sig:0')];
    if (art === 'anfuegen') return [E('xl', 'OneDrive: Excel-Datei', 'anfuegen')];
    if (art === 'senden') return [E('sched', 'Senden planen', 'planen')];
    return [];
  }
  menuHtml() {
    const mn = this.menu; const liste = this.menuEintraege(mn.art);
    const hoehe = l => l.reduce((s, e) => s + (e === '-' ? 9 : 32), 10);
    const box = (l, x, y, w) => { y = Math.max(4, Math.min(y, (mn.h || 900) - hoehe(l) - 8)); return `<div class="olx-menu" style="left:${x}px;top:${y}px;${w ? 'width:' + w + 'px' : ''}">${l.map(e => e === '-' ? '<div class="s"></div>' : `<div class="${mn.sub && e.a === 'sub:' + mn.sub ? 'on' : ''}" data-a="m" data-v="${esc(e.a)}">${e.ic ? i(e.ic, e.farbe) : '<i class="olx-i"></i>'}<span class="ell">${esc(e.t)}</span>${e.check ? `<span class="k2">${i('check', '#479ef5', 15)}</span>` : e.sub ? '<span class="k2">›</span>' : e.k ? `<span class="k2">${esc(e.k)}</span>` : ''}</div>`).join('')}</div>`; };
    const y0 = Math.max(4, Math.min(mn.y, (mn.h || 900) - hoehe(liste) - 8));
    let html = box(liste, mn.x, y0, mn.art === 'regeln' ? 330 : 250);
    if (mn.sub) { const idx = liste.findIndex(e => e !== '-' && e.a === 'sub:' + mn.sub); const vor = liste.slice(0, idx).reduce((s, e) => s + (e === '-' ? 9 : 32), 4);
      const root = $('.olx', this.el); const breit = root ? root.getBoundingClientRect().width : 1400; const sx = mn.x + 254 + 260 > breit ? mn.x - 254 : mn.x + 254;
      html += box(this.menuEintraege(mn.sub), sx, y0 + vor - 4, mn.sub === 'regeln' ? 340 : 240); }
    return html;
  }
  a_rmenu(v, el, e) { if (e) e.stopPropagation(); if (['kat', 'flag', 'verschieben', 'melden', 'weitere'].includes(v) && !this.sel) return this.shell.hinweis('Bitte zuerst eine Nachricht auswählen.'); this.menuAuf(v, e, this.sel, el.closest('.olx-b, .olx-send, [data-menu]')); }
  a_ctxSel(v, el, e) { this.menuAuf('ctx', e, this.sel, el); }
  a_ctxKarte(v, el, e) { this.menuAuf('ctx', e, +v, el); }
  async a_m(v) {
    const mn = this.menu; const id = mn ? mn.id : this.sel; const [op, arg] = [v.split(':')[0], v.split(':').slice(1).join(':')];
    if (op === 'sub') { mn.sub = mn.sub === arg ? null : arg; return this.render(); }
    this.menu = null;
    switch (op) {
      case 'antworten': return this.antworten(id, false);
      case 'allen': return this.antworten(id, true);
      case 'weiterleiten': return this.weiterleiten(id);
      case 'loeschen': return this.verschieben(id, 'geloescht');
      case 'archiv': return this.verschieben(id, 'archiv');
      case 'ordner': return this.verschieben(id, arg);
      case 'ungelesen': { const m = this.daten.find(x => x.id === id); if (m) await this.aktion('mail_gelesen', { id, gelesen: !m.gelesen }); return; }
      case 'kat': return this.markiere(id, { kat: arg });
      case 'katWeg': return this.markiere(id, { kat: null });
      case 'katNeu': return this.katNeu(id);
      case 'katVerw': return this.katVerwalten();
      case 'flag': return this.markiere(id, { flag: arg });
      case 'pin': { const m = this.daten.find(x => x.id === id); return this.markiere(id, { pin: !(m && m.pin) }); }
      case 'zur': { await this.markiere(id, { zurueck: +arg }); if (this.sel === id) this.sel = null; this.shell.hinweis(`Die Nachricht wurde bis ${zeitText(+arg)} zurückgestellt (Ordner „Zurückgestellt“). Danach erscheint sie wieder ungelesen oben im Posteingang.`); return; }
      case 'relevant': return this.markiere(id, { relevant: arg === '1' });
      case 'immer': return this.markiere(id, { relevant: arg === '1', immer: true });
      case 'regelNeu': return this.regelNeu(id);
      case 'regelVerw': return this.regelnVerwalten();
      case 'ignorieren': return this.ignorieren(id);
      case 'details': return this.details(id);
      case 'drucken': return this.shell.hinweis('Kein Drucker verbunden. Drucken ist im Spiel nicht nötig: Die Nachricht bleibt in Outlook gespeichert.');
      case 'phishing': return this.phishing(id);
      case 'neuMail': return this.neu();
      case 'neuTermin': this.modus = 'kalender'; await this.ladeKalender(true); return this.a_kalNeu();
      case 'filter': this.filter = arg; return this.render();
      case 'lese': return this.ansSetzen('lese', arg);
      case 'sig': this.comp.sig = arg === '1'; return this.render();
      case 'anfuegen': return this.a_anfuegen();
      case 'planen': return this.a_planen(this.comp && this.comp.modus === 'neu' ? 'neu' : '');
      case 'compkat': this.comp.kat = arg || null; this.merkeText(); return this.render();
    }
    this.render();
  }
  async markiere(id, d) { await this.aktion('mail_markieren', { id, ...d }); await this.aktualisieren(); }
  async verschieben(id, ordner) { if (!id) return; await this.aktion('mail_ordner', { id, ordner }); if (this.sel === id) { this.sel = this.naechste(id); this.comp = null; } await this.aktualisieren(); }
  naechste(id) { const l = this.liste(); const k = l.findIndex(m => m.id === id); const n = l[k + 1] || l[k - 1]; return n && n.id !== id ? n.id : null; }
  async katNeu(id) {
    const r = await this.shell.dialog({ titel: 'Neue Kategorie', breite: 420, html: `<label>Name</label><input name="n" placeholder="z. B. Fahrten"><label>Farbe</label><div class="olx-farben">${KAT_FARBEN.map((f, k) => `<label class="dlg-cb" style="display:inline-flex;width:auto;margin-right:8px"><input type="radio" name="f" value="${f}" ${k === 5 ? 'checked' : ''}><span style="display:inline-block;width:18px;height:18px;border-radius:50%;background:${f}"></span></label>`).join('')}</div><label class="dlg-cb"><input type="checkbox" name="fav"><span>Zu Favoriten hinzufügen</span></label>`, knoepfe: [['Speichern', 'pri'], ['Abbrechen']] });
    if (r.knopf !== 0 || !r.werte.n) return;
    const res = await this.aktion('mail_kategorien', { neu: r.werte.n, farbe: r.werte.f }); if (res && res.fehler) return;
    if (r.werte.fav) lsSet('ol-favkat', [...this.favKat(), r.werte.n.trim()]);
    if (id) await this.aktion('mail_markieren', { id, kat: r.werte.n.trim() }); await this.aktualisieren();
  }
  async katVerwalten() {
    const fav = this.favKat();
    const r = await this.shell.dialog({ titel: 'Kategorien verwalten', breite: 480, html: `<p class="mu">Kategorien gelten für E-Mails und Kalender. „Favorit“ zeigt sie links im Ordnerbereich.</p>${this.meta.kategorien.map((k, n) => `<div style="display:flex;align-items:center;gap:10px;margin:6px 0"><span style="width:14px;height:14px;border-radius:3px;background:${k.f}"></span><span style="flex:1">${esc(k.n)}</span><label class="dlg-cb" style="display:inline-flex;width:auto"><input type="checkbox" name="f${n}" ${fav.includes(k.n) ? 'checked' : ''}><span>Favorit</span></label><label class="dlg-cb" style="display:inline-flex;width:auto"><input type="checkbox" name="d${n}"><span>Löschen</span></label></div>`).join('')}`, knoepfe: [['Speichern', 'pri'], ['Abbrechen']] });
    if (r.knopf !== 0) return;
    lsSet('ol-favkat', this.meta.kategorien.filter((k, n) => r.werte['f' + n] && !r.werte['d' + n]).map(k => k.n));
    for (const [n, k] of this.meta.kategorien.entries()) if (r.werte['d' + n]) await api.aktion('mail_kategorien', { loeschen: k.n });
    await this.aktualisieren();
  }
  async regelNeu(id) {
    const m = this.daten.find(x => x.id === id); if (!m || m.von === 'MIL') return this.shell.hinweis('Regeln gelten für eingehende Nachrichten.');
    const r = await this.shell.dialog({ titel: 'Regel erstellen', breite: 480, html: `<p>Wenn eine Nachricht eingeht von <b>${esc(m.vonName)}</b>:</p><label class="dlg-cb"><input type="checkbox" name="v" checked><span>In Ordner verschieben</span></label><select name="o">${['archiv', 'junk', 'geloescht'].map(o => `<option value="${o}">${ORD[o][0]}</option>`).join('')}</select><label class="dlg-cb"><input type="checkbox" name="k"><span>Kategorie zuweisen</span></label><select name="kat">${this.meta.kategorien.map(k => `<option>${esc(k.n)}</option>`).join('')}</select><p class="mu" style="margin-top:10px">Die Regel gilt auch für Nachrichten, die schon im Posteingang liegen. Was in einen anderen Ordner geht, sehen Sie im Posteingang nicht mehr.</p>`, knoepfe: [['Speichern', 'pri'], ['Abbrechen']] });
    if (r.knopf !== 0) return;
    await this.aktion('mail_regel', { von: m.von, ordner: r.werte.v ? r.werte.o : null, kat: r.werte.k ? r.werte.kat : null }); await this.aktualisieren();
  }
  async regelnVerwalten() {
    const rs = this.meta.regeln;
    const txt = r => r.relevant !== undefined ? `Immer in „${r.relevant ? 'Relevant' : 'Sonstige'}“` : [r.ordner ? `verschieben nach ${ORD[r.ordner] ? ORD[r.ordner][0] : r.ordner}` : '', r.kat ? `Kategorie ${r.kat}` : ''].filter(Boolean).join(', ');
    const r = await this.shell.dialog({ titel: 'Regeln', breite: 520, html: rs.length ? `<p class="mu">Haken setzen, um eine Regel zu löschen.</p>${rs.map((x, n) => `<label class="dlg-cb"><input type="checkbox" name="r${n}"><span><b>${esc(x.vonName)}</b>: ${esc(txt(x))}</span></label>`).join('')}` : '<p>Keine Regeln. Regeln erstellen Sie per Rechtsklick auf eine Nachricht › Regeln.</p>', knoepfe: rs.length ? [['Speichern', 'pri'], ['Abbrechen']] : [['OK', 'pri']] });
    if (r.knopf !== 0 || !rs.length) return;
    for (const [n, x] of rs.entries()) if (r.werte['r' + n]) await api.aktion('mail_regel', { loeschen: x.id });
    await this.aktualisieren();
  }
  async ignorieren(id) {
    const m = this.daten.find(x => x.id === id); if (!m) return;
    const r = await this.shell.dialog({ titel: 'Unterhaltung ignorieren', breite: 440, html: `<p>Die ausgewählte Unterhaltung „${esc(m.betreff)}“ und alle zukünftigen Nachrichten dazu werden in den Ordner „Gelöschte Elemente“ verschoben.</p>`, knoepfe: [['Unterhaltung ignorieren', 'pri'], ['Abbrechen']] });
    if (r.knopf !== 0) return;
    for (const x of this.unterhaltung(m).filter(x => x.ordner !== 'gesendet')) await api.aktion('mail_ordner', { id: x.id, ordner: 'geloescht' });
    this.sel = null; this.comp = null; await this.shell.sofort(); await this.aktualisieren();
  }
  details(id) {
    const m = this.daten.find(x => x.id === id); if (!m) return;
    const z = (k, v) => `<div style="display:flex;gap:10px;margin:3px 0"><span class="mu" style="width:110px">${k}</span><span style="flex:1;word-break:break-all">${esc(v)}</span></div>`;
    this.shell.dialog({ titel: 'Nachrichtendetails', breite: 560, html: `<div style="font-family:Consolas,monospace;font-size:12.5px">${z('Von', `${m.vonName} <${m.vonMail || 'aleksandar.milovanovic@polizei.nrw.de'}>`)}${z('An', m.von === 'MIL' ? `${m.anName} <${m.anMail || ''}>` : 'Aleksandar Milovanovic <aleksandar.milovanovic@polizei.nrw.de>')}${m.cc && m.cc.length ? z('Cc', m.cc.join('; ')) : ''}${z('Datum', `${m.wt}, ${m.datum} ${m.zeit}`)}${z('Betreff', m.betreff)}${z('Wichtigkeit', m.wichtig ? 'Hoch' : 'Normal')}${z('Message-ID', `<${m.id}.${m.z}@${(m.vonMail || 'sge-eitorf.de').split('@')[1] || 'sge-eitorf.de'}>`)}${z('X-MS-Exchange', m.sonst ? 'Klassifizierung: Sonstige' : 'Klassifizierung: Relevant')}${m.az ? z('Vorgang', 'Az. ' + m.az) : ''}</div>`, knoepfe: [['Schließen', 'pri']] });
  }
  async phishing(id) {
    const m = this.daten.find(x => x.id === id); if (!m) return;
    const r = await this.shell.dialog({ titel: 'Phishing melden', breite: 480, html: `<p>Die Nachricht wird in „Junk-E-Mail“ verschoben. Verdächtige Nachrichten gehen an den <b>Servicedesk des LZPD NRW</b>. Danach öffnet sich eine Weiterleitung, in der Sie kurz schreiben, was Ihnen aufgefallen ist.</p>`, knoepfe: [['Melden', 'pri'], ['Abbrechen']] });
    if (r.knopf !== 0) return;
    await api.aktion('mail_ordner', { id, ordner: 'junk' }); this.ordner = 'junk'; await this.aktualisieren();
    await this.weiterleiten(id, 'x:it');
  }

  // ---------- Auswahl und Navigation
  async waehle(id) {
    this.entwurfSichern();
    this.sel = id; this.comp = null; this.zusammenfassung = null; const m = this.daten.find(x => x.id === id);
    if (m && !m.gelesen) { m.gelesen = true; api.aktion('mail_gelesen', { id }); }
    this.render();
  }
  a_mail(v) {
    if (String(v).startsWith('d')) { const d = this.entwuerfe().find(x => 'd' + x.dId === v); if (d) return this.entwurfOeffnen(d); return; }
    if (String(v).startsWith('g')) { this.sel = v; this.comp = null; return this.render(); }
    this.waehle(+v);
  }
  a_hov(v, el, e) { e.stopPropagation(); const [op, id] = v.split(':'); this.menu = { id: +id }; if (op === 'flag') { const m = this.daten.find(x => x.id === +id); return this.markiere(+id, { flag: m.flag && !m.flag.ok ? 'erledigt' : 'heute' }); } if (op === 'pin') { const m = this.daten.find(x => x.id === +id); this.menu = null; return this.markiere(+id, { pin: !m.pin }); } this.menu = null; return this.verschieben(+id, op === 'loeschen' ? 'geloescht' : op); }
  a_ordner(v) { this.entwurfSichern(); this.modus = null; this.ordner = v; this.suche = ''; this.sel = null; this.comp = null; this.filter = 'alle'; this.render(); }
  a_gruppe(v) { this.a_ordner(v); }
  a_tab(v) { this.tab = v; this.sel = null; this.render(); }
  a_fz(v) { this.zu.has(v) ? this.zu.delete(v) : this.zu.add(v); this.render(); }
  a_gz(v) { const k = 'g:' + v; this.zu.has(k) ? this.zu.delete(k) : this.zu.add(k); this.render(); }
  a_zuklappen() { for (const g of ['Angeheftet', 'Heute', 'Gestern', 'Diese Woche', 'Älter']) this.zu.add('g:' + g); this.render(); }
  a_aufklappen() { for (const g of ['Angeheftet', 'Heute', 'Gestern', 'Diese Woche', 'Älter']) this.zu.delete('g:' + g); this.render(); }
  a_aufklappen1(v) { this.offen.has(v) ? this.offen.delete(v) : this.offen.add(v); this.render(); }
  a_rtab(v) { this.rtab = v; this.render(); }
  a_ans(v) { this.ansSetzen(v, !this.ans[v]); }
  a_favStern() { if (this.ordner.startsWith('kat:')) { const n = this.ordner.slice(4); const f = this.favKat(); lsSet('ol-favkat', f.includes(n) ? f.filter(x => x !== n) : [...f, n]); this.render(); } else this.shell.hinweis('Dieser Ordner ist bereits in den Favoriten oder kann nicht hinzugefügt werden.'); }
  a_neuerOrdner() { this.shell.hinweis('Eigene Ordner sind per Richtlinie des LZPD abgeschaltet (Aufbewahrung läuft über die E-Akte). Nutzen Sie Kategorien und Regeln.'); }
  a_kontoHinzu() { this.shell.hinweis('Private Konten dürfen auf dem Dienstgerät nicht eingebunden werden (Dienstanweisung IT, LOGINEO NRW).'); }
  a_app(v) { this.shell.oeffne(v); }
  a_zusammenfassen() { this.zusammenfassung = this.zusammenfassung === this.sel ? null : this.sel; this.render(); }
  a_glocke(v, el, e) {
    const f = this.daten.filter(m => m.flag && !m.flag.ok && /heute|Überfällig/.test(m.flag.txt));
    this.shell.dialog({ titel: 'Benachrichtigungen', breite: 460, html: f.length ? f.map(m => `<div style="display:flex;gap:8px;align-items:center;margin:6px 0">${i('flagf')}<span style="flex:1"><b>${esc(m.betreff)}</b><br><span class="mu">${esc(m.vonName)} · ${esc(m.flag.txt)}</span></span></div>`).join('') : '<p class="mu">Keine neuen Benachrichtigungen.</p>', knoepfe: [['OK', 'pri']] });
  }
  async a_einstellungen() {
    const a = this.ans;
    const r = await this.shell.dialog({ titel: 'Einstellungen · Layout', breite: 480, html: `<label class="dlg-cb"><input type="checkbox" name="relevant" ${a.relevant ? 'checked' : ''}><span>Relevanten Posteingang verwenden (Relevant/Sonstige)</span></label><label class="dlg-cb"><input type="checkbox" name="vorschau" ${a.vorschau ? 'checked' : ''}><span>Nachrichtenvorschau in der Liste</span></label><label class="dlg-cb"><input type="checkbox" name="ordner" ${a.ordner ? 'checked' : ''}><span>Ordnerbereich anzeigen</span></label><label class="dlg-cb"><input type="checkbox" name="kompakt" ${a.kompakt ? 'checked' : ''}><span>Kompakte Dichte</span></label><label>Lesebereich</label><select name="lese"><option value="rechts" ${a.lese === 'rechts' ? 'selected' : ''}>Rechts</option><option value="aus" ${a.lese === 'aus' ? 'selected' : ''}>Ausblenden</option></select>`, knoepfe: [['Speichern', 'pri'], ['Abbrechen']] });
    if (r.knopf !== 0) return;
    this.ans = { relevant: !!r.werte.relevant, vorschau: !!r.werte.vorschau, ordner: !!r.werte.ordner, kompakt: !!r.werte.kompakt, lese: r.werte.lese }; lsSet('ol-ansicht', this.ans); this.render();
  }
  a_hilfe() { this.shell.dialog({ titel: 'Hilfe zu Outlook', breite: 560, html: `<p><b>Relevant und Sonstige:</b> Rundschreiben und Infos ohne Vorgang landen in „Sonstige“. Rechtsklick › Weitere Aktionen › „Immer in Relevant verschieben“ merkt sich den Absender.</p><p><b>Kennzeichnen:</b> Mit Fälligkeit (Heute, Morgen, Diese Woche) erinnert die Glocke oben rechts.</p><p><b>Zurückstellen:</b> Die Nachricht verschwindet bis zum gewählten Zeitpunkt und kommt dann ungelesen zurück.</p><p><b>Kategorien und Regeln:</b> Rechtsklick auf eine Nachricht. Kategorien können Sie als Favoriten links anheften.</p><p><b>Antworten:</b> Direkt im Lesebereich. Empfänger als Namen eintippen, Vorschläge erscheinen. Cc und Bcc bekommen die Nachricht ebenfalls.</p>`, knoepfe: [['OK', 'pri']] }); }
  a_tasten() { const z = (k, t) => `<div style="display:flex;margin:4px 0"><span style="width:170px"><kbd>${k}</kbd></span><span>${t}</span></div>`; this.shell.dialog({ titel: 'Tastenkombinationen', breite: 460, html: z('Strg + N', 'Neue E-Mail') + z('Strg + R', 'Antworten') + z('Strg + Umschalt + R', 'Allen antworten') + z('Strg + F', 'Weiterleiten') + z('Strg + Eingabe', 'Senden') + z('Entf', 'Löschen') + z('Strg + Q / Strg + U', 'Gelesen / Ungelesen') + z('Einfg', 'Kennzeichnen') + z('↑ / ↓', 'Vorherige / nächste Nachricht') + z('Esc', 'Menü oder Suche schließen'), knoepfe: [['OK', 'pri']] }); }
  a_neues() { this.shell.dialog({ titel: 'Neuigkeiten in Outlook', breite: 480, html: '<p>Antworten direkt im Lesebereich, Kontakt-Pillen mit Vorschlägen, Cc/Bcc, Kategorien, Kennzeichnen mit Fälligkeit, Anheften, Zurückstellen, Regeln, Relevanter Posteingang, Suche mit Filtern, Kontakte.</p>', knoepfe: [['OK', 'pri']] }); }

  // ---------- Verfassen: Aktionen
  async ladePersonen() { if (!this.personen) this.personen = await api.get('/api/personen'); }
  pille(key, name) { const p = (this.personen || []).find(x => x.key === key); return { key, name: name || (p ? p.name : key), kurz: kurzVon(name || (p ? p.name : key)) }; }
  async neu(v = {}) {
    this.entwurfSichern(); await this.ladePersonen();
    if (v.an && !this.personen.find(p => p.key === v.an)) this.personen.push({ key: v.an, name: v.name, mail: v.mail, info: v.info || '', typ: 'eltern' });
    this.comp = { modus: 'neu', an: v.an ? [this.pille(v.an, v.name)] : [], cc: [], bcc: [], betreff: v.betreff || '', text: v.text ? v.text : '', sig: true }; this.modus = null; this.rtab = 'nachricht'; this.render(); this.fokus(v.an ? (v.betreff ? 'text' : 'betreff') : 'p_an');
  }
  a_neu() { this.neu(); }
  async antworten(id, allen) {
    const m = this.daten.find(x => x.id === (id != null ? +id : this.sel)); if (!m || m.von === 'MIL') return; await this.ladePersonen();
    this.entwurfSichern(); this.sel = m.id;
    const cc = allen ? (m.ccKeys || []).filter(k => k !== 'MIL').map(k => this.pille(k)) : [];
    this.comp = { modus: 'antwort', id: m.id, an: [{ key: m.von, name: m.vonName, kurz: m.kurz || kurzVon(m.vonName) }], cc, bcc: [], ccZeigen: cc.length > 0, text: `${m.anrede}\n\n\n\n${grussFormel(m.duzen)}`, opt: null, sig: true };
    this.rtab = 'nachricht'; this.render(); this.fokusText();
  }
  async weiterleiten(id, an) {
    const m = this.daten.find(x => x.id === (id != null ? +id : this.sel)); if (!m) return; await this.ladePersonen();
    this.entwurfSichern(); this.sel = m.id;
    this.comp = { modus: 'fwd', id: m.id, an: an ? [this.pille(an)] : [], cc: [], bcc: [], text: `\n\n${grussFormel(false)}\n\n________________________________\nVon: ${m.vonName}\nGesendet: ${m.wt} ${m.datum} ${m.zeit}\nBetreff: ${m.betreff}\n\n${m.text}`, opt: null, sig: false };
    this.rtab = 'nachricht'; this.render(); this.fokus(an ? 'text' : 'p_an');
  }
  a_antworten(v) { this.antworten(v ? +v : this.sel, false); }
  a_allen(v) { this.antworten(v ? +v : this.sel, true); }
  a_weiterleiten(v) { this.weiterleiten(v ? +v : this.sel); }
  fokus(k) { setTimeout(() => { const t = $(`[data-k="${k}"]`, this.el); if (t) t.focus(); }, 0); }
  fokusText() { setTimeout(() => { const t = $('[data-k="text"]', this.el); if (t) { t.focus(); const p = t.value.indexOf('\n\n\n') + 2; t.setSelectionRange(p, p); } }, 0); }
  a_vorschlag(v, el) {
    const m = this.daten.find(x => x.id === +(el.dataset.mid || this.sel)); const o = m.optionen.find(x => x.id === v);
    const alt = this.comp && this.comp.id === m.id ? this.comp : null;
    this.sel = m.id;
    this.comp = { modus: 'antwort', id: m.id, an: [{ key: m.von, name: m.vonName, kurz: m.kurz }], cc: alt ? alt.cc : [], bcc: alt ? alt.bcc : [], ccZeigen: alt && alt.ccZeigen, opt: o.id, text: `${m.anrede}\n\n${o.text}\n\n${grussFormel(m.duzen)}`, sig: true, anh: alt && alt.anh, wichtig: alt && alt.wichtig, kat: alt && alt.kat };
    this.rtab = 'nachricht'; this.render();
  }
  a_ccZeigen() { this.merkeText(); this.comp.ccZeigen = true; this.render(); this.fokus('p_cc'); }
  a_pill(v) { const [feld, key] = v.split('|'); const c = this.comp; this.merkeText(); c[feld] = (c[feld] || []).concat([this.pille(key)]); c.pq = null; const inp = $(`[data-k="p_${feld}"]`, this.el); if (inp) inp.value = ''; this.render(); this.fokus('p_' + feld); }
  a_pillWeg(v, el, e) { e.stopPropagation(); const [feld, key] = v.split('|'); this.merkeText(); this.comp[feld] = this.comp[feld].filter(p => p.key !== key); this.render(); }
  a_origZeigen() { this.merkeText(); this.comp.orig = !this.comp.orig; this.render(); }
  a_compWichtig() { this.merkeText(); this.comp.wichtig = !this.comp.wichtig; this.render(); }
  a_compLese() { this.merkeText(); this.comp.lese = !this.comp.lese; this.render(); }
  a_liste() { this.einfuegen('\n• '); }
  a_datumEinf() { const st = this.shell.stand; this.einfuegen(`${st.datumLang}, ${st.uhr} Uhr`); }
  einfuegen(s) { const t = $('[data-k="text"]', this.el); if (!t) return; const a = t.selectionStart || t.value.length; t.value = t.value.slice(0, a) + s + t.value.slice(t.selectionEnd || a); this.comp.text = t.value; t.focus(); t.setSelectionRange(a + s.length, a + s.length); }
  merkeText() { const c = this.comp; if (!c) return; const t = $('[data-k="text"]', this.el); if (t) c.text = t.value; const b = $('[data-k="betreff"]', this.el); if (b) c.betreff = b.value; }
  async a_anfuegen() { this.merkeText(); this.comp.waehlen = !this.comp.waehlen; if (this.comp.waehlen) this.xlListe = (await api.get('/api/xl')).dateien; this.render(); }
  a_anhDazu(v) { const d = (this.xlListe || []).find(x => x.id === +v); if (!d) return; this.merkeText(); this.comp.anh = (this.comp.anh || []).filter(a => a.id !== d.id).concat([{ id: d.id, name: d.name }]); this.comp.waehlen = false; this.render(); }
  a_anhWeg(v) { this.merkeText(); this.comp.anh = (this.comp.anh || []).filter(a => a.id !== +v); this.render(); }
  // Entwürfe: lokal gespeichert wie im echten Outlook (Ordner „Entwürfe“)
  entwurfSichern() {
    const c = this.comp; if (!c) return; this.merkeText();
    const leer = !String(c.text || '').replace(/^(Hallo[^\n]*|Sehr geehrte[^\n]*|Liebe[^\n]*)\n/, '').replace(/(Mit freundlichen Grüßen|Viele Grüße\s*Aleksandar)/, '').trim() && !(c.an || []).length;
    if (c.modus === 'antwort' && c.text === (this.daten.find(x => x.id === c.id) || {}).anrede + `\n\n\n\n${grussFormel((this.daten.find(x => x.id === c.id) || {}).duzen)}`) return this.entwurfWeg(c);
    if (leer) return this.entwurfWeg(c);
    c.dId = c.dId || Date.now(); c.gespeichert = this.shell.stand.uhr;
    const l = this.entwuerfe().filter(d => d.dId !== c.dId); l.push({ ...c, pq: null, waehlen: false, betreff: c.betreff || (c.id ? (c.modus === 'fwd' ? 'WG: ' : 'AW: ') + ((this.daten.find(x => x.id === c.id) || {}).betreff || '') : '') }); lsSet('ol-entwuerfe', l.slice(-30));
  }
  entwurfWeg(c) { if (c && c.dId) lsSet('ol-entwuerfe', this.entwuerfe().filter(d => d.dId !== c.dId)); }
  async entwurfOeffnen(d) {
    await this.ladePersonen();
    if (d.id && !this.daten.find(x => x.id === d.id)) d = { ...d, modus: 'neu', id: null };
    this.comp = { ...d }; if (d.id) this.sel = d.id; else this.sel = null; this.rtab = 'nachricht'; this.render();
  }
  async a_planen(v) {
    const g = await api.get('/api/geplant'); const z = await planenDialog(this.shell, g.vorschlag); if (!z) return;
    this._planen = z; await this.a_senden(); this._planen = null;
  }
  a_verwerfen() { this.entwurfWeg(this.comp); this.comp = null; this.rtab = 'start'; this.render(); }
  async a_senden() {
    const c = this.comp; if (!c) return; this.merkeText();
    const text = String(c.text || '').trim(); if (!text) return this.shell.hinweis('Die Nachricht ist leer.');
    const ccKeys = [...(c.cc || []), ...(c.bcc || [])].map(p => p.key);
    const offen = ['an', 'cc', 'bcc'].map(f => $(`[data-k="p_${f}"]`, this.el)).find(x => x && x.value.trim());
    if (offen) return this.shell.hinweis(`„${offen.value.trim()}“ ist kein Empfänger aus dem Adressbuch. Bitte einen Vorschlag anklicken.`);
    let r = null; const planen = this._planen || undefined;
    if (c.modus === 'fwd') {
      if (!c.an.length) return this.shell.hinweis('Bitte mindestens einen Empfänger angeben.');
      for (const p of [...c.an, ...(c.cc || []), ...(c.bcc || [])]) r = await this.aktion('mail_weiterleiten', { id: c.id, an: p.key, text });
    } else if (c.modus === 'antwort') {
      r = await this.aktion('mail_antwort', { id: c.id, text, opt: c.opt || undefined, anh: (c.anh || []).map(a => a.id), planen, cc: ccKeys, wichtig: !!c.wichtig, kat: c.kat || undefined });
    } else {
      if (!c.an.length) return this.shell.hinweis('Bitte mindestens einen Empfänger angeben.');
      const betreff = String(c.betreff || '').trim();
      if (!betreff) { const q = await this.shell.dialog({ titel: 'Ohne Betreff senden?', html: '<p>Diese Nachricht hat keinen Betreff. Trotzdem senden?</p>', knoepfe: [['Senden', 'pri'], ['Nicht senden']] }); if (q.knopf !== 0) return; }
      r = await this.aktion('mail_neu', { an: c.an[0].key, cc: [...c.an.slice(1).map(p => p.key), ...ccKeys], betreff: betreff || '(kein Betreff)', text, anh: (c.anh || []).map(a => a.id), planen, wichtig: !!c.wichtig, kat: c.kat || undefined });
    }
    if (r && r.fehler) return;
    if (r && r.geplant) this.shell.hinweis('Zustellung geplant: ' + zeitText(r.um) + '. Sie finden die Nachricht im Ordner „Geplant“.');
    this.entwurfWeg(c); this.comp = null; this.rtab = 'start'; if (c.modus === 'neu' && !r.geplant) { this.ordner = 'gesendet'; this.sel = r.gesendet || null; } await this.aktualisieren();
  }
  async a_geplantWeg(v) { await this.aktion('geplant_loeschen', { id: +v }); this.sel = null; await this.aktualisieren(); }

  // ---------- Eingaben, Tasten
  eingabe(e) {
    const k = e.target.dataset.k;
    if (k === 'suche') { this.suche = e.target.value; this.suchOffen = !!this.suche; this.sel = null; clearTimeout(this._t); this._t = setTimeout(() => this.render(), 200); return; }
    if (k === 'kq') { this.kq = e.target.value; clearTimeout(this._t); this._t = setTimeout(() => this.render(), 200); return; }
    if (k && k.startsWith('p_') && this.comp) { this.merkeText(); this.comp.pq = e.target.value.trim() ? { feld: k.slice(2), q: e.target.value } : null; this.render(); return; }
    if ((k === 'text' || k === 'betreff') && this.comp) { if (k === 'text') this.comp.text = e.target.value; else this.comp.betreff = e.target.value; clearTimeout(this._e); this._e = setTimeout(() => { if (this.comp) { this.entwurfSichern(); const g = $('.olx-gesp', this.el); if (g) g.textContent = 'Entwurf gespeichert um ' + this.comp.gespeichert; } }, 1500); }
  }
  async taste(e) {
    const k = e.target.dataset && e.target.dataset.k; const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') { if (this.menu || this.suchOffen || (this.comp && this.comp.pq)) { this.menu = null; this.suchOffen = false; if (this.comp) this.comp.pq = null; this.render(); } return; }
    if (k === 'suche') { if (e.key === 'Enter') { this.suchOffen = false; this.render(); } return; }
    if (k && k.startsWith('p_') && this.comp) {
      const feld = k.slice(2);
      if (e.key === 'Enter' || e.key === 'Tab' || e.key === ';') { const first = $('.olx-vk [data-a="pill"]', this.el); if (first && e.target.value.trim()) { e.preventDefault(); this.a_pill(first.dataset.v); } return; }
      if (e.key === 'Backspace' && !e.target.value && (this.comp[feld] || []).length && !(this.comp.modus === 'antwort' && feld === 'an')) { this.merkeText(); this.comp[feld] = this.comp[feld].slice(0, -1); this.render(); this.fokus(k); }
      return;
    }
    if (ctrl && e.key === 'Enter' && this.comp) { e.preventDefault(); return this.a_senden(); }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (this.modus) return;
    if (ctrl && e.key.toLowerCase() === 'n') { e.preventDefault(); return this.neu(); }
    if (ctrl && e.shiftKey && e.key.toLowerCase() === 'r') { e.preventDefault(); return this.antworten(this.sel, true); }
    if (ctrl && e.key.toLowerCase() === 'r') { e.preventDefault(); return this.antworten(this.sel, false); }
    if (ctrl && e.key.toLowerCase() === 'f') { e.preventDefault(); return this.weiterleiten(this.sel); }
    if (ctrl && e.key.toLowerCase() === 'q' && this.sel) { e.preventDefault(); return this.aktion('mail_gelesen', { id: this.sel, gelesen: true }); }
    if (ctrl && e.key.toLowerCase() === 'u' && this.sel) { e.preventDefault(); return this.aktion('mail_gelesen', { id: this.sel, gelesen: false }); }
    if (e.key === 'Delete' && typeof this.sel === 'number') return this.verschieben(this.sel, 'geloescht');
    if (e.key === 'Insert' && typeof this.sel === 'number') { const m = this.daten.find(x => x.id === this.sel); return this.markiere(this.sel, { flag: m && m.flag && !m.flag.ok ? 'erledigt' : 'heute' }); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const l = this.liste(); const k2 = l.findIndex(m => m.id === this.sel); const n = l[Math.max(0, Math.min(l.length - 1, k2 + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) { await this.waehle(n.id); const it = $(`.olx-m[data-mid="${n.id}"]`, this.el); if (it) it.scrollIntoView({ block: 'nearest' }); $('.olx', this.el).focus(); } }
  }

  // ---------- Menüband-Knöpfe (Start)
  a_loeschen() { if (typeof this.sel === 'number') this.verschieben(this.sel, 'geloescht'); }
  a_archiv() { if (typeof this.sel === 'number') this.verschieben(this.sel, 'archiv'); }
  async a_ungelesen() { const m = this.daten.find(x => x.id === this.sel); if (m) await this.aktion('mail_gelesen', { id: m.id, gelesen: !m.gelesen }); }
  async a_alleGelesen() { for (const m of this.liste().filter(m => !m.gelesen)) await api.aktion('mail_gelesen', { id: m.id }); await this.shell.sofort(); await this.aktualisieren(); }

  // ---------- Kalender
  async ladeKalender(still) { this.kal = await api.get('/api/kalender' + (this.kalVon ? '?von=' + this.kalVon : '')); if (!still) this.render(); }
  async a_modus(v) {
    this.entwurfSichern(); this.menu = null;
    this.modus = v === 'kalender' ? 'kalender' : v === 'kontakte' ? 'kontakte' : null; this.comp = null; this.rtab = 'start';
    if (this.modus === 'kalender') await this.ladeKalender(); else { if (this.modus === 'kontakte') await this.ladePersonen(); this.render(); }
  }
  a_anhang(v) { const [mid, k] = String(v).split(':').map(Number); const m = this.daten.find(x => x.id === mid); if (!m) return; if (m.xlAnh) return this.shell.oeffne('excel', { anhang: { m: m.id, i: k } }); this.shell.hinweis(`Der Anhang „${m.anh[k]}“ liegt in der E-Akte (nur über das Behördennetz).`); }
  a_todo() { }
  a_vorgang() { }
  // ---------- Kalender wie im neuen Outlook: Ansichten, Mini-Kalender, eigene und freigegebene Kalender, geteilte Ansicht
  kalOpt() { if (!this.ko) this.ko = { ansicht: 'arbeitswoche', tag: null, ich: true, bre: true, feiertage: true, split: false, monat: null }; return this.ko; }
  kalRibbon() {
    const o = this.kalOpt(); const b = (v, t) => `<span class="${o.ansicht === v ? 'on' : ''}" data-a="kalAnsicht" data-v="${v}">${t}</span>`;
    return `<div class="bar"><span class="pri" data-a="kalNeu">${i('cal')}Neues Ereignis</span><span class="sep"></span>${b('tag', i('layout') + 'Tag')}${b('arbeitswoche', i('layout') + 'Arbeitswoche')}${b('woche', i('table') + 'Woche')}<span class="sep"></span><span class="${o.split ? 'on' : ''}" data-a="kalSplit">${i('layout')}Geteilte Ansicht</span><span class="sep"></span><span>${i('filt')}Filter</span><span class="sep"></span><span>${i('ppl')}Freigeben</span><span>${i('print')}Drucken</span></div>`;
  }
  async a_kalAnsicht(v) { const o = this.kalOpt(); o.ansicht = v; if (v === 'tag' && o.tag == null) o.tag = this.kal ? Math.max(0, Math.min(6, Math.floor((this.kal.heute - this.kal.von) / 1440))) : 0; this.render(); }
  a_kalSplit() { const o = this.kalOpt(); o.split = !o.split; this.render(); }
  a_kalCal(v) { const o = this.kalOpt(); o[v] = !o[v]; this.render(); }
  async a_kalWoche(v) {
    const k = this.kal; const o = this.kalOpt();
    if (v === 'heute') { this.kalVon = null; o.tag = null; o.monat = null; await this.ladeKalender(); if (o.ansicht === 'tag') o.tag = Math.floor((this.kal.heute - this.kal.von) / 1440); this.render(); return; }
    if (o.ansicht === 'tag') { let t = (o.tag || 0) + (+v); let von = k.von; if (t < 0) { von -= 7 * 1440; t = 6; } if (t > 6) { von += 7 * 1440; t = 0; } o.tag = t; if (von !== k.von) { this.kalVon = von; await this.ladeKalender(); } else this.render(); return; }
    this.kalVon = k.von + (+v) * 7 * 1440; o.monat = null; await this.ladeKalender();
  }
  async a_kalMini(v) { const o = this.kalOpt(); const z = +v; const wt = (new Date(BASIS + z * 60000).getUTCDay() + 6) % 7; this.kalVon = z - wt * 1440; o.tag = wt; o.monat = null; await this.ladeKalender(); }
  a_kalMonat(v) { const o = this.kalOpt(); o.monat = (o.monat || 0) + (+v); this.render(); }
  a_kalEintrag(v) { this.kalSel = v; this.render(); }
  async a_kalNotiz(v) {
    const ta = this.el.querySelector(`[data-k="kalNotiz-${CSS.escape(v)}"]`); const ak = this.el.querySelector(`[data-k="kalAkte-${CSS.escape(v)}"]`);
    const e = (this.kal.eintraege || []).find(x => String(x.id) === String(v));
    const r = await this.aktion('kalender_notiz', { id: v, text: ta ? ta.value : '', akte: !!(ak && ak.checked), fall: e && e.fall });
    if (r && !r.fehler && r.akte) this.shell.hinweis('Ergebnis in der Akte ' + r.akte + ' vermerkt.');
    await this.ladeKalender();
  }
  miniKalender() {
    const k = this.kal; const o = this.kalOpt(); const d0 = new Date(BASIS + k.heute * 60000);
    const m = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + (o.monat || 0), 1)); const start = new Date(m); start.setUTCDate(1 - ((m.getUTCDay() + 6) % 7));
    const zOf = d => Math.round((d.getTime() - BASIS) / 60000);
    let zellen = ''; for (let i = 0; i < 42; i++) { const d = new Date(start.getTime() + i * 86400000); const z = zOf(d); const inW = z >= k.von && z < k.von + (o.ansicht === 'tag' ? 1 : 7) * 1440 + (o.ansicht === 'tag' ? (o.tag || 0) * 1440 : 0) && (o.ansicht !== 'tag' || z === k.von + (o.tag || 0) * 1440);
      zellen += `<span class="${d.getUTCMonth() !== m.getUTCMonth() ? 'aus' : ''} ${z === k.heute ? 'heute' : ''} ${inW ? 'sel' : ''}" data-a="kalMini" data-v="${z}">${d.getUTCDate()}</span>`; }
    return `<div class="kv-mini"><div class="kv-mk"><b>${MONATE[m.getUTCMonth()]} ${m.getUTCFullYear()}</b><span data-a="kalMonat" data-v="-1">↑</span><span data-a="kalMonat" data-v="1">↓</span></div><div class="kv-mg">${['M', 'D', 'M', 'D', 'F', 'S', 'S'].map(x => `<i>${x}</i>`).join('')}${zellen}</div></div>`;
  }
  kalenderHtml() {
    const k = this.kal; if (!k) return '<div style="flex:1"></div>';
    const o = this.kalOpt(); const H0 = 7, H1 = 20, PX = 48;
    const tage = o.ansicht === 'tag' ? [k.tage[o.tag || 0]] : o.ansicht === 'woche' ? k.tage : k.tage.slice(0, 5);
    const alle = [...(o.ich ? k.eintraege.map(e => ({ ...e, cal: 'ich' })) : []), ...(o.bre ? (k.brenner || []).map(e => ({ ...e, cal: 'bre' })) : [])];
    const sel = alle.find(e => String(e.id) === String(this.kalSel));
    const cals = o.split ? [o.ich && ['ich', 'Kalender'], o.bre && ['bre', 'Wachleitung']].filter(Boolean) : [null];
    // Überlappende Termine nebeneinander wie in Outlook
    const lagen = es => { es.sort((a, b) => a.z - b.z || b.dauer - a.dauer); const out = []; let grp = [], ende = -1;
      const fertig = () => { const sp = []; for (const e of grp) { let i = sp.findIndex(x => x <= e.z); if (i < 0) { i = sp.length; sp.push(0); } sp[i] = e.z + e.dauer; out.push({ e, i }); } for (const x of out.slice(-grp.length)) x.n = sp.length; grp = []; };
      for (const e of es) { if (e.z >= ende && grp.length) fertig(); grp.push(e); ende = Math.max(ende, e.z + e.dauer); } if (grp.length) fertig(); return out; };
    const evHtml = ({ e, i, n }, t) => { const top = Math.max(0, ((e.z - t.z) / 60 - H0) * PX); const h = Math.max(20, e.dauer / 60 * PX - 2);
      return `<div class="kv-ev ${e.cal} ${e.status || ''} ${e.aussen ? 'aussen' : ''} ${String(e.id) === String(this.kalSel) ? 'sel' : ''}" data-a="kalEintrag" data-v="${esc(String(e.id))}" style="top:${top}px;height:${h}px;left:calc(${i * 100 / n}% + 2px);width:calc(${100 / n}% - 5px)"><b>${esc(e.titel)}</b>${h > 30 ? `<small>${e.uhr}${e.ort ? ' · ' + esc(e.ort) : e.aussen ? ' · Außer Haus' : ''}</small>` : ''}</div>`; };
    const istHeute = t => t.z === k.heute;
    const kopf = tage.map(t => `<div class="kv-dh ${istHeute(t) ? 'heute' : ''}" style="flex:${cals.length}"><b>${t.tag}</b><span>${K_WT[['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'].indexOf(t.wt)]}</span>${o.split ? `<div class="kv-sh">${cals.map(c => `<i class="${c[0]}">${esc(c[1])}</i>`).join('')}</div>` : ''}</div>`).join('');
    const ganz = tage.some(t => o.feiertage && t.ganztag.length) ? `<div class="kv-gt"><div class="kv-gl">Ganztägig</div>${tage.map(t => `<div style="flex:${cals.length}">${o.feiertage ? t.ganztag.map(g => `<span class="${g.art}">${esc(g.titel)}</span>`).join('') : ''}</div>`).join('')}</div>` : '';
    const spalten = tage.map(t => cals.map(c => { const es = alle.filter(e => e.z >= t.z && e.z < t.z + 1440 && (!c || e.cal === c[0]));
      return `<div class="kv-col ${t.frei ? 'frei' : ''}"><div class="kv-body" style="height:${(H1 - H0) * PX}px">${istHeute(t) ? `<div class="kv-now" style="top:${((k.jetzt - t.z) / 60 - H0) * PX}px"></div>` : ''}${lagen(es).map(x => evHtml(x, t)).join('')}</div></div>`; }).join('')).join('');
    const std = Array.from({ length: H1 - H0 }, (_, i) => `<div style="height:${PX}px">${i ? H0 + i + ':00' : ''}</div>`).join('');
    const d1 = tage[0], d2 = tage[tage.length - 1]; const mon = z => MONATE[new Date(BASIS + z * 60000).getUTCMonth()]; const jahr = new Date(BASIS + d2.z * 60000).getUTCFullYear();
    const titel = tage.length === 1 ? `${d1.tag}. ${mon(d1.z)} ${jahr}` : mon(d1.z) === mon(d2.z) ? `${d1.tag}.–${d2.tag}. ${mon(d1.z)} ${jahr}` : `${d1.tag}. ${mon(d1.z)} – ${d2.tag}. ${mon(d2.z)} ${jahr}`;
    const cb = (key, farbe, name) => `<div class="kv-cb" data-a="kalCal" data-v="${key}"><i style="${o[key] ? `background:${farbe};border-color:${farbe}` : `border-color:${farbe}`}">${o[key] ? '✓' : ''}</i>${name}</div>`;
    return `<div class="kv-nav">${this.miniKalender()}<div class="kv-add">＋ Kalender hinzufügen</div><div class="kv-grp">⌄ Meine Kalender</div>${cb('ich', '#479ef5', 'Kalender')}${cb('feiertage', '#4caf7d', 'Feiertage in Deutschland')}</div>
      <div class="kal"><div class="kv-top"><span class="kv-heute" data-a="kalWoche" data-v="heute">📅 Heute</span><span class="kv-pf" data-a="kalWoche" data-v="-1">↑</span><span class="kv-pf" data-a="kalWoche" data-v="1">↓</span><b>${titel} ⌄</b></div>
      <div class="kv-wrap"><div class="kv-grid" data-s="kal"><div class="kv-head"><div class="kv-sp"></div>${kopf}</div>${ganz}<div class="kv-rows"><div class="kv-std">${std}</div>${spalten}</div></div>
      ${sel ? `<div class="kal-det"><h3>${esc(sel.titel)}</h3><div class="mu">${K_WT[sel.wt]}, ${sel.datum}, ${sel.uhr} Uhr · ${sel.dauer} Min.${sel.ort ? ' · ' + esc(sel.ort) : ''}</div>${sel.cal === 'bre' ? `<div class="mu" style="margin-top:6px">Kalender: Dr. Annette Brenner${sel.aussen ? ' · Anzeigen als: Außer Haus' : ''}</div>` : ''}${(sel.mit || []).length ? `<h4>Teilnehmende</h4>${sel.mit.map(p => `<div>${esc(p.name)} <span class="ch ${p.antwort === 'zugesagt' ? 'ok' : 'open'}">${esc(p.antwort || 'offen')}</span>${p.grund ? `<div class="mu" style="font-size:11.5px;margin:2px 0 4px">„${esc(p.grund.replace(/^da /, 'Da '))}“</div>` : ''}</div>`).join('')}` : ''}${sel.fall ? `<div class="ol-az" data-a="vorgang" data-v="${sel.fall}" style="margin-top:12px">Zum Vorgang</div>` : ''}${sel.notiz ? `<h4>${sel.unterricht ? 'Stunde' : 'Gesprächsnotiz'}</h4><div class="ol-body">${absatz(sel.notiz)}</div>` : ''}${sel.unterricht ? `<div class="mu" style="margin-top:10px">Vorbereiten, beginnen und Klassenbuch: WebUntis › Mein Unterricht</div>` : ''}${sel.cal === 'bre' ? '' : `<h4>Notizen</h4><textarea class="kv-nt" data-k="kalNotiz-${esc(String(sel.id))}" placeholder="Ergebnisse, Absprachen, nächste Schritte …">${esc(sel.meine || '')}</textarea>${sel.fall ? `<label class="kv-ak"><input type="checkbox" data-k="kalAkte-${esc(String(sel.id))}"> Auch als Ergebnis in die Vorgangsakte</label>` : ''}<div class="kv-nb"><span class="olx-btn kv-sp2" data-a="kalNotiz" data-v="${esc(String(sel.id))}">Speichern</span>${sel.meine ? '<span class="mu">gespeichert</span>' : ''}</div>`}</div>` : ''}</div></div>`;
  }
  async a_kalNeu() { await this.ladePersonen(); this.neuerTermin({}); }
  async neuerTermin(v) {
    await this.ladePersonen();
    const iso = this.shell.stand.iso; const d = new Date(Date.parse(iso + 'T00:00:00Z') + 86400000); while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
    const vorschlag = (v.mit || []).filter(p => p.key !== 'MIL');
    const r = await this.shell.dialog({ titel: 'Neues Ereignis', breite: 560, html: `<label>Titel</label><input name="titel" value="${esc(v.titel || '')}"><div style="display:flex;gap:10px"><div style="flex:1"><label>Datum</label><input type="date" name="d" value="${d.toISOString().slice(0, 10)}"></div><div><label>Beginn</label><input type="time" name="t" value="14:00"></div><div><label>Dauer (Min.)</label><input type="number" name="dauer" value="30" min="15" step="15" style="width:80px"></div></div><label>Ort</label><input name="ort" value="Büro stellv. Schulleitung">
      <label>Teilnehmende</label>${vorschlag.map((p, i) => `<label class="dlg-cb"><input type="checkbox" name="p${i}" ${p.key.startsWith('e:') ? 'checked' : ''}><span>${esc(p.name)}</span><span class="mu">${esc(p.info || '')}</span></label>`).join('')}<input name="weitere" list="ol-pers" placeholder="Weitere Person einladen (Name)">${this.datalist()}`, knoepfe: [['Senden', 'pri'], ['Abbrechen']] });
    if (r.knopf !== 0) return;
    const mit = vorschlag.filter((p, i) => r.werte['p' + i]).map(p => p.key); const w = this.personAus(r.werte.weitere); if (w && !mit.includes(w)) mit.push(w);
    const z = Math.round((Date.parse(r.werte.d + 'T00:00:00Z') - Date.UTC(2026, 7, 31)) / 60000) + (+r.werte.t.slice(0, 2)) * 60 + (+r.werte.t.slice(3, 5));
    const res = await this.aktion('kalender_neu', { titel: r.werte.titel || 'Besprechung', z, dauer: +r.werte.dauer || 30, ort: r.werte.ort, mit, fall: v.fall || null });
    if (res && !res.fehler) { this.modus = 'kalender'; this.kalVon = null; await this.ladeKalender(); }
  }
}

// Zustellung planen: Auswahl Zeitpunkt (Spielzeit in Minuten)
const WTN = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export function zeitText(z) { const d = new Date(Date.UTC(2026, 7, 31) + Math.floor(z / 1440) * 864e5); const m = ((z % 1440) + 1440) % 1440; return `${WTN[d.getUTCDay()]} ${d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })} ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
export async function planenDialog(shell, vorschlag) {
  const opt = [vorschlag, vorschlag + 60, vorschlag + 6 * 60];
  const q = await shell.dialog({ titel: 'Zustellung planen', breite: 420, html: `<p class="mu">Die Nachricht wird zum gewählten Zeitpunkt verschickt. Kolleginnen und Kollegen im Frei bitte nur in dringenden Fällen anschreiben.</p><label>Senden am</label><select name="z">${opt.map(z => `<option value="${z}">${zeitText(z)}</option>`).join('')}</select>`, knoepfe: [['Zustellung planen', 'pri'], ['Abbrechen']] });
  return q.knopf === 0 ? +q.werte.z : null;
}
