/* menu-tuiles-card : menu de tuiles dégradées (style « Paramètres »), catégories et outils éditables par l'interface */
const MT_GRAD = {
  bleu: ['#1e88e5', '#0d47a1', 'Bleu'], violet: ['#7e57c2', '#4527a0', 'Violet'], ardoise: ['#78909c', '#455a64', 'Ardoise'], cyan: ['#00acc1', '#006064', 'Cyan'],
  rose: ['#ec407a', '#ad1457', 'Rose'], ambre: ['#ffa000', '#e65100', 'Ambre'], vert: ['#43a047', '#1b5e20', 'Vert'], ciel: ['#039be5', '#01579b', 'Ciel'],
  orange: ['#ff7043', '#bf360c', 'Orange'], marron: ['#8d6e63', '#4e342e', 'Marron'], or: ['#d4a017', '#8a5a00', 'Or'], turquoise: ['#26a69a', '#00695c', 'Turquoise'], rouge: ['#e53935', '#8e0000', 'Rouge']
};
const MT_SVG = {
  up: 'M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z',
  down: 'M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z',
  del: 'M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z'
};

class MenuTuilesCard extends HTMLElement {
  static getConfigElement() { return document.createElement('menu-tuiles-card-editor'); }
  static getStubConfig() {
    return { title: 'Menu', icon: '🧰', subtitle: '', columns: 2, tile_height: 96, categories: [{ name: 'Catégorie', icon: '📁', color: 'bleu', tools: [{ name: 'Outil', path: '/lovelace/0', icon: '🔧' }] }] };
  }
  setConfig(c) {
    if (!c) throw new Error('Configuration manquante');
    this._c = Object.assign({ title: 'Menu', icon: '🧰', subtitle: '', banner_color: '#546e7a', columns: 2, tile_height: 96, categories: [] }, c);
    if (!Array.isArray(this._c.categories)) this._c.categories = [];
    if (!this._root) {
      this._root = document.createElement('div');
      this.appendChild(this._root);
      this._root.addEventListener('click', ev => this._tap(ev));
      this._root.addEventListener('pointerdown', ev => this._down(ev));
      ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach(n => this._root.addEventListener(n, () => this._up()));
    }
    this._render();
  }
  getCardSize() { return 8; }
  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 6 }; }
  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    const sig = this._sig();
    if (first || sig !== this._lastSig) { this._lastSig = sig; this._render(); }
  }
  _sig() {
    const h = this._hass;
    if (!h) return '';
    const o = [];
    (this._c ? this._c.categories : []).forEach(c => (c.tools || []).forEach(t => { const i = this._info(t); o.push(i.badge + '~' + i.bbg + '~' + [].concat(i.line).join('~')); }));
    return o.join('|') + (this._mobile() ? 'm' : 'd');
  }
  /* Moteur de texte : jetons {…} puis conditions [A = B] en début de ligne.
     {entité} {entité.attribut} ; format après | : 2 (décimales), fr (état traduit), heure, date, il_y_a, ou table a=x,b=y,*=z ($ = valeur)
     {count:domaine+entité*=état|format}  {last:automation|nom|heure|il_y_a}  {maj:major|minor|patch|autre}  {lowest:Nom=entité,…|texte si tout est à 100} */
  _fmtMap(v, f) {
    let def = null, out = null;
    f.split(',').forEach(pair => {
      const i = pair.indexOf('=');
      if (i < 0) return;
      const k = pair.slice(0, i).trim(), val = pair.slice(i + 1);
      if (k === '*') def = val; else if (k === String(v) && out === null) out = val;
    });
    if (out === null) out = def === null ? String(v) : def;
    return out.split('$').join(String(v));
  }
  _dt(d, mode) {
    if (isNaN(d)) return '—';
    const hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
    if (mode === 'heure') return hm;
    if (mode === 'date') {
      const same = d.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' }) === new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });
      return same ? hm : d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'Europe/Paris' }) + ' ' + hm;
    }
    const m = Math.round((Date.now() - d) / 60000);
    return m < 1 ? 'à l’instant' : m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : Math.floor(m / 1440) + ' j';
  }
  _fmtVal(v, f, s) {
    f = (f || '').trim();
    if (!f) return String(v);
    if (f.indexOf('=') >= 0) return this._fmtMap(v, f);
    if (/^\d+$/.test(f)) { const n = Number(v); return isNaN(n) ? '—' : n.toFixed(Number(f)).replace('.', ','); }
    if (f === 'fr') { try { return this._hass.formatEntityState(s); } catch (x) { return String(v); } }
    if (f === 'heure' || f === 'date' || f === 'il_y_a') return this._dt(new Date(v), f);
    return String(v);
  }
  _matchId(pat, id) { return pat.slice(-1) === '*' ? id.indexOf(pat.slice(0, -1)) === 0 : (pat.indexOf('.') < 0 ? id.indexOf(pat + '.') === 0 : id === pat); }
  _tplv(k) {
    const h = this._hass, bar = k.indexOf('|'), body = (bar < 0 ? k : k.slice(0, bar)).trim(), f = bar < 0 ? '' : k.slice(bar + 1);
    const vals = Object.values(h.states);
    if (body.indexOf('count:') === 0) {
      const r = body.slice(6), i = r.lastIndexOf('='), pats = r.slice(0, i).split('+').map(x => x.trim()), st = r.slice(i + 1).trim();
      const n = vals.filter(e => pats.some(p => this._matchId(p, e.entity_id)) && (st === '*' || e.state === st)).length;
      return this._fmtVal(n, f);
    }
    if (body.indexOf('last:') === 0) {
      const d = body.slice(5);
      let best = 0, nm = '';
      vals.forEach(e => { if (e.entity_id.indexOf(d + '.') !== 0) return; const t = Date.parse((e.attributes || {}).last_triggered || ''); if (t > best) { best = t; nm = (e.attributes || {}).friendly_name || e.entity_id; } });
      if (f.trim() === 'nom') return nm;
      return best ? this._dt(new Date(best), f.trim() || 'heure') : '—';
    }
    if (body.indexOf('maj:') === 0) {
      const n = v => String(v || '').replace(/^v/, '').split('.').map(x => parseInt(x, 10));
      const c = { major: 0, minor: 0, patch: 0, autre: 0 };
      vals.forEach(e => { if (e.entity_id.indexOf('update.') !== 0 || e.state !== 'on') return; const a = n((e.attributes || {}).installed_version), b = n((e.attributes || {}).latest_version); if (isNaN(a[0]) || isNaN(b[0])) c.autre++; else if (b[0] > a[0]) c.major++; else if (b[1] > a[1]) c.minor++; else c.patch++; });
      return this._fmtVal(c[body.slice(4)] || 0, f);
    }
    if (body.indexOf('lowest:') === 0) {
      const l = body.slice(7).split(',').map(x => { const i = x.indexOf('='); const e = h.states[x.slice(i + 1).trim()]; return [x.slice(0, i).trim(), e ? Number(e.state) : NaN]; }).filter(x => !isNaN(x[1])).sort((a, b) => a[1] - b[1]);
      return l.length && l[0][1] < 100 ? l[0][0] + ' ' + l[0][1] + '/100' : f;
    }
    const segs = body.split('.'), id = segs.slice(0, 2).join('.'), attr = segs.slice(2).join('.'), s = h.states[id];
    let v = !s ? 'undefined' : attr ? (s.attributes || {})[attr] : s.state;
    if (v === undefined || v === null) v = 'undefined';
    if (f.indexOf('=') >= 0) return this._fmtMap(v, f);
    if (v === 'unknown' || v === 'unavailable' || v === 'undefined') return '—';
    return this._fmtVal(v, f, s);
  }
  _tpl(x) { return String(x == null ? '' : x).replace(/\{([^{}]+)\}/g, (m, k) => this._tplv(k)); }
  _cond(line) {
    const m = /^\s*\[([^\]]*)\]([\s\S]*)$/.exec(line);
    if (!m) return { ok: true, text: this._tpl(line) };
    const c = this._tpl(m[1]), t = /^(.*?)(!=|<=|>=|=|<|>)(.*)$/.exec(c);
    if (!t) return { ok: false, text: '' };
    const A = t[1].trim(), B = t[3].trim(), a = Number(A.replace(',', '.')), b = Number(B.replace(',', '.')), num = A !== '' && B !== '' && !isNaN(a) && !isNaN(b);
    let ok;
    switch (t[2]) {
      case '=': ok = num ? a === b : A === B; break;
      case '!=': ok = num ? a !== b : A !== B; break;
      case '<': ok = num && a < b; break;
      case '>': ok = num && a > b; break;
      case '<=': ok = num && a <= b; break;
      default: ok = num && a >= b;
    }
    return { ok, text: this._tpl(m[2].replace(/^ /, '')) };
  }
  _lines(v) { return (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split('\n') : []).filter(x => typeof x === 'string'); }
  _color(n) {
    const m = { rouge: '#e53935', bordeaux: 'rgba(183,28,28,.9)', cramoisi: 'rgba(198,40,40,.95)', orange: 'rgba(239,108,0,.95)' };
    n = (n || '').trim();
    return m[n] || (/^(#|rgb)/.test(n) ? n : '');
  }
  _tplInfo(t) {
    let badge = '', bbg = '';
    for (const l of this._lines(t.badge)) { const r = this._cond(l); if (r.ok) { badge = r.text; break; } }
    for (const l of this._lines(t.badge_rules)) { const r = this._cond(l); if (r.ok && r.text.trim()) { bbg = this._color(r.text); break; } }
    const line = [];
    this._lines(t.lines).forEach(l => { const r = this._cond(l); if (r.ok && r.text.trim()) line.push(r.text); });
    return { badge, bbg, line };
  }
  _mobile() { try { return window.matchMedia('(max-width: 767px)').matches; } catch (e) { return false; } }
  _esc(x) { return String(x == null ? '' : x).split('&').join('&amp;').split('<').join('&lt;').split('>').join('&gt;').split('"').join('&quot;').split("'").join('&#39;'); }
  _grad(k) {
    const g = MT_GRAD[k];
    if (g) return `linear-gradient(135deg, ${g[0]}, ${g[1]})`;
    if (/^#[0-9a-f]{6}$/i.test(k || '')) return `linear-gradient(135deg, ${k}, ${k})`;
    return `linear-gradient(135deg, ${MT_GRAD.bleu[0]}, ${MT_GRAD.bleu[1]})`;
  }
  _visible(t) {
    if (t.show_if && this._hass && !this._cond('[' + String(t.show_if).replace(/^\s*\[|\]\s*$/g, '') + '] x').ok) return false;
    if (t.show_on === 'mobile') return this._mobile();
    if (t.show_on === 'desktop') return !this._mobile();
    return true;
  }
  _info(t) {
    const h = this._hass;
    if (h && (t.badge || t.badge_rules || (Array.isArray(t.lines) && t.lines.length))) return this._tplInfo(t);
    const s = t.entity && h ? h.states[t.entity] : null;
    if (!s) return { badge: '', bbg: '', line: '' };
    const dom = t.entity.split('.')[0], a = s.attributes || {};
    if (dom === 'update') {
      const v = a.installed_version || a.latest_version || '';
      if (s.state === 'on') return { badge: '↑ MAJ', bbg: 'rgba(239,108,0,.95)', line: v ? 'v' + String(v).replace(/^v/i, '') : 'Mise à jour dispo' };
      if (s.state === 'unavailable' || s.state === 'unknown') return { badge: '', bbg: '', line: '' };
      return { badge: '', bbg: '', line: v ? 'v' + String(v).replace(/^v/i, '') : '' };
    }
    if (s.state === 'off' || s.state === 'unavailable') return { badge: 'Arrêté', bbg: '#e53935', line: '' };
    if (s.state === 'on') return { badge: '', bbg: '', line: 'En marche' };
    return { badge: '', bbg: '', line: s.state };
  }
  _glyph(t, mode) {
    const e = t.entity && this._hass ? this._hass.states[t.entity] : null;
    let src = t.image || '';
    if (!src && !t.no_image && e && e.attributes && e.attributes.entity_picture) src = e.attributes.entity_picture;
    if (src && !/^(https?:|data:)/.test(src)) { try { if (this._hass.hassUrl) src = this._hass.hassUrl(src); } catch (x) { } }
    const ic = t.icon || '🔧';
    const wm = mode === 'wm';
    const fb = ic.indexOf(':') > 0 ? `<ha-icon icon="${this._esc(ic)}" style="--mdc-icon-size:${wm ? 56 : 22}px"></ha-icon>` : this._esc(ic);
    if (!src) return wm ? fb : `<span style="font-size:24px;line-height:1">${fb}</span>`;
    if (wm) return `<img src="${this._esc(src)}" style="width:62px;height:62px;object-fit:contain" onerror="this.style.display='none'">`;
    return `<span style="width:34px;height:34px;border-radius:9px;background:rgba(255,255,255,.92);display:inline-flex;align-items:center;justify-content:center;flex:none;color:#333;font-size:20px;line-height:1"><img src="${this._esc(src)}" style="width:26px;height:26px;object-fit:contain" onerror="this.style.display='none';this.nextSibling.style.display='inline'"><span style="display:none">${fb}</span></span>`;
  }
  _tile(t, grad, ci, ti) {
    const i = this._info(t), H = this._c.tile_height;
    return `<div data-p="${this._esc(t.path || '')}" data-e="${this._esc(t.entity || '')}" data-a="${this._esc(t.start_addon || '')}" style="cursor:pointer;position:relative;overflow:hidden;box-sizing:border-box;min-height:${H}px;border-radius:14px;color:#fff;background:${grad};box-shadow:0 2px 6px rgba(0,0,0,.28);font-family:Arial,Helvetica,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none"><div style="position:relative;height:100%;min-height:${H}px;box-sizing:border-box;padding:10px;display:flex;flex-direction:column;justify-content:space-between"><span style="position:absolute;right:-6px;bottom:-12px;font-size:62px;line-height:1;opacity:.13">${this._glyph(t, 'wm')}</span><div style="display:flex;align-items:flex-start;justify-content:space-between;gap:4px;position:relative">${this._glyph(t, 'main')}${i.badge ? `<span style="background:${i.bbg || 'rgba(255,255,255,.26)'};border-radius:10px;padding:1px 7px;font-weight:700;font-size:11px;white-space:nowrap">${this._esc(i.badge)}</span>` : ''}</div><div style="position:relative"><div style="font-weight:700;font-size:14px;line-height:1.2;margin-top:6px;overflow-wrap:anywhere">${this._esc(t.name || t.path || 'Outil')}</div>${(Array.isArray(i.line) ? i.line : [i.line]).filter(Boolean).map(l => `<div style="font-size:11.5px;opacity:.95;margin-top:2px;line-height:1.3;overflow-wrap:anywhere">${this._esc(l)}</div>`).join('')}</div></div></div>`;
  }
  _render() {
    if (!this._root || !this._c) return;
    const c = this._c;
    const n = Math.max(1, Math.min(4, Number(c.columns) || 2));
    let html = `<div style="border-radius:14px;background:${this._esc(c.banner_color || '#546e7a')};color:#fff;font-family:Arial,Helvetica,sans-serif;padding:12px 16px"><div style="font-size:20px;font-weight:700;letter-spacing:.3px">${this._esc(c.icon)} ${this._esc(c.title)}</div>${c.subtitle ? `<div style="font-size:12px;opacity:.92;margin-top:2px">${this._esc(c.subtitle)}</div>` : ''}</div>`;
    if (!c.categories.length) html += '<div style="padding:16px;color:var(--secondary-text-color)">Ajoutez une catégorie dans la configuration de la carte.</div>';
    c.categories.forEach((cat, ci) => {
      const tools = (cat.tools || []).filter(t => this._visible(t));
      const grad = this._grad(cat.color), g = MT_GRAD[cat.color];
      const dot = g ? g[0] : '#546e7a';
      if (cat.name || cat.icon) html += `<div style="display:flex;align-items:center;gap:8px;margin:16px 4px 8px;color:var(--primary-text-color)"><span style="font-size:18px;line-height:1">${this._esc(cat.icon || '')}</span><span style="font-size:15px;font-weight:700;flex:1;min-width:0">${this._esc(cat.name || '')}</span><span style="background:${dot};color:#fff;border-radius:10px;padding:0 8px;font-size:11px;font-weight:700">${tools.length}</span></div>`;
      html += `<div style="display:grid;grid-template-columns:repeat(${n}, minmax(0, 1fr));gap:8px;${cat.name || cat.icon ? '' : 'margin-top:8px'}">${tools.map((t, ti) => this._tile(t, t.color ? this._grad(t.color) : grad, ci, ti)).join('')}</div>`;
    });
    this._root.innerHTML = html;
  }
  _tileOf(ev) { return ev.target && ev.target.closest ? ev.target.closest('[data-p]') : null; }
  _down(ev) {
    const el = this._tileOf(ev);
    this._held = false;
    clearTimeout(this._tm);
    if (!el) return;
    this._tm = setTimeout(() => {
      this._held = true;
      const a = el.getAttribute('data-a'), e = el.getAttribute('data-e');
      try {
        if (a) this._hass.callService('hassio', 'addon_start', { addon: a });
        else if (e) this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: e }, bubbles: true, composed: true }));
      } catch (x) { }
    }, 550);
  }
  _up() { clearTimeout(this._tm); }
  _tap(ev) {
    const el = this._tileOf(ev);
    if (!el) return;
    if (this._held) { this._held = false; return; }
    const p = el.getAttribute('data-p');
    if (!p) return;
    this.dispatchEvent(new CustomEvent('haptic', { detail: 'light', bubbles: true, composed: true }));
    window.history.pushState(null, '', p);
    window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
  }
}

