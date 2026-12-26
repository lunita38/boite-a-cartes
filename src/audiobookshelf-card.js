/*
 * audiobookshelf-card — écoute, bibliothèques et serveur Audiobookshelf (intégration audiobookshelf_plus).
 * Tout est retrouvé à partir du lecteur de l'utilisateur (ex. media_player.audiobookshelf_plus_luna) :
 * le suffixe donne les capteurs d'écoute, les capteurs « items_* » donnent les bibliothèques.
 * Actions : reprendre l'écoute sur une enceinte, scanner une bibliothèque, année en revue,
 * effacer la progression du dernier élément (avec confirmation).
 */
const ABS_DEFAUTS = { title: 'Audiobookshelf', plie_biblios: false, plie_annee: true, plie_serveur: true };
const absOk = (s) => s && s.state !== 'unavailable' && s.state !== 'unknown';
const absN = (s, d = 1) => { const n = parseFloat(s && s.state); return isNaN(n) ? '–' : n.toFixed(d).replace('.', ','); };
const absH = (s) => { const n = parseFloat(s && s.state); if (isNaN(n)) return '–'; if (n < 1) return `${Math.round(n * 60)} min`; return `${n.toFixed(n < 10 ? 1 : 0).replace('.', ',')} h`; };
const absHM = (sec) => { const m = Math.round((sec || 0) / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };
const absEsc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

class AudiobookshelfCard extends HTMLElement {
  static getConfigElement() { return document.createElement('audiobookshelf-card-editor'); }
  static getStubConfig(hass) {
    const e = Object.keys((hass && hass.states) || {}).find((k) => /^media_player\.audiobookshelf/.test(k));
    return { entity: e || 'media_player.audiobookshelf_plus_luna' };
  }
  setConfig(config) {
    if (!config || !config.entity) throw new Error("Choisis le lecteur Audiobookshelf de l'utilisateur (entity).");
    this._c = Object.assign({}, ABS_DEFAUTS, config);
    this._open = this._open || { biblios: !this._c.plie_biblios, annee: !this._c.plie_annee, serveur: !this._c.plie_serveur };
    this._confirm = null;
    if (!this.shadowRoot) { this.attachShadow({ mode: 'open' }); this.shadowRoot.addEventListener('click', (e) => this._clic(e)); }
    if (this._hass) this._maj();
  }
  getCardSize() { return 7; }
  set hass(h) {
    this._hass = h;
    if (!this._c) return;
    if (!this._annee1 && this._open.annee) { this._annee1 = true; this._chargeAnnee(); }
    const ids = this._ids();
    const sig = ids.map((i) => { const s = h.states[i]; return s ? s.state + (i === this._c.entity ? JSON.stringify(s.attributes.last_position) + s.attributes.last_title : '') : ''; }).join('|');
    if (sig !== this._sig) { this._sig = sig; this._maj(); }
  }
  _suffixe() { return this._c.entity.replace(/^media_player\./, ''); }
  _serveur() { return this._c.serveur || this._suffixe().replace(/_[^_]+$/, ''); }
  _biblios() {
    const S = this._hass.states;
    return Object.keys(S).filter((k) => /^sensor\.items_/.test(k) && S[k].attributes.friendly_name && /Items$/.test(S[k].attributes.friendly_name)).map((k) => {
      const slug = k.replace('sensor.items_', '');
      return { slug, nom: S[k].attributes.friendly_name.replace(/ Items$/, ''), items: S[k] };
    });
  }
  _ids() {
    const sf = this._suffixe(), sv = this._serveur();
    const l = [this._c.entity, `sensor.users_online_${sv}`, `sensor.users_${sv}`, `sensor.open_sessions_${sv}`, `binary_sensor.realtime_updates_${sv}`, `sensor.listening_now_${sv}`, `update.server_${sv}`, `update.${sv}`];
    ['today', 'this_week', 'this_month', 'this_year', 'all_time'].forEach((p) => l.push(`sensor.listening_${p}_${sf}`));
    this._biblios().forEach((b) => {
      ['items', 'duration', 'size', 'issues', 'last_scan', 'recently_added'].forEach((n) => l.push(`sensor.${n}_${b.slug}`));
      l.push(`binary_sensor.scanning_${b.slug}`);
    });
    return l;
  }
  _s(id) { return this._hass.states[id]; }

  async _clic(e) {
    const el = e.composedPath().find((n) => n.dataset && n.dataset.a);
    if (!el) return;
    const a = el.dataset.a, h = this._hass;
    if (a === 'fold') { this._open[el.dataset.k] = !this._open[el.dataset.k]; this._maj(); if (el.dataset.k === 'annee' && this._open.annee && !this._annee) this._chargeAnnee(); }
    else if (a === 'enceinte') { this._enceinte = el.dataset.id; this._maj(); }
    else if (a === 'reprendre') {
      const cible = this._enceinte || (this._c.enceintes || [])[0] || this._c.enceinte;
      if (!cible) { this._msg = 'Choisis une enceinte.'; this._maj(); return; }
      try { await h.callService('audiobookshelf_plus', 'continue_listening', { entity_id: cible }); this._msg = 'Lecture lancée ✓'; } catch (err) { this._msg = 'Échec : ' + (err.message || err); }
      this._maj(); setTimeout(() => { this._msg = null; this._maj(); }, 2500);
    } else if (a === 'scan') h.callService('button', 'press', { entity_id: el.dataset.id });
    else if (a === 'efface') {
      if (this._confirm !== 'efface') { this._confirm = 'efface'; this._maj(); clearTimeout(this._tc); this._tc = setTimeout(() => { this._confirm = null; this._maj(); }, 5000); return; }
      this._confirm = null;
      const m = /\/cover\/[^/]+\/([^/?]+)/.exec((this._s(this._c.entity).attributes.last_cover) || '');
      if (m) { await h.callService('audiobookshelf_plus', 'remove_progress', { item_id: m[1] }); this._msg = 'Progression effacée ✓'; setTimeout(() => { this._msg = null; this._maj(); }, 2500); }
      this._maj();
    }
  }
  // derniers éléments ajoutés à une bibliothèque : attribut « data » du capteur recently_added (les 10 derniers)
  _derniers(b, ra) {
    const L = ((ra && ra.attributes && ra.attributes.data) || []).filter((x) => x && x.title);
    if (!L.length) return '';
    const k = 'ajouts_' + b.slug, ouv = this._open[k];
    const corps = ouv ? `<div class="ajouts">${L.map((x) => {
      const info = [x.author, x.narrator ? 'lu par ' + x.narrator : '', x.series].filter(Boolean).map(absEsc).join(' · ');
      const d = x.aired || x.airdate, dt = d ? new Date(d).toLocaleDateString('fr-FR') : '';
      return `<div class="aj"><div class="cv">${x.poster ? `<img src="${absEsc(x.poster)}" loading="lazy" onerror="this.remove()">` : '📖'}</div><div style="flex:1;min-width:0"><b class="nom">${absEsc(x.title)}</b>${info ? `<div class="sm">${info}</div>` : ''}<div class="sm">${[dt ? 'ajouté le ' + dt : '', x.genres ? absEsc(String(x.genres).replace(/:/g, ' › ')) : ''].filter(Boolean).join(' · ')}</div></div>${x.deep_link ? `<a class="btn o s" href="${absEsc(x.deep_link)}" target="_blank" rel="noopener">↗</a>` : ''}</div>`;
    }).join('')}</div>` : '';
    return `<div class="rowaj"><span class="btn o s" data-a="fold" data-k="${k}">🆕 Derniers ajouts (${L.length}) ${ouv ? '▴' : '▾'}</span>${corps}</div>`;
  }
  async _chargeAnnee() {
    try {
      const r = await this._hass.callWS({ type: 'call_service', domain: 'audiobookshelf_plus', service: 'get_year_in_review', service_data: {}, return_response: true });
      this._annee = r.response; this._anneeErr = null;
    } catch (e) { this._anneeErr = 'Lecture impossible : ' + (e.message || e); }
    this._maj();
  }

  _maj() {
    if (!this._hass || !this._c) return;
    const h = this._hass, sf = this._suffixe(), sv = this._serveur();
    const lec = this._s(this._c.entity);
    if (!absOk(lec) && !lec) { this.shadowRoot.innerHTML = `<style>${ABS_CSS}</style><ha-card><div class="hd"><span class="e">🎧</span>${absEsc(this._c.title)}</div><div class="in"><div class="hach zone">Lecteur introuvable : ${absEsc(this._c.entity)}</div></div></ha-card>`; return; }
    const at = (lec && lec.attributes) || {};
    const enligne = this._s(`sensor.users_online_${sv}`);
    const enceintes = (this._c.enceintes && this._c.enceintes.length ? this._c.enceintes : (this._c.enceinte ? [this._c.enceinte] : []));
    const cur = this._enceinte || enceintes[0];
    const chips = enceintes.length > 1 ? `<div class="chips">${enceintes.map((id) => `<span class="chip ${id === cur ? 'on' : ''}" data-a="enceinte" data-id="${id}">🔈 ${absEsc((h.states[id] && h.states[id].attributes.friendly_name) || id)}</span>`).join('')}</div>` : '';
    const nomCur = cur ? ((h.states[cur] && h.states[cur].attributes.friendly_name) || cur) : null;
    const pct = at.last_duration ? Math.min(100, (at.last_position / at.last_duration) * 100) : 0;
    const reprise = at.last_title ? `<div class="in"><div class="row0"><div class="cov">${at.last_cover ? `<img src="${absEsc(at.last_cover)}" onerror="this.remove()">` : '🎧'}</div><div style="flex:1;min-width:0"><b class="nom">${absEsc(at.last_title)}</b><div class="sm">${absEsc(at.last_author || '')}</div><div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div><div class="sm">${absHM(at.last_position)} / ${absHM(at.last_duration)}</div></div></div>
${chips}<div class="acts"><span class="btn" data-a="reprendre">▶ Reprendre${nomCur ? ' · ' + absEsc(nomCur) : ''}</span><span class="btn o ${this._confirm === 'efface' ? 'bad' : ''}" data-a="efface">${this._confirm === 'efface' ? 'Confirmer ?' : '🗑 Effacer la progression'}</span></div>${this._msg ? `<div class="sm ok">${absEsc(this._msg)}</div>` : ''}</div>` : '<div class="in"><div class="sm">Rien écouté récemment.</div></div>';
    const t = (v, l, c = '') => `<div class="t ${c}"><b>${v}</b><span>${l}</span></div>`;
    const stats = `<div class="in"><div class="grid">${t(absH(this._s(`sensor.listening_today_${sf}`)), 'Aujourd’hui')}${t(absH(this._s(`sensor.listening_this_week_${sf}`)), 'Semaine')}${t(absH(this._s(`sensor.listening_this_year_${sf}`)), 'Année', 'pri')}</div></div>`;
    const bib = this._biblios().map((b) => {
      const S = (n) => this._s(`sensor.${n}_${b.slug}`), sc = this._s(`binary_sensor.scanning_${b.slug}`), btn = `button.scan_library_${b.slug}`;
      const ls = S('last_scan'), d = ls && ls.state && ls.state.length > 8 ? new Date(ls.state).toLocaleDateString('fr-FR') : '–';
      const ra = S('recently_added'), da = ra && ra.state && ra.state.length > 8 ? new Date(ra.state).toLocaleDateString('fr-FR') : '–';
      const pb = S('issues') && parseFloat(S('issues').state) > 0;
      return `<div class="rowb"><div class="row"><div style="flex:1;min-width:0"><b>${absEsc(b.nom)}</b> ${sc && sc.state === 'on' ? '<span class="pill w">scan en cours</span>' : ''}${pb ? `<span class="pill b">${absN(S('issues'), 0)} problème(s)</span>` : ''}<div class="sm">${absN(S('items'), 0)} élément(s) · ${absH(S('duration'))} · ${absN(S('size'), 1)} Go</div><div class="sm">Dernier scan : ${d} · dernier ajout : ${da}</div></div><span class="btn o ${sc && sc.state === 'on' ? 'occ' : ''}" data-a="scan" data-id="${btn}">${sc && sc.state === 'on' ? '⟳ Scan en cours…' : '⟳ Scanner'}</span></div>${this._derniers(b, ra)}</div>`;
    }).join('') || '<div class="sm">Aucune bibliothèque trouvée.</div>';
    const A = this._annee;
    const annee = this._anneeErr ? `<div class="sm">${absEsc(this._anneeErr)}</div>` : !A ? '<div class="sm">Chargement…</div>' : `<div class="grid">${t(A.books_finished, 'Livres finis', 'ok')}${t(A.sessions, 'Sessions')}${t(`${Math.round(A.hours)} h`, 'Écoutées', 'pri')}</div><div class="sp"></div><div class="sm">Livres ${Math.round(A.book_hours)} h · Podcasts ${Math.round(A.podcast_hours)} h${A.top_month ? ` · mois record : ${absEsc(A.top_month.name)} (${Math.round(A.top_month.hours)} h)` : ''}</div>${A.top_authors && A.top_authors.length ? `<div class="sm">Auteurs : ${A.top_authors.slice(0, 3).map((x) => absEsc(x.name || x)).join(', ')}</div>` : ''}`;
    const up = this._s(`update.server_${sv}`), ui = this._s(`update.${sv}`), rt = this._s(`binary_sensor.realtime_updates_${sv}`);
    const serveur = `<div class="sm">Version ${absEsc((up && up.attributes.installed_version) || '–')} ${up && up.state === 'on' ? `<span class="pill w">mise à jour ${absEsc(up.attributes.latest_version)}</span>` : '<span class="pill">à jour</span>'}</div><div class="sm">${absN(this._s(`sensor.users_${sv}`), 0)} utilisateur(s) · ${absN(this._s(`sensor.users_online_${sv}`), 0)} en ligne · ${absN(this._s(`sensor.listening_now_${sv}`), 0)} écoute(nt) maintenant</div><div class="sm">${absN(this._s(`sensor.open_sessions_${sv}`), 0)} session(s) ouverte(s) · temps réel : ${rt && rt.state === 'on' ? '<span class="pill">actif</span>' : '<span class="pill b">coupé</span>'}</div><div class="sm">Intégration : ${ui ? (ui.state === 'on' ? `<span class="pill w">mise à jour ${absEsc(ui.attributes.latest_version)}</span>` : `version ${absEsc(ui.attributes.installed_version || '–')} <span class="pill">à jour</span>`) : '–'}</div>`;
    const fold = (k, e, ti, inner) => `<div class="sec"><div class="hd s" data-a="fold" data-k="${k}"><span class="e">${e}</span>${ti}<span class="chev">${this._open[k] ? '▾' : '▸'}</span></div>${this._open[k] ? `<div class="in">${inner}</div>` : ''}</div>`;
    this.shadowRoot.innerHTML = `<style>${ABS_CSS}</style><ha-card><div class="hd"><span class="e">🎧</span>${absEsc(this._c.title)}<span class="r">${this._biblios().some((b) => (this._s(`binary_sensor.scanning_${b.slug}`) || {}).state === 'on') ? '<span class="pill w">scan en cours</span> ' : ''}${enligne && absN(enligne, 0) !== '0' ? `<span class="pill">${absN(enligne, 0)} en ligne</span>` : ''}</span></div>${reprise}${stats}${fold('biblios', '📚', 'Bibliothèques', bib)}${fold('annee', '🏆', 'Année en revue', annee)}${fold('serveur', '🖥️', 'Serveur', serveur)}</ha-card>`;
  }
}
const ABS_CSS = `
:host{display:block}ha-card{overflow:hidden;border-radius:10px;box-shadow:none;border:1px solid var(--divider-color)}
.hd{display:flex;align-items:center;gap:8px;padding:10px 12px;font-weight:800;font-size:15px}.hd.s{font-size:13px;cursor:pointer;border-top:1px solid var(--divider-color)}
.hd .r{margin-left:auto}.e{font-size:18px}.chev{margin-left:auto;color:var(--secondary-text-color)}
.in{padding:0 12px 12px}.sp{height:6px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.t{border:1px solid var(--divider-color);border-radius:8px;padding:7px 4px;text-align:center;min-width:0}
.t b{display:block;font-size:16px;font-weight:800}.t span{font-size:11px;color:var(--secondary-text-color);font-weight:600}
.t.pri b{color:var(--primary-color)}.t.ok b{color:var(--success-color,#43a047)}
.pill{display:inline-block;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:800;background:color-mix(in srgb,var(--success-color,#43a047) 18%,transparent);color:var(--success-color,#43a047)}
.pill.w{background:color-mix(in srgb,var(--warning-color,#fb8c00) 18%,transparent);color:var(--warning-color,#fb8c00)}.pill.b{background:color-mix(in srgb,var(--error-color,#e53935) 18%,transparent);color:var(--error-color,#e53935)}
.rowb{border-top:1px solid var(--divider-color)}.rowb:first-child{border-top:0}.rowb .row{border-top:0}.rowaj{padding:0 0 8px}.btn.s{padding:5px 9px;font-size:11px}.ajouts{margin-top:6px;border-left:2px solid var(--divider-color);padding-left:8px}.aj{display:flex;gap:8px;align-items:center;padding:5px 0}.aj .cv{width:36px;height:36px;border-radius:6px;overflow:hidden;flex:none;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,color-mix(in srgb,var(--primary-color) 40%,transparent),color-mix(in srgb,var(--warning-color,#fb8c00) 35%,transparent))}.aj .cv img{width:100%;height:100%;object-fit:cover}a.btn{text-decoration:none;color:var(--primary-text-color)}.row0{display:flex;gap:10px;align-items:center;margin-bottom:8px}.row{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--divider-color);font-size:13px}.row:first-child{border-top:0}
.cov{width:56px;height:56px;border-radius:8px;overflow:hidden;flex:none;display:flex;align-items:center;justify-content:center;font-size:22px;background:linear-gradient(135deg,color-mix(in srgb,var(--primary-color) 40%,transparent),color-mix(in srgb,var(--warning-color,#fb8c00) 35%,transparent))}.cov img{width:100%;height:100%;object-fit:cover}
.nom{display:block;word-break:break-word;font-size:13px}.sm{font-size:11px;color:var(--secondary-text-color);font-weight:600}.sm.ok{color:var(--success-color,#43a047);margin-top:6px}
.bar{height:6px;border-radius:3px;background:var(--divider-color);overflow:hidden;margin:5px 0}.bar i{display:block;height:100%;background:var(--primary-color)}
.acts{display:flex;flex-wrap:wrap;gap:6px}.chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.chip{padding:6px 10px;border-radius:14px;border:1px solid var(--divider-color);font-size:12px;font-weight:700;cursor:pointer}.chip.on{border-color:var(--primary-color);color:var(--primary-color);background:color-mix(in srgb,var(--primary-color) 14%,transparent)}
.btn{display:inline-block;padding:7px 12px;border-radius:8px;background:var(--primary-color);color:var(--text-primary-color,#fff);font-weight:800;font-size:12px;cursor:pointer;text-align:center}
.btn.o{background:none;border:1px solid var(--divider-color);color:var(--primary-text-color)}.btn.occ{border-color:var(--warning-color,#fb8c00);color:var(--warning-color,#fb8c00)}.btn.bad{border-color:var(--error-color,#e53935);color:var(--error-color,#e53935)}
.hach{background:repeating-linear-gradient(135deg,transparent 0 6px,color-mix(in srgb,var(--secondary-text-color) 28%,transparent) 6px 8px);color:var(--secondary-text-color)}.zone{border:1px dashed var(--divider-color);border-radius:8px;padding:14px;text-align:center;margin:0 12px 12px}
`;
customElements.define('audiobookshelf-card', AudiobookshelfCard);

class AudiobookshelfCardEditor extends HTMLElement {
  setConfig(config) { this._c = config; this._rendre(); }
  set hass(h) { this._hass = h; if (this._f) this._f.hass = h; else this._rendre(); }
  _rendre() {
    if (!this._hass || !this._c) return;
    if (!this._f) {
      this._f = document.createElement('ha-form');
      const L = { entity: "Lecteur Audiobookshelf de l'utilisateur (les capteurs en sont déduits)", enceintes: 'Enceintes pour « Reprendre » (la première est celle par défaut)', title: 'Titre', plie_biblios: 'Bibliothèques repliées', plie_annee: 'Année en revue repliée', plie_serveur: 'Serveur replié' };
      this._f.computeLabel = (s) => L[s.name] || s.name;
      this._f.schema = [
        { name: 'entity', selector: { entity: { domain: 'media_player', integration: 'audiobookshelf_plus' } } },
        { name: 'enceintes', selector: { entity: { domain: 'media_player', multiple: true } } },
        { name: 'title', selector: { text: {} } },
        { name: 'plie_biblios', selector: { boolean: {} } }, { name: 'plie_annee', selector: { boolean: {} } }, { name: 'plie_serveur', selector: { boolean: {} } },
      ];
      this._f.addEventListener('value-changed', (e) => {
        const cfg = Object.assign({ type: this._c.type }, e.detail.value);
        Object.keys(cfg).forEach((k) => (cfg[k] === '' || cfg[k] == null || (Array.isArray(cfg[k]) && !cfg[k].length)) && delete cfg[k]);
        this._c = cfg;
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: cfg }, bubbles: true, composed: true }));
      });
      this.appendChild(this._f);
    }
    this._f.hass = this._hass;
    this._f.data = Object.assign({}, ABS_DEFAUTS, this._c);
  }
}
customElements.define('audiobookshelf-card-editor', AudiobookshelfCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'audiobookshelf-card', name: 'Audiobookshelf', description: 'Reprise d’écoute, statistiques, bibliothèques, année en revue et serveur', preview: false });
