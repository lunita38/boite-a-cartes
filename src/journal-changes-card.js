/* journal-changes-card : journal des changements (état, attribut, calendrier) paramétrable par l'interface */
const JC_VERSION = '1.0.0';
const JC_PALETTE = ['hsl(24, 90%, 55%)', 'hsl(205, 85%, 55%)', 'hsl(135, 55%, 42%)', 'hsl(268, 60%, 62%)', 'hsl(340, 70%, 55%)', 'hsl(168, 62%, 40%)', 'hsl(45, 95%, 50%)', 'hsl(220, 10%, 55%)'];
const JC_BAD = ['unknown', 'unavailable'];
const JC_TYPES = { state: 'Changement d’état', attribute: 'Changement d’attribut', calendar: 'Calendrier' };
const JC_DEF_ICON = { state: 'mdi:swap-horizontal', attribute: 'mdi:tune-variant', calendar: 'mdi:calendar-clock' };

class JournalChangesCard extends HTMLElement {
  static getConfigElement() { return document.createElement('journal-changes-card-editor'); }
  static getStubConfig(hass) {
    const ids = Object.keys((hass && hass.states) || {});
    const e = ids.find(i => i.indexOf('light.') === 0) || ids[0] || '';
    return { title: 'Journal', icon: 'mdi:history', days_back: 3, max_items: 8, sources: [{ type: 'state', entity: e }] };
  }
  setConfig(c) {
    if (!c) throw new Error('Configuration manquante');
    const cfg = Object.assign({ title: 'Journal', icon: 'mdi:history', days_back: 3, days_ahead: 7, max_items: 8, hide_unavailable: true, group_days: true, show_change: true }, c);
    let src = Array.isArray(cfg.sources) ? cfg.sources.slice() : [];
    if (!src.length && cfg.entity) src = [{ type: cfg.type || 'state', entity: cfg.entity, attribute: cfg.attribute }];
    cfg.sources = src;
    this._c = cfg;
    this._ev = null; this._last = 0; this._sig = ''; this._all = false; this._loading = false;
    this._hidden = this._hidden || {};
    if (!this._root) {
      this._root = document.createElement('ha-card');
      this.appendChild(this._root);
      this._root.addEventListener('click', ev => this._click(ev));
    }
    this._render();
    if (this._hass) this._maybeFetch(true);
  }
  getCardSize() { return 6; }
  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 6 }; }
  set hass(h) {
    this._hass = h;
    this._maybeFetch(false);
  }
  _valid(s) { return s && s.entity && (s.type !== 'attribute' || s.attribute); }
  _maybeFetch(force) {
    if (!this._c || !this._hass || this._loading) return;
    const srcs = this._c.sources.filter(s => this._valid(s));
    const sig = srcs.map(s => { const o = this._hass.states[s.entity]; return o ? o.last_updated : '-'; }).join('|');
    const now = Date.now();
    if (force || (sig !== this._sig && now - this._last > 4000) || now - this._last > 300000) { this._sig = sig; this._fetch(); }
  }
  _t(p) {
    if (p.lu !== undefined) return p.lu * 1000;
    if (p.lc !== undefined) return p.lc * 1000;
    const s = p.last_updated || p.last_changed;
    return s ? Date.parse(s) : NaN;
  }
  async _fetch() {
    this._loading = true; this._last = Date.now();
    const h = this._hass, c = this._c, now = Date.now();
    const st = new Date(now - c.days_back * 86400000), en = new Date(now + c.days_ahead * 86400000);
    const srcs = c.sources.map((s, i) => Object.assign({ _i: i }, s)).filter(s => this._valid(s));
    const hist = srcs.filter(s => s.type !== 'calendar');
    const out = [];
    try {
      if (hist.length) {
        const ids = Array.from(new Set(hist.map(s => s.entity)));
        const needA = hist.some(s => s.type === 'attribute');
        let res = {};
        try {
          res = await h.callWS({ type: 'history/history_during_period', start_time: st.toISOString(), end_time: new Date(now).toISOString(), entity_ids: ids, include_start_time_state: true, significant_changes_only: false, minimal_response: false, no_attributes: !needA }) || {};
        } catch (e) { res = {}; }
        hist.forEach(s => this._fromHistory(s, res[s.entity] || [], out, h));
      }
      for (const s of srcs.filter(x => x.type === 'calendar')) {
        try {
          const r = await h.callApi('GET', 'calendars/' + s.entity + '?start=' + encodeURIComponent(st.toISOString()) + '&end=' + encodeURIComponent(en.toISOString()));
          (r || []).forEach(e => {
            const sd = e.start.dateTime || e.start.date;
            out.push({ t: Date.parse(sd), src: s._i, kind: 'calendar', allday: !e.start.dateTime, title: e.summary || '', detail: e.description || e.location || '', end: Date.parse(e.end.dateTime || e.end.date) });
          });
        } catch (e) { }
      }
    } catch (e) { }
    out.sort((a, b) => b.t - a.t);
    this._ev = out; this._loading = false; this._last = Date.now(); this._render();
  }
  _fmtState(o, v) { try { if (o && this._hass.formatEntityState) return this._hass.formatEntityState(o, v); } catch (e) { } return v; }
  _fmtAttr(o, a, v) {
    try { if (o && this._hass.formatEntityAttributeValue) return this._hass.formatEntityAttributeValue(o, a, v); } catch (e) { }
    return (v !== null && typeof v === 'object') ? JSON.stringify(v) : String(v);
  }
  _fromHistory(s, pts, out, h) {
    const o = h.states[s.entity], hide = this._c.hide_unavailable;
    let prev, started = false, attrs = null;
    pts.forEach(p => {
      const t = this._t(p);
      if (isNaN(t)) return;
      if (p.a !== undefined) attrs = p.a;
      const val = s.type === 'attribute' ? (attrs ? attrs[s.attribute] : undefined) : p.s;
      if (s.type === 'attribute' && hide && JC_BAD.indexOf(p.s) >= 0) return;
      if (s.type === 'state' && hide && JC_BAD.indexOf(p.s) >= 0) return;
      if (!started) { started = true; prev = val; return; }
      const same = s.type === 'attribute' ? JSON.stringify(val) === JSON.stringify(prev) : val === prev;
      if (same) return;
      out.push({ t: t, src: s._i, kind: s.type, from: prev, to: val });
      prev = val;
    });
  }
  _esc(x) { return String(x == null ? '' : x).split('&').join('&amp;').split('<').join('&lt;').split('>').join('&gt;').split('"').join('&quot;'); }
  _col(i) {
    const s = this._c.sources[i] || {};
    let k = s.color;
    if (!k) return JC_PALETTE[i % JC_PALETTE.length];
    if (/^(#|hsl|rgb|var\()/.test(k)) return k;
    if (k === 'primary' || k === 'accent') return 'var(--' + k + '-color)';
    return 'var(--' + k + '-color, ' + JC_PALETTE[i % JC_PALETTE.length] + ')';
  }
  _name(i) {
    const s = this._c.sources[i] || {};
    if (s.name) return s.name;
    const o = this._hass && this._hass.states[s.entity];
    return (o && o.attributes.friendly_name) || s.entity || '';
  }
  _icon(i) {
    const s = this._c.sources[i] || {};
    if (s.icon) return s.icon;
    const o = this._hass && this._hass.states[s.entity];
    return (s.type !== 'calendar' && o && o.attributes.icon) || JC_DEF_ICON[s.type] || 'mdi:history';
  }
  _day(t) {
    const d = new Date(t), n = new Date(), z = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((z(d) - z(n)) / 86400000);
    if (diff === 0) return 'AUJOURD’HUI';
    if (diff === -1) return 'HIER';
    if (diff === 1) return 'DEMAIN';
    return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
  }
  // Détail d'un évènement de calendrier : les descriptions « Statistiques journalières » sont mises en pastilles
  _calDetail(d) {
    if (!d) return '';
    const out = [];
    let m = d.match(/Mode ([^.]+)\./); if (m) out.push(['mdi:weather-partly-cloudy', m[1]]);
    m = d.match(/Index de chauffe à ([0-9.]+) ?%/); if (m) out.push(['mdi:fire', m[1].replace('.', ',') + ' %']);
    m = d.match(/Planning de chauffe : ([^.]+)\./); if (m) out.push(['mdi:calendar-clock', m[1]]);
    m = d.match(/en moyenne ([0-9.]+) ?°c/i); if (m) out.push(['mdi:thermometer', m[1].replace('.', ',') + ' °C']);
    if (!out.length) return `<div style="font-size:10.5px;color:var(--secondary-text-color);margin-top:1px">${this._esc(d)}</div>`;
    return `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">${out.map(c => `<span style="display:inline-flex;align-items:center;gap:3px;border-radius:9px;padding:1px 7px 1px 5px;font-size:10px;font-weight:700;white-space:nowrap;color:var(--primary-text-color);background:var(--secondary-background-color)"><ha-icon icon="${c[0]}" style="--mdc-icon-size:12px"></ha-icon>${this._esc(c[1])}</span>`).join('')}</div>`;
  }
  _row(e, fut) {
    const c = this._c, col = this._col(e.src), s = c.sources[e.src] || {};
    const o = this._hass && this._hass.states[s.entity];
    const hh = e.allday ? 'Jour' : new Date(e.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    let title = '', det = '';
    if (e.kind === 'calendar') {
      title = e.title;
      det = this._calDetail(e.detail);
    } else {
      let a = e.kind === 'attribute' ? this._fmtAttr(o, s.attribute, e.to) : this._fmtState(o, e.to);
      let b = e.from === undefined || e.from === null ? '' : (e.kind === 'attribute' ? this._fmtAttr(o, s.attribute, e.from) : this._fmtState(o, e.from));
      if (a === undefined || a === null || a === 'undefined') a = '—';
      let an = '';
      if (e.kind === 'attribute') { try { an = (o && this._hass.formatEntityAttributeName) ? this._hass.formatEntityAttributeName(o, s.attribute) : s.attribute; } catch (x) { an = s.attribute; } }
      title = this._name(e.src) + (an ? ' · ' + an : '');
      const chip = (t, strong) => `<span style="display:inline-block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom;padding:0 7px;border-radius:9px;font-size:10.5px;font-weight:${strong ? 800 : 600};color:${strong ? col : 'var(--secondary-text-color)'};background:color-mix(in srgb, ${strong ? col : 'var(--secondary-text-color)'} 16%, transparent)">${this._esc(t)}</span>`;
      det = `<div style="display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin-top:2px">${(c.show_change && b !== '') ? chip(b, false) + '<span style="font-size:11px;color:var(--secondary-text-color)">→</span>' : ''}${chip(a, true)}</div>`;
    }
    return `<div style="display:flex;gap:8px;align-items:flex-start;padding-bottom:9px"><div style="width:36px;flex:none;font-size:10.5px;color:var(--secondary-text-color);padding-top:5px">${hh}</div><div style="width:24px;height:24px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;color:${fut ? col : '#fff'};background:${fut ? 'transparent' : col};${fut ? 'outline:2px dashed ' + col + ';outline-offset:-1px' : ''}"><ha-icon icon="${this._esc(this._icon(e.src))}" style="--mdc-icon-size:15px"></ha-icon></div><div style="flex:1;min-width:0"><div style="font-size:12px;font-weight:700;line-height:1.25;padding-top:3px;color:var(--primary-text-color)">${this._esc(title)}</div>${det}</div></div>`;
  }
  _band(txt, col, n) {
    return `<div style="display:flex;align-items:center;justify-content:space-between;margin:8px -14px 9px;padding:4px 14px;background:var(--secondary-background-color);border-left:4px solid ${col}"><span style="font-size:11px;font-weight:800;letter-spacing:.5px;color:var(--primary-text-color)">${this._esc(txt)}</span>${n ? `<span style="background:${col};color:#fff;border-radius:9px;padding:0 7px;font-size:10px;font-weight:700">${n}</span>` : ''}</div>`;
  }
  _render() {
    if (!this._root || !this._c) return;
    const c = this._c, now = Date.now();
    const srcs = c.sources;
    let evs = (this._ev || []).filter(e => !this._hidden[e.src]);
    const fut = evs.filter(e => e.t > now).sort((a, b) => a.t - b.t), past = evs.filter(e => e.t <= now);
    const lim = this._all ? 9999 : c.max_items, shown = past.slice(0, lim);
    let body = '';
    if (!srcs.some(s => this._valid(s))) body = '<div style="padding:12px 0;color:var(--secondary-text-color);font-size:12px">Ajoutez une source dans la configuration de la carte.</div>';
    else if (!this._ev) body = '<div style="padding:12px 0;color:var(--secondary-text-color);font-size:12px">Chargement…</div>';
    else {
      if (fut.length) body += this._band('À VENIR', 'var(--accent-color, #e040fb)', fut.length) + fut.map(e => `<div style="font-size:9.5px;color:var(--secondary-text-color);margin:0 0 1px 44px">${this._esc(this._day(e.t).toLowerCase())}</div>` + this._row(e, true)).join('');
      let last = '';
      const cnt = {};
      past.forEach(e => { const k = this._day(e.t); cnt[k] = (cnt[k] || 0) + 1; });
      shown.forEach(e => {
        const d = this._day(e.t);
        if (c.group_days && d !== last) { body += this._band(d, d === 'AUJOURD’HUI' ? 'hsl(135, 55%, 42%)' : (d === 'HIER' ? 'hsl(205, 85%, 55%)' : 'hsl(220, 10%, 55%)'), cnt[d]); last = d; }
        body += this._row(e, false);
      });
      if (!shown.length && !fut.length) body = '<div style="padding:12px 0;color:var(--secondary-text-color);font-size:12px">Aucun changement sur la période.</div>';
      if (past.length > c.max_items) body += `<div data-all="1" style="text-align:center;font-size:11px;font-weight:700;color:var(--secondary-text-color);cursor:pointer;padding:4px">${this._all ? 'Réduire ▲' : 'Voir tout (' + past.length + ') ▼'}</div>`;
    }
    const multi = srcs.filter(s => this._valid(s)).length > 1;
    const chips = multi ? `<div style="display:flex;flex-wrap:wrap;gap:5px;padding:0 14px 4px">${srcs.map((s, i) => this._valid(s) ? `<span data-src="${i}" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;padding:1px 8px 1px 5px;border-radius:10px;font-size:10.5px;font-weight:700;color:var(--primary-text-color);opacity:${this._hidden[i] ? .4 : 1};background:color-mix(in srgb, ${this._col(i)} 18%, transparent)"><span style="width:8px;height:8px;border-radius:50%;background:${this._col(i)}"></span>${this._esc(this._name(i))}</span>` : '').join('')}</div>` : '';
    const total = this._ev ? (this._ev.filter(e => e.t <= now).length) : '…';
    this._root.innerHTML = `<div style="padding:12px 14px 4px;display:flex;align-items:center;gap:9px"><ha-icon icon="${this._esc(c.icon)}" style="--mdc-icon-size:22px;color:var(--primary-color)"></ha-icon><div style="flex:1;min-width:0;font-weight:800;font-size:15px;color:var(--primary-text-color);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${this._esc(c.title)}</div><span style="background:var(--secondary-background-color);color:var(--secondary-text-color);border-radius:10px;padding:1px 9px;font-weight:700;font-size:10.5px">${total}</span></div>${chips}<div style="padding:4px 14px 8px">${body}</div>`;
  }
  _click(ev) {
    const t = ev.target.closest ? ev.target.closest('[data-src],[data-all]') : null;
    if (!t) return;
    if (t.hasAttribute('data-all')) { this._all = !this._all; this._render(); return; }
    const i = t.getAttribute('data-src');
    this._hidden[i] = !this._hidden[i];
    this._render();
  }
}

class JournalChangesCardEditor extends HTMLElement {
  setConfig(c) { this._c = c || {}; this._build(); }
  set hass(h) { this._hass = h; (this._forms || []).forEach(f => { f.hass = h; }); }
  _emit() { this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._c }, bubbles: true, composed: true })); }
  _srcs() { return Array.isArray(this._c.sources) ? this._c.sources : []; }
  _setSources(a) { this._c = Object.assign({}, this._c, { sources: a }); this._emit(); }
  _build() {
    this._forms = [];
    this.innerHTML = '';
    const root = document.createElement('div');
    root.style.cssText = 'display:flex;flex-direction:column;gap:12px';
    this.appendChild(root);
    const mk = (schema, data, labels, onChange) => {
      const f = document.createElement('ha-form');
      f.hass = this._hass; f.schema = schema; f.data = data;
      f.computeLabel = s => labels[s.name] || s.name;
      f.addEventListener('value-changed', e => { e.stopPropagation(); onChange(e.detail.value); });
      this._forms.push(f);
      return f;
    };
    const L = { title: 'Titre', icon: 'Icône', days_back: 'Jours passés', days_ahead: 'Jours à venir (calendriers)', max_items: 'Lignes visibles', hide_unavailable: 'Ignorer « inconnu / indisponible »', group_days: 'Regrouper par jour', show_change: 'Afficher l’ancienne valeur', type: 'Type de source', entity: 'Entité', attribute: 'Attribut', name: 'Nom affiché', color: 'Couleur' };
    const gen = [
      { name: 'title', selector: { text: {} } },
      { name: 'icon', selector: { icon: {} } },
      { type: 'grid', name: '', schema: [{ name: 'days_back', selector: { number: { min: 1, max: 30, mode: 'box' } } }, { name: 'days_ahead', selector: { number: { min: 0, max: 30, mode: 'box' } } }, { name: 'max_items', selector: { number: { min: 3, max: 50, mode: 'box' } } }] },
      { type: 'grid', name: '', schema: [{ name: 'hide_unavailable', selector: { boolean: {} } }, { name: 'group_days', selector: { boolean: {} } }, { name: 'show_change', selector: { boolean: {} } }] }
    ];
    const defs = { title: 'Journal', icon: 'mdi:history', days_back: 3, days_ahead: 7, max_items: 8, hide_unavailable: true, group_days: true, show_change: true };
    root.appendChild(mk(gen, Object.assign({}, defs, this._c), L, v => { this._c = Object.assign({}, this._c, v); this._emit(); }));
    const h = document.createElement('div');
    h.style.cssText = 'font-weight:700;margin-top:4px';
    h.textContent = 'Sources (état, attribut ou calendrier — plusieurs possibles)';
    root.appendChild(h);
    this._srcs().forEach((s, i) => {
      const box = document.createElement('div');
      box.style.cssText = 'border:1px solid var(--divider-color);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px';
      const top = document.createElement('div');
      top.style.cssText = 'display:flex;align-items:center;justify-content:space-between';
      top.innerHTML = `<b>Source ${i + 1}</b>`;
      const del = document.createElement('ha-icon-button');
      del.path = 'M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z';
      del.addEventListener('click', () => { const a = this._srcs().slice(); a.splice(i, 1); this._setSources(a); this._build(); });
      top.appendChild(del);
      box.appendChild(top);
      const type = s.type || 'state';
      const sch = [
        { name: 'type', selector: { select: { mode: 'dropdown', options: [{ value: 'state', label: JC_TYPES.state }, { value: 'attribute', label: JC_TYPES.attribute }, { value: 'calendar', label: JC_TYPES.calendar }] } } },
        { name: 'entity', selector: { entity: type === 'calendar' ? { domain: 'calendar' } : {} } }
      ];
      if (type === 'attribute' && s.entity) sch.push({ name: 'attribute', selector: { attribute: { entity_id: s.entity } } });
      sch.push({ type: 'grid', name: '', schema: [{ name: 'name', selector: { text: {} } }, { name: 'icon', selector: { icon: {} } }] });
      sch.push({ name: 'color', selector: { ui_color: { include_none: true } } });
      box.appendChild(mk(sch, Object.assign({ type: 'state' }, s), L, v => {
        const a = this._srcs().slice(); const old = a[i] || {};
        const nv = Object.assign({}, v);
        Object.keys(nv).forEach(k => { if (nv[k] === '' || nv[k] === undefined || nv[k] === null) delete nv[k]; });
        a[i] = nv; this._setSources(a);
        if ((old.type || 'state') !== (nv.type || 'state') || old.entity !== nv.entity) this._build();
      }));
      root.appendChild(box);
    });
    const add = document.createElement('ha-button');
    add.textContent = 'Ajouter une source';
    add.addEventListener('click', () => { this._setSources(this._srcs().concat([{ type: 'state' }])); this._build(); });
    root.appendChild(add);
  }
}

if (!customElements.get('journal-changes-card')) customElements.define('journal-changes-card', JournalChangesCard);
if (!customElements.get('journal-changes-card-editor')) customElements.define('journal-changes-card-editor', JournalChangesCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'journal-changes-card', name: 'Journal des changements', description: 'Journal d’événements : changements d’état, d’attribut ou calendrier (plusieurs sources possibles)', preview: false });