class MenuTuilesCardEditor extends HTMLElement {
  setConfig(c) {
    this._c = c || {};
    if (!this._built) { this._built = true; this._build(); }
  }
  set hass(h) { this._hass = h; (this._forms || []).forEach(f => { f.hass = h; }); }
  _emit() { this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._c }, bubbles: true, composed: true })); }
  _cats() { return Array.isArray(this._c.categories) ? this._c.categories : []; }
  _set(cats) { this._c = Object.assign({}, this._c, { categories: cats }); this._emit(); }
  _mut(fn, rebuild) {
    const cats = JSON.parse(JSON.stringify(this._cats()));
    fn(cats);
    this._set(cats);
    if (rebuild) this._build();
  }
  _btn(path, title, fn) {
    const b = document.createElement('ha-icon-button');
    b.path = path; b.title = title; b.label = title;
    b.addEventListener('click', e => { e.stopPropagation(); fn(); });
    return b;
  }
  _build() {
    const openKeys = this._open || (this._open = {});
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
    const L = { title: 'Titre', icon: 'Emoji ou icône (mdi:…)', subtitle: 'Sous-titre', banner_color: 'Couleur du bandeau (#rrggbb)', columns: 'Colonnes', tile_height: 'Hauteur des tuiles (px)', name: 'Nom', color: 'Dégradé', path: 'Page (sélecteur de navigation)', entity: 'Entité (version / mise à jour)', show_on: 'Affichage', show_if: 'Afficher seulement si (ex. {input_select.x} = Eté)', tcolor: 'Dégradé de la tuile (sinon celui de la catégorie)', start_addon: 'Add-on à démarrer (appui long)', badge: 'Pastille (texte ; plusieurs lignes = première condition vraie)', badge_rules: 'Couleur de la pastille (ex. [{sensor.x} >= 90] rouge)', lines: 'Lignes de texte (une par ligne, ex. Mois {sensor.x|0} kWh)', image: 'Image (URL, sinon celle de l’entité)', no_image: 'Emoji / icône seulement (sans image)' };
    const gen = [
      { type: 'grid', name: '', schema: [{ name: 'icon', selector: { text: {} } }, { name: 'title', selector: { text: {} } }] },
      { name: 'subtitle', selector: { text: {} } },
      { type: 'grid', name: '', schema: [{ name: 'columns', selector: { number: { min: 1, max: 4, mode: 'box' } } }, { name: 'tile_height', selector: { number: { min: 60, max: 200, step: 4, mode: 'box' } } }] },
      { name: 'banner_color', selector: { text: {} } }
    ];
    root.appendChild(mk(gen, Object.assign({ icon: '🧰', title: 'Menu', subtitle: '', columns: 2, tile_height: 96, banner_color: '#546e7a' }, this._c), L, v => { this._c = Object.assign({}, this._c, v); this._emit(); }));
    const colorOpts = Object.keys(MT_GRAD).map(k => ({ value: k, label: MT_GRAD[k][2] }));
    this._cats().forEach((cat, ci) => {
      const key = 'c' + ci;
      const box = document.createElement('details');
      box.open = !!openKeys[key];
      box.addEventListener('toggle', () => { openKeys[key] = box.open; });
      box.style.cssText = 'border:1px solid var(--divider-color);border-radius:12px;padding:6px 10px';
      const sum = document.createElement('summary');
      sum.style.cssText = 'cursor:pointer;display:flex;align-items:center;gap:6px;font-weight:700;min-height:44px';
      const lab = document.createElement('span');
      lab.style.cssText = 'flex:1;min-width:0';
      lab.textContent = (cat.icon || '') + ' ' + (cat.name || 'Catégorie') + ' (' + ((cat.tools || []).length) + ')';
      sum.appendChild(lab);
      if (ci > 0) sum.appendChild(this._btn(MT_SVG.up, 'Monter', () => this._mut(c => { const x = c.splice(ci, 1)[0]; c.splice(ci - 1, 0, x); }, true)));
      if (ci < this._cats().length - 1) sum.appendChild(this._btn(MT_SVG.down, 'Descendre', () => this._mut(c => { const x = c.splice(ci, 1)[0]; c.splice(ci + 1, 0, x); }, true)));
      sum.appendChild(this._btn(MT_SVG.del, 'Supprimer la catégorie', () => { if (window.confirm('Supprimer la catégorie « ' + (cat.name || '') + ' » et ses outils ?')) this._mut(c => { c.splice(ci, 1); }, true); }));
      box.appendChild(sum);
      const inner = document.createElement('div');
      inner.style.cssText = 'display:flex;flex-direction:column;gap:8px;padding:6px 0 8px';
      inner.appendChild(mk([{ type: 'grid', name: '', schema: [{ name: 'icon', selector: { text: {} } }, { name: 'name', selector: { text: {} } }] }, { name: 'color', selector: { select: { mode: 'dropdown', options: colorOpts } } }], Object.assign({ color: 'bleu' }, cat), L, v => {
        const c2 = JSON.parse(JSON.stringify(this._cats()));
        c2[ci] = Object.assign({}, c2[ci], v); this._set(c2);
        lab.textContent = (v.icon || '') + ' ' + (v.name || 'Catégorie') + ' (' + ((c2[ci].tools || []).length) + ')';
      }));
      (cat.tools || []).forEach((t, ti) => {
        const tk = 't' + ci + '_' + ti;
        const tb = document.createElement('details');
        tb.open = !!openKeys[tk];
        tb.addEventListener('toggle', () => { openKeys[tk] = tb.open; });
        tb.style.cssText = 'border:1px solid var(--divider-color);border-radius:10px;padding:2px 8px;background:var(--secondary-background-color)';
        const ts = document.createElement('summary');
        ts.style.cssText = 'cursor:pointer;display:flex;align-items:center;gap:4px;min-height:40px';
        const tl = document.createElement('span');
        tl.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
        tl.textContent = (t.icon || '🔧') + ' ' + (t.name || t.path || 'Outil');
        ts.appendChild(tl);
        if (ti > 0) ts.appendChild(this._btn(MT_SVG.up, 'Monter', () => this._mut(c => { const a = c[ci].tools; const x = a.splice(ti, 1)[0]; a.splice(ti - 1, 0, x); }, true)));
        if (ti < (cat.tools || []).length - 1) ts.appendChild(this._btn(MT_SVG.down, 'Descendre', () => this._mut(c => { const a = c[ci].tools; const x = a.splice(ti, 1)[0]; a.splice(ti + 1, 0, x); }, true)));
        ts.appendChild(this._btn(MT_SVG.del, 'Supprimer l’outil', () => this._mut(c => { c[ci].tools.splice(ti, 1); }, true)));
        tb.appendChild(ts);
        const tsch = [
          { type: 'grid', name: '', schema: [{ name: 'icon', selector: { text: {} } }, { name: 'name', selector: { text: {} } }] },
          { name: 'path', selector: { navigation: {} } },
          { name: 'entity', selector: { entity: {} } },
          { name: 'badge', selector: { text: { multiline: true } } },
          { name: 'badge_rules', selector: { text: { multiline: true } } },
          { name: 'lines', selector: { text: { multiline: true } } },
          { name: 'color', selector: { select: { mode: 'dropdown', options: [{ value: '', label: 'Comme la catégorie' }].concat(colorOpts) } } },
          { name: 'show_if', selector: { text: {} } },
          { name: 'show_on', selector: { select: { mode: 'dropdown', options: [{ value: 'all', label: 'Partout' }, { value: 'mobile', label: 'Mobile seulement' }, { value: 'desktop', label: 'Ordinateur seulement' }] } } },
          { name: 'start_addon', selector: { text: {} } }, { name: 'image', selector: { text: {} } }, { name: 'no_image', selector: { boolean: {} } }
        ];
        tb.appendChild(mk(tsch, Object.assign({ show_on: 'all' }, t, { lines: Array.isArray(t.lines) ? t.lines.join('\n') : (t.lines || '') }), L, v => {
          const nv = Object.assign({}, v);
          if (typeof nv.lines === 'string') nv.lines = nv.lines.split('\n').map(x => x.trim()).filter(Boolean);
          if (Array.isArray(nv.lines) && !nv.lines.length) delete nv.lines;
          Object.keys(nv).forEach(k => { if (nv[k] === '' || nv[k] === undefined || nv[k] === null || (k === 'show_on' && nv[k] === 'all') || (k === 'no_image' && nv[k] === false)) delete nv[k]; });
          this._mut(c => { c[ci].tools[ti] = nv; }, false);
          tl.textContent = (nv.icon || '🔧') + ' ' + (nv.name || nv.path || 'Outil');
        }));
        inner.appendChild(tb);
      });
      const addT = document.createElement('ha-button');
      addT.textContent = 'Ajouter un outil';
      addT.addEventListener('click', () => { openKeys[key] = true; openKeys['t' + ci + '_' + (cat.tools || []).length] = true; this._mut(c => { c[ci].tools = (c[ci].tools || []).concat([{ name: 'Nouvel outil', path: '/', icon: '🔧' }]); }, true); });
      inner.appendChild(addT);
      box.appendChild(inner);
      root.appendChild(box);
    });
    const addC = document.createElement('ha-button');
    addC.textContent = 'Ajouter une catégorie';
    addC.addEventListener('click', () => { openKeys['c' + this._cats().length] = true; this._mut(c => { c.push({ name: 'Nouvelle catégorie', icon: '📁', color: 'bleu', tools: [] }); }, true); });
    root.appendChild(addC);
  }
}

if (!customElements.get('menu-tuiles-card')) customElements.define('menu-tuiles-card', MenuTuilesCard);
if (!customElements.get('menu-tuiles-card-editor')) customElements.define('menu-tuiles-card-editor', MenuTuilesCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'menu-tuiles-card', name: 'Menu de tuiles', description: 'Menu de tuiles dégradées par catégories, éditable par l’interface (ajout à la volée d’outils et de catégories)', preview: false });
