/* boite-a-cartes 1.6.3 — fichier généré par scripts/build.sh, ne pas modifier à la main */
window.BOITE_A_CARTES_VERSION = "1.6.3";

/* ===== audiobookshelf-card.js ===== */
(() => {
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

})();

/* ===== cpap-synthese-card.js ===== */
(() => {
/*
 * cpap-synthese-card — synthèse d'une CPAP ResMed (intégration resmed-myair).
 * Les capteurs sont retrouvés à partir d'un seul : le capteur « AHI »
 * (ex. sensor.ahi_airsense_11_autoset) → tous les autres partagent son suffixe.
 * Frise de la nuit : les périodes d'écran allumé du téléphone (capteur
 * binary_sensor « interactive » de l'app mobile) servent à placer les pauses.
 */
const CPAP_MAX = { usage: 70, leak: 20, onoff: 5, ahi: 5 };
const CPAP_DEFAUTS = {
  title: 'AirSense 11', seuil_pause: 15, cible_h: 6, nb_nuits: 30, plie_historique: true,
  plie_detail: true, plie_chambre: true, plie_fraicheur: true, plie_materiel: true, graphique: true,
};
const CPAP_PRE = ['ahi', 'ahi_score', 'compliance_30_days', 'highest_temperature', 'humidity', 'last_upload', 'leak_score',
  'lowest_temperature', 'mask_leak', 'mask_on_off', 'mask_score', 'night', 'sleep_end', 'sleep_score', 'sleep_start',
  'temperature', 'usage', 'usage_score'];
const CPAP_MOY = ['usage_7_day_average', 'usage_30_day_average'];
const CPAP_PIECES = { filter: ['Filtre', '🌀'], tube: ['Tuyau', '〰️'], humidifier_tub: ['Bac d\'humidificateur', '💧'],
  cushion: ['Coussin', '😷'], frame: ['Armature', '🧩'], headgear: ['Harnais', '🪢'] };
const cpapPiece = (cle) => { const k = cle.replace(/^other_full_face_/, '').replace(/^(?:full_face|nasal|pillows)_/, ''); return CPAP_PIECES[k] || [k.replace(/_/g, ' '), '🔧']; };

const cpapNum = (s) => { const n = parseFloat(s && s.state); return isNaN(n) ? null : n; };
const cpapOk = (s) => s && s.state !== 'unavailable' && s.state !== 'unknown';
const cpapHM = (h) => { if (h == null) return '–'; const m = Math.round(h * 60); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const cpapHeure = (d) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const cpapDec = (n, d = 1) => (n == null ? '–' : n.toFixed(d).replace('.', ','));

class CpapSyntheseCard extends HTMLElement {
  static getConfigElement() { return document.createElement('cpap-synthese-card-editor'); }
  static getStubConfig(hass) {
    const e = Object.keys((hass && hass.states) || {}).find((k) => /^sensor\.ahi_/.test(k));
    return { entity: e || 'sensor.ahi_airsense_11_autoset' };
  }
  setConfig(config) {
    if (!config || !config.entity) throw new Error('Choisis le capteur AHI de la CPAP (entity).');
    this._c = Object.assign({}, CPAP_DEFAUTS, config);
    this._open = this._open || { historique: !this._c.plie_historique, detail: !this._c.plie_detail, chambre: !this._c.plie_chambre, fraicheur: !this._c.plie_fraicheur, materiel: !this._c.plie_materiel };
    this._data = null; this._cle = null;
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    if (this._hass) this._maj();
  }
  getCardSize() { return 8; }
  set hass(h) {
    this._hass = h;
    if (!this._c) return;
    const sig = this._ids().concat([this._c.apnee, this._c.hypopnee, this._c.verrou], this._materiel(h).map((m) => m.id)).map((i) => (h.states[i] || {}).state).join('|');
    if (sig !== this._sig) { this._sig = sig; this._maj(); }
  }
  _suffixe() { return this._c.entity.replace(/^sensor\.ahi/, ''); }
  _id(nom) { return `sensor.${nom}${this._suffixe()}`; }
  _ids() { return CPAP_PRE.map((n) => this._id(n)); }
  _s(nom) { return this._hass.states[this._id(nom)]; }
  // pièces à remplacer : capteurs « …_replacement_days » + bouton « …_replaced » du même appareil
  _materiel(h) {
    const suf = this._suffixe(), r = [];
    Object.keys(h.states).forEach((id) => {
      const m = id.startsWith('sensor.') && id.endsWith(`_replacement_days${suf}`) && id.slice(7, -(`_replacement_days${suf}`.length)).match(/^(?:.*?_cpap_)?(.+)$/);
      if (!m) return;
      const cle = m[1], st = h.states[id], [nom, em] = cpapPiece(cle);
      const bt = Object.keys(h.states).find((b) => b.startsWith('button.') && b.endsWith(`${cle}_replaced${suf}`));
      r.push({ id, cle, nom, em, jours: cpapNum(st), ok: cpapOk(st), echeance: st.attributes.due_date, total: st.attributes.total_days, bouton: bt });
    });
    const rang = (m) => Object.keys(CPAP_PIECES).indexOf(m.cle.replace(/^other_full_face_/, ''));
    return r.sort((x, y) => rang(x) - rang(y));
  }

  async _charge() {
    const h = this._hass, c = this._c;
    const cle = `${(this._s('night') || {}).state}|${(this._s('sleep_end') || {}).state}|${(this._s('usage') || {}).state}`;
    if (cle === this._cle && this._data) return;
    this._cle = cle;
    const d = { nuits: [], pauses: [], ecran: false };
    try {
      // commande de l'intégration : toutes les nuits qu'elle a gardées (pas seulement celles du recorder)
      const r = await h.callWS({ type: 'resmed_myair_sleep/nights', entity_id: c.entity });
      d.nuits = (r.nights || []).slice(-c.nb_nuits).map((n) => {
        const j = new Date(n.date + 'T12:00:00');
        return Object.assign({}, n, {
          jour: j.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
          date: j.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }),
          usage: n.usage_minutes == null ? null : n.usage_minutes / 60, auj: n.date === (this._s('night') || {}).state,
        });
      });
    } catch (e) { d.erreurHisto = true; }
    // pauses : écran allumé pendant la nuit
    const ss = this._s('sleep_start'), se = this._s('sleep_end');
    if (cpapOk(ss) && cpapOk(se)) {
      d.debut = new Date(ss.state); d.fin = new Date(se.state);
      if (c.ecran && h.states[c.ecran]) {
        d.ecran = true;
        try {
          // « Utilisation réelle » = écran allumé ET téléphone déverrouillé (l'écran externe d'un pliant
          // peut s'allumer la nuit, en charge, pour afficher l'heure : il reste alors verrouillé).
          const ids = [c.ecran].concat(c.verrou && h.states[c.verrou] ? [c.verrou] : []);
          const r = await h.callWS({ type: 'history/history_during_period', start_time: new Date(d.debut.getTime() - 864e5).toISOString(), end_time: d.fin.toISOString(), entity_ids: ids, minimal_response: true, no_attributes: true });
          const ev = [];
          ids.forEach((id) => (r[id] || []).forEach((x) => ev.push({ id, t: x.lu ? x.lu * 1000 : Date.parse(x.last_updated), s: x.s != null ? x.s : x.state })));
          ev.sort((x, y) => x.t - y.t);
          let allume = false, verrouille = false, on = null;
          const seg = [];
          ev.forEach((x) => {
            if (x.id === c.ecran) allume = x.s === 'on'; else verrouille = x.s === 'on';
            const actif = allume && !verrouille;
            if (actif && on == null) on = x.t;
            if (!actif && on != null) { seg.push([on, x.t]); on = null; }
          });
          if (on != null) seg.push([on, d.fin.getTime()]);
          seg.forEach(([a, b]) => {
            a = Math.max(a, d.debut.getTime()); b = Math.min(b, d.fin.getTime());
            if (b - a >= c.seuil_pause * 60000) d.pauses.push([a, b]);
          });
        } catch (e) { d.ecran = false; }
      }
    }
    this._data = d;
  }

  async _maj() {
    if (!this._hass || !this._c) return;
    this._rendu();               // rendu immédiat avec ce qu'on a
    await this._charge();
    this._rendu();
  }

  _bloc(cle, titre, resume, contenu) {
    const o = this._open[cle];
    return `<div class="c plie"><div class="fold" data-fold="${cle}"><span>${titre}</span><span>${resume} ${o ? '▴' : '▾'}</span></div>${o ? `<div class="in">${contenu}</div>` : ''}</div>`;
  }

  _rendu() {
    const c = this._c, h = this._hass, d = this._data || { nuits: [], pauses: [] };
    const S = (n) => this._s(n);
    const val = (n) => cpapNum(S(n));
    const ok = cpapOk(S('ahi'));
    const score = val('sleep_score'), usage = val('usage');
    const hach = (n) => (cpapOk(S(n)) ? '' : ' hach');
    // frise
    let frise = '';
    if (d.debut && d.fin) {
      const T = d.fin - d.debut;
      // La CPAP est la référence : l'écart (plage − utilisation) donne la durée réelle des interruptions.
      // Les périodes d'écran allumé ne servent qu'à les placer, et seulement si elles sont cohérentes avec cet écart.
      const ecart = usage != null ? Math.max(0, T / 3.6e6 - usage) : null;
      const brut = d.pauses, totBrut = brut.reduce((x, [u, v]) => x + (v - u), 0) / 3.6e6;
      let pauses = brut, incoherent = false;
      if (ecart != null) {
        if (ecart * 60 < c.seuil_pause) pauses = [];
        else if (totBrut > ecart * 1.5 + 0.25) { pauses = []; incoherent = true; }
      }
      d.pausesRetenues = pauses;
      const seg = pauses.map(([u, v]) => `<div class="hach" style="left:${(u - d.debut) / T * 100}%;width:${(v - u) / T * 100}%"></div>`).join('');
      const tot = pauses.reduce((x, [u, v]) => x + (v - u), 0) / 3.6e6;
      const lib = pauses.length
        ? pauses.map(([u, v]) => `📱 écran allumé ${cpapHeure(new Date(u))} → ${cpapHeure(new Date(v))}`).join('<br>')
        : (incoherent ? 'Écran allumé toute la nuit : pause non située' : (d.ecran ? 'Aucune pause' : ''));
      const note = pauses.length
        ? `Trou estimé : ${cpapHM(tot)} d'écran${ecart != null ? ` (écart mesuré par la CPAP : ${cpapHM(ecart)})` : ''}`
        : (ecart != null && ecart * 60 >= c.seuil_pause ? `Interruptions : ${cpapHM(ecart)} (écart entre la plage et l'utilisation)` : '');
      frise = `<div class="c"><h2>Nuit · ${cpapHeure(d.debut)} → ${cpapHeure(d.fin)} <span class="pill">${cpapHM(usage)}</span></h2>
        <div class="frise"><div class="plein"></div>${seg}</div>
        <div class="lab ends"><span>${cpapHeure(d.debut)}</span><span>${lib}</span><span>${cpapHeure(d.fin)}</span></div>
        ${note ? `<div class="sm">${note}</div>` : ''}</div>`;
    }
    const ap = c.apnee && h.states[c.apnee] ? cpapNum(h.states[c.apnee]) : null;
    const hy = c.hypopnee && h.states[c.hypopnee] ? cpapNum(h.states[c.hypopnee]) : null;
    const detailIah = ap != null || hy != null ? `Apnées ${cpapDec(ap)} · Hypopnées ${cpapDec(hy)}` : 'événements/h';
    const on = val('mask_on_off');
    const tuile = (g, lib, v, sous, em, n) => `<div class="tile${hach(n)}" style="background:linear-gradient(135deg,${g})"><small>${lib}</small><b>${v}</b><small>${sous}</small><em>${em}</em></div>`;
    const tuiles = `<div class="grille">
      ${tuile('#43a047,#2e7d32', 'Utilisation', cpapHM(usage), (d.pausesRetenues || []).length ? 'sans la pause' : 'cette nuit', '⏱', 'usage')}
      ${tuile('#1e88e5,#1565c0', 'IAH', cpapDec(val('ahi')), detailIah, '🫁', 'ahi')}
      ${tuile('#8e24aa,#6a1b9a', 'Fuites masque', cpapDec(val('mask_leak')), `L/min · score ${val('leak_score') ?? '–'}/${CPAP_MAX.leak}`, '💨', 'mask_leak')}
      ${tuile('#fb8c00,#ef6c00', 'Observance 30 j', val('compliance_30_days') == null ? '–' : `${Math.round(val('compliance_30_days'))} %`, on == null ? '' : `pose/retrait ×${Math.round(on)}`, '📅', 'compliance_30_days')}
      ${tuile('#00897b,#00695c', 'Moyenne 7 j', cpapHM(val(CPAP_MOY[0])), 'par nuit', '📈', CPAP_MOY[0])}
      ${tuile('#3949ab,#283593', 'Moyenne 30 j', cpapHM(val(CPAP_MOY[1])), 'par nuit', '📊', CPAP_MOY[1])}
    </div>`;
    // graphique
    let graph = '';
    if (c.graphique) {
      const mx = Math.max(c.cible_h * 1.5, ...d.nuits.map((n) => n.usage || 0));
      const bars = d.nuits.map((n) => `<div class="b${n.usage == null ? ' vide' : ''}" style="height:${n.usage == null ? 0 : n.usage / mx * 100}%;background:${n.usage != null && n.usage < c.cible_h ? 'var(--cp-a)' : 'var(--cp-g)'};${n.auj ? 'outline:2px solid var(--cp-bl)' : ''}"></div>`).join('');
      graph = `<div class="c"><h2>${d.nuits.length || c.nb_nuits} dernières nuits (h) <span class="sm">cible ${c.cible_h} h</span></h2>
        <div class="sup"><div class="cible" style="bottom:${c.cible_h / mx * 100}%"></div>${bars}</div>
        <div class="lab">${d.erreurHisto ? "<span>Historique indisponible (commande resmed_myair_sleep/nights)</span>" : d.nuits.length > 9 ? `<span style="text-align:left">${d.nuits[0].date}</span><span style="text-align:right">${d.nuits[d.nuits.length - 1].date}</span>` : d.nuits.map((n) => `<span>${d.nuits.length > 9 ? '' : n.jour}</span>`).join('')}</div></div>`;
    }
    // historique des nuits (tableau)
    const jolie = (v, dec) => (v == null ? '–' : cpapDec(v, dec));
    const dt = (x) => (x ? cpapHeure(new Date(x)) : '–');
    const lignes = d.nuits.slice().reverse().map((n) => {
      const ouv = this._nuit === n.date;
      const det = ouv ? `<tr class="det"><td colspan="6"><div>🕐 ${dt(n.start)} → ${dt(n.end)}${n.start ? '' : ' (heures non gardées)'}</div>
        <div>Scores : utilisation ${n.usage_score ?? '–'}/70 · fuites ${n.leak_score ?? '–'}/20 · pose ${n.mask_score ?? '–'}/5 · IAH ${n.ahi_score ?? '–'}/5</div>
        ${n.temperature != null ? `<div>🌡️ ${cpapDec(n.temperature)} °C (${cpapDec(n.temperature_min)} – ${cpapDec(n.temperature_max)}) · 💧 ${cpapDec(n.humidity, 0)} % (${cpapDec(n.humidity_min, 0)} – ${cpapDec(n.humidity_max, 0)})</div>` : ''}</td></tr>` : '';
      return `<tr class="nuit" data-nuit="${n.date}"><td>${n.jour} ${n.date}</td><td>${cpapHM(n.usage)}</td><td><b style="color:${n.score == null ? 'inherit' : n.score >= 80 ? 'var(--cp-g)' : 'var(--cp-a)'}">${n.score ?? '–'}</b></td><td>${cpapDec(n.ahi)}</td><td>${cpapDec(n.leak)}</td><td>${n.mask_pairs == null ? '–' : '×' + n.mask_pairs}</td></tr>${det}`;
    }).join('');
    const histo = `<table class="tab"><tr><th>Nuit</th><th>Durée</th><th>Score</th><th>IAH</th><th>Fuites</th><th>Pose</th></tr>${lignes}</table><div class="sm">Date du soir. Fuites en L/min. Touche une nuit pour son détail.</div>`;
    // détail
    const sc = [['Utilisation', 'usage_score', CPAP_MAX.usage], ['Étanchéité masque', 'leak_score', CPAP_MAX.leak], ['Pose/retrait', 'mask_score', CPAP_MAX.onoff], ['Événements (IAH)', 'ahi_score', CPAP_MAX.ahi]];
    const barres = sc.map(([n, e, m]) => { const v = val(e); return `<div class="ligne"><span>${n}</span><span>${v ?? '–'}/${m}</span></div><div class="bar${v == null ? ' hach' : ''}"><i style="width:${(v || 0) / m * 100}%;background:${v != null && v < m * .85 ? 'var(--cp-a)' : 'var(--cp-g)'}"></i></div>`; }).join('');
    const somme = sc.map(([, e]) => val(e) ?? 0).join('+');
    const mu = S('temperature') && S('temperature').attributes.unit_of_measurement;
    const chambre = `<div class="ligne"><span>Température</span><span>${cpapDec(val('temperature'))} ${mu || '°C'}</span></div>
      <div class="ligne"><span>Min / max de la nuit</span><span>${cpapDec(val('lowest_temperature'))} / ${cpapDec(val('highest_temperature'))} ${mu || '°C'}</span></div>
      <div class="ligne"><span>Humidité</span><span>${cpapDec(val('humidity'), 0)} %</span></div>`;
    const up = S('last_upload');
    const dUp = cpapOk(up) ? new Date(up.state) : null;
    const fraich = `<div class="ligne"><span>Dernier envoi de la CPAP</span><span>${dUp ? dUp.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '–'}</span></div>
      <div class="ligne"><span>Nuit affichée</span><span>${(S('night') || {}).state || '–'}</span></div>
      <button class="btn" data-act="maj">↻ Actualiser</button>`;
    // matériel à remplacer
    const mat = this._materiel(h);
    const jtxt = (m) => (!m.ok || m.jours == null ? 'à renseigner' : m.jours <= 0 ? `à remplacer (${Math.abs(Math.round(m.jours))} j de retard)` : `dans ${Math.round(m.jours)} j`);
    const urgent = mat.filter((m) => m.ok && m.jours != null && m.jours <= 7).length;
    const matHtml = mat.map((m) => {
      const pct = m.ok && m.jours != null && m.total ? Math.max(0, Math.min(100, m.jours / m.total * 100)) : 0;
      const couleur = m.ok && m.jours != null && m.jours <= 7 ? 'var(--cp-r)' : m.ok && m.jours != null && m.jours <= 30 ? 'var(--cp-a)' : 'var(--cp-g)';
      const conf = this._conf === m.bouton;
      return `<div class="ligne"><span>${m.em} ${m.nom}</span><span>${jtxt(m)}${m.echeance ? ` · ${new Date(m.echeance).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}` : ''}</span></div>
        <div class="bar${m.ok && m.jours != null ? '' : ' hach'}"><i style="width:${pct}%;background:${couleur}"></i></div>
        ${m.bouton ? `<button class="btn mini" data-rempl="${m.bouton}">${conf ? '✔ Confirmer : remplacé aujourd\'hui' : 'Remplacé'}</button>` : ''}`;
    }).join('');
    const resMat = mat.length ? (urgent ? `⚠️ ${urgent} à remplacer` : mat.every((m) => !m.ok || m.jours == null) ? 'à renseigner' : 'à jour') : '–';
    const sr = this.shadowRoot;
    sr.innerHTML = `<style>${CPAP_CSS}</style><ha-card class="${ok ? '' : 'off'}">
      <div class="hd"><span>😴 ${c.title}</span><span>${score ?? '–'} / 100</span></div>
      ${frise}${tuiles}${graph}
      ${this._bloc('historique', '🗓️ Historique des nuits', `${d.nuits.length} nuits`, histo)}
      ${this._bloc('detail', '📊 Détail du score', somme, barres)}
      ${mat.length ? this._bloc('materiel', '🧰 Matériel à remplacer', resMat, matHtml) : ''}
      ${this._bloc('chambre', '🛏️ Chambre', `${cpapDec(val('temperature'))} °C · ${cpapDec(val('humidity'), 0)} %`, chambre)}
      ${this._bloc('fraicheur', '🔄 Fraîcheur du capteur', dUp ? `Envoi ${cpapHeure(dUp)}` : '–', fraich)}
    </ha-card>`;
    sr.querySelectorAll('.nuit').forEach((el) => el.addEventListener('click', () => { this._nuit = this._nuit === el.dataset.nuit ? null : el.dataset.nuit; this._rendu(); }));
    sr.querySelectorAll('[data-fold]').forEach((el) => el.addEventListener('click', () => { const k = el.dataset.fold; this._open[k] = !this._open[k]; this._rendu(); }));
    sr.querySelectorAll('[data-rempl]').forEach((el) => el.addEventListener('click', () => {
      const id = el.dataset.rempl;
      if (this._conf === id) { h.callService('button', 'press', { entity_id: id }); this._conf = null; this._cle = null; this._rendu(); return; }
      this._conf = id; this._rendu(); setTimeout(() => { if (this._conf === id) { this._conf = null; this._rendu(); } }, 5000);
    }));
    const b = sr.querySelector('[data-act=maj]');
    if (b) b.addEventListener('click', () => { h.callService('homeassistant', 'update_entity', { entity_id: this._id('usage') }); b.textContent = '↻ Demandé'; this._cle = null; setTimeout(() => this._maj(), 4000); });
  }
}
const CPAP_CSS = `
:host{--cp-g:hsl(145,55%,38%);--cp-a:hsl(38,90%,48%);--cp-bl:hsl(210,70%,50%);--cp-r:hsl(0,70%,50%)}
ha-card{background:transparent;box-shadow:none;border:none;padding:0}
.c{background:var(--secondary-background-color,#f4f6f8);border:1px solid var(--divider-color);border-radius:10px;padding:12px;margin-bottom:10px;color:var(--primary-text-color)}
.hd{background:#546e7a;color:#fff;border-radius:14px;padding:12px;margin-bottom:10px;font-weight:700;display:flex;justify-content:space-between;gap:8px}
h2{margin:0 0 8px;font-size:13px;letter-spacing:.3px;text-transform:uppercase;color:var(--secondary-text-color);font-weight:800;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.sm{font-size:11px;color:var(--secondary-text-color);margin-top:4px;font-weight:400;text-transform:none;letter-spacing:0}
.pill{border-radius:20px;padding:2px 9px;font-size:11px;font-weight:700;background:color-mix(in srgb,var(--cp-g) 18%,transparent);color:var(--cp-g)}
.frise{position:relative;height:34px;border-radius:8px;background:var(--divider-color);overflow:hidden}
.plein{position:absolute;inset:0;background:var(--cp-g)}
.hach,.frise .hach{background:repeating-linear-gradient(45deg,transparent 0 4px,var(--divider-color) 4px 6px)}
.frise .hach{position:absolute;top:0;height:100%;background:repeating-linear-gradient(45deg,var(--secondary-background-color) 0 4px,var(--divider-color) 4px 6px)}
.lab{display:flex;gap:6px;margin-top:2px}.lab span{flex:1;text-align:center;font-size:11px;color:var(--secondary-text-color)}
.ends span:first-child{text-align:left}.ends span:last-child{text-align:right}
.grille{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px}
.tile{border-radius:14px;padding:10px;color:#fff;position:relative;overflow:hidden;min-height:78px;display:flex;flex-direction:column}
.tile b{font-size:22px}.tile small{opacity:.9;font-size:11px}.tile em{position:absolute;right:6px;bottom:-4px;font-size:42px;opacity:.22;font-style:normal}
.tile.hach{background:repeating-linear-gradient(45deg,transparent 0 4px,var(--divider-color) 4px 6px)!important;color:var(--secondary-text-color)}
.sup{position:relative;display:flex;gap:6px;align-items:flex-end;height:90px;margin-top:6px}
.sup .b{flex:1;border-radius:4px 4px 0 0;min-height:2px}.sup .vide{background:var(--divider-color)!important;opacity:.5}
.cible{position:absolute;left:0;right:0;border-top:1px dashed var(--secondary-text-color);opacity:.6}
.plie{padding:0}.fold{display:flex;justify-content:space-between;gap:8px;padding:12px;font-weight:700;font-size:13px;cursor:pointer}
.fold span:last-child{color:var(--secondary-text-color)}.in{padding:0 12px 12px}
.ligne{display:flex;justify-content:space-between;gap:8px;font-weight:700;font-size:13px;margin-top:6px}
.ligne span:last-child{color:var(--secondary-text-color);text-align:right}
.bar{height:8px;border-radius:4px;background:var(--divider-color);overflow:hidden;margin:4px 0 6px}.bar i{display:block;height:100%;border-radius:4px}
.tab{width:100%;border-collapse:collapse;font-size:12px}.tab th{text-align:left;color:var(--secondary-text-color);font-weight:700;padding:3px 2px}.tab td{padding:4px 2px;border-top:1px solid var(--divider-color)}
.nuit{cursor:pointer}.det td{font-size:11px;color:var(--secondary-text-color);padding:2px 2px 6px}
.btn.mini{margin-top:0;margin-bottom:8px;padding:5px;font-size:12px}
.btn{margin-top:10px;width:100%;border:1px solid var(--divider-color);background:transparent;color:var(--primary-text-color);border-radius:10px;padding:8px;font-weight:700;cursor:pointer}
`;
customElements.define('cpap-synthese-card', CpapSyntheseCard);

class CpapSyntheseCardEditor extends HTMLElement {
  setConfig(config) { this._c = config; this._rendre(); }
  set hass(h) { this._hass = h; if (this._f) this._f.hass = h; else this._rendre(); }
  _rendre() {
    if (!this._hass || !this._c) return;
    if (!this._f) {
      this._f = document.createElement('ha-form');
      const L = { entity: 'Capteur AHI de la CPAP (les autres sont retrouvés tout seuls)', verrou: "Verrouillage du téléphone (capteur « device_locked », facultatif mais conseillé : ignore l'écran externe qui s'allume en charge)", apnee: "Indice d'apnées (facultatif, ancienne intégration resmed_myair)", hypopnee: "Indice d'hypopnées (facultatif, ancienne intégration resmed_myair)", ecran: "Écran du téléphone (capteur « interactif », facultatif : place les pauses sur la frise)", title: 'Titre', seuil_pause: 'Pause = écran allumé au moins (minutes)', cible_h: 'Cible de durée par nuit (heures)', graphique: 'Afficher le graphique des nuits', nb_nuits: "Nombre de nuits d'historique", plie_historique: 'Historique des nuits replié', plie_detail: 'Détail du score replié', plie_chambre: 'Chambre repliée', plie_materiel: 'Matériel à remplacer replié', plie_fraicheur: 'Fraîcheur du capteur repliée' };
      this._f.computeLabel = (s) => L[s.name] || s.name;
      this._f.schema = [
        { name: 'entity', selector: { entity: { domain: 'sensor' } } },
        { name: 'ecran', selector: { entity: { domain: 'binary_sensor' } } },
        { name: 'verrou', selector: { entity: { domain: 'binary_sensor' } } },
        { name: 'apnee', selector: { entity: { domain: 'sensor' } } },
        { name: 'hypopnee', selector: { entity: { domain: 'sensor' } } },
        { name: 'title', selector: { text: {} } },
        { type: 'grid', name: '', schema: [
          { name: 'seuil_pause', selector: { number: { min: 5, max: 120, step: 5, mode: 'box', unit_of_measurement: 'min' } } },
          { name: 'nb_nuits', selector: { number: { min: 3, max: 365, step: 1, mode: 'box' } } },
          { name: 'cible_h', selector: { number: { min: 3, max: 10, step: 0.5, mode: 'box', unit_of_measurement: 'h' } } },
        ] },
        { name: 'graphique', selector: { boolean: {} } },
        { name: 'plie_historique', selector: { boolean: {} } },
        { name: 'plie_detail', selector: { boolean: {} } },
        { name: 'plie_chambre', selector: { boolean: {} } },
        { name: 'plie_materiel', selector: { boolean: {} } },
        { name: 'plie_fraicheur', selector: { boolean: {} } },
      ];
      this._f.addEventListener('value-changed', (e) => {
        const cfg = Object.assign({ type: this._c.type }, e.detail.value);
        Object.keys(cfg).forEach((k) => (cfg[k] === '' || cfg[k] == null) && delete cfg[k]);
        this._c = cfg;
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: cfg }, bubbles: true, composed: true }));
      });
      this.appendChild(this._f);
    }
    this._f.hass = this._hass;
    this._f.data = Object.assign({}, CPAP_DEFAUTS, this._c);
  }
}
customElements.define('cpap-synthese-card-editor', CpapSyntheseCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'cpap-synthese-card', name: 'Synthèse CPAP', description: 'Nuit, score, frise avec pauses (écran du téléphone), historique des nuits', preview: false });

})();

/* ===== dockhand-hub-card.js ===== */
(() => {
/*
 * dockhand-hub-card — tableau de bord Dockhand : un onglet par environnement,
 * conteneurs en pastilles colorées (touche = détail et actions), ressources,
 * planifications et stacks en encarts repliables.
 * Demande l'intégration Dockhand (raetha/ha-dockhand). Les entités sont retrouvées
 * par appareil (registre des appareils), pas par nom : aucun entity_id à saisir.
 */
const DH_RE = {
  etat: /((_etat|_state|_status)$|^[a-z_]+\.(etat|state|status)_)/,
  sante: /((_sante|_health)$|^[a-z_]+\.(sante|health)_)/,
  cpu: /(cpu)/,
  memUsed: /(memoire_utilisee|memory_used)/,
  memTotal: /(memoire_totale|memory_total)/,
  disque: /(utilisation_du_disque|disk_usage)/,
  images: /(nombre_d_images|image_count|images)$/,
  volumes: /(nombre_de_volumes|volume_count|volumes)$/,
  arretes: /(conteneurs_arretes|stopped)/,
  statutStack: /(_statut|_status)$/,
  nbStack: /(_conteneurs|_containers)$/,
  restart: /(redemarrer|restart)$/,
  checkUpdates: /(rechercher_des_mises|check_for_update)/,
  updateAll: /(mettre_a_jour_tous|update_all)/,
  lastStatus: /(dernier_statut|last_status)$/,
  nextRun: /(prochain_demarrage|next_run)$/,
  runNow: /(executer_maintenant|run_now)/,
};

function dhNom(d) {
  return (d && (d.name_by_user || d.name)) || '';
}
function dhCourt(n) {
  return n.replace(/^app_core_/, '').replace(/^app_[0-9a-f]{8}_/, '').replace(/_/g, '-');
}
function dhQuand(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  const h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const j0 = new Date(); j0.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - j0) / 86400000);
  if (diff === 0) return `aujourd'hui ${h}`;
  if (diff === 1) return `demain ${h}`;
  if (diff < 0) return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ${h}`;
  return `${d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} ${h}`;
}
// la réponse de update/release_notes peut être un texte ou un objet (selon la version de HA)
function dhTexte(r) {
  if (typeof r === 'string') return r;
  if (!r || typeof r !== 'object') return '';
  for (const k of ['release_notes', 'notes', 'changelog', 'body', 'text', 'content', 'markdown', 'description', 'result']) {
    const t = dhTexte(r[k]);
    if (t) return t;
  }
  return Object.keys(r).map((k) => dhTexte(r[k])).filter((t) => t).join('\n');
}
// Alertes d'une mise à jour : mêmes règles que MAJ Watch (sécurité, urgent, rupture, prérequis)
const DH_SEC = /(CVE-\d{4}-\d+|GHSA-[\w-]+|security (fix|update|release|patch|advisory)|vulnerabilit|exploit|\bRCE\b|\bXSS\b|\bCSRF\b|\bSSRF\b|privilege escalation|auth(entication)? bypass|path traversal|zero-?day)/i;
const DH_HOT = /(hot ?fix|emergency|urgent|critical (fix|bug|issue|regression)|out-of-band|show-?stopper|data (loss|corruption)|crash(es|ed)? (on|at|during) (start|boot|load))/i;
const DH_BRK = /breaking[ -]?changes?|\bbreaking\b|rupture de compatibilit|incompatibilit/i;
function dhAnalyse(txt, hass) {
  const r = { sec: false, hot: false, brk: false, prqKo: [], prqUnk: [] };
  String(txt || '').split('\n').forEach((l) => {
    if (DH_SEC.test(l)) r.sec = true;
    if (DH_HOT.test(l)) r.hot = true;
    if ((window.__majBrkRx || DH_BRK).test(l)) r.brk = true;
  });
  try { // prérequis : fonctions de MAJ Watch si elle est chargée
    if (window.__majReqs && window.__majPrq) {
      const q = window.__majPrq(window.__majReqs(txt), hass) || [];
      r.prqKo = q.filter((x) => x.st === 'ko').map((x) => x.short);
      r.prqUnk = q.filter((x) => x.st === 'unk').map((x) => x.short);
    }
  } catch (e) { /* sans les prérequis */ }
  return r;
}
// pastille « canal » selon le tag de l'image : latest, version fixée, développement, préversion, autre
function dhTag(image) {
  const img = String(image || '').replace(/@.*$/, '');
  const m = /:([^/:]+)$/.exec(img);
  const tag = m ? m[1] : (img ? 'latest' : '');
  if (!tag) return null;
  if (/^(latest|stable|release|main|master)$/i.test(tag)) return { ic: '🔄', tag, lib: 'Dernière version (suit les mises à jour)' };
  if (/(edge|dev|develop|nightly|snapshot|unstable|canary)/i.test(tag)) return { ic: '🧪', tag, lib: 'Version de développement' };
  if (/(alpha|beta|rc|preview|pre)/i.test(tag)) return { ic: '🚧', tag, lib: 'Préversion' };
  if (/^v?\d+([.\-_]\d+)*/.test(tag)) return { ic: '📌', tag, lib: 'Version fixée' };
  return { ic: '🏷️', tag, lib: 'Tag personnalisé' };
}
function dhEsc(s) {
  return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function dhNb(v, dec = 0) {
  const n = parseFloat(v);
  return isNaN(n) ? '—' : n.toLocaleString('fr-FR', { maximumFractionDigits: dec });
}
function dhMo(mo) {
  const n = parseFloat(mo);
  if (isNaN(n)) return '—';
  return n >= 1024 ? `${dhNb(n / 1024, 1)} Go` : `${dhNb(n, 0)} Mo`;
}

class DockhandHubCard extends HTMLElement {
  setConfig(config) {
    this._config = Object.assign({
      title: 'Docker',
      masquer_stacks_vides: true,
      afficher_ressources: true,
      afficher_planifications: true,
      afficher_stacks: true,
      environnement: '',
    }, config || {});
    this._tab = this._config.environnement || null;
    this._sel = null;
    this._stackSel = null;
    this._hist = this._hist || {};
    this._nt = this._nt || {};
    this._al = this._al || {};
    this._nv = this._nv || {};
    this._open = this._open || {
      ressources: true, planifs: false, stacks: false, majs: true, tout_planifs: false, npm: false,
    };
    this._sig = null;
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    if (this._hass) this._render();
  }

  set hass(hass) {
    const premier = !this._hass;
    this._hass = hass;
    if (premier || this._signature() !== this._sig) this._render();
  }

  getCardSize() { return 6; }
  static getConfigElement() { return document.createElement('dockhand-hub-card-editor'); }
  static getStubConfig() { return { type: 'custom:dockhand-hub-card', title: 'Docker' }; }

  /* ---------- données ---------- */
  _index() {
    const h = this._hass;
    const nb = Object.keys(h.entities || {}).length + Object.keys(h.devices || {}).length;
    if (this._idx && this._idxNb === nb) return this._idx;
    const devs = {};
    for (const [id, d] of Object.entries(h.devices || {})) {
      if (d.manufacturer === 'Dockhand') devs[id] = { id, nom: dhNom(d), model: d.model, version: d.sw_version, via: d.via_device_id, ents: [] };
    }
    for (const e of Object.values(h.entities || {})) {
      if (e.device_id && devs[e.device_id] && e.platform === 'dockhand') devs[e.device_id].ents.push(e.entity_id);
    }
    const envs = Object.values(devs).filter((d) => d.model === 'Environment').sort((a, b) => a.nom.localeCompare(b.nom));
    const par = (env, mot) => Object.values(devs).filter((d) => d.nom.startsWith(`${env.nom} – ${mot} – `));
    this._idx = { devs, envs, par };
    this._idxNb = nb;
    return this._idx;
  }

  _trouve(dev, domaine, re, filtre) {
    const s = this._hass.states;
    const E = this._hass.entities || {};
    // d'abord la clé de traduction du registre (indépendante de la langue et du nom de l'entité)
    const cle = { etat: 'state', sante: 'health' }[Object.keys(DH_RE).find((k) => DH_RE[k] === re)];
    if (cle) {
      const t = dev.ents.find((id) => id.startsWith(`${domaine}.`) && E[id] && E[id].translation_key === cle && s[id]);
      if (t) return t;
    }
    return dev.ents.find((id) => id.startsWith(`${domaine}.`) && re.test(id) && (!filtre || filtre(s[id])) && s[id]);
  }

  _signature() {
    const h = this._hass;
    const { devs } = this._index();
    const p = [];
    for (const d of Object.values(devs)) for (const id of d.ents) { const s = h.states[id]; if (s) p.push(`${id}=${s.state}`); }
    p.push(h.themes && h.themes.darkMode ? 'd' : 'l');
    return p.join('|');
  }

  _conteneurs(env) {
    const h = this._hass;
    const { par } = this._index();
    return par(env, 'Containers').filter((d) => d.model === 'Container').map((d) => {
      const idEtat = this._trouve(d, 'sensor', DH_RE.etat);
      const idSante = this._trouve(d, 'sensor', DH_RE.sante);
      const idMaj = d.ents.find((id) => id.startsWith('update.') && h.states[id]);
      const idSw = d.ents.find((id) => id.startsWith('switch.') && h.states[id] && !/auto|mise_a_jour/.test(id));
      const idRe = this._trouve(d, 'button', DH_RE.restart);
      const idCpu = this._trouve(d, 'sensor', /utilisation_cpu|cpu_usage/);
      const mems = d.ents.filter((id) => id.startsWith('sensor.') && /utilisation_memoire|memory_usage/.test(id) && h.states[id]);
      const idMemPct = mems.find((id) => h.states[id].attributes.unit_of_measurement === '%');
      // certaines sources (socket Docker local) renvoient 0 partout : on n'affiche alors pas la mémoire
      const idMem0 = mems.find((id) => h.states[id].attributes.unit_of_measurement !== '%');
      const idMem = idMem0 && parseFloat(h.states[idMem0].state) > 0 ? idMem0 : undefined;
      const fd = (re, dom) => d.ents.find((id) => id.startsWith(`${dom}.`) && re.test(id) && h.states[id]);
      const idAuto = fd(/(mise_a_jour_automatique|auto_update)$/, 'switch');
      const idPol = fd(/(politique_de_redemarrage|restart_policy)$/, 'select');
      const idLimMem = fd(/(limite_de_memoire|memory_limit)$/, 'number');
      const idLimCpu = fd(/(limite_de_cpu|cpu_limit)$/, 'number');
      const idLimProc = fd(/(limite_de_processus|pids_limit)$/, 'number');
      const idNet = [fd(/reseau_entrant|network_(rx|in)/, 'sensor'), fd(/reseau_sortant|network_(tx|out)/, 'sensor'), fd(/disque_lecture|disk_read/, 'sensor'), fd(/disque_ecriture|disk_write/, 'sensor')];
      const at = (idEtat && h.states[idEtat] && h.states[idEtat].attributes) || {};
      const majAttr = idMaj && h.states[idMaj] ? h.states[idMaj].attributes.auto_update : undefined;
      const st = (i) => (i && h.states[i]) ? h.states[i].state : undefined;
      const etat = st(idEtat);
      const sante = st(idSante);
      const maj = st(idMaj) === 'on';
      let cat = 'ok';
      if (!etat || etat === 'unavailable' || etat === 'unknown') cat = 'indispo';
      else if (etat === 'created') cat = 'cree';
      else if (etat !== 'running') cat = (etat === 'paused' || etat === 'restarting') ? 'attention' : 'arrete';
      else if (sante === 'unhealthy') cat = 'attention';
      return {
        d, nom: dhCourt(d.nom.split(' – ').pop()), etat, sante, maj, cat, idMaj, idSw, idRe,
        cpu: st(idCpu), mem: st(idMem), memPct: st(idMemPct), idCpu, idMem, idMemPct, via: d.via, env: env.id, image: idEtat && h.states[idEtat] ? h.states[idEtat].attributes.image || '' : '', version: d.version, court: dhCourt(d.nom.split(' – ').pop()),
        majVersion: idMaj ? h.states[idMaj].attributes.latest_version : null,
        idAuto, idPol, idLimMem, idLimCpu, idLimProc, idNet,
        auto: idAuto ? st(idAuto) === 'on' : (majAttr === true ? true : majAttr === false ? false : undefined),
        restarts: at.restart_count, sortie: at.exit_code,
        reseaux: at.networks && typeof at.networks === 'object' ? at.networks : {},
        tags: Array.isArray(at.tags) ? at.tags : [], tagCol: at.tag_colors || {},
      };
    }).sort((a, b) => a.nom.localeCompare(b.nom));
  }

  /* ---------- rendu ---------- */
  _render() {
    const h = this._hass;
    if (!h || !this._config) return;
    this._sig = this._signature();
    const { envs } = this._index();
    const c = this._config;
    const sombre = !!(h.themes && h.themes.darkMode);
    if (!envs.length) {
      this.shadowRoot.innerHTML = `<ha-card><div style="padding:16px">Aucun environnement Dockhand trouvé (intégration Dockhand installée ?).</div></ha-card>`;
      return;
    }
    if (!this._tab || !envs.find((e) => e.id === this._tab || e.nom === this._tab)) this._tab = envs[0].id;
    else this._tab = (envs.find((e) => e.id === this._tab || e.nom === this._tab)).id;
    const env = envs.find((e) => e.id === this._tab);
    const tous = envs.map((e) => ({ e, cs: this._conteneurs(e) }));
    const tousMien = tous.find((x) => x.e.id === env.id).cs;
    const tagsDispo = [...new Set(tousMien.flatMap((k) => k.tags || []))].sort();
    if (this._tagSel && !tagsDispo.includes(this._tagSel)) this._tagSel = null;
    const mien = this._tagSel ? tousMien.filter((k) => (k.tags || []).includes(this._tagSel)) : tousMien;
    const total = tous.reduce((n, x) => n + x.cs.length, 0);
    const enMarche = tous.reduce((n, x) => n + x.cs.filter((k) => k.cat === 'ok' || k.cat === 'attention').length, 0);
    const pb = tous.reduce((n, x) => n + x.cs.filter((k) => k.cat === 'arrete' || k.cat === 'attention').length, 0);
    const nbMaj = tous.reduce((n, x) => n + x.cs.filter((k) => k.maj).length, 0);
    tous.forEach(({ cs }) => cs.forEach((k) => { if (k.maj && k.idMaj && this._nt[k.idMaj] === undefined) { this._nt[k.idMaj] = null; this._chargeNotes(k.idMaj, k.image); } }));
    const nbAl = tous.reduce((n, x) => n + x.cs.filter((k) => { const a = this._al[k.idMaj]; return k.maj && a && (a.sec || a.hot || a.brk || a.prqKo.length); }).length, 0);
    const nbArret = tous.reduce((n, x) => n + x.cs.filter((k) => k.cat === 'arrete').length, 0);
    const nbAuto = tous.reduce((n, x) => n + x.cs.filter((k) => k.auto === true).length, 0);
    const nbAutoConnu = tous.reduce((n, x) => n + x.cs.filter((k) => k.auto !== undefined).length, 0);
    const txtAuto = nbAutoConnu ? ` · auto ${nbAuto}/${nbAutoConnu}` : '';
    const sousTitre = pb ? `${pb} à surveiller · ${nbMaj} mise${nbMaj > 1 ? 's' : ''} à jour${nbAl ? ` · ⚠️ ${nbAl} alerte${nbAl > 1 ? 's' : ''}` : ''}` : `Tout va bien · ${nbMaj} mise${nbMaj > 1 ? 's' : ''} à jour${nbAl ? ` · ⚠️ ${nbAl} alerte${nbAl > 1 ? 's' : ''}` : ''}`;

    const onglets = tous.map(({ e, cs }) => {
      const ok = cs.filter((k) => k.cat === 'ok' || k.cat === 'attention').length;
      const mal = cs.some((k) => k.cat === 'arrete' || k.cat === 'attention');
      return `<button class="tab ${e.id === env.id ? 'on' : ''}" data-act="tab" data-id="${e.id}">${dhEsc(e.nom)} <small>${ok}/${cs.length}</small>${mal ? '<i class="pt"></i>' : ''}</button>`;
    }).join('');

    const pastilles = mien.map((k) => `<button class="dot ${k.cat} ${this._sel === k.d.id ? 'sel' : ''}" data-act="sel" data-id="${k.d.id}">${dhEsc(k.nom.slice(0, 2).toUpperCase())}${k.maj ? `<b class="up">↑</b>` : ''}${this._pAl(k)}${this._pTag(k)}</button>`).join('');
    const detail = this._detail(mien.find((k) => k.d.id === this._sel));

    const blocs = [];
    if (c.afficher_ressources !== false) blocs.push(this._blocRessources(env, mien));
    blocs.push(this._blocMaj(tous));
    if (c.afficher_planifications !== false) blocs.push(this._blocPlanifs(env));
    if (c.afficher_stacks !== false) blocs.push(this._blocStacks(env));
    if (c.afficher_npm !== false) blocs.push(this._blocNpm());

    this.shadowRoot.innerHTML = `${this._css(sombre)}
<ha-card>
  <div class="band"><span class="wm">🐳</span><b>🐳 ${dhEsc(c.title)}</b><small>${envs.length} environnement${envs.length > 1 ? 's' : ''} · ${total} conteneurs</small>
    <div class="chb"><span class="cb ok">✅ ${enMarche} en marche</span>${nbArret ? `<span class="cb er">⛔ ${nbArret} arrêté${nbArret > 1 ? 's' : ''}</span>` : ''}${pb - nbArret > 0 ? `<span class="cb wa">⚠️ ${pb - nbArret} à voir</span>` : ''}<span class="cb bl">⬆️ ${nbMaj} mise${nbMaj > 1 ? 's' : ''} à jour</span>${nbAl ? `<span class="cb er">🚨 ${nbAl} alerte${nbAl > 1 ? 's' : ''}</span>` : ''}${nbAutoConnu ? `<span class="cb">🔄 auto ${nbAuto}/${nbAutoConnu}</span>` : ''}</div></div>
  <div class="pad">
    <div class="tabs">${onglets}</div>
    <div class="sec"><div class="st c-cont" data-ic="🐳"><span>🐳 Conteneurs</span><span>touche = détail</span></div><div class="body">
      ${tagsDispo.length ? `<div class="tgf">${tagsDispo.map((t) => `<button class="tgl ${this._tagSel === t ? 'on' : ''}" data-act="tag" data-t="${dhEsc(t)}">${dhEsc(t)}</button>`).join('')}</div>` : ''}
      <div class="dots">${pastilles}</div>
      <div class="leg"><i class="ok"></i>marche <i class="arrete"></i>arrêté <i class="cree"></i>créé <i class="attention"></i>à voir <b class="up2">↑</b>MAJ</div>
      <div class="leg">🔄 latest · 📌 version fixée · 🧪 dev/edge · 🚧 préversion</div>
      ${detail}
    </div></div>
    ${blocs.join('')}
  </div>
</ha-card>`;
    this.shadowRoot.querySelectorAll('ha-markdown[data-md]').forEach((m) => { m.content = decodeURIComponent(m.dataset.md); });
    this.shadowRoot.querySelectorAll('[data-act]').forEach((el) => el.addEventListener('click', (ev) => this._clic(ev, el)));
    this.shadowRoot.querySelectorAll('select[data-lien]').forEach((sel) => sel.addEventListener('change', () => {
      this._liensU = Object.assign({}, this._liensU || {});
      if (!sel.value) delete this._liensU[sel.dataset.lien];
      else { const [env, ...nom] = sel.value.split('|'); this._liensU[sel.dataset.lien] = { env, nom: nom.join('|') }; }
      this._lienEdit = null;
      this._sauveLiens();
    }));
  }

  _bloc(cle, titre, resume, contenu) {
    const o = this._open[cle];
    const ic = { ressources: '📊', majs: '⬆️', planifs: '🗓️', stacks: '📦', npm: '🌐' }[cle] || '📁';
    return `<div class="sec"><button class="st fold c-${cle}" data-ic="${ic}" data-act="fold" data-k="${cle}"><span>${ic} ${titre}</span><span>${resume ? `<em>${resume}</em>` : ''}${o ? '▾' : '▸'}</span></button>${o ? `<div class="body">${contenu}</div>` : ''}</div>`;
  }

  _blocRessources(env, cs) {
    const h = this._hass;
    const g = (re, dom = 'sensor') => this._trouve(env, dom, re);
    const st = (id) => (id ? h.states[id] : null);
    const cpu = st(g(DH_RE.cpu));
    const mu0 = st(g(DH_RE.memUsed));
    const mu = mu0 && parseFloat(mu0.state) > 0 ? mu0 : null;
    const mt = st(g(DH_RE.memTotal));
    const di = st(g(DH_RE.disque));
    const im = st(g(DH_RE.images));
    const vo = st(g(DH_RE.volumes));
    const pct = (a, b) => (a && b && parseFloat(b.state) > 0 ? Math.min(100, (parseFloat(a.state) / parseFloat(b.state)) * 100) : 0);
    const ICT = { bl: '⚙️', vi: '🧠', am: '💾', ok: '🖼️', cy: '🗄️' };
    const tuile = (cls, val, lib) => `<div class="t ${cls}"><span class="wm">${ICT[cls] || ''}</span><b>${val}</b><span>${lib}</span></div>`;
    const tuiles = [
      cpu ? tuile('bl', `${dhNb(cpu.state, 1)} %`, 'CPU') : '',
      mu && mt ? tuile('vi', `${dhMo(mu.state)}`, `mémoire / ${dhMo(mt.state)}`) : '',
      di ? tuile('am', dhMo(di.state), 'disque') : '',
      im ? tuile('ok', dhNb(im.state), 'images') : '',
      vo ? tuile('cy', dhNb(vo.state), 'volumes') : '',
    ].join('');
    // top consommateurs (stats par conteneur)
    const top = cs.filter((k) => k.cpu !== undefined && !isNaN(parseFloat(k.cpu))).sort((a, b) => parseFloat(b.cpu) - parseFloat(a.cpu)).slice(0, 5);
    const lignes = top.length ? `<div class="sub">Plus gourmands</div>` + top.map((k) => `<div class="li"><span>${dhEsc(k.nom)}</span><div class="bar"><u class="${parseFloat(k.cpu) > 50 ? 'er' : parseFloat(k.cpu) > 20 ? 'wa' : ''}" style="width:${Math.min(100, parseFloat(k.cpu) * 4)}%"></u></div><em>${dhNb(k.cpu, 1)} % · ${k.mem !== undefined ? dhMo(k.mem) : '—'}</em></div>`).join('') : '';
    const barMem = mu && mt ? `<div class="bar big"><u style="width:${pct(mu, mt)}%"></u></div>` : '';
    return this._bloc('ressources', 'Ressources', '', `<div class="row">${tuiles}</div>${barMem}${lignes}`);
  }

  _blocMaj(tous) {
    const h = this._hass;
    const liste = [];
    tous.forEach(({ e, cs }) => cs.filter((k) => k.maj).forEach((k) => liste.push({ e, k })));
    const boutons = tous.map(({ e }) => {
      const id = this._trouve(e, 'button', DH_RE.checkUpdates);
      return id ? `<button class="btn" data-act="press" data-e="${id}">🔍 Chercher (${dhEsc(e.nom)})</button>` : '';
    }).join('');
    const tout = tous.map(({ e }) => this._trouve(e, 'button', DH_RE.updateAll)).filter((id) => id && h.states[id] && h.states[id].state !== 'unavailable')
      .map((id) => `<button class="btn" data-act="confirm" data-do="press" data-e="${id}">⬆️ Tout mettre à jour</button>`).join('');
    const lignes = liste.length
      ? liste.map(({ k }) => `<div class="li"><span>${dhEsc(k.nom)}</span><em class="vp">${dhEsc(k.version || '')} → ${dhEsc((this._nv[k.idMaj] || k.majVersion) || '?')}</em><button class="btn" data-act="confirm" data-do="install" data-e="${k.idMaj}">⬆️</button></div>${this._bandeaux(k.idMaj)}${this._notes(k.idMaj, 'maj_' + k.d.id, k.image)}`).join('')
      : '<div class="vide">Tout est à jour ✅</div>';
    return this._bloc('majs', 'Mises à jour', liste.length ? `${liste.length}` : '0', `${lignes}<div class="row act">${boutons}${tout}</div>`);
  }

  _blocPlanifs(env) {
    const h = this._hass;
    const { devs, par } = this._index();
    const globaux = Object.values(devs).filter((d) => d.model === 'Schedule' && d.nom.startsWith('Dockhand – Schedules – '));
    const tous = [...par(env, 'Schedules').filter((d) => d.model === 'Schedule'), ...globaux].map((d) => {
      const idL = this._trouve(d, 'sensor', DH_RE.lastStatus);
      const idN = this._trouve(d, 'sensor', DH_RE.nextRun);
      const idR = this._trouve(d, 'button', DH_RE.runNow);
      const idS = d.ents.find((i) => i.startsWith('switch.') && h.states[i]);
      return {
        nom: d.nom.split(' – ').pop(),
        statut: idL ? h.states[idL].state : 'unknown',
        prochain: idN ? h.states[idN].state : null,
        actif: idS ? h.states[idS].state !== 'off' : true,
        idR,
      };
    }).sort((a, b) => {
      if (!a.prochain || a.prochain === 'unavailable' || a.prochain === 'unknown') return 1;
      if (!b.prochain || b.prochain === 'unavailable' || b.prochain === 'unknown') return -1;
      return a.prochain.localeCompare(b.prochain);
    });
    const coul = (s) => (s === 'success' ? 'ok' : s === 'failed' || s === 'error' ? 'arrete' : s === 'skipped' ? 'cree' : 'attention');
    const mal = tous.filter((s) => s.statut === 'failed' || s.statut === 'error').length;
    const vus = this._open.tout_planifs ? tous : tous.slice(0, 5);
    const lignes = vus.map((s) => `<div class="li ${s.actif ? '' : 'off'}"><i class="${coul(s.statut)}"></i><span>${dhEsc(s.nom)}</span><em>${s.prochain && s.prochain.includes('T') ? dhQuand(s.prochain) : '—'}</em></div>`).join('');
    const plus = tous.length > 5 ? `<button class="btn" data-act="toutplanifs">${this._open.tout_planifs ? 'Réduire' : `Voir les ${tous.length}`}</button>` : '';
    return this._bloc('planifs', 'Planifications', mal ? `${mal} en échec` : `${tous.length}`, `${lignes || '<div class="vide">Aucune planification (option « capteurs de planification » ?)</div>'}${plus}`);
  }

  _blocStacks(env) {
    const h = this._hass;
    const { par, devs } = this._index();
    const conts = this._conteneurs(env);
    const tous = par(env, 'Stacks').filter((d) => /Stack/.test(d.model || '')).map((d) => {
      const idS = this._trouve(d, 'sensor', DH_RE.statutStack);
      const idN = this._trouve(d, 'sensor', DH_RE.nbStack);
      const idR = this._trouve(d, 'button', /(redeployer|redeploy)$/);
      const idRe = this._trouve(d, 'button', DH_RE.restart);
      const idMaj = this._trouve(d, 'binary_sensor', /(mises_a_jour_disponibles|updates_available)$/);
      const idCpu = d.ents.find((i) => /utilisation_cpu|cpu_usage/.test(i) && h.states[i]);
      const mems = d.ents.filter((i) => /utilisation_memoire|memory_usage/.test(i) && h.states[i]);
      const idMem = mems.find((i) => h.states[i].attributes.unit_of_measurement !== '%');
      const attrs = idS ? h.states[idS].attributes : {};
      return {
        d, nom: d.nom.split(' – ').pop(), statut: idS ? h.states[idS].state : 'unknown',
        nb: idN ? parseFloat(h.states[idN].state) || 0 : 0, type: attrs.type || (d.model || '').replace(' Stack', '').toLowerCase(),
        systeme: !!attrs.system_container, idR, idRe, idMaj, idCpu, idMem,
        idSw: d.ents.find((i) => i.startsWith('switch.') && h.states[i] && !/auto/.test(i)),
        majN: idMaj && h.states[idMaj].state === 'on' ? (h.states[idMaj].attributes.pending_container_names || []).length || 1 : 0,
        membres: conts.filter((k) => k.via === d.id),
      };
    });
    const vides = tous.filter((s) => s.nb === 0 && (s.statut === 'created' || s.statut === 'unknown'));
    const vus = (this._config.masquer_stacks_vides !== false ? tous.filter((s) => !vides.includes(s)) : tous).sort((a, b) => a.nom.localeCompare(b.nom));
    const coul = (s) => (s === 'running' ? 'ok' : s === 'partial' || s === 'restarting' ? 'attention' : s === 'stopped' ? 'arrete' : 'cree');
    const txt = { running: 'En marche', partial: 'Partielle', stopped: 'Arrêtée', created: 'Créée', restarting: 'Redémarre' };
    const typeTxt = { internal: 'interne', git: 'Git', untracked: 'non suivie' };
    const n = (x) => vus.filter((y) => y.statut === x).length;
    void devs;
    const lignes = vus.map((s) => {
      const ouvert = this._stackSel === s.d.id;
      const tete = `<button class="li stk" data-act="stk" data-id="${s.d.id}"><i class="${coul(s.statut)}"></i><span>${dhEsc(s.nom)}</span><em>${s.nb} cont.${s.majN ? ` · <b class="upt">↑${s.majN}</b>` : ''}</em><em>${ouvert ? '▾' : '▸'}</em></button>`;
      if (!ouvert) return tete;
      const mem = s.membres.map((k) => `<div class="li sm"><i class="${k.cat}"></i><span>${dhEsc(k.nom)}${k.maj ? ' <b class="upt">↑</b>' : ''}</span><em>${dhEsc(k.version || '')}${k.cpu !== undefined ? ` · ${dhNb(k.cpu, 1)} %` : ''}${k.mem !== undefined ? ` · ${dhMo(k.mem)}` : ''}</em></div>`).join('');
      const total = (s.idCpu || s.idMem) ? `<div class="mes">Total : ${s.idCpu ? `CPU ${dhNb(h.states[s.idCpu].state, 1)} %` : ''}${s.idMem ? ` · mémoire ${dhMo(h.states[s.idMem].state)}` : ''}</div>` : '';
      const acts = [];
      if (!s.systeme && s.idSw) acts.push(`<button class="btn" data-act="confirm" data-do="${s.statut === 'running' || s.statut === 'partial' ? 'off' : 'on'}" data-e="${s.idSw}">${s.statut === 'running' || s.statut === 'partial' ? '⏹ Arrêter' : '▶ Démarrer'}</button>`);
      if (!s.systeme && s.idRe) acts.push(`<button class="btn" data-act="confirm" data-do="press" data-e="${s.idRe}">↻ Redémarrer</button>`);
      if (!s.systeme && s.idR) acts.push(`<button class="btn" data-act="confirm" data-do="press" data-e="${s.idR}">📦 Redéployer</button>`);
      const maj = s.majN ? `<div class="mes">Mise à jour disponible : ${dhEsc(((h.states[s.idMaj].attributes.pending_container_names) || []).join(', ') || 'oui')}</div>` : '';
      return `${tete}<div class="det ${coul(s.statut) === 'ok' ? 'ok' : coul(s.statut) === 'arrete' ? 'arrete' : coul(s.statut)} stdet"><div class="mes">${txt[s.statut] || s.statut} · type ${dhEsc(typeTxt[s.type] || s.type || '?')}${s.systeme ? ' · système (protégée)' : ''}</div>${total}${maj}${mem || '<div class="vide">Aucun conteneur</div>'}<div class="row act">${acts.join('')}</div></div>`;
    }).join('');
    const note = vides.length && this._config.masquer_stacks_vides !== false ? `<div class="vide">${vides.length} stack${vides.length > 1 ? 's' : ''} vide${vides.length > 1 ? 's' : ''} masquée${vides.length > 1 ? 's' : ''}</div>` : '';
    return this._bloc('stacks', 'Stacks', `${n('running')} en marche${n('stopped') ? ` · ${n('stopped')} arrêtée${n('stopped') > 1 ? 's' : ''}` : ''}${n('partial') ? ` · ${n('partial')} partielle` : ''}`, `${lignes}${note}`);
  }

  _detail(k) {
    if (!k) return '';
    const etatTxt = { running: 'En marche', exited: 'Arrêté', created: 'Créé, jamais lancé', paused: 'En pause', restarting: 'Redémarre' }[k.etat] || k.etat || 'Indisponible';
    const sante = k.sante ? ` · ${{ healthy: 'sain', unhealthy: 'défaillant', starting: 'démarre' }[k.sante] || k.sante}` : '';
    const running = k.etat === 'running';
    const actions = [];
    if (k.idSw) actions.push(`<button class="btn" data-act="confirm" data-do="${running ? 'off' : 'on'}" data-e="${k.idSw}">${running ? '⏹ Arrêter' : '▶ Démarrer'}</button>`);
    if (k.idRe && running) actions.push(`<button class="btn" data-act="confirm" data-do="press" data-e="${k.idRe}">↻ Redémarrer</button>`);
    if (k.maj) actions.push(`<button class="btn" data-act="confirm" data-do="install" data-e="${k.idMaj}">⬆️ Mettre à jour</button>`);
    actions.push(`<button class="btn" data-act="more" data-e="${k.idMaj || k.idSw || ''}" ${k.idMaj || k.idSw ? '' : 'hidden'}>ⓘ Détails</button>`);
    const mesures = (k.cpu !== undefined || k.mem !== undefined)
      ? `<div class="mes">${k.cpu !== undefined ? `CPU ${dhNb(k.cpu, 1)} %` : ''}${k.mem !== undefined ? ` · mémoire ${dhMo(k.mem)}${k.memPct ? ` (${dhNb(k.memPct, 1)} %)` : ''}` : ''}</div>` : '';
    return `<div class="det ${k.cat}"><div class="dh"><b>${dhEsc(k.nom)}</b><button class="x" data-act="sel" data-id="${k.d.id}">✕</button></div>
      ${this._infos(k, etatTxt, sante)}
      ${k.maj ? this._bandeaux(k.idMaj) + this._notes(k.idMaj, 'det_' + k.d.id, k.image) : ''}${this._courbes(k)}${this._reseauDisque(k)}${this._reglages(k)}${this._npmDe(k)}
      <div class="row act">${actions.join('')}</div></div>`;
  }


  /* ---------- historique 24 h ---------- */
  _histo(eid) {
    const c = this._hist[eid];
    const now = Date.now();
    if (c && (now - c.t < 300000 || c.enCours)) return c.pts;
    this._hist[eid] = { t: now, pts: c ? c.pts : null, enCours: true };
    const fin = new Date();
    const debut = new Date(now - 86400000);
    this._hass.callWS({
      type: 'history/history_during_period',
      start_time: debut.toISOString(), end_time: fin.toISOString(),
      entity_ids: [eid], minimal_response: true, no_attributes: true, significant_changes_only: false,
    }).then((r) => {
      const l = (r && r[eid]) || [];
      const pts = l.map((x) => {
        const t = x.lu !== undefined ? x.lu * 1000 : new Date(x.last_updated || x.lc || 0).getTime();
        return [t, parseFloat(x.s !== undefined ? x.s : x.state)];
      }).filter((q) => q[0] && !isNaN(q[1]));
      this._hist[eid] = { t: Date.now(), pts, enCours: false };
      this._render();
    }).catch(() => { this._hist[eid] = { t: Date.now(), pts: [], enCours: false }; this._render(); });
    return c ? c.pts : null;
  }

  // compteur cumulatif (réseau, disque) → débit en Ko/s sur chaque intervalle
  _debit(pts) {
    const out = [];
    for (let i = 1; i < pts.length; i += 1) {
      const dt = (pts[i][0] - pts[i - 1][0]) / 1000;
      const dv = pts[i][1] - pts[i - 1][1];
      if (dt > 0 && dv >= 0) out.push([pts[i - 1][0] + 1, (dv * 1024) / dt]);
      else if (dv < 0) out.push([pts[i - 1][0] + 1, 0]);
      if (dt > 0) out.push([pts[i][0], 0]); // sans nouveau point, le compteur est resté fixe : débit nul
    }
    if (pts.length) out.push([pts[pts.length - 1][0] + 1, 0]);
    return out.length ? out : [[pts[0] ? pts[0][0] : Date.now(), 0]];
  }

  _courbe(eid, titre, unite, couleur, dec, rate) {
    if (!eid) return '';
    let pts = this._histo(eid);
    if (rate && pts && pts.length) pts = this._debit(pts);
    const fin = Date.now();
    const debut = fin - 86400000;
    const W = 288; const H = 80; const N = 96; // un point tous les 15 min
    if (pts === null || !pts.length) {
      return `<div class="crb"><div class="ct"><b>${titre}</b><span>${pts === null ? 'Chargement…' : 'Pas de données'}</span></div><div class="pl vd"></div></div>`;
    }
    // valeur au pas : dernière valeur connue (l'historique ne garde que les changements)
    const ser = [];
    let j = 0;
    for (let i = 0; i < N; i += 1) {
      const t = debut + ((i + 1) / N) * 86400000;
      while (j + 1 < pts.length && pts[j + 1][0] <= t) j += 1;
      if (pts[j][0] <= t) ser.push([i, pts[j][1]]);
    }
    if (!ser.length) ser.push([N - 1, pts[pts.length - 1][1]]);
    const vals = pts.map((q) => q[1]);
    const vmax = Math.max(...vals);
    const vmin = Math.min(...vals);
    const moy = vals.reduce((a, b) => a + b, 0) / vals.length;
    const brut = Math.max(vmax * 1.15, unite === '%' ? 5 : 1);
    const pas = Math.pow(10, Math.floor(Math.log10(brut)));
    const top = Math.ceil(brut / pas * 2) / 2 * pas; // échelle « ronde »
    const X = (i) => (i / (N - 1)) * W;
    const Y = (v) => H - 3 - (v / top) * (H - 8);
    const P = ser.map((q) => [X(q[0]), Y(q[1])]);
    // courbe lissée (Catmull-Rom → Bézier), bornée pour ne pas passer sous 0
    let d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
    for (let i = 0; i < P.length - 1; i += 1) {
      const p0 = P[i - 1] || P[i]; const p1 = P[i]; const p2 = P[i + 1]; const p3 = P[i + 2] || p2;
      const c1y = Math.min(H - 3, Math.max(0, p1[1] + (p2[1] - p0[1]) / 6));
      const c2y = Math.min(H - 3, Math.max(0, p2[1] - (p3[1] - p1[1]) / 6));
      d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${c1y.toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    const g = `g${(eid.length * 7 + titre.length) % 97}`;
    const dernier = ser[ser.length - 1];
    const cx = (X(dernier[0]) / W) * 100;
    const cy = (Y(dernier[1]) / H) * 100;
    const cour = pts[pts.length - 1][1];
    const hz = [0.25, 0.5, 0.75].map((f) => `<line x1="0" x2="${W}" y1="${(H - 3 - f * (H - 8)).toFixed(1)}" y2="${(H - 3 - f * (H - 8)).toFixed(1)}" class="hz"/>`).join('');
    const vl = [0.25, 0.5, 0.75].map((f) => `<line y1="0" y2="${H}" x1="${f * W}" x2="${f * W}" class="hz v"/>`).join('');
    return `<div class="crb"><div class="ct"><b>${titre}</b><em style="color:${couleur}">${dhNb(cour, dec)} <small>${unite}</small></em></div>
      <div class="pl"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="gr">
        <defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${couleur}" stop-opacity=".38"/><stop offset="1" stop-color="${couleur}" stop-opacity="0"/></linearGradient></defs>
        ${hz}${vl}<path d="${d}L${P[P.length - 1][0].toFixed(1)},${H}L${P[0][0].toFixed(1)},${H}Z" fill="url(#${g})"/>
        <path d="${d}" fill="none" stroke="${couleur}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>
        <span class="yl" style="top:0">${dhNb(top, dec)}</span><span class="yl" style="top:50%">${dhNb(top / 2, dec)}</span>
        <i class="ptf" style="left:${cx.toFixed(1)}%;top:${cy.toFixed(1)}%;background:${couleur}"></i></div>
      <div class="cx"><span>-24 h</span><span>-18 h</span><span>-12 h</span><span>-6 h</span><span>maintenant</span></div>
      <div class="cs"><span>min <b>${dhNb(vmin, dec)}</b></span><span>moy. <b>${dhNb(moy, dec)}</b></span><span>max <b>${dhNb(vmax, dec)}</b> ${unite}</span></div></div>`;
  }

  _infos(k, etatTxt, sante) {
    const l = [];
    const cc = { ok: 'ok', arrete: 'er', attention: 'wa', cree: '', indispo: '' }[k.cat];
    l.push(`<span class="ch ${cc}">${k.cat === 'ok' ? '🟢' : k.cat === 'arrete' ? '🔴' : k.cat === 'attention' ? '🟠' : '⚪'} ${etatTxt}${sante}</span>`);
    if (k.version || k.maj) l.push(`<span class="ch bl">🏷️ ${dhEsc(k.version || '?')}${k.maj ? ` → <b>${dhEsc((this._nv[k.idMaj] || k.majVersion) || 'nouvelle version')}</b>` : ''}</span>`);
    if (k.cpu !== undefined || k.mem !== undefined) l.push(`<span class="ch vi">⚙️ ${k.cpu !== undefined ? `${dhNb(k.cpu, 1)} %` : ''}${k.mem !== undefined ? ` · 🧠 ${dhMo(k.mem)}` : ''}</span>`);
    const tg = dhTag(k.image);
    if (tg) l.push(`<span class="ch">${tg.ic} ${dhEsc(tg.lib)} · <b>${dhEsc(tg.tag)}</b></span>`);
    const ips = Object.entries(k.reseaux || {}).map(([n, ip]) => `${dhEsc(n)} · <b>${dhEsc(ip)}</b>`).join(' ; ');
    if (ips) l.push(`<span class="ch cy">🌐 ${ips}</span>`);
    const r = parseInt(k.restarts, 10);
    if (r > 0 || (k.etat !== 'running' && k.sortie !== undefined && k.sortie !== null)) {
      l.push(`<span class="ch ${Number(k.sortie) > 0 ? 'er' : ''}">↻ ${r > 0 ? `${r} redémarrage${r > 1 ? 's' : ''}` : 'aucun redémarrage'}${k.sortie !== undefined && k.sortie !== null ? ` · code de sortie <b>${dhEsc(k.sortie)}</b>` : ''}</span>`);
    }
    if (k.tags && k.tags.length) l.push(k.tags.map((t) => `<span class="tgl" style="background:${dhEsc((k.tagCol || {})[t] || 'var(--gr)')}">🏷 ${dhEsc(t)}</span>`).join(' '));
    const auto = k.idAuto
      ? `<span class="ch ${k.auto ? 'ok' : ''}">🔄 Mise à jour auto : <b>${k.auto ? 'oui' : 'non'}</b></span> <button class="btn" data-act="confirm" data-do="${k.auto ? 'off' : 'on'}" data-e="${k.idAuto}">${k.auto ? 'Désactiver' : 'Activer'}</button>`
      : (k.auto !== undefined ? `<span class="ch ${k.auto ? 'ok' : ''}">🔄 Mise à jour auto : <b>${k.auto ? 'oui' : 'non'}</b> <small>(lecture seule)</small></span>` : '');
    if (auto) l.push(auto);
    return `<div class="chips">${l.join('')}</div>`;
  }

  _reseauDisque(k) {
    const [rx, tx, dr, dw] = k.idNet || [];
    if (!rx && !tx && !dr && !dw) return '';
    const cle = `net_${k.d.id}`;
    const o = this._open[cle];
    const corps = o ? this._courbe(rx, 'Réseau reçu', 'Ko/s', 'var(--cy)', 1, true) + this._courbe(tx, 'Réseau émis', 'Ko/s', 'var(--bl)', 1, true)
      + this._courbe(dr, 'Disque lu', 'Ko/s', 'var(--wa)', 1, true) + this._courbe(dw, 'Disque écrit', 'Ko/s', 'var(--vi)', 1, true) : '';
    return `<button class="fd" data-act="fold" data-k="${cle}">${o ? '▾' : '▸'} Réseau et disque (24 h)</button>${corps}`;
  }

  _reglages(k) {
    if (!k.idPol && !k.idLimMem && !k.idLimCpu && !k.idLimProc) return '';
    const h = this._hass;
    const cle = `reg_${k.d.id}`;
    const o = this._open[cle];
    let corps = '';
    if (o) {
      const champ = (id, lib, unite, conv) => {
        if (!id || !h.states[id]) return '';
        const v = parseFloat(h.states[id].state);
        const aff = isNaN(v) ? '' : (conv ? Math.round(conv(v) * 10) / 10 : v);
        return `<label class="rg">${lib}<span><input type="number" step="any" data-num="${id}" data-conv="${unite === 'Mo' ? 'mo' : ''}" value="${aff}" ${/memoire|memory|cpu|processus|pids/.test(lib.toLowerCase()) ? '' : ''}> ${unite}</span></label>`;
      };
      const pol = k.idPol && h.states[k.idPol] ? `<label class="rg">Redémarrage<span><select data-sel="${k.idPol}">${(h.states[k.idPol].attributes.options || []).map((x) => `<option ${x === h.states[k.idPol].state ? 'selected' : ''}>${dhEsc(x)}</option>`).join('')}</select></span></label>` : '';
      corps = `<div class="reg">${pol}${champ(k.idLimMem, 'Limite mémoire', 'Mo', (b) => b / 1048576)}${champ(k.idLimCpu, 'Limite CPU', 'cœurs')}${champ(k.idLimProc, 'Limite processus', '')}
        <div class="vide">0 ou -1 = pas de limite. Les changements s'appliquent au conteneur.</div>
        <button class="btn" data-act="confirm" data-do="reglages" data-k="${k.d.id}">Appliquer</button></div>`;
    }
    return `<button class="fd" data-act="fold" data-k="${cle}">${o ? '▾' : '▸'} Réglages du conteneur</button>${corps}`;
  }

  _courbes(k) {
    const cpu = this._courbe(k.idCpu, 'CPU', '%', 'var(--bl)', 1);
    const mem = this._courbe(k.idMem, 'Mémoire', 'Mo', 'var(--vi)', 0);
    if (!cpu && !mem) return '<div class="vide">Courbes : active « stats par conteneur » dans l\'intégration Dockhand.</div>';
    return cpu + mem;
  }

  /* ---------- alertes (règles de MAJ Watch) ---------- */
  _lignesAl(idMaj) {
    const a = this._al[idMaj];
    if (!a) return [];
    const l = [];
    if (a.prqKo.length) l.push(['er', `Prérequis non remplis : ${a.prqKo.slice(0, 3).join(' · ')}`]);
    if (a.sec) l.push(['er', 'Correctif de sécurité']);
    if (a.hot) l.push(['wa', 'Correctif critique ou urgent']);
    if (a.brk) l.push(['er', 'Rupture de compatibilité annoncée']);
    if (a.prqUnk.length && !a.prqKo.length) l.push(['am', `Prérequis à vérifier : ${a.prqUnk.slice(0, 3).join(' · ')}`]);
    return l;
  }

  _pTag(k) {
    const t = dhTag(k.image);
    return t ? `<b class="tg">${t.ic}</b>` : '';
  }

  _pAl(k) {
    if (!k.maj) return '';
    const l = this._lignesAl(k.idMaj).filter((x) => x[0] !== 'am');
    return l.length ? `<b class="alp ${l.some((x) => x[0] === 'er') ? 'er' : 'wa'}">!</b>` : '';
  }

  _bandeaux(idMaj) {
    const l = this._lignesAl(idMaj);
    return l.map((x) => `<div class="ban ${x[0]}">${x[0] === 'er' ? '⛔' : '⚠️'} ${dhEsc(x[1])}</div>`).join('');
  }

  /* ---------- notes de version ---------- */
  _notes(idMaj, cle, image) {
    if (!idMaj) return '';
    const st = this._hass.states[idMaj];
    if (!st) return '';
    const ouvert = this._open['n_' + cle];
    const dep = this._depot(image);
    const url = st.attributes.release_url || (dep ? `https://github.com/${dep}/releases` : '');
    const lien = url ? `<a class="btn" href="${dhEsc(url)}" target="_blank" rel="noopener">↗ Page de la version</a>` : '';
    const bouton = `<button class="btn" data-act="notes" data-k="n_${cle}" data-e="${idMaj}">${ouvert ? '▾' : '▸'} Notes de version</button>`;
    if (!ouvert) return `<div class="row act">${bouton}${lien}</div>`;
    const c = this._nt[idMaj];
    let corps;
    if (c === undefined) {
      this._nt[idMaj] = null;
      this._chargeNotes(idMaj, image);
      corps = '<div class="vide">Chargement…</div>';
    } else if (c === null) corps = '<div class="vide">Chargement…</div>';
    else {
      const txt = c || st.attributes.release_summary || '';
      corps = txt ? `<ha-markdown class="rn" breaks data-md="${dhEsc(encodeURIComponent(this._surligne(txt)))}"></ha-markdown>` : '<div class="vide">Aucune note de version fournie pour cette image (voir la page de la version).</div>';
    }
    return `<div class="row act">${bouton}${lien}</div><div class="notes">${corps}</div>`;
  }

  /* Dépôt GitHub probable d'une image (même règle que MAJ Watch) */
  _depot(img) {
    const p = String(img || '').replace(/@.*$/, '').replace(/:[^/:]*$/, '').split('/').filter((x) => x);
    if (!p.length) return '';
    const reg = p.length > 1 && /[.:]/.test(p[0]) ? p.shift() : 'docker.io';
    const ls = p[0] === 'linuxserver' && p.length === 2;
    if (reg === 'ghcr.io' && p.length > 1) return `${p[0]}/${ls ? 'docker-' : ''}${p[1]}`;
    if (reg === 'lscr.io' && ls) return `linuxserver/docker-${p[1]}`;
    if (reg === 'docker.io' && p.length === 2) return `${p[0]}/${ls ? 'docker-' : ''}${p[1]}`;
    return '';
  }

  // Notes : 1) celles de l'entité de mise à jour, 2) à défaut les « releases » GitHub lues par MAJ Watch
  async _chargeNotes(idMaj, image) {
    const h = this._hass;
    const st = h.states[idMaj];
    let txt = '';
    try { txt = dhTexte(await h.callWS({ type: 'update/release_notes', entity_id: idMaj })); } catch (e) { txt = ''; }
    if (!txt) txt = dhTexte(st && st.attributes.release_summary);
    let source = '';
    // dépôt : d'abord le lien GitHub déjà présent dans les notes (donné par Dockhand), sinon déduit de l'image
    const lien = /github\.com\/([\w.-]+)\/([\w.-]+)/.exec(txt || '') || /github\.com\/([\w.-]+)\/([\w.-]+)/.exec((st && st.attributes.release_url) || '');
    const depot = lien ? `${lien[1]}/${lien[2]}` : this._depot(image);
    if (depot) {
      try {
        const r = await h.callWS({ type: 'maj_watch/github', path: `repos/${depot}/releases?per_page=30`, prio: 1 });
        const brut = JSON.parse((r && r.text) || '[]').filter((x) => !x.draft);
        const norm = (v) => String(v || '').replace(/^v/, '');
        const inst = norm(st && st.attributes.installed_version);
        // version préliminaire installée (-dev, -beta, -rc… ou image edge/beta/nightly) : les préversions comptent
        const tagImg = String(image || '').split(':')[1] || '';
        const pre = /(-|\.)(dev|alpha|beta|rc|pre|nightly|edge|snapshot)/i.test(inst) || /^(edge|dev|beta|alpha|nightly|rc|develop|unstable)/i.test(tagImg);
        const l = brut.filter((x) => pre || !x.prerelease);
        const nums = (v) => (String(v).match(/\d+/g) || []).slice(0, 3).map(Number);
        const cmp = (a, b) => { const x = nums(a); const y = nums(b); for (let q = 0; q < 3; q += 1) { const d = (x[q] || 0) - (y[q] || 0); if (d) return d; } return 0; };
        let i = l.findIndex((x) => norm(x.tag_name) === inst);
        if (pre && /^\d/.test(inst)) {
          // version préliminaire : releases plus récentes que la version numérique installée (sa propre base comprise si c'est une préversion)
          i = l.findIndex((x) => cmp(x.tag_name, inst) <= 0);
          if (i < 0) i = l.length;
          if (i === 0) {
            this._nt[idMaj] = `_Version de développement **${inst}**${tagImg ? ` (image « ${tagImg} »)` : ''} : aucune release plus récente que **${norm(l[0] && l[0].tag_name) || '?'}** n'est publiée sur GitHub, donc pas de changelog à afficher. Les nouveautés d'une image de développement sont dans les derniers commits du projet._\n\nhttps://github.com/${depot}/commits`;
            this._al[idMaj] = dhAnalyse('', h);
            this._render();
            return;
          }
        }
        if (i > 0 && !/^v?\d+(\.\d+)+/.test(String(st && st.attributes.latest_version))) this._nv[idMaj] = l[0].tag_name; // la dernière « release » = version annoncée quand Dockhand ne donne qu'une empreinte
        const liste = (i > 0 ? l.slice(0, i) : i === 0 ? l.slice(0, 1) : l.slice(0, 3)).slice(0, 5);
        const gh = liste.map((x) => `## ${x.name || x.tag_name}\n${(x.body || '').trim() || '_Pas de notes._'}`).join('\n\n');
        if (gh) { txt = gh; source = `\n\n_Source : GitHub ${depot} (via MAJ Watch)_`; }
      } catch (e) { /* on garde le texte de l'entité */ }
    }
    this._nt[idMaj] = txt ? txt + source : '';
    this._al[idMaj] = dhAnalyse(txt, h);
    this._render();
  }

  // « breaking change » mis en évidence
  _surligne(t) {
    return t.split('\n').map((l) => (/breaking|incompatib|rupture/i.test(l) ? `> ⚠️ **${l.replace(/^[#>*\-\s]+/, '')}**` : l)).join('\n');
  }

  /* ---------- Nginx Proxy Manager ---------- */
  // Ports : lus via l'API NPM (rest_command npm_token puis npm_get), en lecture seule. Facultatif.
  _npmApi() {
    const c = this._npmApiC;
    if (c && (Date.now() - c.t < 600000 || c.enCours)) return c.hotes;
    this._npmApiC = { t: Date.now(), hotes: c ? c.hotes : null, enCours: true };
    const cmd = (this._config.npm_commande_jeton || 'rest_command.npm_token').split('.');
    const lec = (this._config.npm_commande_lecture || 'rest_command.npm_get').split('.');
    const ws = (d, sv, data) => this._hass.callWS({ type: 'call_service', domain: d, service: sv, service_data: data, return_response: true });
    (async () => {
      try {
        const jt = await ws(cmd[0], cmd[1], {});
        const token = jt && jt.response && jt.response.content && jt.response.content.token;
        if (!token) throw new Error('pas de jeton');
        const r = await ws(lec[0], lec[1], { path: 'nginx/proxy-hosts', token });
        const l = (r && r.response && r.response.content) || [];
        const hotes = {};
        (Array.isArray(l) ? l : []).forEach((x) => (x.domain_names || []).forEach((dn) => { hotes[dn] = { hote: x.forward_host, port: x.forward_port, schema: x.forward_scheme, actif: x.enabled }; }));
        this._npmApiC = { t: Date.now(), hotes, enCours: false };
      } catch (e) {
        this._npmApiC = { t: Date.now(), hotes: {}, erreur: String((e && e.message) || e), enCours: false };
      }
      this._npmCache = null;
      this._render();
    })();
    return c ? c.hotes : null;
  }

  // IP de chaque environnement : « connection_host » du capteur En ligne, sinon l'hôte de Dockhand (socket local)
  _ipsEnv() {
    const h = this._hass;
    const { devs, envs } = this._index();
    const srv = Object.values(devs).find((d) => d.model === 'Dockhand');
    const ipSrv = srv ? ((/\((.+?):\d+\)/.exec(srv.nom) || [])[1] || '') : '';
    const m = {};
    envs.forEach((e) => {
      const id = e.ents.find((i) => i.startsWith('binary_sensor.') && h.states[i] && h.states[i].attributes.connection_port !== undefined);
      const ip = id ? h.states[id].attributes.connection_host : '';
      m[e.id] = ip || ipSrv;
    });
    return m;
  }

  // liens manuels choisis dans la carte : enregistrés dans les données de l'utilisateur HA (suivent l'utilisateur sur tous ses appareils)
  _chargeLiens() {
    if (this._liensU !== undefined || this._liensEnCours) return;
    this._liensEnCours = true;
    this._hass.callWS({ type: 'frontend/get_user_data', key: 'dockhand_hub_npm_liens' })
      .then((r) => { this._liensU = (r && r.value) || {}; })
      .catch(() => { this._liensU = {}; })
      .then(() => { this._liensEnCours = false; this._npmCache = null; this._render(); });
  }

  _sauveLiens() {
    this._npmCache = null;
    this._hass.callWS({ type: 'frontend/set_user_data', key: 'dockhand_hub_npm_liens', value: this._liensU }).catch(() => {});
    this._render();
  }

  _npmHotes() {
    const h = this._hass;
    this._chargeLiens();
    const api = this._npmApi();
    if (this._npmCache && this._npmNb === Object.keys(h.entities || {}).length) return this._npmCache;
    const liens = this._config.npm_liens || {};
    const ips = this._ipsEnv();
    const { devs, envs } = this._index();
    // noms de conteneurs par environnement
    const noms = {};
    envs.forEach((e) => { noms[e.id] = []; });
    Object.values(devs).forEach((d) => {
      if (d.model !== 'Container') return;
      const e = envs.find((x) => d.nom.startsWith(`${x.nom} – Containers – `));
      if (e) noms[e.id].push(dhCourt(d.nom.split(' – ').pop()));
    });
    const res = [];
    for (const e of Object.values(h.entities || {})) {
      if (e.platform !== 'npm_switches' || !e.entity_id.startsWith('switch.') || !/_proxy_/.test(e.entity_id)) continue;
      const st = h.states[e.entity_id];
      if (!st) continue;
      const dom = (st.attributes.domain_names || [])[0] || '';
      const label = dom.split('.')[0];
      const ap = api && api[dom] ? api[dom] : null;
      // l'environnement est celui dont l'IP est l'adresse de renvoi
      const envIds = ap ? envs.filter((x) => ips[x.id] && ips[x.id] === ap.hote).map((x) => x.id) : [];
      const portee = envIds.length ? envIds : envs.map((x) => x.id);
      const alias = { ha: 'homeassistant', ma: 'music-assistant-beta', bw: 'bitwarden', omni: 'omni-tools' }[label];
      let cible = null;
      let env = null;
      const forc = liens[label] || liens[dom];
      const man = (this._liensU || {})[dom]; // { env, nom } choisi dans la carte : prioritaire, quel que soit l'environnement
      if (man && noms[man.env] && noms[man.env].includes(man.nom)) { cible = man.nom; env = man.env; }
      for (const id of (cible ? [] : portee)) {
        const l = noms[id];
        const t = (forc && l.find((n) => n === forc)) || (ap && l.find((n) => n === ap.hote)) || l.find((n) => n === label) || (alias && l.find((n) => n === alias));
        if (t) { cible = t; env = id; break; }
      }
      res.push({ eid: e.entity_id, dom, label, cible, env, actif: st.state === 'on', ap, manuel: !!(man && cible === man.nom && env === man.env) });
    }
    res.sort((a, b) => a.dom.localeCompare(b.dom));
    this._npmNoms = envs.flatMap((e) => noms[e.id].sort().map((n) => ({ env: e.id, nom: n, envNom: e.nom })));
    this._npmCache = res; this._npmNb = Object.keys(h.entities || {}).length;
    return res;
  }

  _npmDe(k) {
    const hs = this._npmHotes().filter((x) => x.cible === k.court && x.env === k.env);
    if (!hs.length) return '';
    return `<div class="npm">${hs.map((x) => `<div class="li"><i class="${this._hass.states[x.eid].state === 'on' ? 'ok' : 'arrete'}"></i><a href="https://${dhEsc(x.dom)}" target="_blank" rel="noopener">🌐 ${dhEsc(x.dom)}</a>${x.ap ? `<small>→ ${dhEsc(x.ap.hote)}:${dhEsc(x.ap.port)}</small>` : ''}<button class="btn" data-act="confirm" data-do="${this._hass.states[x.eid].state === 'on' ? 'off' : 'on'}" data-e="${x.eid}">${this._hass.states[x.eid].state === 'on' ? 'Désactiver' : 'Activer'}</button></div>`).join('')}</div>`;
  }

  _selLien(x) {
    const cur = x.manuel ? `${x.env}|${x.cible}` : '';
    const opts = (this._npmNoms || []).map((c) => `<option value="${dhEsc(`${c.env}|${c.nom}`)}" ${`${c.env}|${c.nom}` === cur ? 'selected' : ''}>${dhEsc(c.nom)} · ${dhEsc(c.envNom)}</option>`).join('');
    return `<select class="sl" data-lien="${dhEsc(x.dom)}"><option value="">${x.cible && !x.manuel ? 'Automatique' : 'Lier à un conteneur…'}</option>${opts}</select>`;
  }

  _blocNpm() {
    const h = this._hass;
    const hotes = this._npmHotes();
    if (!hotes.length) return '';
    const ent = (re) => Object.keys(h.states).find((id) => /_proxy_hosts_enabled|proxy_hosts_enabled/.test(id) && re.test(id));
    const idOn = Object.keys(h.states).find((id) => /^sensor\..*proxy_hosts_enabled$/.test(id));
    const idOff = Object.keys(h.states).find((id) => /^sensor\..*proxy_hosts_disabled$/.test(id));
    void ent;
    const certs = Object.keys(h.states).filter((id) => /^sensor\..*_cert_\d+$/.test(id) && h.states[id].state !== 'unavailable');
    const jours = (id) => Math.round((new Date(h.states[id].state) - Date.now()) / 86400000);
    const tuilesCert = certs.map((id) => {
      const j = jours(id);
      const a = h.states[id].attributes;
      const fin = new Date(h.states[id].state);
      const couleur = j < 15 ? 'er' : j < 30 ? 'wa' : 'ok';
      const pct = Math.max(0, Math.min(100, (j / 90) * 100)); // un certificat Let's Encrypt dure 90 jours
      const noms = (a.domain_names || []).map((n) => `<span class="dn">${dhEsc(n)}</span>`).join('');
      const prov = { letsencrypt: "Let's Encrypt" }[a.provider] || a.provider || '';
      const maj = a.modified_on ? new Date(String(a.modified_on).replace(' ', 'T') + 'Z') : null;
      return `<div class="cert ${couleur}"><span class="wm">🔒</span>
        <div class="ctop"><div class="cj"><b>${j}</b><span>jours</span></div>
          <div class="cinfo"><b>${j < 15 ? '⚠️ À renouveler' : '✅ Valide'}</b><span>${dhEsc(prov)} · expire le ${fin.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>${maj && !isNaN(maj) ? `<span>Renouvelé le ${maj.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>` : ''}</div></div>
        <div class="cbar"><u style="width:${pct}%"></u></div><div class="cdn">${noms}</div></div>`;
    }).join('');
    const rattaches = hotes.filter((x) => x.cible);
    const orphelins = hotes.filter((x) => !x.cible);
    const carte = (x) => {
      const adr = x.ap ? `${dhEsc(x.ap.hote)}:${dhEsc(x.ap.port)}` : '';
      const lien = x.cible && !x.manuel && this._lienEdit !== x.dom
        ? `<button class="chip go" data-act="gocont" data-env="${dhEsc(x.env)}" data-nom="${dhEsc(x.cible)}">🐳 ${dhEsc(x.cible)} <small>· ${dhEsc(((this._npmNoms || []).find((c) => c.env === x.env) || {}).envNom || '')}</small> ›</button><button class="lk" data-act="lienedit" data-dom="${dhEsc(x.dom)}">✏️</button>`
        : this._selLien(x);
      return `<div class="hc ${!x.actif ? 'off' : x.cible ? '' : 'w'}"><div class="hn"><a href="https://${dhEsc(x.dom)}" target="_blank" rel="noopener">${dhEsc(x.label)}</a><small>.${dhEsc(x.dom.split('.').slice(1).join('.'))}</small></div>
        ${adr ? `<div class="ha">→ ${adr}</div>` : ''}<div class="hl">${lien}</div>
        <button class="sw ${x.actif ? '' : 'off'}" data-act="confirm" data-do="${x.actif ? 'off' : 'on'}" data-e="${x.eid}" aria-label="${x.actif ? 'Désactiver' : 'Activer'}"></button></div>`;
    };
    const resume = idOn ? `${h.states[idOn].state} actifs${idOff && h.states[idOff].state !== '0' ? ` · ${h.states[idOff].state} désactivé${h.states[idOff].state > 1 ? 's' : ''}` : ''}` : `${hotes.length}`;
    const nbOff = hotes.filter((x) => !x.actif).length;
    const corps = `<div class="sum"><div class="g1"><b>${hotes.length - nbOff}</b>actifs</div><div class="g2"><b>${nbOff}</b>désactivés</div><div class="g3"><b>${orphelins.length}</b>à lier</div></div>
      <div class="hg">${rattaches.map(carte).join('')}</div>
      ${orphelins.length ? `<div class="sub">🔗 À lier à un conteneur (${orphelins.length})</div><div class="hg">${orphelins.map(carte).join('')}</div>` : ''}
      ${tuilesCert ? `<div class="sub">🔒 Certificat${certs.length > 1 ? 's' : ''}</div>${tuilesCert}` : ''}`;
    const noteApi = this._npmApiC && this._npmApiC.erreur ? `<div class="vide">Ports indisponibles : commandes REST npm_token / npm_get non configurées (${dhEsc(this._npmApiC.erreur.slice(0, 80))}).</div>` : '';
    return this._bloc('npm', 'Nginx Proxy Manager', resume, noteApi + corps);
  }

  /* ---------- actions ---------- */
  _clic(ev, el) {
    const h = this._hass;
    const a = el.dataset.act;
    const e = el.dataset.e;
    if (a === 'tab') { this._tab = el.dataset.id; this._sel = null; this._render(); }
    else if (a === 'sel') { this._sel = this._sel === el.dataset.id ? null : el.dataset.id; this._render(); }
    else if (a === 'stk') { this._stackSel = this._stackSel === el.dataset.id ? null : el.dataset.id; this._render(); }
    else if (a === 'notes') { this._open[el.dataset.k] = !this._open[el.dataset.k]; this._render(); }
    else if (a === 'fold') { this._open[el.dataset.k] = !this._open[el.dataset.k]; this._render(); }
    else if (a === 'gocont') {
      const env = this._index().envs.find((x) => x.id === el.dataset.env);
      const k = env && this._conteneurs(env).find((c) => c.court === el.dataset.nom);
      if (k) {
        this._tab = env.id; this._tagSel = null; this._sel = k.d.id; this._render();
        const cible = this.shadowRoot.querySelector('.det');
        if (cible && cible.scrollIntoView) cible.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
    else if (a === 'tag') { this._tagSel = this._tagSel === el.dataset.t ? null : el.dataset.t; this._sel = null; this._render(); }
    else if (a === 'lienedit') { this._lienEdit = el.dataset.dom; this._render(); }
    else if (a === 'toutplanifs') { this._open.tout_planifs = !this._open.tout_planifs; this._render(); }
    else if (a === 'press') h.callService('button', 'press', { entity_id: e });
    else if (a === 'more') {
      if (e) { const ev2 = new Event('hass-more-info', { bubbles: true, composed: true }); ev2.detail = { entityId: e }; this.dispatchEvent(ev2); }
    } else if (a === 'confirm') {
      // confirmation en deux touches, sans fenêtre (plus sûr sur mobile)
      if (el.dataset.armed) {
        const d = el.dataset.do;
        if (d === 'press') h.callService('button', 'press', { entity_id: e });
        else if (d === 'install') h.callService('update', 'install', { entity_id: e });
        else if (d === 'on') h.callService('switch', 'turn_on', { entity_id: e });
        else if (d === 'off') h.callService('switch', 'turn_off', { entity_id: e });
        else if (d === 'reglages') {
          this.shadowRoot.querySelectorAll('select[data-sel]').forEach((x) => { if (x.value !== h.states[x.dataset.sel].state) h.callService('select', 'select_option', { entity_id: x.dataset.sel, option: x.value }); });
          this.shadowRoot.querySelectorAll('input[data-num]').forEach((x) => {
            const id = x.dataset.num;
            let v = parseFloat(x.value);
            if (isNaN(v)) return;
            if (x.dataset.conv === 'mo') v *= 1048576;
            if (Math.abs(v - parseFloat(h.states[id].state)) > 1e-6) h.callService('number', 'set_value', { entity_id: id, value: v });
          });
        }
        el.textContent = '✔ Envoyé';
        el.disabled = true;
      } else {
        el.dataset.armed = '1';
        el.dataset.txt = el.textContent;
        el.textContent = 'Confirmer ?';
        el.classList.add('warn');
        setTimeout(() => { if (el.isConnected && !el.disabled) { delete el.dataset.armed; el.textContent = el.dataset.txt; el.classList.remove('warn'); } }, 4000);
      }
    }
  }

  _css(sombre) {
    return `<style>
:host{display:block}
ha-card{overflow:hidden;--ok:${sombre ? 'hsl(145 50% 55%)' : 'hsl(145 55% 38%)'};--wa:${sombre ? 'hsl(38 90% 60%)' : 'hsl(35 90% 45%)'};--er:${sombre ? 'hsl(5 75% 65%)' : 'hsl(5 70% 50%)'};--bl:${sombre ? 'hsl(210 80% 68%)' : 'hsl(210 70% 50%)'};--vi:${sombre ? 'hsl(265 70% 75%)' : 'hsl(265 50% 55%)'};--cy:${sombre ? 'hsl(188 70% 60%)' : 'hsl(188 70% 36%)'};--gr:var(--divider-color,#9993);--cf:var(--card-background-color,#fff);--tx:var(--primary-text-color);--sb:var(--secondary-text-color)}
*{box-sizing:border-box}
button{font:inherit;color:inherit;cursor:pointer;background:none;border:0;padding:0}
.band{position:relative;overflow:hidden;background:linear-gradient(135deg,#607d8b,#455a64);color:#fff;padding:14px 14px 12px;font-family:Arial,Helvetica,sans-serif}.band b{font-size:20px;display:block;position:relative}.band small{display:block;color:#fff;opacity:.88;font-size:12px;position:relative}
.wm{position:absolute;right:-6px;bottom:-12px;font-size:62px;line-height:1;opacity:.13;pointer-events:none}.band .wm{right:6px;bottom:-14px;font-size:80px}
.chb{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;position:relative}.cb{font-size:12px;font-weight:700;padding:4px 10px;border-radius:14px;background:rgba(255,255,255,.2);color:#fff}
.cb.ok{background:rgba(67,160,71,.85)}.cb.er{background:rgba(229,57,53,.9)}.cb.wa{background:rgba(255,160,0,.9)}.cb.bl{background:rgba(30,136,229,.9)}
.pad{padding:10px}
.tabs{display:flex;gap:6px;margin-bottom:10px}
.tab{flex:1;position:relative;text-align:center;padding:9px 4px;border-radius:14px;border:1px solid var(--gr);font-weight:700;color:var(--tx)}
.tab small{font-weight:400;color:var(--sb)}.tab.on{background:linear-gradient(135deg,#78909c,#455a64);color:#fff;border-color:transparent;box-shadow:0 2px 6px rgba(0,0,0,.28)}.tab.on small{color:#fffc}
.pt{position:absolute;top:5px;right:6px;width:8px;height:8px;border-radius:50%;background:var(--wa)}
.sec{border:1px solid var(--gr);border-radius:14px;overflow:hidden;margin-bottom:10px;background:var(--cf);box-shadow:0 2px 6px rgba(0,0,0,.12)}
.st{position:relative;overflow:hidden;display:flex;justify-content:space-between;align-items:center;width:100%;padding:11px 14px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:#fff;text-align:left;font-family:Arial,Helvetica,sans-serif}
.st::after{content:attr(data-ic);position:absolute;right:34px;bottom:-14px;font-size:54px;line-height:1;opacity:.13}
.c-cont{background:linear-gradient(135deg,#1e88e5,#0d47a1)}.c-ressources{background:linear-gradient(135deg,#039be5,#01579b)}.c-majs{background:linear-gradient(135deg,#ffa000,#e65100)}.c-planifs{background:linear-gradient(135deg,#7e57c2,#4527a0)}.c-stacks{background:linear-gradient(135deg,#00acc1,#006064)}.c-npm{background:linear-gradient(135deg,#43a047,#1b5e20)}
.st span:last-child{font-weight:400;text-transform:none;letter-spacing:0;font-size:12px}.st em{font-style:normal;margin-right:8px}
.body{padding:10px 12px 12px}
.dots{display:flex;flex-wrap:wrap;gap:12px 11px;margin:10px 0 12px}
.dot{position:relative;width:40px;height:36px;border-radius:12px;font-size:11px;font-weight:700;color:#fff;box-shadow:0 2px 5px rgba(0,0,0,.25);font-family:Arial,Helvetica,sans-serif}
.dot.ok{background:linear-gradient(135deg,#43a047,#1b5e20)}.dot.arrete{background:linear-gradient(135deg,#e53935,#8e0000)}.dot.attention{background:linear-gradient(135deg,#ffa000,#e65100)}
.dot.cree,.dot.indispo{background:repeating-linear-gradient(45deg,var(--gr) 0 4px,transparent 4px 8px);color:var(--tx);border:1px solid var(--gr)}
.dot.sel{outline:3px solid var(--bl);outline-offset:2px}
.tg{position:absolute;bottom:-4px;right:-3px;width:14px;height:14px;border-radius:50%;background:var(--cf);border:1px solid var(--gr);font-size:8px;line-height:12px;text-align:center}
.up{position:absolute;top:-4px;right:-3px;background:var(--bl);color:#fff;border-radius:50%;width:14px;height:14px;font-size:9px;line-height:14px}
.leg{font-size:11px;color:var(--sb)}.leg i{display:inline-block;width:9px;height:9px;border-radius:3px;margin:0 3px 0 8px;vertical-align:middle}.leg i:first-child{margin-left:0}
i.ok{background:var(--ok)}i.arrete{background:var(--er)}i.attention{background:var(--wa)}i.cree,i.indispo{background:repeating-linear-gradient(45deg,var(--gr) 0 3px,transparent 3px 6px);border:1px solid var(--gr)}
.up2{color:var(--bl);margin:0 3px 0 8px}
.det{margin-top:8px;border-radius:14px;padding:10px 12px;background:color-mix(in srgb,var(--ok) 12%,var(--cf));border:1px solid color-mix(in srgb,var(--ok) 35%,var(--gr))}
.det.arrete{background:color-mix(in srgb,var(--er) 12%,var(--cf));border-color:color-mix(in srgb,var(--er) 35%,var(--gr))}
.det.attention{background:color-mix(in srgb,var(--wa) 14%,var(--cf));border-color:color-mix(in srgb,var(--wa) 35%,var(--gr))}
.det.cree,.det.indispo{background:var(--cf);border-color:var(--gr)}
.dh{display:flex;justify-content:space-between;align-items:center;font-size:17px}.x{color:var(--sb);font-size:16px}
.chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:8px 0 2px}
.ch{display:inline-flex;align-items:center;gap:4px;font-size:12px;padding:3px 10px;border-radius:12px;color:var(--tx);background:color-mix(in srgb,var(--gr) 40%,var(--cf));border:1px solid color-mix(in srgb,var(--gr) 80%,transparent)}
.ch.ok{background:color-mix(in srgb,var(--ok) 16%,var(--cf));border-color:color-mix(in srgb,var(--ok) 40%,var(--gr))}.ch.er{background:color-mix(in srgb,var(--er) 16%,var(--cf));border-color:color-mix(in srgb,var(--er) 40%,var(--gr))}.ch.wa{background:color-mix(in srgb,var(--wa) 18%,var(--cf));border-color:color-mix(in srgb,var(--wa) 40%,var(--gr))}.ch.bl{background:color-mix(in srgb,var(--bl) 15%,var(--cf));border-color:color-mix(in srgb,var(--bl) 40%,var(--gr))}.ch.vi{background:color-mix(in srgb,var(--vi) 15%,var(--cf));border-color:color-mix(in srgb,var(--vi) 40%,var(--gr))}.ch.cy{background:color-mix(in srgb,var(--cy) 15%,var(--cf));border-color:color-mix(in srgb,var(--cy) 40%,var(--gr))}
.mes{font-size:12px;color:var(--sb);margin-top:2px}
.row{display:flex;flex-wrap:wrap;gap:8px}.act{margin-top:8px}
.btn{border:1px solid var(--gr);border-radius:8px;padding:4px 9px;font-size:12px;color:var(--bl);background:var(--cf)}
.btn.warn{color:#fff;background:var(--er);border-color:var(--er)}
.t{position:relative;overflow:hidden;flex:1 1 calc(50% - 4px);border-radius:14px;padding:10px 12px;color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.28);font-family:Arial,Helvetica,sans-serif}
.t b{font-size:22px;display:block;color:#fff;position:relative}.t>span:not(.wm){font-size:12px;color:#fff;opacity:.9;position:relative}
.t.bl{background:linear-gradient(135deg,#1e88e5,#0d47a1)}.t.vi{background:linear-gradient(135deg,#7e57c2,#4527a0)}.t.am{background:linear-gradient(135deg,#ffa000,#e65100)}.t.ok{background:linear-gradient(135deg,#43a047,#1b5e20)}.t.cy{background:linear-gradient(135deg,#00acc1,#006064)}
.bar{flex:1;height:7px;border-radius:4px;background:var(--gr);overflow:hidden;min-width:40px}.bar u{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,var(--ok),var(--bl))}.bar u.wa{background:linear-gradient(90deg,var(--wa),#e65100)}.bar u.er{background:linear-gradient(90deg,var(--er),#8e0000)}.bar.big{margin:8px 0;height:8px}
.sub{font-size:12px;color:var(--sb);margin:8px 0 2px}
.li{display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--gr);font-size:13px}.li:first-child{border-top:0}
.li>span{flex:1;min-width:0;overflow-wrap:anywhere}.li em{font-style:normal;color:var(--sb);font-size:12px;text-align:right}.li i{width:11px;height:11px;border-radius:50%;flex:none}.li em.vp{font-weight:700;color:var(--bl);background:color-mix(in srgb,var(--bl) 13%,var(--cf));padding:2px 8px;border-radius:10px}.li.off{opacity:.5}
.vide{font-size:12px;color:var(--sb);padding:4px 0}
.crb{margin-top:10px;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--cf) 70%,var(--gr))}
.ct{display:flex;justify-content:space-between;align-items:baseline;font-size:12px}.ct span{color:var(--sb)}.ct em{font-style:normal;font-size:16px;font-weight:600}.ct small{font-size:11px;font-weight:400;color:var(--sb)}
.pl{position:relative;margin-top:4px}.pl.vd{height:28px}
.gr{width:100%;height:84px;display:block}.gr .hz{stroke:var(--gr);stroke-width:1;stroke-dasharray:2 4;vector-effect:non-scaling-stroke}.gr .hz.v{opacity:.6}
.yl{position:absolute;right:0;font-size:9px;line-height:1;color:var(--sb);background:color-mix(in srgb,var(--cf) 70%,var(--gr));padding:0 2px;border-radius:3px}
.ptf{position:absolute;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;border-radius:50%;border:2px solid var(--cf);box-sizing:content-box;transform:scale(.9)}
.cert{position:relative;overflow:hidden;border-radius:14px;padding:12px 14px;color:#fff;margin-top:6px;box-shadow:0 2px 6px rgba(0,0,0,.28);font-family:Arial,Helvetica,sans-serif;background:linear-gradient(135deg,#43a047,#1b5e20)}
.cert.wa{background:linear-gradient(135deg,#ffa000,#e65100)}.cert.er{background:linear-gradient(135deg,#e53935,#8e0000)}
.cert .wm{font-size:86px;right:6px;bottom:-16px}
.ctop{display:flex;align-items:center;gap:14px;position:relative}.cj{text-align:center;min-width:64px;background:rgba(255,255,255,.2);border-radius:12px;padding:6px 8px}.cj b{display:block;font-size:30px;line-height:1}.cj span{font-size:11px;opacity:.9}
.cinfo b{display:block;font-size:15px}.cinfo span{display:block;font-size:12px;opacity:.92}
.cbar{height:7px;border-radius:4px;background:rgba(255,255,255,.28);margin:10px 0 8px;overflow:hidden;position:relative}.cbar u{display:block;height:100%;background:#fff;border-radius:4px}
.cdn{display:flex;flex-wrap:wrap;gap:6px;position:relative}.dn{font-size:11px;padding:2px 9px;border-radius:10px;background:rgba(255,255,255,.22)}
.sum{display:flex;gap:8px;margin-bottom:10px}.sum div{position:relative;flex:1;border-radius:14px;color:#fff;padding:8px 6px;text-align:center;font-size:12px;box-shadow:0 2px 6px rgba(0,0,0,.28)}.sum b{display:block;font-size:22px}
.sum .g1{background:linear-gradient(135deg,#43a047,#1b5e20)}.sum .g2{background:linear-gradient(135deg,#78909c,#455a64)}.sum .g3{background:linear-gradient(135deg,#ffa000,#e65100)}
.hg{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.hc{position:relative;border-radius:12px;border:1px solid var(--gr);border-left:5px solid var(--ok);padding:8px 9px;background:var(--cf);min-width:0}.hc.off{border-left-color:var(--gr);opacity:.65}.hc.w{border-left-color:var(--wa)}
.hn{padding-right:44px}.hn a{display:block;font-size:14px;font-weight:700;color:var(--bl);text-decoration:none;overflow-wrap:anywhere}.hn small{color:var(--sb);font-size:10px}
.ha{font-size:11px;color:var(--sb);margin:3px 0 6px;overflow-wrap:anywhere}.hl{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.hl .sl{margin-top:0;font-size:11px}
.chip.go{cursor:pointer;color:var(--bl);font-weight:700}.chip small{font-weight:400}
.chip{font-size:11px;padding:2px 9px;border-radius:10px;background:color-mix(in srgb,var(--bl) 14%,var(--cf));border:1px solid color-mix(in srgb,var(--bl) 40%,var(--gr))}
.sw{position:absolute;top:8px;right:8px;width:38px;height:22px;border-radius:12px;background:var(--ok)}.sw:after{content:"";position:absolute;right:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#fff}.sw.off{background:var(--gr)}.sw.off:after{right:auto;left:3px}
.sw.warn{width:auto;height:auto;padding:3px 8px;font-size:11px;color:#fff;background:var(--er);border-radius:12px}.sw.warn:after{display:none}
.sl{margin-top:4px;width:100%;max-width:100%;font:inherit;font-size:12px;color:var(--tx);background:var(--cf);border:1px solid var(--gr);border-radius:8px;padding:3px 6px}.lk{font-size:11px;opacity:.7;margin-left:4px}
.fd{display:block;width:100%;text-align:left;margin-top:10px;font-size:12px;font-weight:600;color:var(--sb)}
.reg{margin-top:6px}.rg{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;padding:4px 0}.rg input,.rg select{width:110px;font:inherit;font-size:12px;color:var(--tx);background:var(--cf);border:1px solid var(--gr);border-radius:8px;padding:3px 6px}
.tgl{display:inline-block;font-size:11px;padding:2px 8px;border-radius:10px;color:#fff;background:var(--gr);margin:0 4px 4px 0;border:0}.tgf{margin-top:8px}.tgf .tgl{background:var(--gr);color:var(--tx)}.tgf .tgl.on{background:var(--bl);color:#fff}
.mes b.rouge{color:var(--er)}
.cs{display:flex;justify-content:space-between;font-size:11px;color:var(--sb);margin-top:4px}.cs b{color:var(--tx);font-weight:600}
.cx{display:flex;justify-content:space-between;font-size:10px;color:var(--sb)}
.npm{margin-top:10px;border-top:1px solid var(--gr)}.npm a,.li a{color:var(--bl);text-decoration:none;font-weight:700}
.npm .li{flex-wrap:wrap;row-gap:2px}.npm .li a{flex:1 1 0;min-width:0;overflow-wrap:anywhere}.npm .li small{order:3;flex-basis:100%;padding-left:19px}
.stk{width:100%;text-align:left;color:var(--tx)}.stdet{margin:2px 0 6px}.sm{padding:3px 0;font-size:12px}
.alp{position:absolute;top:-4px;left:-3px;color:#fff;border-radius:50%;width:14px;height:14px;font-size:9px;line-height:14px}.alp.er{background:var(--er)}.alp.wa{background:var(--wa)}
.ban{font-size:12px;border-radius:8px;padding:4px 8px;margin-top:6px;border:1px solid var(--gr)}.ban.er{background:color-mix(in srgb,var(--er) 14%,var(--cf));border-color:color-mix(in srgb,var(--er) 40%,var(--gr))}.ban.wa,.ban.am{background:color-mix(in srgb,var(--wa) 14%,var(--cf));border-color:color-mix(in srgb,var(--wa) 40%,var(--gr))}
.notes{margin-top:6px;max-height:260px;overflow:auto;font-size:12px;border:1px solid var(--gr);border-radius:8px;padding:6px 8px;background:var(--cf)}.rn{--mdc-typography-body1-font-size:12px}
.upt{color:var(--bl)}small{color:var(--sb)}code{font-size:11px}
</style>`;
  }
}

class DockhandHubCardEditor extends HTMLElement {
  setConfig(config) { this._config = config; this._draw(); }
  set hass(hass) { this._hass = hass; if (this._form) this._form.hass = hass; }
  _draw() {
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.schema = [
        { name: 'title', label: 'Titre', selector: { text: {} } },
        { name: 'environnement', label: "Onglet affiché au départ (nom de l'environnement, vide = le premier)", selector: { text: {} } },
        { name: 'masquer_stacks_vides', label: 'Masquer les stacks vides', selector: { boolean: {} } },
        { name: 'afficher_ressources', label: 'Afficher Ressources', selector: { boolean: {} } },
        { name: 'afficher_planifications', label: 'Afficher Planifications', selector: { boolean: {} } },
        { name: 'afficher_stacks', label: 'Afficher Stacks', selector: { boolean: {} } },
        { name: 'afficher_npm', label: 'Afficher Nginx Proxy Manager', selector: { boolean: {} } },
      ];
      this._form.computeLabel = (s) => s.label;
      this._form.addEventListener('value-changed', (ev) => {
        this._config = ev.detail.value;
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._config }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.data = Object.assign({ title: 'Docker', masquer_stacks_vides: true, afficher_ressources: true, afficher_planifications: true, afficher_stacks: true, afficher_npm: true }, this._config);
  }
}

customElements.define('dockhand-hub-card', DockhandHubCard);
customElements.define('dockhand-hub-card-editor', DockhandHubCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'dockhand-hub-card',
  name: 'Dockhand (tableau de bord)',
  description: 'Environnements Dockhand : conteneurs en pastilles, ressources, mises à jour, planifications et stacks',
});

})();

/* ===== insuline-stock-card.js ===== */
(() => {
/*
 * insuline-stock-card — stock d'insuline d'un animal (flacon entamé + réserve), injections déduites toutes seules.
 * Les injections sont déduites par une automatisation (ici : 22 h) ; la carte affiche le stock, les jours restants,
 * l'âge du flacon, et permet de corriger (« pas fait » / dose différente), d'ouvrir un flacon, de noter un achat.
 * Entités par défaut : celles de Peter ; tout est réglable dans le formulaire.
 */
const IS_DEF = {
  title: 'Insuline', icon: '💉',
  stock: 'input_number.insuline_peter_stock',
  reserve: 'input_number.insuline_peter_flacons_de_reserve',
  ouverture: 'input_datetime.insuline_peter_flacon_ouvert_le',
  dose_jour: 'input_number.insuline_peter_dose_du_jour',
  dose_matin: 'input_number.insuline_peter_matin',
  dose_soir: 'input_number.insuline_peter',
  etat_maison: 'input_select.etat_maison',
  etats_une_injection: 'En vacances',
  script_corriger: 'script.insuline_peter_corriger',
  script_nouveau: 'script.insuline_peter_nouveau_flacon',
  script_achete: 'script.insuline_peter_flacon_achete',
  flacon_ui: 400, duree_flacon: 28, jours_alerte: 7, replie: false,
};
const IS_LABELS = {
  title: 'Titre', icon: 'Icône (emoji)', stock: 'Stock du flacon entamé (UI)', reserve: 'Flacons de réserve', ouverture: "Date d'ouverture du flacon",
  dose_jour: 'Dose déduite aujourd’hui', dose_matin: 'Dose du matin', dose_soir: 'Dose du soir', etat_maison: 'Présence (liste)',
  etats_une_injection: 'États = 1 seule injection (séparés par des virgules)', script_corriger: 'Script « corriger »', script_nouveau: 'Script « nouveau flacon »',
  script_achete: 'Script « flacon acheté »', flacon_ui: 'UI par flacon', duree_flacon: 'Durée max. du flacon ouvert (jours)', jours_alerte: 'Alerte rachat sous (jours)', replie: 'Carte repliée au départ',
};

class InsulineStockCard extends HTMLElement {
  setConfig(c) { this._c = Object.assign({}, IS_DEF, c || {}); this._ouvert = !this._c.replie; this._mode = null; this._confirm = null; this._sig = ''; this._render(); }
  static getConfigElement() { return document.createElement('insuline-stock-card-editor'); }
  static getStubConfig() { return {}; }
  getCardSize() { return 4; }
  set hass(h) {
    this._hass = h;
    const c = this._c; if (!c) return;
    const sig = [c.stock, c.reserve, c.ouverture, c.dose_jour, c.dose_matin, c.dose_soir, c.etat_maison].map(e => (h.states[e] || {}).state).join('|');
    if (sig !== this._sig && !this._mode) { this._sig = sig; this._render(); }
  }
  _n(e) { const s = this._hass && this._hass.states[e]; const v = s ? parseFloat(s.state) : NaN; return isNaN(v) ? null : v; }
  _data() {
    const c = this._c, h = this._hass;
    const st = (h && h.states[c.etat_maison]) ? h.states[c.etat_maison].state : '';
    const deux = !c.etats_une_injection.split(',').map(x => x.trim()).includes(st);
    const m = this._n(c.dose_matin) || 0, s = this._n(c.dose_soir) || 0;
    const parJour = deux ? m + s : m;
    const stock = this._n(c.stock), reserve = this._n(c.reserve) || 0;
    const jours = stock !== null && parJour > 0 ? Math.floor(stock / parJour) : null;
    const total = stock !== null ? stock + reserve * c.flacon_ui : null;
    const joursTotal = total !== null && parJour > 0 ? Math.floor(total / parJour) : null;
    let age = null;
    const o = h && h.states[c.ouverture];
    if (o && /^\d{4}-\d{2}-\d{2}/.test(o.state)) { const d = new Date(o.state.slice(0, 10) + 'T12:00:00'); age = Math.round((Date.now() - d.getTime()) / 864e5); }
    return { deux, m, s, parJour, stock, reserve, jours, joursTotal, age, st };
  }
  _call(entity, data) { const [d, sv] = entity.split('.'); return this._hass.callService(d, sv, data || {}); }
  _render() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    const c = this._c; if (!c) return;
    const sombre = this._hass && this._hass.themes && this._hass.themes.darkMode;
    const d = this._hass ? this._data() : { deux: true, m: 0, s: 0, parJour: 0, stock: null, reserve: 0, jours: null, joursTotal: null, age: null, st: '' };
    const fmt = v => v === null ? '—' : (Math.round(v * 10) / 10).toString().replace('.', ',');
    const pct = d.stock === null ? 0 : Math.max(0, Math.min(100, d.stock / c.flacon_ui * 100));
    const bas = d.joursTotal !== null && d.joursTotal <= c.jours_alerte;
    const racheter = bas && d.reserve === 0;
    const vieux = d.age !== null && d.age >= c.duree_flacon - 4;
    const coul = d.stock === null ? 'var(--gr)' : (d.jours !== null && d.jours <= 3 ? 'var(--er)' : bas ? 'var(--wa)' : 'var(--ok)');
    const finDate = d.age !== null ? new Date(Date.now() + (c.duree_flacon - d.age) * 864e5).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '';
    const conf = this._confirm;
    const btn = (id, ico, txt, cls) => `<button data-a="${id}" class="b ${cls || ''}${conf === id ? ' on' : ''}"><span>${conf === id ? '✔' : ico}</span>${conf === id ? 'Confirmer ?' : txt}</button>`;
    let corr = '';
    if (this._mode === 'dose') {
      corr = `<div class="corr"><label>Dose réellement faite aujourd’hui</label><div class="row"><input id="dose" type="number" inputmode="decimal" step="0.4" min="0" value="${fmt(this._n(c.dose_jour) || 0).replace(',', '.')}"><span>UI</span><button data-a="ok" class="b on" style="flex:0 0 auto"><span>✔</span>Valider</button><button data-a="annul" class="b" style="flex:0 0 auto">Annuler</button></div></div>`;
    }
    this.shadowRoot.innerHTML = `<style>
ha-card{overflow:hidden;border-radius:14px;--ok:${sombre ? 'hsl(145 50% 55%)' : 'hsl(145 55% 38%)'};--wa:${sombre ? 'hsl(38 90% 60%)' : 'hsl(35 90% 45%)'};--er:${sombre ? 'hsl(5 75% 65%)' : 'hsl(5 70% 50%)'};--bl:${sombre ? 'hsl(210 80% 68%)' : 'hsl(210 70% 50%)'};--gr:var(--divider-color,#9993);--tx:var(--primary-text-color);--sb:var(--secondary-text-color)}
.h{background:#546e7a;background:linear-gradient(135deg,#546e7a,#455a64);color:#fff;padding:10px 14px;display:flex;align-items:center;gap:8px;cursor:pointer;position:relative;overflow:hidden}
.h .w{position:absolute;right:30px;top:-6px;font-size:44px;opacity:.15}
.h b{flex:1;font-size:15px}.h .p{background:rgba(255,255,255,.2);border-radius:10px;padding:2px 8px;font-size:12px;font-weight:700}
.h .p.al{background:hsl(35 90% 50%)}.h .ch{transition:transform .2s;${this._ouvert ? 'transform:rotate(180deg)' : ''}}
.c{padding:12px 14px;display:${this._ouvert ? 'block' : 'none'};color:var(--tx)}
.t{display:flex;gap:8px}.t>div{flex:1;border:1px solid var(--gr);border-radius:10px;padding:8px 6px;text-align:center}
.t b{display:block;font-size:19px;font-weight:800}.t span{font-size:11px;color:var(--sb)}
.bar{height:14px;border-radius:7px;background:color-mix(in srgb,var(--sb) 22%,transparent);overflow:hidden;margin:10px 0 4px}
.bar i{display:block;height:100%;width:${pct}%;background:${coul};transition:width .4s}
.l{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:13px}.l b{font-weight:800}.sm{font-size:12px;color:var(--sb);margin-top:3px}
.al{margin-top:8px;border-radius:10px;padding:8px 10px;font-size:13px;background:color-mix(in srgb,var(--wa) 20%,transparent)}
.al.r{background:color-mix(in srgb,var(--er) 18%,transparent)}
.bs{display:flex;gap:6px;margin-top:10px;flex-wrap:wrap}
.b{flex:1 1 40%;min-width:96px;border:1px solid var(--gr);border-radius:10px;background:transparent;color:var(--tx);padding:8px 4px;font:inherit;font-weight:700;font-size:12.5px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px}
.b span{font-size:16px}.b.on{background:color-mix(in srgb,var(--bl) 22%,transparent);border-color:var(--bl)}
.corr{margin-top:10px;border:1px solid var(--gr);border-radius:10px;padding:8px}.corr label{font-size:12px;color:var(--sb)}
.row{display:flex;align-items:center;gap:8px;margin-top:4px}.row input{width:80px;font:inherit;font-size:16px;padding:6px;border-radius:8px;border:1px solid var(--gr);background:transparent;color:var(--tx)}
</style>
<ha-card>
<div class="h" data-a="toggle"><span class="w">💉</span><span>${c.icon}</span><b>${c.title}</b><span class="p${racheter ? ' al' : ''}">${d.stock === null ? '—' : fmt(d.stock) + ' UI'}</span><ha-icon class="ch" icon="mdi:chevron-down"></ha-icon></div>
<div class="c">
 <div class="t"><div><span>☀️ Matin</span><b>${fmt(d.m)} UI</b><span>déduit à 9 h</span></div><div style="${d.deux ? '' : 'opacity:.45'}"><span>🌙 Soir</span><b>${fmt(d.s)} UI</b><span>${d.deux ? 'déduit à 22 h' : '1 seule injection (' + (d.st || '?') + ')'}</span></div></div>
 <div class="bar"><i></i></div>
 <div class="l"><span><b>${fmt(d.stock)} UI</b> dans le flacon</span><span>≈ <b>${d.jours === null ? '—' : d.jours + ' j'}</b></span></div>
 <div class="sm">🧴 Réserve : ${d.reserve} flacon${d.reserve > 1 ? 's' : ''}${d.joursTotal !== null ? ' · ≈ ' + d.joursTotal + ' j au total' : ''}</div>
 <div class="sm">📅 Flacon ouvert ${d.age === null ? '(date à renseigner)' : 'depuis ' + d.age + ' j · à jeter vers le ' + finDate}</div>
 ${racheter ? `<div class="al r">🛒 Il reste ≈ ${d.joursTotal} j sans flacon de réserve : pense à en racheter.</div>` : (bas ? `<div class="al">🛒 Stock total bas (≈ ${d.joursTotal} j), la réserve est enregistrée.</div>` : '')}
 ${vieux ? `<div class="al">⏳ Flacon ouvert depuis ${d.age} j : à remplacer bientôt (${c.duree_flacon} j max).</div>` : ''}
 ${corr}
 <div class="bs">${btn('pasfait', '↩︎', 'Pas fait', '')}${btn('dose', '✏️', 'Dose ≠', '')}${btn('achete', '🛒', 'Flacon acheté', '')}${btn('nouveau', '🧴', 'Nouveau flacon', '')}</div>
</div></ha-card>`;
    this.shadowRoot.querySelectorAll('[data-a]').forEach(el => el.addEventListener('click', ev => { ev.stopPropagation(); this._act(el.dataset.a); }));
  }
  _act(a) {
    const c = this._c;
    if (a === 'toggle') { this._ouvert = !this._ouvert; this._render(); return; }
    if (a === 'dose') { this._mode = this._mode === 'dose' ? null : 'dose'; this._confirm = null; this._render(); return; }
    if (a === 'annul') { this._mode = null; this._render(); return; }
    if (a === 'ok') {
      const v = parseFloat((this.shadowRoot.getElementById('dose') || {}).value);
      if (!isNaN(v)) this._call(c.script_corriger, { dose_reelle: v });
      this._mode = null; this._sig = ''; this._render(); return;
    }
    if (this._confirm !== a) { this._confirm = a; this._render(); clearTimeout(this._t); this._t = setTimeout(() => { this._confirm = null; this._render(); }, 4000); return; }
    clearTimeout(this._t); this._confirm = null;
    if (a === 'pasfait') this._call(c.script_corriger, { dose_reelle: 0 });
    else if (a === 'achete') this._call(c.script_achete);
    else if (a === 'nouveau') this._call(c.script_nouveau);
    this._render();
  }
  disconnectedCallback() { clearTimeout(this._t); }
}

class InsulineStockCardEditor extends HTMLElement {
  setConfig(c) { this._c = Object.assign({}, IS_DEF, c || {}); this._build(); }
  set hass(h) { this._hass = h; if (this._f) this._f.hass = h; }
  _build() {
    if (!this._f) {
      this._f = document.createElement('ha-form');
      this._f.computeLabel = s => IS_LABELS[s.name] || s.name;
      this._f.addEventListener('value-changed', e => { e.stopPropagation(); this._c = e.detail.value; this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._c }, bubbles: true, composed: true })); });
      this.appendChild(this._f);
    }
    const E = d => ({ entity: { domain: d } });
    this._f.hass = this._hass;
    this._f.schema = [
      { type: 'grid', name: '', schema: [{ name: 'title', selector: { text: {} } }, { name: 'icon', selector: { text: {} } }] },
      { name: 'stock', selector: E('input_number') }, { name: 'reserve', selector: E('input_number') }, { name: 'ouverture', selector: E('input_datetime') },
      { name: 'dose_jour', selector: E('input_number') }, { name: 'dose_matin', selector: E('input_number') }, { name: 'dose_soir', selector: E('input_number') },
      { name: 'etat_maison', selector: E('input_select') }, { name: 'etats_une_injection', selector: { text: {} } },
      { name: 'script_corriger', selector: E('script') }, { name: 'script_nouveau', selector: E('script') }, { name: 'script_achete', selector: E('script') },
      { type: 'grid', name: '', schema: [{ name: 'flacon_ui', selector: { number: { min: 1, max: 5000, mode: 'box' } } }, { name: 'duree_flacon', selector: { number: { min: 1, max: 100, mode: 'box' } } }, { name: 'jours_alerte', selector: { number: { min: 1, max: 60, mode: 'box' } } }] },
      { name: 'replie', selector: { boolean: {} } },
    ];
    this._f.data = this._c;
  }
}

if (!customElements.get('insuline-stock-card')) customElements.define('insuline-stock-card', InsulineStockCard);
if (!customElements.get('insuline-stock-card-editor')) customElements.define('insuline-stock-card-editor', InsulineStockCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'insuline-stock-card', name: 'Stock d’insuline', description: 'Stock d’un flacon d’insuline et de sa réserve, injections déduites automatiquement, corrections', preview: false });

})();

/* ===== journal-changes-card.js ===== */
(() => {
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
  _row(e, fut) {
    const c = this._c, col = this._col(e.src), s = c.sources[e.src] || {};
    const o = this._hass && this._hass.states[s.entity];
    const hh = e.allday ? 'Jour' : new Date(e.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    let title = '', det = '';
    if (e.kind === 'calendar') {
      title = e.title;
      det = e.detail ? `<div style="font-size:10.5px;color:var(--secondary-text-color);margin-top:1px">${this._esc(e.detail)}</div>` : '';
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

})();

/* ===== menu-tuiles-card.js ===== */
(() => {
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
    this._raw = c;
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
    (this._c ? this._c.categories : []).forEach(c => (c.tools || []).forEach(t => { const i = this._info(t); o.push(i.badge + '~' + i.bbg + '~' + [].concat(i.line).join('~') + (this._c.style === 'bandeau' ? '~' + this._tpl(t.subtitle || '') : this._c.style === 'accueil' ? '~' + this._acc(t).active + this._acc(t).state : this._c.style === 'mesure' ? '~' + this._val(t) + '~' + this._tpl(t.bar || '') + this._bad(t) : '')); }));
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
    let v = !s ? 'undefined' : (attr === 'last_updated' || attr === 'last_changed') ? s[attr] : attr ? (s.attributes || {})[attr] : s.state;
    if (v === undefined || v === null) v = 'undefined';
    if (f.indexOf('=') >= 0) return this._fmtMap(v, f);
    if (v === 'unknown' || v === 'unavailable' || v === 'undefined') return '—';
    return this._fmtVal(v, f, s);
  }
  _tpl(x) { if (!this._hass) return ''; return String(x == null ? '' : x).replace(/\{([^{}]+)\}/g, (m, k) => this._tplv(k)); }
  _cond(line) {
    const m = /^\s*\[([^\]]*)\]([\s\S]*)$/.exec(line);
    if (!m) return { ok: true, text: this._tpl(line) };
    const c = this._tpl(m[1]), t = /^(.*?)(!~|~|!=|<=|>=|=|<|>)(.*)$/.exec(c);
    if (!t) return { ok: false, text: '' };
    const A = t[1].trim(), B = t[3].trim(), a = Number(A.replace(',', '.')), b = Number(B.replace(',', '.')), num = A !== '' && B !== '' && !isNaN(a) && !isNaN(b);
    let ok;
    switch (t[2]) {
      case '~': try { ok = new RegExp(B, 'i').test(A); } catch (x) { ok = false; } break;
      case '!~': try { ok = !new RegExp(B, 'i').test(A); } catch (x) { ok = false; } break;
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
    if (/(hsl|rgb|#)/i.test(k || '') && /,/.test(k)) return `linear-gradient(135deg, ${k})`;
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
    return `<div ${this._att(t)} data-e="${this._esc(t.entity || '')}" data-a="${this._esc(t.start_addon || '')}" style="cursor:pointer;position:relative;overflow:hidden;box-sizing:border-box;min-height:${H}px;border-radius:14px;color:#fff;background:${grad};box-shadow:0 2px 6px rgba(0,0,0,.28);font-family:Arial,Helvetica,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none"><div style="position:relative;height:100%;min-height:${H}px;box-sizing:border-box;padding:10px;display:flex;flex-direction:column;justify-content:space-between"><span style="position:absolute;right:-6px;bottom:-12px;font-size:62px;line-height:1;opacity:.13">${this._glyph(t, 'wm')}</span><div style="display:flex;align-items:flex-start;justify-content:space-between;gap:4px;position:relative">${this._glyph(t, 'main')}${i.badge ? `<span style="background:${i.bbg || 'rgba(255,255,255,.26)'};border-radius:10px;padding:1px 7px;font-weight:700;font-size:11px;white-space:nowrap">${this._esc(i.badge)}</span>` : ''}</div><div style="position:relative"><div style="font-weight:700;font-size:14px;line-height:1.2;margin-top:6px;overflow-wrap:anywhere">${this._esc(t.name || t.path || 'Outil')}</div>${(Array.isArray(i.line) ? i.line : [i.line]).filter(Boolean).map(l => `<div style="font-size:11.5px;opacity:.95;margin-top:2px;line-height:1.3;overflow-wrap:anywhere">${this._esc(l)}</div>`).join('')}</div></div></div>`;
  }
  _val(t) {
    for (const l of this._lines(t.value)) { const r = this._cond(l); if (r.ok && r.text.trim()) return r.text; }
    return '';
  }
  _bad(t) { const e = t.entity && this._hass ? this._hass.states[t.entity] : null; return !e || e.state === 'unavailable' || e.state === 'unknown'; }
  _tileMesure(t) {
    const i = this._tplInfo(t), H = this._raw.tile_height || 140;
    const grad = this._bad(t) && t.entity ? 'linear-gradient(135deg, hsl(220,12%,48%), hsl(220,14%,34%))' : this._grad(t.gradient || t.color);
    const bar = t.bar ? Math.max(0, Math.min(100, Number(String(this._tpl(t.bar)).replace(',', '.')) || 0)) : null;
    const ic = t.icon || '';
    const ico = ic.indexOf(':') > 0 ? `<ha-icon icon="${this._esc(ic)}" style="--mdc-icon-size:18px"></ha-icon>` : this._esc(ic);
    return `<div ${this._att(t)} style="cursor:pointer;box-sizing:border-box;min-height:${H}px;border-radius:14px;padding:12px 4px;background:${grad};color:#fff;font-family:Arial,Helvetica,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none"><div style="text-align:left;padding:2px 10px"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><span style="font-weight:800;font-size:15px">${ico} ${this._esc(t.name || '')}</span>${i.badge ? `<span style="font-size:11px;font-weight:700;background:${i.bbg || 'rgba(255,255,255,.22)'};border-radius:10px;padding:2px 8px">${this._esc(i.badge)}</span>` : ''}</div><div style="font-size:32px;font-weight:800;line-height:1.15;margin-top:2px">${this._esc(this._val(t))}</div>${bar === null ? '' : `<div style="height:6px;border-radius:3px;background:rgba(255,255,255,.3);margin:4px 0 6px"><div style="height:100%;width:${bar}%;border-radius:3px;background:#fff"></div></div>`}${i.line.map((l, k) => `<div style="font-size:12px;opacity:${k ? .85 : .95}">${this._esc(l)}</div>`).join('')}</div></div>`;
  }
  _acc(t) {
    const h = this._hass, s = t.entity && h ? h.states[t.entity] : null;
    let active = false;
    if (t.active_if && h) active = this._cond('[' + String(t.active_if).replace(/^\s*\[|\]\s*$/g, '') + '] x').ok;
    let state = '';
    if (s && t.show_state !== false) { try { state = h.formatEntityState(s); } catch (x) { state = s.state; } }
    if (t.state_text && h) state = this._tpl(t.state_text);
    return { active, state };
  }
  _tileBandeau(t) {
    const H = this._raw.tile_height || 56, ic = t.icon || '';
    const ico = ic.indexOf(':') > 0 ? `<ha-icon icon="${this._esc(ic)}" style="--mdc-icon-size:24px"></ha-icon>` : `<span style="font-size:24px;line-height:1">${this._esc(ic)}</span>`;
    const sub = t.subtitle ? this._tpl(t.subtitle) : '';
    return `<div ${this._att(t)} style="cursor:pointer;box-sizing:border-box;height:${H}px;border-radius:14px;padding:0 12px;display:flex;align-items:center;gap:9px;overflow:hidden;${t.neutral ? 'justify-content:center;text-align:center;background:color-mix(in srgb, var(--primary-text-color) 8%, var(--card-background-color));border:1px solid var(--divider-color);color:var(--primary-text-color)' : `background:${this._grad(t.gradient || t.color)};box-shadow:0 2px 6px rgba(0,0,0,.28);color:#fff`};font-family:Arial,Helvetica,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none">${ico}<div style="min-width:0"><div style="font-weight:800;font-size:${t.neutral ? 14 : 15}px;line-height:1.1">${this._esc(t.name || '')}${t.neutral ? '' : ' <span style="opacity:.8">›</span>'}</div>${sub ? `<div style="font-size:10.5px;opacity:.95;margin-top:2px">${this._esc(sub)}</div>` : ''}</div></div>`;
  }
  _tileAccueil(t) {
    const a = this._acc(t), ac = /^(#|rgb|hsl|var\()/.test(t.accent || '') ? t.accent : '#3FA0F2', H = this._raw.tile_height || 116;
    const on = a.active;
    const bg = on ? ac : `color-mix(in srgb, ${ac} 18%, var(--card-background-color))`;
    const bd = on ? `1.5px solid color-mix(in srgb, ${ac} 70%, #000000)` : `1.5px solid color-mix(in srgb, ${ac} 32%, transparent)`;
    const sh = on ? `0 0 0 1px ${ac}, 0 6px 18px color-mix(in srgb, ${ac} 42%, transparent)` : 'none';
    const ic = t.icon || 'mdi:help-circle-outline';
    const icc = on ? '#ffffff' : `color-mix(in srgb, ${ac} 80%, var(--primary-text-color))`;
    const glyph = ic.indexOf(':') > 0 ? `<ha-icon icon="${this._esc(ic)}" style="--mdc-icon-size:26px;width:26px;color:${icc}"></ha-icon>` : `<span style="font-size:24px;line-height:1">${this._esc(ic)}</span>`;
    return `<div ${this._att(t)} style="cursor:pointer;display:grid;grid-template-rows:44px 30px 14px;row-gap:4px;justify-items:center;align-content:center;padding:10px 4px 8px;border-radius:20px;height:${H}px;box-sizing:border-box;overflow:hidden;background:${bg};border:${bd};box-shadow:${sh};-webkit-tap-highlight-color:transparent;user-select:none"><div style="width:44px;height:44px;border-radius:15px;display:flex;align-items:center;justify-content:center;background:${on ? `color-mix(in srgb, ${ac} 70%, #000000)` : `color-mix(in srgb, ${ac} 30%, transparent)`}">${glyph}</div><div style="font-size:12.5px;font-weight:600;line-height:1.15;color:${on ? '#14171c' : 'var(--primary-text-color)'};text-align:center;overflow-wrap:anywhere;padding:0 2px;display:flex;align-items:center;justify-content:center;max-height:30px;overflow:hidden">${this._esc(t.name || '')}</div><div style="font-size:11px;font-weight:${on ? 700 : 500};text-align:center;color:${on ? '#14171c' : 'var(--secondary-text-color)'};line-height:14px;height:14px;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${this._esc(a.state)}</div></div>`;
  }
  _render() {
    if (!this._root || !this._c) return;
    const c = this._c;
    const accueil = c.style === 'accueil';
    const n = Math.max(1, Math.min(8, Number((!this._mobile() && c.columns_desktop) || c.columns) || 2));
    let html = (c.show_banner === false || ((accueil || c.style === 'mesure' || c.style === 'bandeau') && c.show_banner !== true)) ? '' : `<div style="border-radius:14px;background:${this._esc(c.banner_color || '#546e7a')};color:#fff;font-family:Arial,Helvetica,sans-serif;padding:12px 16px"><div style="font-size:20px;font-weight:700;letter-spacing:.3px">${this._esc(c.icon)} ${this._esc(c.title)}</div>${c.subtitle ? `<div style="font-size:12px;opacity:.92;margin-top:2px">${this._esc(c.subtitle)}</div>` : ''}</div>`;
    if (!c.categories.length) html += '<div style="padding:16px;color:var(--secondary-text-color)">Ajoutez une catégorie dans la configuration de la carte.</div>';
    c.categories.forEach((cat, ci) => {
      const tools = (cat.tools || []).filter(t => this._visible(t));
      const grad = this._grad(cat.color), g = MT_GRAD[cat.color];
      const dot = g ? g[0] : '#546e7a';
      if (cat.name || cat.icon) html += `<div style="display:flex;align-items:center;gap:8px;margin:16px 4px 8px;color:var(--primary-text-color)"><span style="font-size:18px;line-height:1">${this._esc(cat.icon || '')}</span><span style="font-size:15px;font-weight:700;flex:1;min-width:0">${this._esc(cat.name || '')}</span><span style="background:${dot};color:#fff;border-radius:10px;padding:0 8px;font-size:11px;font-weight:700">${tools.length}</span></div>`;
      html += `<div style="display:grid;grid-template-columns:repeat(${n}, minmax(0, 1fr));gap:8px;${cat.name || cat.icon || !html ? '' : 'margin-top:8px'}">${tools.map((t, ti) => c.style === 'bandeau' ? this._tileBandeau(t) : c.style === 'mesure' ? this._tileMesure(t) : accueil ? this._tileAccueil(t) : this._tile(t, t.color ? this._grad(t.color) : grad, ci, ti)).join('')}</div>`;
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
      const a = el.getAttribute('data-a'), e = el.getAttribute('data-e'), hd = el.getAttribute('data-hold');
      if (!a && !e && !hd) return;
      this._held = true;
      try {
        if (hd) { this.dispatchEvent(new CustomEvent('haptic', { detail: 'medium', bubbles: true, composed: true })); this._call(JSON.parse(hd)); }
        else if (a) this._hass.callService('hassio', 'addon_start', { addon: a });
        else if (e) this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: e }, bubbles: true, composed: true }));
      } catch (x) { }
    }, 550);
  }
  _up() { clearTimeout(this._tm); }
  _call(a) {
    const pt = String(a.service).split('.');
    const data = Object.assign({}, a.data || {});
    if (a.entity_id) data.entity_id = a.entity_id;
    this._hass.callService(pt[0], pt[1], data);
  }
  _att(t) {
    const a = t.action && t.action.service ? ` data-svc="${this._esc(JSON.stringify(t.action))}"` : '';
    const e = t.tap_more_info && t.entity ? ` data-tm="${this._esc(t.entity)}"` : '';
    const hd = t.hold_action && t.hold_action.service ? ` data-hold="${this._esc(JSON.stringify(t.hold_action))}"` : '';
    return `data-p="${this._esc(t.path || '')}"${a}${e}${hd}`;
  }
  _tap(ev) {
    const el = this._tileOf(ev);
    if (!el) return;
    if (this._held) { this._held = false; return; }
    const sv = el.getAttribute('data-svc');
    if (sv) {
      try {
        this.dispatchEvent(new CustomEvent('haptic', { detail: 'success', bubbles: true, composed: true }));
        this._call(JSON.parse(sv));
      } catch (x) { }
      return;
    }
    const tm = el.getAttribute('data-tm');
    if (tm && !el.getAttribute('data-p')) { this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: tm }, bubbles: true, composed: true })); return; }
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
    const L = { gradient: 'Dégradé (ex. hsl(205,85%,52%), hsl(222,80%,38%) ou un nom)', value: 'Grande valeur (ex. {sensor.x|0} %) ; plusieurs lignes = première condition vraie', bar: 'Barre de progression 0-100 (ex. {sensor.x})', style: 'Style', columns_desktop: 'Colonnes (grand écran, facultatif)', show_banner: 'Afficher le bandeau', accent: 'Couleur d’accent (#rrggbb)', active_if: 'Tuile allumée si (ex. {light.x} = on, ou {x} ~ ^(on|open)$)', show_state: 'Afficher l’état de l’entité', state_text: 'Texte sous le nom (remplace l’état)', title: 'Titre', icon: 'Emoji ou icône (mdi:…)', subtitle: 'Sous-titre', banner_color: 'Couleur du bandeau (#rrggbb)', columns: 'Colonnes', tile_height: 'Hauteur des tuiles (px)', name: 'Nom', color: 'Dégradé', path: 'Page (sélecteur de navigation)', entity: 'Entité (version / mise à jour)', show_on: 'Affichage', show_if: 'Afficher seulement si (ex. {input_select.x} = Eté)', tcolor: 'Dégradé de la tuile (sinon celui de la catégorie)', start_addon: 'Add-on à démarrer (appui long)', badge: 'Pastille (texte ; plusieurs lignes = première condition vraie)', badge_rules: 'Couleur de la pastille (ex. [{sensor.x} >= 90] rouge)', lines: 'Lignes de texte (une par ligne, ex. Mois {sensor.x|0} kWh)', image: 'Image (URL, sinon celle de l’entité)', no_image: 'Emoji / icône seulement (sans image)' };
    const gen = [
      { type: 'grid', name: '', schema: [{ name: 'icon', selector: { text: {} } }, { name: 'title', selector: { text: {} } }] },
      { name: 'subtitle', selector: { text: {} } },
      ...(this._fixed ? [] : [{ name: 'style', selector: { select: { mode: 'dropdown', options: [{ value: 'parametres', label: 'Paramètres (tuiles dégradées)' }, { value: 'accueil', label: 'Accueil (tuiles à icône)' }, { value: 'bandeau', label: 'Bandeau (boutons larges)' }] } } }]),
      { type: 'grid', name: '', schema: [{ name: 'columns', selector: { number: { min: 1, max: 8, mode: 'box' } } }, { name: 'columns_desktop', selector: { number: { min: 1, max: 8, mode: 'box' } } }, { name: 'tile_height', selector: { number: { min: 60, max: 200, step: 4, mode: 'box' } } }] },
      { type: 'grid', name: '', schema: [{ name: 'banner_color', selector: { text: {} } }, { name: 'show_banner', selector: { boolean: {} } }] }
    ];
    root.appendChild(mk(gen, Object.assign({ icon: '🧰', title: 'Menu', subtitle: '', style: this._fixed || 'parametres', columns: 2, tile_height: ({ mesure: 140, accueil: 116, bandeau: 56 })[this._c.style || this._fixed] || 96, banner_color: '#546e7a', show_banner: (this._c.style || 'parametres') === 'parametres' }, this._c), L, v => { const old = this._c.style || 'parametres'; if (v.style && v.style !== old) { v.tile_height = ({ accueil: 116, bandeau: 56 })[v.style] || 96; v.show_banner = v.style === 'parametres'; } this._c = Object.assign({}, this._c, v); this._emit(); if (v.style && v.style !== old) this._build(); }));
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
        const accStyle = this._c.style === 'accueil';
        const mesStyle = this._c.style === 'mesure';
        const banStyle = this._c.style === 'bandeau';
        const tsch = banStyle ? [
          { type: 'grid', name: '', schema: [{ name: 'icon', selector: { text: {} } }, { name: 'name', selector: { text: {} } }] },
          { name: 'path', selector: { text: {} } },
          { name: 'gradient', selector: { text: {} } },
          { name: 'subtitle', selector: { text: {} } },
          { name: 'show_if', selector: { text: {} } }
        ] : mesStyle ? [
          { type: 'grid', name: '', schema: [{ name: 'icon', selector: { text: {} } }, { name: 'name', selector: { text: {} } }] },
          { name: 'path', selector: { navigation: {} } },
          { name: 'entity', selector: { entity: {} } },
          { name: 'gradient', selector: { text: {} } },
          { name: 'value', selector: { text: { multiline: true } } },
          { name: 'bar', selector: { text: {} } },
          { name: 'badge', selector: { text: { multiline: true } } },
          { name: 'badge_rules', selector: { text: { multiline: true } } },
          { name: 'lines', selector: { text: { multiline: true } } },
          { name: 'show_if', selector: { text: {} } }
        ] : accStyle ? [
          { type: 'grid', name: '', schema: [{ name: 'icon', selector: { icon: {} } }, { name: 'name', selector: { text: {} } }] },
          { name: 'path', selector: { navigation: {} } },
          { name: 'entity', selector: { entity: {} } },
          { type: 'grid', name: '', schema: [{ name: 'accent', selector: { text: {} } }, { name: 'show_state', selector: { boolean: {} } }] },
          { name: 'active_if', selector: { text: {} } },
          { name: 'state_text', selector: { text: {} } },
          { name: 'show_on', selector: { select: { mode: 'dropdown', options: [{ value: 'all', label: 'Partout' }, { value: 'mobile', label: 'Mobile seulement' }, { value: 'desktop', label: 'Ordinateur seulement' }] } } },
          { name: 'show_if', selector: { text: {} } }
        ] : [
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
        tb.appendChild(mk(tsch, Object.assign({ show_on: 'all', show_state: true }, t, { lines: Array.isArray(t.lines) ? t.lines.join('\n') : (t.lines || '') }), L, v => {
          const nv = Object.assign({}, v);
          if (typeof nv.lines === 'string') nv.lines = nv.lines.split('\n').map(x => x.trim()).filter(Boolean);
          if (Array.isArray(nv.lines) && !nv.lines.length) delete nv.lines;
          Object.keys(nv).forEach(k => { if (nv[k] === '' || nv[k] === undefined || nv[k] === null || (k === 'show_on' && nv[k] === 'all') || (k === 'no_image' && nv[k] === false) || (k === 'show_state' && nv[k] === true)) delete nv[k]; });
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

class TuilesMesureCard extends MenuTuilesCard {
  static getConfigElement() { return document.createElement('tuiles-mesure-card-editor'); }
  static getStubConfig() { return { columns: 2, tile_height: 140, categories: [{ name: '', tools: [{ icon: '📱', name: 'Appareil', entity: 'sensor.exemple_battery_level', gradient: 'hsl(205,85%,52%), hsl(222,80%,38%)', value: '{sensor.exemple_battery_level|0} %', bar: '{sensor.exemple_battery_level}', lines: ['🕒 {sensor.exemple_battery_level.last_updated|heure}'] }] }] }; }
  setConfig(c) { super.setConfig(Object.assign({}, c, { style: 'mesure' })); }
}
class TuilesMesureCardEditor extends MenuTuilesCardEditor {
  constructor() { super(); this._fixed = 'mesure'; }
  setConfig(c) { super.setConfig(Object.assign({}, c, { style: 'mesure' })); }
}

/* Carte « tuile » unique : une seule tuile, mêmes styles et options que le menu, plus une action au toucher. */
class TuileCard extends MenuTuilesCard {
  static getConfigElement() { return document.createElement('tuile-card-editor'); }
  static getStubConfig() { return { style: 'bandeau', icon: '🔥', name: 'Ma tuile', path: '', gradient: '#fb8c00, #ef6c00' }; }
  setConfig(c) {
    if (!c) throw new Error('Configuration manquante');
    const st = c.style || 'bandeau';
    const o = Object.assign({}, c, { style: st, columns: 1, show_banner: false, categories: [{ name: '', tools: [c] }] });
    if (!o.tile_height) o.tile_height = ({ bandeau: 56, accueil: 116, mesure: 140 })[st] || 96;
    super.setConfig(o);
  }
  getCardSize() { return 2; }
  getGridOptions() { return { columns: 6, rows: 'auto', min_columns: 3 }; }
}
class TuileCardEditor extends HTMLElement {
  setConfig(c) { this._c = c || {}; this._build(); }
  set hass(h) { this._hass = h; if (this._form) this._form.hass = h; }
  _schema() {
    const st = this._c.style || 'bandeau';
    const txt = n => ({ name: n, selector: { text: {} } }), ml = n => ({ name: n, selector: { text: { multiline: true } } });
    const act = { name: 'action', type: 'expandable', schema: [txt('service'), { name: 'entity_id', selector: { entity: {} } }, { name: 'data', selector: { object: {} } }] };
    const hold = { name: 'hold_action', type: 'expandable', schema: [txt('service'), { name: 'entity_id', selector: { entity: {} } }, { name: 'data', selector: { object: {} } }] };
    const head = [{ name: 'style', selector: { select: { mode: 'dropdown', options: [{ value: 'bandeau', label: 'Bandeau (bouton large)' }, { value: 'parametres', label: 'Paramètres (tuile dégradée)' }, { value: 'accueil', label: 'Accueil (tuile à icône)' }, { value: 'mesure', label: 'Mesure (valeur, barre)' }] } } },
      { type: 'grid', name: '', schema: [txt('icon'), txt('name')] }, txt('path'), { name: 'tap_more_info', selector: { boolean: {} } }, act, hold];
    const tail = [txt('show_if'), { name: 'tile_height', selector: { number: { min: 40, max: 220, step: 4, mode: 'box' } } }];
    if (st === 'bandeau') return [...head, { name: 'neutral', selector: { boolean: {} } }, txt('gradient'), txt('subtitle'), { name: 'entity', selector: { entity: {} } }, ...tail];
    if (st === 'accueil') return [...head, { name: 'entity', selector: { entity: {} } }, { type: 'grid', name: '', schema: [txt('accent'), { name: 'show_state', selector: { boolean: {} } }] }, txt('active_if'), txt('state_text'), ...tail];
    if (st === 'mesure') return [...head, { name: 'entity', selector: { entity: {} } }, txt('gradient'), ml('value'), txt('bar'), ml('badge'), ml('badge_rules'), ml('lines'), ...tail];
    return [...head, { name: 'entity', selector: { entity: {} } }, ml('badge'), ml('badge_rules'), ml('lines'), txt('color'), ...tail];
  }
  _build() {
    const L = { style: 'Style', icon: 'Emoji ou icône (mdi:…)', name: 'Nom', path: 'Page ou fenêtre (ex. /lovelace/0 ou #boost)', action: 'Action au toucher (facultatif)', hold_action: 'Action appui long (facultatif)', tap_more_info: 'Le toucher ouvre la fiche de l’entité', neutral: 'Fond neutre (gris, texte centré)', service: 'Service (ex. timer.start)', entity_id: 'Entité de l’action', data: 'Données de l’action', gradient: 'Dégradé (ex. #fb8c00, #ef6c00)', subtitle: 'Texte sous le nom (ex. {select.x})', entity: 'Entité', accent: 'Couleur d’accent (#rrggbb)', show_state: 'Afficher l’état', active_if: 'Allumée si (ex. {light.x} = on)', state_text: 'Texte sous le nom', show_if: 'Afficher seulement si (ex. {input_select.x} = Eté)', tile_height: 'Hauteur (px)', value: 'Grande valeur', bar: 'Barre 0-100', badge: 'Pastille', badge_rules: 'Couleur de la pastille', lines: 'Lignes de texte', color: 'Dégradé (nom ou couleurs)' };
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.computeLabel = s => L[s.name] || s.name;
      this._form.addEventListener('value-changed', ev => {
        const v = Object.assign({}, ev.detail.value);
        if (typeof v.lines === 'string') v.lines = v.lines.split('\n').filter(x => x.trim());
        Object.keys(v).forEach(k => { if (v[k] === '' || v[k] === undefined || (v[k] && typeof v[k] === 'object' && !Array.isArray(v[k]) && (k === 'action' || k === 'hold_action') && !v[k].service) || v[k] === false) delete v[k]; });
        const old = this._c.style || 'bandeau';
        this._c = v;
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: v }, bubbles: true, composed: true }));
        if ((v.style || 'bandeau') !== old) this._build();
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = this._schema();
    this._form.data = Object.assign({}, this._c, { lines: Array.isArray(this._c.lines) ? this._c.lines.join('\n') : this._c.lines });
  }
}
if (!customElements.get('menu-tuiles-card')) customElements.define('menu-tuiles-card', MenuTuilesCard);
if (!customElements.get('tuiles-mesure-card')) customElements.define('tuiles-mesure-card', TuilesMesureCard);
if (!customElements.get('tuiles-mesure-card-editor')) customElements.define('tuiles-mesure-card-editor', TuilesMesureCardEditor);
if (!customElements.get('menu-tuiles-card-editor')) customElements.define('menu-tuiles-card-editor', MenuTuilesCardEditor);
if (!customElements.get('tuile-card')) customElements.define('tuile-card', TuileCard);
if (!customElements.get('tuile-card-editor')) customElements.define('tuile-card-editor', TuileCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'tuile-card', name: 'Tuile', description: 'Une seule tuile (bandeau, paramètres, accueil ou mesure) avec lien ou action, placable où tu veux', preview: false });
window.customCards.push({ type: 'tuiles-mesure-card', name: 'Tuiles de mesure', description: 'Tuiles de mesure (valeur, barre, pastille, lignes de texte) réglables par l’interface', preview: false });
window.customCards.push({ type: 'menu-tuiles-card', name: 'Menu de tuiles', description: 'Menu de tuiles dégradées par catégories, éditable par l’interface (ajout à la volée d’outils et de catégories)', preview: false });

})();

/* ===== pastilles-alerte-card.js ===== */
(() => {
/*
 * pastilles-alerte-card — pastilles d'alerte cliquables, configurables depuis l'interface.
 * Ressource : /local/pastilles-alerte-card.js?v=1 (type module)
 *
 * Chaque pastille : un nom, une icône (emoji ou mdi:xxx), une couleur,
 * une condition (entité + opérateur + valeur), éventuellement
 *   - d'autres entités « OU » (même condition),
 *   - une condition supplémentaire « ET »,
 * un texte (avec {etat}, {etat:entité}, {attr:nom}, {attr:entité:nom}) et une action au toucher.
 */
const COULEURS = {
  rouge: '#e53935', orange: '#fb8c00', jaune: '#fdd835', vert: '#43a047',
  bleu: '#1e88e5', violet: '#8e24aa', gris: '#78909c',
};
const OPERATEURS = [
  { value: 'egal', label: 'est égal à' },
  { value: 'different', label: 'est différent de' },
  { value: 'sup', label: 'est supérieur à' },
  { value: 'inf', label: 'est inférieur à' },
  { value: 'contient', label: 'contient' },
  { value: 'dans', label: 'est parmi (valeurs séparées par des virgules)' },
  { value: 'pas_dans', label: "n'est pas parmi (valeurs séparées par des virgules)" },
];
const ACTIONS = [
  { value: 'plus_infos', label: "Ouvrir le détail de l'entité" },
  { value: 'naviguer', label: 'Aller vers une page' },
  { value: 'aucune', label: 'Ne rien faire' },
];

function couleurDe(p) {
  const c = p.couleur_perso;
  if (Array.isArray(c) && c.length === 3) return `rgb(${c[0]},${c[1]},${c[2]})`;
  if (typeof c === 'string' && c) return c;
  return COULEURS[p.couleur] || COULEURS.rouge;
}

function luminance(css) {
  let r, g, b;
  const m = css.match(/rgb\((\d+),(\d+),(\d+)\)/);
  if (m) { r = +m[1]; g = +m[2]; b = +m[3]; }
  else if (/^#[0-9a-f]{6}$/i.test(css)) { r = parseInt(css.slice(1, 3), 16); g = parseInt(css.slice(3, 5), 16); b = parseInt(css.slice(5, 7), 16); }
  else return 0;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function comparer(op, actuel, valeur) {
  const a = String(actuel === undefined || actuel === null ? '' : actuel);
  const v = String(valeur === undefined || valeur === null ? '' : valeur);
  const liste = () => v.split(',').map((x) => x.trim());
  switch (op || 'egal') {
    case 'egal': return a === v;
    case 'different': return a !== v;
    case 'sup': return parseFloat(a) > parseFloat(v);
    case 'inf': return parseFloat(a) < parseFloat(v);
    case 'contient': return a.toLowerCase().includes(v.toLowerCase());
    case 'dans': return liste().includes(a);
    case 'pas_dans': return !liste().includes(a);
    default: return false;
  }
}

class PastillesAlerteCard extends HTMLElement {
  setConfig(config) {
    if (!config) throw new Error('Configuration manquante');
    this._config = { pastilles: [], ...config };
    if (!this._root) {
      this._root = this.attachShadow({ mode: 'open' });
      this._root.addEventListener('click', (e) => this._clic(e));
    }
    this._rendre();
  }

  set hass(hass) {
    this._hass = hass;
    this._rendre();
  }

  getCardSize() { return 1; }

  static getConfigElement() { return document.createElement('pastilles-alerte-card-editor'); }

  static getStubConfig() {
    return { type: 'custom:pastilles-alerte-card', pastilles: [] };
  }

  _valeur(entite, attribut) {
    const s = this._hass && this._hass.states[entite];
    if (!s) return undefined;
    return attribut ? s.attributes[attribut] : s.state;
  }

  _vrai(p) {
    if (!p.entite) return false;
    const entites = [p.entite, ...(p.ou_entites || [])];
    const ok = entites.some((e) => {
      const v = this._valeur(e, p.attribut);
      return v !== undefined && comparer(p.operateur, v, p.valeur);
    });
    if (!ok) return false;
    if (p.et_entite) {
      const v = this._valeur(p.et_entite, p.et_attribut);
      if (v === undefined || !comparer(p.et_operateur, v, p.et_valeur)) return false;
    }
    return true;
  }

  _texte(p) {
    const modele = p.texte || p.nom || '';
    return modele.replace(/\{(etat|attr)(?::([^}]*))?\}/g, (m, type, reste) => {
      const parts = (reste || '').split(':').filter((x) => x !== '');
      if (type === 'etat') return this._valeur(parts[0] || p.entite) ?? '?';
      if (parts.length >= 2) return this._valeur(parts[0], parts[1]) ?? '?';
      return this._valeur(p.entite, parts[0]) ?? '?';
    });
  }

  _rendre() {
    if (!this._root || !this._hass || !this._config) return;
    const liste = (this._config.pastilles || []).map((p, i) => ({ p, i })).filter(({ p }) => this._vrai(p));
    const html = liste.map(({ p, i }) => {
      const col = couleurDe(p);
      const ic = p.icone || '';
      const icone = ic.includes(':') ? `<ha-icon icon="${ic}"></ha-icon>` : `<span class="e">${ic}</span>`;
      const clic = (p.action || 'plus_infos') !== 'aucune';
      const seule = !!p.icone_seule && !!ic;
      const txt = seule ? '' : `<span>${this._echapper(this._texte(p))}</span>`;
      const opaque = !!p.opaque;
      const encre = opaque ? (luminance(col) > 0.65 ? '#202124' : '#ffffff') : 'var(--primary-text-color)';
      const fond = opaque ? col : `color-mix(in srgb, ${col} 18%, var(--card-background-color))`;
      return `<button class="p ${clic ? 'clic' : ''} ${seule ? 'seule' : ''}" data-i="${i}" style="--c:${col};--fond:${fond};--encre:${encre};--ic:${opaque ? encre : col}">${ic ? icone : ''}${txt}</button>`;
    }).join('');
    const nouveau = html;
    if (nouveau === this._dernier) return;
    this._dernier = nouveau;
    this._root.innerHTML = `
      <style>
        :host { display: block; }
        .zone { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }
        .p { display: inline-flex; align-items: center; gap: 5px; border-radius: 20px; padding: 5px 11px;
             font: inherit; font-size: 13px; font-weight: 700; color: var(--encre);
             border: 1px solid var(--c); background: var(--fond);
             white-space: nowrap; cursor: default; }
        .p.clic { cursor: pointer; }
        .p.seule { width: 34px; height: 34px; padding: 0; justify-content: center; border-radius: 50%; }
        .p.seule .e { font-size: 16px; }
        ha-icon { --mdc-icon-size: 16px; color: var(--ic); }
      </style>
      <div class="zone">${html}</div>`;
    this.style.display = liste.length ? 'block' : 'none';
  }

  _echapper(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  _clic(e) {
    const b = e.target.closest && e.target.closest('.p');
    if (!b) return;
    const p = (this._config.pastilles || [])[Number(b.dataset.i)];
    if (!p) return;
    const action = p.action || 'plus_infos';
    const cible = p.entite_action || p.entite;
    if (action === 'plus_infos' && cible) {
      this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: cible } }));
    } else if (action === 'naviguer' && p.chemin) {
      window.history.pushState(null, '', p.chemin);
      window.dispatchEvent(new CustomEvent('location-changed', { bubbles: true, composed: true, detail: { replace: false } }));
    }
  }
}

class PastillesAlerteCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = { pastilles: [], ...config };
    this._rendre();
  }

  set hass(hass) {
    this._hass = hass;
    this._root && this._root.querySelectorAll('ha-form').forEach((f) => { f.hass = hass; });
    if (!this._root) this._rendre();
  }

  _schema() {
    return [
      { name: 'nom', selector: { text: {} } },
      { name: 'icone', selector: { text: {} } },
      { name: 'couleur', selector: { select: { mode: 'dropdown', options: Object.keys(COULEURS).map((c) => ({ value: c, label: c[0].toUpperCase() + c.slice(1) })) } } },
      { name: 'couleur_perso', selector: { color_rgb: {} } },
      { name: 'opaque', selector: { boolean: {} } },
      { name: 'icone_seule', selector: { boolean: {} } },
      { name: 'entite', selector: { entity: {} } },
      { name: 'attribut', selector: { text: {} } },
      { name: 'operateur', selector: { select: { mode: 'dropdown', options: OPERATEURS } } },
      { name: 'valeur', selector: { text: {} } },
      { name: 'ou_entites', selector: { entity: { multiple: true } } },
      { name: 'et_entite', selector: { entity: {} } },
      { name: 'et_attribut', selector: { text: {} } },
      { name: 'et_operateur', selector: { select: { mode: 'dropdown', options: OPERATEURS } } },
      { name: 'et_valeur', selector: { text: {} } },
      { name: 'texte', selector: { text: {} } },
      { name: 'action', selector: { select: { mode: 'dropdown', options: ACTIONS } } },
      { name: 'entite_action', selector: { entity: {} } },
      { name: 'chemin', selector: { text: {} } },
    ];
  }

  _etiquette(s) {
    const noms = {
      nom: 'Nom de la pastille',
      icone: 'Icône (emoji, ou mdi:nom-icône)',
      couleur: 'Couleur (liste)',
      couleur_perso: 'Couleur personnalisée (remplace la liste)',
      opaque: 'Pastille opaque (fond plein)',
      icone_seule: 'Icône seule (sans texte)',
      entite: 'Entité à surveiller',
      attribut: "Attribut à lire (vide = l'état)",
      operateur: 'La pastille apparaît quand la valeur…',
      valeur: 'Valeur de comparaison',
      ou_entites: 'Autres entités (la pastille apparaît si UNE des entités répond à la condition)',
      et_entite: 'ET aussi : entité supplémentaire (facultatif)',
      et_attribut: 'ET aussi : attribut (vide = l\'état)',
      et_operateur: 'ET aussi : condition',
      et_valeur: 'ET aussi : valeur',
      texte: 'Texte affiché (facultatif : {etat}, {attr:attribut}, {etat:entité}, {attr:entité:attribut})',
      action: 'Au toucher',
      entite_action: "Entité à ouvrir au toucher (vide = l'entité surveillée)",
      chemin: 'Chemin de la page (ex. /lovelace-velux)',
    };
    return noms[s.name] || s.name;
  }

  _changer(pastilles) {
    this._config = { ...this._config, pastilles };
    this.dispatchEvent(new CustomEvent('config-changed', { bubbles: true, composed: true, detail: { config: this._config } }));
    this._rendre();
  }

  _rendre() {
    if (!this._config) return;
    if (!this._root) { this._root = this.attachShadow({ mode: 'open' }); }
    const ouvertes = this._ouvertes || (this._ouvertes = new Set());
    const liste = this._config.pastilles || [];
    this._root.innerHTML = `
      <style>
        .p { border: 1px solid var(--divider-color); border-radius: 10px; margin-bottom: 8px; overflow: hidden; }
        .t { display: flex; align-items: center; gap: 8px; padding: 10px 12px; cursor: pointer; font-weight: 600; }
        .t .n { flex: 1; }
        .t button { border: 1px solid var(--divider-color); background: var(--card-background-color); color: var(--primary-text-color);
                    border-radius: 8px; padding: 4px 8px; cursor: pointer; }
        .c { padding: 4px 12px 12px; }
        .ajout { width: 100%; padding: 12px; border-radius: 10px; border: 1px dashed var(--primary-color);
                 background: none; color: var(--primary-color); font-weight: 700; cursor: pointer; }
        .aide { color: var(--secondary-text-color); font-size: 12px; margin-bottom: 10px; }
      </style>
      <div class="aide">Chaque pastille s'affiche quand sa condition est vraie. Touche une pastille pour la modifier.</div>
      <div id="l"></div>
      <button class="ajout" id="a">+ Ajouter une pastille</button>`;
    const conteneur = this._root.getElementById('l');
    liste.forEach((p, i) => {
      const bloc = document.createElement('div');
      bloc.className = 'p';
      const ouverte = ouvertes.has(i);
      bloc.innerHTML = `<div class="t"><span>${ouverte ? '▾' : '▸'}</span><span class="n">${(p.icone || '') + ' ' + (p.nom || 'Pastille ' + (i + 1))}</span>
        <button data-a="haut">↑</button><button data-a="bas">↓</button><button data-a="suppr">🗑</button></div>`;
      bloc.querySelector('.t').addEventListener('click', (e) => {
        const a = e.target.dataset && e.target.dataset.a;
        const copie = [...liste];
        if (a === 'haut' && i > 0) { [copie[i - 1], copie[i]] = [copie[i], copie[i - 1]]; ouvertes.clear(); this._changer(copie); return; }
        if (a === 'bas' && i < copie.length - 1) { [copie[i + 1], copie[i]] = [copie[i], copie[i + 1]]; ouvertes.clear(); this._changer(copie); return; }
        if (a === 'suppr') { copie.splice(i, 1); ouvertes.clear(); this._changer(copie); return; }
        if (ouvertes.has(i)) ouvertes.delete(i); else ouvertes.add(i);
        this._rendre();
      });
      if (ouverte) {
        const cont = document.createElement('div');
        cont.className = 'c';
        const form = document.createElement('ha-form');
        form.hass = this._hass;
        form.data = p;
        form.schema = this._schema();
        form.computeLabel = (s) => this._etiquette(s);
        form.addEventListener('value-changed', (ev) => {
          ev.stopPropagation();
          const copie = [...liste];
          copie[i] = { ...ev.detail.value };
          this._config = { ...this._config, pastilles: copie };
          this.dispatchEvent(new CustomEvent('config-changed', { bubbles: true, composed: true, detail: { config: this._config } }));
        });
        cont.appendChild(form);
        bloc.appendChild(cont);
      }
      conteneur.appendChild(bloc);
    });
    this._root.getElementById('a').addEventListener('click', () => {
      const copie = [...liste, { nom: 'Nouvelle pastille', icone: '⚠️', couleur: 'rouge', operateur: 'egal', valeur: 'on', action: 'plus_infos' }];
      this._ouvertes = new Set([copie.length - 1]);
      this._changer(copie);
    });
  }
}

customElements.define('pastilles-alerte-card', PastillesAlerteCard);
customElements.define('pastilles-alerte-card-editor', PastillesAlerteCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'pastilles-alerte-card',
  name: "Pastilles d'alerte",
  description: "Pastilles cliquables qui s'affichent selon des conditions, configurables dans l'éditeur.",
});

})();

/* ===== repli-card.js ===== */
(() => {
/*
 * repli-card — un encart repliable (bandeau charte Paramètres) qui contient d'autres cartes.
 * Les cartes contenues sont créées au premier dépliage ; l'état ouvert/fermé est gardé pendant la session.
 * Exemple : { type: 'custom:repli-card', title: 'Dextro', icon: '🩸', open: true, cards: [ { type: 'entities', ... } ] }
 */
const RC_LABELS = { title: 'Titre', subtitle: 'Sous-titre', icon: 'Icône (emoji)', open: 'Ouvert au départ', color: 'Couleur du bandeau', cards: 'Cartes contenues' };

class RepliCard extends HTMLElement {
  setConfig(c) {
    if (!c || !Array.isArray(c.cards)) throw new Error('cards (liste de cartes) est obligatoire');
    this._c = Object.assign({ title: '', subtitle: '', icon: '', open: false, color: '#546e7a' }, c);
    const key = 'repli-card:' + (this._c.title || '') + ':' + JSON.stringify(this._c.cards).length;
    this._key = key;
    let saved = null;
    try { saved = sessionStorage.getItem(key); } catch (e) {}
    this._open = saved === null ? !!this._c.open : saved === '1';
    this._kids = null;
    this._build();
  }
  static getConfigElement() { return document.createElement('repli-card-editor'); }
  static getStubConfig() { return { title: 'Titre', icon: '📂', cards: [] }; }
  getCardSize() { return this._open ? 4 : 1; }
  set hass(h) { this._hass = h; if (this._kids) this._kids.forEach(k => { k.hass = h; }); }
  _build() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    const c = this._c;
    this.shadowRoot.innerHTML = `<style>
ha-card{overflow:hidden;border-radius:14px}
.h{background:${c.color};background:linear-gradient(135deg,${c.color},color-mix(in srgb,${c.color} 80%,#000));color:#fff;padding:10px 14px;display:flex;align-items:center;gap:8px;cursor:pointer;position:relative;overflow:hidden;-webkit-tap-highlight-color:transparent}
.h .w{position:absolute;right:34px;top:-6px;font-size:44px;opacity:.15}
.h .t{flex:1;min-width:0}.h b{font-size:15px;display:block}.h small{opacity:.8;font-size:11.5px;display:block}
.h ha-icon{transition:transform .2s}.open .h ha-icon{transform:rotate(180deg)}
.b{display:none;padding:8px}.open .b{display:flex;flex-direction:column;gap:8px}
</style><ha-card class="${this._open ? 'open' : ''}"><div class="h">${c.icon ? `<span class="w">${c.icon}</span><span>${c.icon}</span>` : ''}<span class="t"><b>${c.title}</b>${c.subtitle ? `<small>${c.subtitle}</small>` : ''}</span><ha-icon icon="mdi:chevron-down"></ha-icon></div><div class="b"></div></ha-card>`;
    this.shadowRoot.querySelector('.h').addEventListener('click', () => {
      this._open = !this._open;
      try { sessionStorage.setItem(this._key, this._open ? '1' : '0'); } catch (e) {}
      this.shadowRoot.querySelector('ha-card').classList.toggle('open', this._open);
      if (this._open) this._fill();
      this.dispatchEvent(new Event('iron-resize', { bubbles: true, composed: true }));
    });
    if (this._open) this._fill();
  }
  async _fill() {
    if (this._kids) return;
    this._kids = [];
    const body = this.shadowRoot.querySelector('.b');
    const helpers = await window.loadCardHelpers();
    for (const cfg of this._c.cards) {
      const el = await helpers.createCardElement(cfg);
      if (this._hass) el.hass = this._hass;
      this._kids.push(el);
      body.appendChild(el);
    }
  }
}

class RepliCardEditor extends HTMLElement {
  setConfig(c) {
    this._c = Object.assign({ color: '#546e7a', cards: [] }, c || {});
    this._build();
    if (this._stack && this._stack.setConfig) { try { this._stack.setConfig({ type: 'vertical-stack', cards: this._c.cards || [] }); } catch (e) {} }
  }
  set hass(h) { this._hass = h; if (this._f) this._f.hass = h; if (this._stack) this._stack.hass = h; }
  set lovelace(l) { this._lovelace = l; if (this._stack) this._stack.lovelace = l; }
  _emit() { this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._c }, bubbles: true, composed: true })); }
  _build() {
    if (!this._f) {
      this._f = document.createElement('ha-form');
      this._f.computeLabel = s => RC_LABELS[s.name] || s.name;
      this._f.addEventListener('value-changed', e => { e.stopPropagation(); this._c = Object.assign({}, e.detail.value, { cards: this._c.cards || [] }); this._emit(); });
      this.appendChild(this._f);
      const t = document.createElement('div');
      t.style.cssText = 'margin:14px 0 6px;font-weight:600';
      t.textContent = RC_LABELS.cards;
      this.appendChild(t);
      this._holder = document.createElement('div');
      this.appendChild(this._holder);
      this._mountStack();
    }
    this._f.hass = this._hass;
    this._f.schema = [
      { type: 'grid', name: '', schema: [{ name: 'title', selector: { text: {} } }, { name: 'icon', selector: { text: {} } }] },
      { name: 'subtitle', selector: { text: {} } },
      { type: 'grid', name: '', schema: [{ name: 'open', selector: { boolean: {} } }, { name: 'color', selector: { text: {} } }] },
    ];
    this._f.data = this._c;
  }
  // Réutilise l'éditeur natif de la pile verticale (sélecteur de cartes + formulaire de chaque carte + YAML)
  async _mountStack() {
    try {
      const helpers = await window.loadCardHelpers();
      await helpers.createCardElement({ type: 'vertical-stack', cards: [] });
      await customElements.whenDefined('hui-vertical-stack-card');
      const cls = customElements.get('hui-vertical-stack-card');
      const ed = await cls.getConfigElement();
      ed.hass = this._hass; if (this._lovelace) ed.lovelace = this._lovelace;
      ed.setConfig({ type: 'vertical-stack', cards: this._c.cards || [] });
      ed.addEventListener('config-changed', e => {
        e.stopPropagation();
        const cfg = e.detail && e.detail.config;
        if (cfg && Array.isArray(cfg.cards)) { this._c = Object.assign({}, this._c, { cards: cfg.cards }); this._emit(); }
      });
      this._stack = ed;
      this._holder.appendChild(ed);
    } catch (err) {
      const o = document.createElement('ha-form');
      o.hass = this._hass;
      o.schema = [{ name: 'cards', selector: { object: {} } }];
      o.computeLabel = s => RC_LABELS[s.name] || s.name;
      o.data = { cards: this._c.cards || [] };
      o.addEventListener('value-changed', e => { e.stopPropagation(); this._c = Object.assign({}, this._c, { cards: e.detail.value.cards || [] }); this._emit(); });
      this._holder.appendChild(o);
    }
  }
}

if (!customElements.get('repli-card')) customElements.define('repli-card', RepliCard);
if (!customElements.get('repli-card-editor')) customElements.define('repli-card-editor', RepliCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'repli-card', name: 'Encart repliable', description: 'Un encart repliable (bandeau charte Paramètres) qui contient d’autres cartes', preview: false });

})();

/* ===== seerr-card.js ===== */
(() => {
/*
 * seerr-card — demandes Seerr/Overseerr avec leur VRAI statut, recherche et demande de média.
 * Passe par l'API de Seerr (commandes REST `rest_command.seerr_get`, `seerr_demande` et `seerr_post`
 * à déclarer dans configuration.yaml, clé API dans secrets.yaml), car le service get_requests de
 * l'intégration plante sur certaines séries. Les compteurs de secours viennent des capteurs de l'intégration.
 * Statut d'un média Seerr : 2 en attente, 3 en cours, 4 partiel, 5 disponible, 6 bloqué, 7 supprimé.
 */
const SRR_DEFAUTS = { title: 'Seerr', plie_demandes: false, plie_recherche: true, plie_sorties: true, plie_problemes: true, plie_personnes: true, plie_souhaits: true, commande_lecture: 'rest_command.seerr_get', commande_demande: 'rest_command.seerr_demande', commande_action: 'rest_command.seerr_post', max_demandes: 100 };
const SRR_IMG2 = 'https://image.tmdb.org/t/p/w185';
const SRR_TYPES = { 1: 'Vidéo', 2: 'Audio', 3: 'Sous-titres', 4: 'Autre' };
const srrTemps = (t) => { const m = /^(\d+):(\d+):(\d+)/.exec(t || ''); if (!m) return ''; const h = +m[1], mi = +m[2]; return h > 0 ? `${h} h ${String(mi).padStart(2, '0')}` : mi > 0 ? `${mi} min` : '< 1 min'; };
const srrTaille = (o) => { const n = +o || 0; return n >= 1e9 ? (n / 1e9).toFixed(2).replace('.', ',') + ' Go' : n >= 1e6 ? Math.round(n / 1e6) + ' Mo' : Math.round(n / 1e3) + ' Ko'; };
// avancement des téléchargements en cours d'une demande (downloadStatus / downloadStatus4k)
function srrAvance(r) {
  const L = (r.media && (r.is4k ? r.media.downloadStatus4k : r.media.downloadStatus)) || [];
  if (!L.length) return null;
  const tot = L.reduce((n, x) => n + (+x.size || 0), 0), reste = L.reduce((n, x) => n + (+x.sizeLeft || 0), 0);
  return { items: L, pct: tot ? Math.max(0, Math.min(100, Math.round(((tot - reste) / tot) * 100))) : null, temps: srrTemps((L[0] || {}).timeLeft) };
}
const srrDate = (d) => (d ? new Date(d).toLocaleDateString('fr-FR') : '');
const srrDateCourte = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' }) : '');
const SRR_IMG = 'https://image.tmdb.org/t/p/w92';
const srrEsc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// statut affiché d'une demande : { cle, l (libellé), c (classe) }
// Demande : 1 à valider, 2 approuvée, 3 refusée, 4 échec, 5 terminée.
// Média : 1 inconnu, 2 en attente, 3 en cours, 4 partiel, 5 disponible, 6 bloqué, 7 supprimé.
function srrStatut(r) {
  const k = !!r.is4k, m = r.media && (k ? r.media.status4k : r.media.status);
  const dl = r.media && (k ? r.media.downloadStatus4k : r.media.downloadStatus);
  if (r.status === 3) return { cle: 'refusee', l: 'Refusée', c: 'b' };
  if (r.status === 4) return { cle: 'refusee', l: 'Échec', c: 'b' };
  if (m === 5) return { cle: 'dispo', l: 'Disponible', c: '' };
  if (m === 4) return { cle: 'dispo', l: 'Partiel', c: 'w' };
  if (m === 7 || (m === 1 && r.status === 5)) return { cle: 'supprime', l: 'Supprimé', c: 'g' };
  if (m === 6) return { cle: 'supprime', l: 'Bloqué', c: 'b' };
  if (m === 3) return dl && dl.length ? { cle: 'cours', l: 'Téléchargement', c: 'p' } : { cle: 'recherche', l: 'Pas encore trouvé', c: 'w' };
  if (r.status === 1) return { cle: 'attente', l: 'À valider', c: 'w' };
  if (m === 2 || r.status === 2) return { cle: 'attente', l: 'Envoyée', c: 'w' };
  return { cle: 'inconnu', l: 'Inconnu', c: 'g' };
}
const SRR_FILTRES = [['toutes', 'Toutes'], ['recherche', 'Pas trouvé'], ['cours', 'Téléchargement'], ['attente', 'En attente'], ['dispo', 'Disponibles'], ['supprime', 'Supprimées']];
const SRR_QUALITES = [['toutes', 'HD + 4K'], ['hd', 'HD'], ['4k', '4K']];

class SeerrCard extends HTMLElement {
  static getConfigElement() { return document.createElement('seerr-card-editor'); }
  static getStubConfig() { return { title: 'Seerr' }; }
  setConfig(config) {
    this._c = Object.assign({}, SRR_DEFAUTS, config || {});
    this._open = this._open || { demandes: !this._c.plie_demandes, recherche: !this._c.plie_recherche, sorties: !this._c.plie_sorties, problemes: !this._c.plie_problemes, personnes: !this._c.plie_personnes, souhaits: !this._c.plie_souhaits };
    this._filtre = this._filtre || 'recherche'; this._qual = this._qual || 'toutes'; this._pbf = this._pbf || 'open'; this._sortieT = this._sortieT || 'movie';
    this._titres = this._titres || this._lireCache(); this._sorties = this._sorties || {}; this._ligne = this._ligne || null; this._conf = null;
    if (!this.shadowRoot) { this.attachShadow({ mode: 'open' }); this.shadowRoot.addEventListener('click', (e) => this._clic(e)); this.shadowRoot.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.name === 'q') this._chercher(); }); }
    if (this._hass) this._maj();
  }
  getCardSize() { return 8; }
  set hass(h) {
    this._hass = h;
    if (!this._c) return;
    if (!this._lance) { this._lance = true; this._charge(); this._ouvre(); }
    const sig = ['total_requests', 'movie_requests', 'tv_requests', 'pending_requests', 'processing_requests', 'available_requests', 'total_issues'].map((n) => (h.states[`sensor.seerr_${n}`] || {}).state).join(',');
    if (sig !== this._sig) { this._sig = sig; if (this._sig0) this._charge(); this._sig0 = true; this._maj(); }
  }
  _lireCache() { try { return JSON.parse(localStorage.getItem('boite-seerr-titres') || '{}'); } catch (e) { return {}; } }
  _ecrireCache() { try { localStorage.setItem('boite-seerr-titres', JSON.stringify(this._titres)); } catch (e) { /* plein */ } }
  async _get(path) {
    const [d, s] = this._c.commande_lecture.split('.');
    const r = await this._hass.callWS({ type: 'call_service', domain: d, service: s, service_data: { path }, return_response: true });
    const rep = r.response || {};
    if (rep.status && rep.status >= 400) throw new Error('Seerr a répondu ' + rep.status);
    return rep.content;
  }
  async _post(path, corps) {
    const [d, s] = this._c.commande_action.split('.');
    const data = { path };
    if (corps) data.payload = JSON.stringify(corps);
    const r = await this._hass.callWS({ type: 'call_service', domain: d, service: s, service_data: data, return_response: true });
    const st = r.response && r.response.status;
    if (st && st >= 400) throw new Error('Seerr a répondu ' + st);
    return r.response && r.response.content;
  }
  _toast(m, recharge) { this._msg = m; this._maj(); clearTimeout(this._tm); this._tm = setTimeout(() => { this._msg = null; this._maj(); if (recharge) this._charge(); }, 2500); }
  async _agir(path, corps, ok) {
    try { await this._post(path, corps); this._toast(ok, true); }
    catch (err) {
      const m = (err && err.message) || String(err);
      this._toast(/not found|introuvable/i.test(m) ? 'Commande seerr_post introuvable : ajoute-la dans configuration.yaml (voir la documentation de la carte).' : 'Échec : ' + m);
    }
  }
  async _charge() {
    this._chargement = true; this._maj();
    try {
      let tout = [], skip = 0, total = 1;
      while (skip < total && skip < 500) {
        const c = await this._get(`request?take=${this._c.max_demandes}&skip=${skip}&sort=modified`);
        if (!c || !c.results) throw new Error('Réponse inattendue de Seerr (clé API ou adresse ?)');
        tout = tout.concat(c.results); total = (c.pageInfo && c.pageInfo.results) || tout.length; skip += this._c.max_demandes;
      }
      this._demandes = tout; this._err = null;
    } catch (e) {
      const m = (e && e.message) || String(e);
      this._err = /not found|introuvable|Service .* not/i.test(m) ? 'Commandes seerr_get et seerr_demande introuvables : ajoute-les dans configuration.yaml (voir la documentation de la carte).' : 'Lecture de Seerr impossible : ' + m;
    }
    this._chargement = false; this._maj();
    this._chargeAnnexes();
    if (this._demandes) this._chargeTitres();
  }
  // problèmes, serveurs -arr, liste de souhaits : un échec ne bloque pas le reste de la carte
  async _chargeAnnexes() {
    try { const c = await this._get('issue?take=50&sort=added&filter=all'); this._issues = (c && c.results) || []; } catch (e) { this._issues = this._issues || null; }
    if (!this._serveurs) {
      const sv = {};
      for (const k of ['radarr', 'sonarr']) { try { const L = await this._get(`service/${k}`); sv[k] = {}; (L || []).forEach((x) => { sv[k][x.id] = x.name; }); } catch (e) { sv[k] = {}; } }
      this._serveurs = sv;
    }
    if (this._open.souhaits) await this._chargeSouhaits(true);
    this._maj(); this._chargeTitres();
  }
  async _chargeSouhaits(sansMaj) {
    try { const c = await this._get('discover/watchlist?page=1'); this._souhaits = (c && c.results) || []; this._errSouhaits = null; }
    catch (e) { this._souhaits = this._souhaits || []; this._errSouhaits = 'Liste de souhaits illisible : ' + ((e && e.message) || e); }
    if (!sansMaj) { this._maj(); this._chargeTitres(); }
  }
  async _chargeSorties(t) {
    t = t || this._sortieT; this._sorties[t] = 'charge'; this._maj();
    try {
      const c = await this._get(`discover/${t === 'tv' ? 'tv' : 'movies'}/upcoming?page=1`), auj = new Date().toISOString().slice(0, 10);
      this._sorties[t] = ((c && c.results) || []).filter((x) => (x.releaseDate || x.firstAirDate || '9') >= auj).sort((a, b) => String(a.releaseDate || a.firstAirDate).localeCompare(String(b.releaseDate || b.firstAirDate)));
    } catch (e) { this._sorties[t] = []; this._errSorties = 'Prochaines sorties illisibles : ' + ((e && e.message) || e); }
    this._maj();
  }
  _ouvre() { if (this._open.souhaits && !this._souhaits) this._chargeSouhaits(); if (this._open.sorties && !this._sorties[this._sortieT]) this._chargeSorties(); }
  async _chargeTitres() {
    if (this._titrage) { this._retitrer = true; return; }
    this._titrage = true;
    const vus = {}, manque = [];
    const ajoute = (type, id) => { const k = `${type}${id}`; if (id && !this._titres[k] && !vus[k]) { vus[k] = 1; manque.push([type, id]); } };
    (this._demandes || []).forEach((r) => r.media && ajoute(r.type, r.media.tmdbId));
    (this._issues || []).forEach((i) => i.media && ajoute(i.media.mediaType, i.media.tmdbId));
    (this._souhaits || []).forEach((w) => ajoute(w.mediaType, w.tmdbId));
    let i = 0, n = 0;
    const worker = async () => {
      while (i < manque.length) {
        const [type, id] = manque[i++];
        try {
          const d = await this._get(`${type === 'tv' ? 'tv' : 'movie'}/${id}`);
          this._titres[`${type}${id}`] = { t: d.title || d.name || '?', a: String(d.releaseDate || d.firstAirDate || '').slice(0, 4), p: d.posterPath || '' };
        } catch (e) { this._titres[`${type}${id}`] = { t: `#${id}`, a: '', p: '' }; }
        if (++n % 5 === 0) this._maj();
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (manque.length) this._ecrireCache();
    this._titrage = false; this._maj();
    if (this._retitrer) { this._retitrer = false; this._chargeTitres(); }
  }
  async _chercher() {
    const inp = this.shadowRoot.querySelector('input[name=q]'), q = inp && inp.value.trim();
    if (!q) return;
    this._q = q; this._recherche = 'charge'; this._maj();
    try { const c = await this._get(`search?query=${encodeURIComponent(q)}&page=1`); this._recherche = ((c && c.results) || []).filter((x) => x.mediaType === 'movie' || x.mediaType === 'tv').slice(0, 8); }
    catch (e) { this._recherche = []; this._msg = 'Recherche impossible : ' + (e.message || e); }
    this._maj();
  }
  async _clic(e) {
    const el = e.composedPath().find((n) => n.dataset && n.dataset.a);
    if (!el) return;
    const a = el.dataset.a, d = el.dataset;
    if (a !== 'confirmer' && a !== 'refuser') this._conf = null;
    if (a === 'fold') { this._open[d.k] = !this._open[d.k]; this._maj(); if (this._open[d.k]) { if (d.k === 'sorties' && !this._sorties[this._sortieT]) this._chargeSorties(); if (d.k === 'souhaits' && !this._souhaits) this._chargeSouhaits(); } }
    else if (a === 'filtre') { this._filtre = d.f; this._maj(); }
    else if (a === 'qual') { this._qual = d.q; this._maj(); }
    else if (a === 'qui') { this._qui = this._qui === d.n ? null : d.n; this._open.demandes = true; this._maj(); }
    else if (a === 'actualiser') { this._souhaits = null; this._sorties = {}; this._charge(); this._ouvre(); }
    else if (a === 'chercher') this._chercher();
    else if (a === 'ligne') { this._ligne = this._ligne === d.k ? null : d.k; this._signal = null; this._maj(); }
    else if (a === 'demander') {
      const [dm, s] = this._c.commande_demande.split('.');
      try {
        const r = await this._hass.callWS({ type: 'call_service', domain: dm, service: s, service_data: { media_type: d.t, media_id: +d.id, is4k: d.k === '1' }, return_response: true });
        const st = r.response && r.response.status;
        this._msg = st && st >= 400 ? `Seerr a refusé la demande (${st}).` : 'Demande envoyée ✓';
      } catch (err) { this._msg = 'Échec : ' + (err.message || err); }
      this._maj(); setTimeout(() => { this._msg = null; this._maj(); this._charge(); this._souhaits = null; if (this._open.souhaits) this._chargeSouhaits(); }, 2500);
    }
    else if (a === 'approuver') this._agir(`request/${d.id}/approve`, null, 'Demande approuvée ✓');
    else if (a === 'relancer') this._agir(`request/${d.id}/retry`, null, 'Recherche relancée ✓');
    else if (a === 'refuser') {
      if (this._conf === 'refus' + d.id) { this._conf = null; this._agir(`request/${d.id}/decline`, null, 'Demande refusée ✓'); }
      else { this._conf = 'refus' + d.id; this._maj(); }
    }
    else if (a === 'resoudre') this._agir(`issue/${d.id}/resolved`, null, 'Problème résolu ✓');
    else if (a === 'rouvrir') this._agir(`issue/${d.id}/open`, null, 'Problème rouvert ✓');
    else if (a === 'pbf') { this._pbf = d.f; this._maj(); }
    else if (a === 'sortiet') { this._sortieT = d.t; this._maj(); if (!this._sorties[d.t]) this._chargeSorties(d.t); }
    else if (a === 'signaler') { this._signal = { k: d.k, t: 1 }; this._maj(); }
    else if (a === 'sigtype') { this._signal.t = +d.t; this._maj(); }
    else if (a === 'sigenv') {
      const inp = this.shadowRoot.querySelector('input[name=sigmsg]'), m = inp && inp.value.trim();
      if (!m) { this._toast('Écris un message pour décrire le problème.'); return; }
      const s = this._signal || { t: 1 }; this._signal = null;
      this._agir('issue', { issueType: s.t, message: m, mediaId: +d.m, problemSeason: 0, problemEpisode: 0 }, 'Problème signalé ✓');
    }
  }
  // boutons ＋ HD / ＋ 4K, ou pastille si la qualité est déjà demandée
  _qdem(type, id, mi, k, court) {
    const lab = { 2: 'En attente', 3: 'Demandé', 4: 'Partiel', 5: 'Disponible' }, ms = mi && (k ? mi.status4k : mi.status);
    if (ms >= 2 && ms <= 5) return court ? `<span class="pill ${ms === 5 ? '' : 'p'}">${k ? '4K' : 'HD'} ✓</span>` : `<span class="pill ${ms === 5 ? '' : 'p'}">${k ? '4K' : 'HD'} · ${lab[ms]}</span>`;
    return `<span class="btn ${court ? 's' : ''}" data-a="demander" data-t="${type}" data-id="${id}" data-k="${k ? 1 : 0}">＋ ${k ? '4K' : 'HD'}</span>`;
  }
  _nomDe(r) { const u = r.requestedBy || r.createdBy; return (u && (u.displayName || u.username || u.jellyfinUsername)) || '?'; }
  _detail(g, signal) {
    const r0 = g[0], sv = this._serveurs || {};
    return '<div class="det">' + g.map((x) => {
      const sn = (x.seasons || []).map((y) => y.seasonNumber).filter((n) => n > 0).sort((a, b) => a - b), sl = [];
      sn.forEach((n) => { const l = sl[sl.length - 1]; if (l && l[1] === n - 1) l[1] = n; else sl.push([n, n]); });
      const sx = sl.map((l) => (l[0] === l[1] ? 'S' + l[0] : `S${l[0]}-${l[1]}`)).join(', ');
      const serveur = (sv[x.type === 'tv' ? 'sonarr' : 'radarr'] || {})[x.serverId];
      const url = x.media && (x.is4k ? x.media.serviceUrl4k : x.media.serviceUrl), jf = x.media && (x.is4k ? x.media.mediaUrl4k : x.media.mediaUrl), av = srrAvance(x);
      const st = srrStatut(x), btns = [];
      if (x.status === 1) btns.push(`<span class="btn s" data-a="approuver" data-id="${x.id}">✓ Approuver</span>`);
      if (x.status === 1) btns.push(`<span class="btn s ${this._conf === 'refus' + x.id ? 'b' : 'o'}" data-a="refuser" data-id="${x.id}">${this._conf === 'refus' + x.id ? 'Confirmer le refus ?' : '✕ Refuser'}</span>`);
      if ((x.status === 2 || x.status === 4) && st.cle !== 'dispo' && st.cle !== 'cours') btns.push(`<span class="btn s" data-a="relancer" data-id="${x.id}">⟳ Relancer</span>`);
      return `<div class="rq"><b>${x.is4k ? '4K' : 'HD'}${sx ? ' · ' + sx : ''}</b> <span class="sm">· demande n° ${x.id} · ${srrEsc(this._nomDe(x))} · ${srrDate(x.createdAt)}</span>
        <div class="sm">Profil choisi : <b>${srrEsc(x.profileName || '–')}</b>${serveur ? ' · ' + srrEsc(serveur) : ''}${x.rootFolder ? ' · ' + srrEsc(x.rootFolder) : ''}</div>
        ${av ? `<div class="sm" style="margin-top:4px">Téléchargement${av.pct != null ? ' : <b>' + av.pct + ' %</b>' : ''}${av.temps ? ' · reste ' + av.temps : ''}</div>${av.pct != null ? `<div class="barre"><i style="width:${av.pct}%"></i></div>` : ''}${av.items.map((d) => `<div class="sm">${srrEsc(d.title || '')}${d.size ? ' · ' + srrTaille(d.size) : ''}${d.status ? ' · ' + srrEsc(d.status) : ''}</div>`).join('')}` : ''}
        <div class="acts">${btns.join('')}${jf ? `<a class="btn s" href="${srrEsc(jf)}" target="_blank" rel="noopener">▶ Jellyfin</a>` : ''}${url ? `<a class="btn s o" href="${srrEsc(url)}" target="_blank" rel="noopener">↗ ${x.type === 'tv' ? 'Sonarr' : 'Radarr'}</a>` : ''}</div></div>`;
    }).join('') + (r0.media && r0.media.id ? (signal ? `<div class="rq"><b>⚠ Signaler un problème</b><div class="chips" style="margin:6px 0">${Object.keys(SRR_TYPES).map((k) => `<span class="chip ${+k === signal.t ? 'on' : ''}" data-a="sigtype" data-t="${k}">${SRR_TYPES[k]}</span>`).join('')}</div><input name="sigmsg" placeholder="Décris le problème…" autocomplete="off"><span class="btn" data-a="sigenv" data-m="${r0.media.id}">Envoyer</span></div>` : `<div class="acts"><span class="btn s o" data-a="signaler" data-k="${r0.type}${r0.media.tmdbId}">⚠ Signaler un problème</span></div>`) : '') + '</div>';
  }

  _maj() {
    if (!this._hass || !this._c) return;
    const sr = this.shadowRoot, foc = sr.querySelector('input:focus'), val = foc ? foc.value : null, fnom = foc ? foc.name : null;
    const S = this._hass.states, sn = (n) => { const s = S[`sensor.seerr_${n}`]; return s && !isNaN(parseFloat(s.state)) ? parseInt(s.state, 10) : null; };
    const D = this._demandes, cnt = { recherche: 0, cours: 0, attente: 0, dispo: 0, supprime: 0, refusee: 0, inconnu: 0 };
    const qok = (r) => (this._qual === 'toutes' || (this._qual === '4k') === !!r.is4k) && (!this._qui || this._nomDe(r) === this._qui);
    if (D) D.filter(qok).forEach((r) => { cnt[srrStatut(r).cle]++; });
    const films = D ? D.filter((r) => qok(r) && r.type === 'movie').length : sn('movie_requests'), series = D ? D.filter((r) => qok(r) && r.type === 'tv').length : sn('tv_requests');
    const tot = D ? D.filter(qok).length : sn('total_requests');
    const v = (x) => (x == null ? '–' : x);
    const t = (val2, l, c = '') => `<div class="t ${c}"><b>${v(val2)}</b><span>${l}</span></div>`;
    const ouverts = this._issues ? this._issues.filter((i) => i.status === 1).length : sn('total_issues');
    const pastille = ouverts ? `<span class="pill b">${ouverts} problème${ouverts > 1 ? 's' : ''}</span>` : '<span class="pill">0 problème</span>';
    const tuiles = `<div class="in"><div class="grid">${t(tot, 'Total')}${t(films, 'Films')}${t(series, 'Séries')}</div><div class="sp"></div><div class="grid">${t(D ? cnt.recherche : sn('processing_requests'), 'Pas trouvé', 'warn')}${t(D ? cnt.cours : '–', 'Téléchargement', 'pri')}${t(D ? cnt.dispo : sn('available_requests'), 'Disponibles', 'ok')}</div>${D ? `<div class="sm" style="margin-top:6px">En attente ${cnt.attente} · supprimés ${cnt.supprime} · refusées ${cnt.refusee}${cnt.inconnu ? ' · inconnu ' + cnt.inconnu : ''}</div>` : ''}${this._err ? '' : !D ? '<div class="sm" style="margin-top:6px">Compteurs de l’intégration (statut réel en cours de lecture…)</div>' : ''}</div>`;
    let demandes;
    if (this._err) demandes = `<div class="hach zone">${srrEsc(this._err)}</div><span class="btn o" style="margin-top:8px" data-a="actualiser">⟳ Réessayer</span>`;
    else if (!D) demandes = '<div class="sm">Chargement…</div>';
    else {
      const gp = {}, ordre = [];
      D.filter(qok).forEach((r) => { const k = r.type + (r.media && r.media.tmdbId); if (!gp[k]) { gp[k] = []; ordre.push(k); } gp[k].push(r); });
      const liste = ordre.map((k) => gp[k].sort((a, b) => !!a.is4k - !!b.is4k)).filter((g) => this._filtre === 'toutes' || g.some((r) => srrStatut(r).cle === this._filtre));
      demandes = `${this._qui ? `<div class="chips"><span class="chip on" data-a="qui" data-n="${srrEsc(this._qui)}">👤 ${srrEsc(this._qui)} ✕</span></div>` : ''}<div class="chips">${SRR_QUALITES.map(([k, l]) => `<span class="chip ${k === this._qual ? 'on' : ''}" data-a="qual" data-q="${k}">${l}</span>`).join('')}</div><div class="chips">${SRR_FILTRES.map(([k, l]) => `<span class="chip ${k === this._filtre ? 'on' : ''}" data-a="filtre" data-f="${k}">${l}${k !== 'toutes' ? ' ' + (cnt[k] || 0) : ''}</span>`).join('')}</div>` +
        (liste.slice(0, 40).map((g) => {
          const r = g[0], ti = (r.media && this._titres[`${r.type}${r.media.tmdbId}`]) || {}, cle = r.type + (r.media && r.media.tmdbId), ouvert = this._ligne === cle;
          const qui = this._nomDe(r), date = g.map((x) => x.updatedAt || x.createdAt).sort().pop();
          const pills = g.map((x) => { const st = srrStatut(x); const sn2 = (x.seasons || []).map((y) => y.seasonNumber).filter((n) => n > 0).sort((a, b) => a - b), sl = [];
            sn2.forEach((n) => { const l = sl[sl.length - 1]; if (l && l[1] === n - 1) l[1] = n; else sl.push([n, n]); });
            const sx = sl.map((l) => (l[0] === l[1] ? 'S' + l[0] : `S${l[0]}-${l[1]}`)).join(', ');
            const av = st.cle === 'cours' ? srrAvance(x) : null; return `<div class="st ${st.c}">${x.is4k ? '4K' : 'HD'}${sx ? ' · ' + sx : ''} · ${st.l}${av && av.pct != null ? ' ' + av.pct + ' %' : ''}</div>`; }).join('');
          return `<div class="row ${ouvert ? 'op' : ''}" data-a="ligne" data-k="${cle}">${this._poster(ti.p, [...new Set(g.map((x) => (x.is4k ? '4K' : 'HD')))].sort().reverse())}<div style="flex:1;min-width:0"><b class="nom">${srrEsc(ti.t || '…')}${ti.a ? ` <span class="sm">(${ti.a})</span>` : ''}</b><div class="sm">${r.type === 'tv' ? 'Série' : 'Film'}${qui ? ' · ' + srrEsc(qui) : ''}${date ? ' · ' + srrDate(date) : ''} · ${ouvert ? '▴' : '▾'}</div></div><div class="sts">${pills}</div></div>${ouvert ? this._detail(g, this._signal && this._signal.k === cle ? this._signal : null) : ''}`;
        }).join('') || '<div class="sm">Aucune demande dans cette catégorie.</div>') + (liste.length > 40 ? `<div class="sm">… et ${liste.length - 40} autres</div>` : '') +
        `<span class="btn o" style="margin-top:8px" data-a="actualiser">⟳ Actualiser</span>`;
    }
    let rech = `<input name="q" placeholder="Chercher un film ou une série…" autocomplete="off"><span class="btn" data-a="chercher">🔍 Chercher</span>`;
    if (this._recherche === 'charge') rech += '<div class="sm" style="margin-top:8px">Recherche…</div>';
    else if (Array.isArray(this._recherche)) rech += (this._recherche.map((x) => `<div class="row">${this._poster(x.posterPath)}<div style="flex:1;min-width:0"><b class="nom">${srrEsc(x.title || x.name)}</b><div class="sm">${x.mediaType === 'tv' ? 'Série' : 'Film'} · ${String(x.releaseDate || x.firstAirDate || '').slice(0, 4) || '–'}</div></div><div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end">${this._qdem(x.mediaType, x.id, x.mediaInfo, false)}${this._qdem(x.mediaType, x.id, x.mediaInfo, true)}</div></div>`).join('') || '<div class="sm" style="margin-top:8px">Aucun résultat.</div>');
    // prochaines sorties : carrousel horizontal
    const stt = this._sortieT, so = this._sorties[stt];
    let sorties = `<div class="chips"><span class="chip ${stt === 'movie' ? 'on' : ''}" data-a="sortiet" data-t="movie">Films</span><span class="chip ${stt === 'tv' ? 'on' : ''}" data-a="sortiet" data-t="tv">Séries</span></div>`;
    if (so === 'charge' || !so) sorties += '<div class="sm">Chargement…</div>';
    else if (!so.length) sorties += `<div class="${this._errSorties ? 'hach zone' : 'sm'}">${srrEsc(this._errSorties || 'Aucune sortie à venir.')}</div>`;
    else sorties += `<div class="car">${so.map((x) => `<div class="cc"><div class="pos">${x.posterPath ? `<img src="${SRR_IMG2}${srrEsc(x.posterPath)}" loading="lazy" onerror="this.remove()">` : '🎬'}</div><div class="tt">${srrEsc(x.title || x.name)}</div><div class="sm">${srrDateCourte(x.releaseDate || x.firstAirDate)}</div><div class="duo">${this._qdem(stt, x.id, x.mediaInfo, false, true)}${this._qdem(stt, x.id, x.mediaInfo, true, true)}</div></div>`).join('')}</div>`;
    // problèmes
    const I = this._issues;
    let pbs;
    if (!I) pbs = '<div class="sm">Chargement…</div>';
    else {
      const nO = I.filter((i) => i.status === 1).length, nR = I.length - nO, f = this._pbf;
      const L = I.filter((i) => f === 'all' || (f === 'open') === (i.status === 1));
      pbs = `<div class="chips">${[['open', 'Ouverts ' + nO], ['closed', 'Résolus ' + nR], ['all', 'Tous ' + I.length]].map(([k, l]) => `<span class="chip ${k === f ? 'on' : ''}" data-a="pbf" data-f="${k}">${l}</span>`).join('')}</div>` +
        (L.map((i) => {
          const ti = (i.media && this._titres[`${i.media.mediaType}${i.media.tmdbId}`]) || {}, ouv = i.status === 1, c0 = i.comments && i.comments[0];
          const ep = [i.problemSeason > 0 ? 'S' + i.problemSeason : '', i.problemEpisode > 0 ? 'E' + i.problemEpisode : ''].join('');
          return `<div class="row">${this._poster(ti.p)}<div style="flex:1;min-width:0"><b class="nom">${srrEsc(ti.t || '…')}</b><div class="sm">${SRR_TYPES[i.issueType] || 'Problème'}${ep ? ' · ' + ep : ''} · ${srrEsc(this._nomDe(i))} · ${srrDate(i.createdAt)}</div>${c0 && c0.message ? `<div class="sm msgp">« ${srrEsc(c0.message)} »</div>` : ''}</div><div style="text-align:right;flex:none"><div class="st ${ouv ? 'w' : ''}">${ouv ? 'Ouvert' : 'Résolu'}</div><span class="btn s ${ouv ? '' : 'o'}" style="margin-top:4px" data-a="${ouv ? 'resoudre' : 'rouvrir'}" data-id="${i.id}">${ouv ? '✓ Résoudre' : '↺ Rouvrir'}</span></div></div>`;
        }).join('') || '<div class="sm">Aucun problème dans cette catégorie.</div>') + '<div class="sm" style="margin-top:6px">Pour signaler un problème : déplie une demande, puis « Signaler un problème ».</div>';
    }
    // demandes par personne
    let pers;
    if (!D) pers = '<div class="sm">Chargement…</div>';
    else {
      const m = {};
      D.forEach((r) => { const n = this._nomDe(r), o = m[n] || (m[n] = { n, t: 0, f: 0, s: 0, p: 0, q: 0 }); o.t++; r.type === 'tv' ? o.s++ : o.f++; const c = srrStatut(r).cle; if (c === 'recherche') o.p++; if (r.is4k) o.q++; });
      const L = Object.values(m).sort((a, b) => b.t - a.t), max = L.length ? L[0].t : 1;
      pers = L.map((o) => `<div class="pr ${this._qui === o.n ? 'op' : ''}" data-a="qui" data-n="${srrEsc(o.n)}"><div class="prh"><b>👤 ${srrEsc(o.n)}</b><span>${o.t} demande${o.t > 1 ? 's' : ''}</span></div><div class="barre"><i style="width:${Math.round((o.t / max) * 100)}%"></i></div><div class="sm">${o.f} film${o.f > 1 ? 's' : ''} · ${o.s} série${o.s > 1 ? 's' : ''} · ${o.q} en 4K${o.p ? ` · <span style="color:var(--warning-color,#fb8c00)">${o.p} pas trouvée${o.p > 1 ? 's' : ''}</span>` : ''}</div></div>`).join('') + '<div class="sm" style="margin-top:6px">Touche une personne pour filtrer la liste des demandes.</div>';
    }
    // liste de souhaits
    const W = this._souhaits;
    let sou;
    if (!W) sou = '<div class="sm">Chargement…</div>';
    else if (this._errSouhaits) sou = `<div class="hach zone">${srrEsc(this._errSouhaits)}</div>`;
    else sou = (W.map((w) => {
      const ti = this._titres[`${w.mediaType}${w.tmdbId}`] || {};
      return `<div class="row">${this._poster(ti.p)}<div style="flex:1;min-width:0"><b class="nom">${srrEsc(w.title || ti.t || '…')}${ti.a ? ` <span class="sm">(${ti.a})</span>` : ''}</b><div class="sm">${w.mediaType === 'tv' ? 'Série' : 'Film'} · ajouté le ${srrDate(w.createdAt)}</div></div><div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end">${this._qdem(w.mediaType, w.tmdbId, w.media, false)}${this._qdem(w.mediaType, w.tmdbId, w.media, true)}</div></div>`;
    }).join('') || '<div class="sm">Ta liste de souhaits est vide.</div>');
    const fold = (k, e, ti, inner) => `<div class="sec"><div class="hd s" data-a="fold" data-k="${k}"><span class="e">${e}</span>${ti}<span class="chev">${this._open[k] ? '▾' : '▸'}</span></div>${this._open[k] ? `<div class="in">${inner}</div>` : ''}</div>`;
    sr.innerHTML = `<style>${SRR_CSS}</style><ha-card><div class="hd"><span class="e">🍿</span>${srrEsc(this._c.title)}<span class="r">${pastille}</span></div>${this._msg ? `<div class="in"><div class="msg">${srrEsc(this._msg)}</div></div>` : ''}${tuiles}${fold('demandes', '⏳', 'Demandes' + (D ? ` (${D.length})` : ''), demandes)}${fold('personnes', '👥', 'Demandes par personne', pers)}${fold('problemes', '⚠️', 'Problèmes' + (ouverts ? ` (${ouverts} ouvert${ouverts > 1 ? 's' : ''})` : ''), pbs)}${fold('sorties', '🎞️', 'Prochaines sorties', sorties)}${fold('souhaits', '⭐', 'Liste de souhaits' + (W ? ` (${W.length})` : ''), sou)}${fold('recherche', '🔍', 'Chercher et demander', rech)}</ha-card>`;
    if (foc && val != null) { const n = sr.querySelector(`input[name=${fnom}]`); if (n) { n.value = val; n.focus(); } }
  }
  _poster(p, q) { return `<div class="cov">${p ? `<img src="${SRR_IMG}${srrEsc(p)}" loading="lazy" onerror="this.remove()">` : '🎬'}${q ? `<div class="qs">${[].concat(q).length > 1 ? '<span class="q k2">HD + 4K</span>' : [].concat(q).map((x) => `<span class="q ${x === '4K' ? 'k4' : ''}">${x}</span>`).join('')}</div>` : ''}</div>`; }
}
const SRR_CSS = `
:host{display:block}ha-card{overflow:hidden;border-radius:10px;box-shadow:none;border:1px solid var(--divider-color)}
.hd{display:flex;align-items:center;gap:8px;padding:10px 12px;font-weight:800;font-size:15px}.hd.s{font-size:13px;cursor:pointer;border-top:1px solid var(--divider-color)}
.hd .r{margin-left:auto}.e{font-size:18px}.chev{margin-left:auto;color:var(--secondary-text-color)}
.in{padding:0 12px 12px}.sp{height:6px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.t{border:1px solid var(--divider-color);border-radius:8px;padding:7px 4px;text-align:center;min-width:0}
.t b{display:block;font-size:17px;font-weight:800}.t span{font-size:11px;color:var(--secondary-text-color);font-weight:600}
.t.pri b{color:var(--primary-color)}.t.ok b{color:var(--success-color,#43a047)}.t.warn b{color:var(--warning-color,#fb8c00)}
.pill{display:inline-block;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:800;white-space:nowrap;background:color-mix(in srgb,var(--success-color,#43a047) 18%,transparent);color:var(--success-color,#43a047)}
.pill.w{background:color-mix(in srgb,var(--warning-color,#fb8c00) 18%,transparent);color:var(--warning-color,#fb8c00)}.pill.b{background:color-mix(in srgb,var(--error-color,#e53935) 18%,transparent);color:var(--error-color,#e53935)}
.pill.p{background:color-mix(in srgb,var(--primary-color) 18%,transparent);color:var(--primary-color)}.pill.g{background:color-mix(in srgb,var(--secondary-text-color) 18%,transparent);color:var(--secondary-text-color)}
.row{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--divider-color);font-size:13px}.row:first-of-type{border-top:0}
.qs{position:absolute;left:0;right:0;bottom:0;display:flex}.sts{text-align:right;flex:none;max-width:45%}.st{font-size:12px;font-weight:800;line-height:1.5;color:var(--success-color,#43a047)}.st.w{color:var(--warning-color,#fb8c00)}.st.b{color:var(--error-color,#e53935)}.st.p{color:var(--primary-color)}.st.g{color:var(--secondary-text-color)}.q{flex:1;text-align:center;font-size:11px;font-weight:900;letter-spacing:.5px;line-height:1;padding:3px 0;background:var(--primary-color);color:var(--text-primary-color,#fff)}.q.k4{background:var(--warning-color,#fb8c00);color:#1d1d1d}.q.k2{background:#8e44ad;color:#fff;font-size:10px;letter-spacing:0}
.cov{position:relative;width:42px;height:60px;border-radius:6px;overflow:hidden;flex:none;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,color-mix(in srgb,var(--primary-color) 40%,transparent),color-mix(in srgb,var(--warning-color,#fb8c00) 35%,transparent))}.cov img{width:100%;height:100%;object-fit:cover}
.nom{display:block;word-break:break-word;font-size:13px}.sm{font-size:11px;color:var(--secondary-text-color);font-weight:600}.sm.ok{color:var(--success-color,#43a047);margin-top:6px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}.chip{padding:5px 10px;border-radius:14px;border:1px solid var(--divider-color);font-size:12px;font-weight:700;cursor:pointer}
.chip.on{border-color:var(--primary-color);color:var(--primary-color);background:color-mix(in srgb,var(--primary-color) 14%,transparent)}
.btn{display:inline-block;padding:7px 12px;border-radius:8px;background:var(--primary-color);color:var(--text-primary-color,#fff);font-weight:800;font-size:12px;cursor:pointer;text-align:center;white-space:nowrap}
.btn.o{background:none;border:1px solid var(--divider-color);color:var(--primary-text-color)}
input{width:100%;box-sizing:border-box;border:1px solid var(--divider-color);border-radius:8px;padding:9px 10px;margin-bottom:8px;font-size:13px;background:transparent;color:var(--primary-text-color);user-select:text}
.hach{background:repeating-linear-gradient(135deg,transparent 0 6px,color-mix(in srgb,var(--secondary-text-color) 28%,transparent) 6px 8px);color:var(--secondary-text-color)}.zone{border:1px dashed var(--divider-color);border-radius:8px;padding:14px;text-align:center;font-size:12px;font-weight:600}
.row[data-a]{cursor:pointer}.row.op{border-bottom:0}
.det{padding:0 0 8px 52px}.rq{border-top:1px dashed var(--divider-color);padding:6px 0;font-size:12px}.acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.btn.s{padding:5px 9px;font-size:11px}.btn.b{background:var(--error-color,#e53935);color:#fff;border:0}a.btn{text-decoration:none;color:var(--primary-text-color)}
.msg{padding:8px 10px;border-radius:8px;background:color-mix(in srgb,var(--primary-color) 14%,transparent);color:var(--primary-color);font-size:12px;font-weight:700}
.msgp{font-style:italic;margin-top:2px}
.pr{padding:8px 0;border-top:1px solid var(--divider-color);cursor:pointer}.pr:first-of-type{border-top:0}.pr.op .prh b{color:var(--primary-color)}.prh{display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px}.prh span{color:var(--secondary-text-color);font-weight:700;font-size:12px}
.barre{height:6px;border-radius:3px;background:color-mix(in srgb,var(--secondary-text-color) 18%,transparent);overflow:hidden;margin-bottom:4px}.barre i{display:block;height:100%;border-radius:3px;background:var(--primary-color)}
.car{display:flex;align-items:stretch;gap:10px;overflow-x:auto;padding-bottom:6px;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch}
.cc{flex:none;width:96px;scroll-snap-align:start;display:flex;flex-direction:column;gap:3px}.cc .pos{width:96px;height:138px;border-radius:6px;overflow:hidden;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,color-mix(in srgb,var(--primary-color) 40%,transparent),color-mix(in srgb,var(--warning-color,#fb8c00) 35%,transparent))}.cc .pos img{width:100%;height:100%;object-fit:cover}
.cc .tt{min-height:2.4em;font-size:12px;font-weight:800;line-height:1.2;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}.duo{display:flex;gap:4px;margin-top:auto;padding-top:3px}.duo .btn,.duo .pill{flex:1;text-align:center;padding:5px 0}
`;
customElements.define('seerr-card', SeerrCard);

class SeerrCardEditor extends HTMLElement {
  setConfig(config) { this._c = config; this._rendre(); }
  set hass(h) { this._hass = h; if (this._f) this._f.hass = h; else this._rendre(); }
  _rendre() {
    if (!this._hass || !this._c) return;
    if (!this._f) {
      this._f = document.createElement('ha-form');
      const L = { title: 'Titre', commande_lecture: 'Commande de lecture (rest_command)', commande_demande: 'Commande de demande (rest_command)', commande_action: 'Commande d’action POST (rest_command)', plie_sorties: 'Prochaines sorties repliées', plie_problemes: 'Problèmes repliés', plie_personnes: 'Demandes par personne repliées', plie_souhaits: 'Liste de souhaits repliée', max_demandes: 'Demandes lues par page', plie_demandes: 'Demandes repliées', plie_recherche: 'Recherche repliée' };
      this._f.computeLabel = (s) => L[s.name] || s.name;
      this._f.schema = [{ name: 'title', selector: { text: {} } }, { name: 'commande_lecture', selector: { text: {} } }, { name: 'commande_demande', selector: { text: {} } }, { name: 'commande_action', selector: { text: {} } },
        { name: 'max_demandes', selector: { number: { min: 10, max: 100, step: 10, mode: 'box' } } },
        { name: 'plie_demandes', selector: { boolean: {} } }, { name: 'plie_personnes', selector: { boolean: {} } }, { name: 'plie_problemes', selector: { boolean: {} } }, { name: 'plie_sorties', selector: { boolean: {} } }, { name: 'plie_souhaits', selector: { boolean: {} } }, { name: 'plie_recherche', selector: { boolean: {} } }];
      this._f.addEventListener('value-changed', (e) => {
        const cfg = Object.assign({ type: this._c.type }, e.detail.value);
        Object.keys(cfg).forEach((k) => (cfg[k] === '' || cfg[k] == null) && delete cfg[k]);
        this._c = cfg;
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: cfg }, bubbles: true, composed: true }));
      });
      this.appendChild(this._f);
    }
    this._f.hass = this._hass;
    this._f.data = Object.assign({}, SRR_DEFAUTS, this._c);
  }
}
customElements.define('seerr-card-editor', SeerrCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'seerr-card', name: 'Seerr', description: 'Demandes avec leur vrai statut, actions, problèmes, prochaines sorties, liste de souhaits et recherche (API Seerr)', preview: false });

})();

/* ===== selecteur-etat-card.js ===== */
(() => {
/*
 * selecteur-etat-card : barre de segments en affichage seul pour un input_select.
 * Fichier : /config/www/selecteur-etat-card.js  (ressource /local/selecteur-etat-card.js, type module)
 *
 * Exemples :
 *   type: custom:selecteur-etat-card
 *   preset: maison            # saisons | prevision | saison_prevision | maison | canicule | co2 | journee | volets
 *
 *   type: custom:selecteur-etat-card
 *   entity: input_select.mon_select
 *   title: Mon titre
 *   icon: mdi:star
 *   columns: 3
 *   options:
 *     - { state: "Un", label: "Un", icon: "mdi:numeric-1", color: "hsl(135, 55%, 42%)" }
 *   info: { entity: sensor.truc, unit: " W", decimals: 0, icon: "mdi:flash", color: "hsl(38, 95%, 50%)" }
 *
 * Options d'un segment : state, label, icon, color, group (p = présents, a = absents), dashed (contour pointillé).
 * Options de la carte : entity, title, icon, columns, soft (style pointillé léger), forecast_entity
 *   (affiche aussi la valeur prévue en pointillés), info (nom d’info prédéfinie, objet générique ou false), preset,
 *   show_title (false = masque le titre et son icône, la pastille d’info reste).
 */
const GRY = "hsl(220, 15%, 55%)", AMB = "hsl(38, 95%, 50%)", ORA = "hsl(24, 92%, 52%)", RED = "hsl(6, 85%, 56%)";
const BLU = "hsl(205, 85%, 55%)", GRN = "hsl(135, 55%, 42%)", CAL = "hsl(190, 85%, 42%)", PUR = "hsl(280, 60%, 58%)";

const SEASONS = [
  { state: "Grand Froid", label: "Grand Froid", icon: "mdi:snowflake-thermometer", color: "hsl(222, 80%, 60%)" },
  { state: "Hiver", label: "Hiver", icon: "mdi:weather-snowy", color: BLU },
  { state: "Intersaison", label: "Intersaison", icon: "mdi:leaf", color: GRN },
  { state: "Eté", label: "Eté", icon: "mdi:umbrella-beach", color: AMB },
  { state: "Canicule", label: "Canicule", icon: "mdi:sun-thermometer", color: ORA },
  { state: "Chaleur Extrême", label: "Extrême", icon: "mdi:thermometer-alert", color: RED },
];
const SEASON_ORDER = SEASONS.map((o) => o.state);

const PRESETS = {
  saisons: { entity: "input_select.saisons", title: "Saison actuelle", icon: "mdi:calendar-today", columns: 6, options: SEASONS, info: "saison" },
  prevision: { entity: "input_select.prevision_saison", title: "Prévision · demain", icon: "mdi:calendar-clock", columns: 6, options: SEASONS, soft: true, info: "prev" },
  saison_prevision: { entity: "input_select.saisons", forecast_entity: "input_select.prevision_saison", title: "Saison · aujourd’hui et demain", icon: "mdi:calendar-clock", columns: 6, options: SEASONS, info: "saison2" },
  maison: {
    entity: "input_select.etat_maison", title: "Mode de présence", icon: "mdi:home-account", columns: 6, info: "maison",
    options: [
      { state: "Présent", label: "Présent", icon: "mdi:home-account", color: GRN, group: "p" },
      { state: "Mode CESU", label: "CESU", icon: "mdi:broom", color: AMB, group: "p" },
      { state: "Mode invité", label: "Invité", icon: "mdi:account-group", color: PUR, group: "p" },
      { state: "Calcul en cours", label: "Calcul", icon: "mdi:autorenew", color: CAL, dashed: true },
      { state: "En vacances", label: "Vacances", icon: "mdi:airplane", color: BLU, group: "a" },
      { state: "Absent", label: "Absent", icon: "mdi:home-export-outline", color: GRY, group: "a" },
    ],
  },
  canicule: {
    entity: "input_select.etat_canicule", title: "Gestion canicule", icon: "mdi:sun-thermometer", columns: 4, info: "canicule",
    options: [
      { state: "Aération", label: "Aération", icon: "mdi:window-open-variant", color: CAL },
      { state: "Volets fermés", label: "Volets fermés", icon: "mdi:window-shutter", color: AMB },
      { state: "Desactivé", label: "Désactivé", icon: "mdi:cancel", color: GRY },
      { state: "Neutre", label: "Neutre", icon: "mdi:circle-outline", color: BLU },
    ],
  },
  co2: {
    entity: "input_select.etat_co2", title: "Régulation CO₂", icon: "mdi:molecule-co2", columns: 3, info: "co2",
    options: [
      { state: "Auto", label: "Auto", icon: "mdi:autorenew", color: GRN },
      { state: "Thermoregulation", label: "Thermorégul.", icon: "mdi:thermostat", color: AMB },
      { state: "Bloque", label: "Bloqué", icon: "mdi:lock", color: RED },
    ],
  },
  journee: {
    entity: "input_select.etat_journalier", title: "Moment de la journée", icon: "mdi:theme-light-dark", columns: 3, info: "journee",
    options: [
      { state: "Jour", label: "Jour", icon: "mdi:weather-sunny", color: AMB },
      { state: "Nuit", label: "Nuit", icon: "mdi:weather-night", color: BLU },
      { state: "Pause", label: "Pause", icon: "mdi:pause-circle", color: GRY },
    ],
  },
  volets: {
    entity: "input_select.etat_volets_hiver", title: "Volets d’hiver", icon: "mdi:window-shutter", columns: 3, info: "volets",
    options: [
      { state: "Jour", label: "Jour", icon: "mdi:weather-sunny", color: AMB },
      { state: "Nuit", label: "Nuit", icon: "mdi:weather-night", color: BLU },
      { state: "Manuel", label: "Manuel", icon: "mdi:hand-back-left", color: PUR },
    ],
  },
};

const VOLETS = ["cover.velux_external_cover", "cover.velux_external_cover_2", "cover.velux_external_cover_3", "cover.velux_external_cover_5", "cover.volet_mezzanine_4"];

const ok = (x) => x !== undefined && x !== null && x !== "unknown" && x !== "unavailable" && x !== "";
const nf = (x, d) => Number(x).toFixed(d).replace(".", ",");
const esc = (x) => String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const hm = (d) => new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":00", " h").replace(":", " h ");

function computeInfo(hass, cfg) {
  const sv = (id) => (hass.states[id] ? hass.states[id].state : undefined);
  const k = cfg.info;
  if (!k) return null;
  if (typeof k === "object") {
    const v = sv(k.entity);
    if (!ok(v)) return null;
    const txt = isNaN(Number(v)) || k.decimals === undefined ? String(v) : nf(v, k.decimals);
    return { t: txt + (k.unit || ""), c: k.color || GRY, i: k.icon || "" };
  }
  if (k === "saison") {
    const v = sv("sensor.moyenne_ext");
    if (!ok(v)) return null;
    return { t: "Ext. " + nf(v, 1) + " °C", c: Number(v) < 5 ? BLU : Number(v) > 25 ? ORA : GRN, i: "mdi:thermometer" };
  }
  if (k === "prev" || k === "saison2") {
    const a = SEASON_ORDER.indexOf(sv("input_select.saisons"));
    const b = SEASON_ORDER.indexOf(String(sv("input_select.prevision_saison")).replace("Extreme", "Extrême"));
    if (a < 0 || b < 0) return null;
    if (k === "prev") {
      if (b > a) return { t: "Plus chaud", c: ORA, i: "mdi:trending-up" };
      if (b < a) return { t: "Plus froid", c: BLU, i: "mdi:trending-down" };
      return { t: "Stable", c: GRY, i: "mdi:trending-neutral" };
    }
    return a !== b ? { t: "Change demain", c: AMB, i: "mdi:swap-horizontal" } : { t: "Stable", c: GRY, i: "mdi:equal" };
  }
  if (k === "maison") {
    const v = sv("binary_sensor.presence_maison");
    if (!ok(v)) return null;
    return v === "on" ? { t: "Présence détectée", c: GRN, i: "mdi:account-check" } : { t: "Maison vide", c: GRY, i: "mdi:account-off" };
  }
  if (k === "journee") {
    const sun = hass.states["sun.sun"];
    if (!sun) return null;
    const up = sun.state === "above_horizon";
    const d = sun.attributes[up ? "next_setting" : "next_rising"];
    if (!d) return null;
    return { t: (up ? "Coucher " : "Lever ") + hm(d), c: up ? AMB : BLU, i: up ? "mdi:weather-sunset-down" : "mdi:weather-sunset-up" };
  }
  if (k === "canicule") {
    const v = sv("sensor.canicule_consigne_ouverture_aeration");
    return ok(v) ? { t: "Aération dès " + nf(v, 1) + " °C", c: CAL, i: "mdi:window-open-variant" } : null;
  }
  if (k === "co2") {
    const v = sv("sensor.capteur_velux_co2");
    if (!ok(v)) return null;
    const mx = Number(sv("input_number.co2_max")), mn = Number(sv("input_number.co2_min"));
    return { t: nf(v, 0) + " ppm", c: Number(v) > mx ? RED : Number(v) > mn ? AMB : GRN, i: "mdi:molecule-co2" };
  }
  if (k === "volets") {
    const n = VOLETS.filter((id) => sv(id) === "closed").length;
    return { t: n + "/" + VOLETS.length + " fermés", c: n === VOLETS.length ? BLU : AMB, i: "mdi:window-shutter" };
  }
  return null;
}

const CSS = `
:host { display: block; }
.box { border-radius: 14px; overflow: hidden; background: color-mix(in srgb, var(--primary-text-color) 5%, var(--card-background-color)); border: 1px solid var(--divider-color); cursor: default; }
.tag { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 10px 0; font-size: 10px; font-weight: 800; letter-spacing: .4px; text-transform: uppercase; color: var(--secondary-text-color); }
.tag .l { display: flex; align-items: center; gap: 5px; min-width: 0; }
.ico { display: inline-flex; flex: none; line-height: 0; }
.ico ha-icon { display: flex; }
.chip { display: inline-flex; align-items: center; gap: 3px; padding: 1px 8px 1px 5px; border-radius: 9px; font-size: 10px; font-weight: 800; letter-spacing: 0; text-transform: none; white-space: nowrap; background: color-mix(in srgb, var(--c) 16%, transparent); color: color-mix(in srgb, var(--c) 85%, var(--primary-text-color)); }
.grid { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 2px; padding: 3px; }
.seg { min-width: 0; min-height: 44px; padding: 4px 0; border-radius: 11px; border: 1.5px solid transparent; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; background: transparent; }
.seg.lab { min-height: 56px; }
.seg.gp { background: color-mix(in srgb, hsl(135, 55%, 42%) 12%, transparent); }
.seg.ga { background: color-mix(in srgb, hsl(220, 15%, 55%) 14%, transparent); }
.seg.dashed { border: 1.5px dashed color-mix(in srgb, var(--c) 60%, transparent); }
.seg ha-icon { display: flex; width: 18px; height: 18px; --mdc-icon-size: 18px; color: color-mix(in srgb, var(--c) 80%, var(--primary-text-color)); }
.seg .n { width: 100%; margin-top: 1px; font-size: 10.5px; line-height: 1.1; font-weight: 700; letter-spacing: -.1px; color: var(--primary-text-color); }
.seg .s { margin-top: 0; font-size: 8.5px; font-weight: 800; line-height: 1.1; white-space: nowrap; color: color-mix(in srgb, var(--c) 85%, var(--primary-text-color)); }
.seg.on { border-color: transparent; background: linear-gradient(135deg, var(--c), color-mix(in srgb, var(--c) 68%, #000)); box-shadow: 0 2px 8px color-mix(in srgb, var(--c) 45%, transparent); }
.seg.on ha-icon, .seg.on .n { color: #fff; }
.seg.on .n { font-weight: 800; }
.seg.on .s { color: rgba(255, 255, 255, .92); }
.seg.fc, .seg.soft { border: 1.5px dashed var(--c); background: color-mix(in srgb, var(--c) 20%, transparent); box-shadow: none; }
.seg.fc ha-icon, .seg.soft ha-icon { color: var(--c); }
.seg.fc .n, .seg.soft .n { color: var(--primary-text-color); font-weight: 800; }
.seg.fc .s { color: color-mix(in srgb, var(--c) 85%, var(--primary-text-color)); }
.seg.on.fc { border: 1.5px dashed rgba(255, 255, 255, .9); background: linear-gradient(135deg, var(--c), color-mix(in srgb, var(--c) 68%, #000)); box-shadow: 0 2px 8px color-mix(in srgb, var(--c) 45%, transparent); }
.seg.on.fc ha-icon, .seg.on.fc .n { color: #fff; }
.seg.on.fc .s { color: rgba(255, 255, 255, .92); }
`;

class SelecteurEtatCard extends HTMLElement {
  setConfig(config) {
    if (!config) throw new Error("Configuration manquante");
    const base = config.preset ? PRESETS[config.preset] : {};
    if (config.preset && !base) throw new Error("Preset inconnu : " + config.preset);
    const cfg = Object.assign({}, base, config);
    if (!cfg.entity) throw new Error("entity ou preset requis");
    if (!cfg.options || !cfg.options.length) throw new Error("options requises");
    cfg.columns = cfg.columns || cfg.options.length;
    this._cfg = cfg;
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      const st = document.createElement("style");
      st.textContent = CSS;
      this.shadowRoot.appendChild(st);
      this._root = document.createElement("div");
      this.shadowRoot.appendChild(this._root);
    }
    this._last = "";
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._cfg) this._render();
  }

  getCardSize() { return 2; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
  static getStubConfig() { return { preset: "saisons" }; }

  _render() {
    const hass = this._hass, cfg = this._cfg;
    const st = hass.states[cfg.entity];
    const cur = st ? st.state : undefined;
    const fcSt = cfg.forecast_entity ? hass.states[cfg.forecast_entity] : null;
    const fc = fcSt ? String(fcSt.state).replace("Extreme", "Extrême") : undefined;
    const info = computeInfo(hass, cfg);
    const segs = cfg.options.map((o) => {
      const on = cur === o.state;
      const f = fc !== undefined && fc === o.state;
      const cls = ["seg"];
      if (on) cls.push("on");
      if (f) cls.push("fc");
      if (cfg.soft && on) cls.push("soft");
      if (o.group === "p") cls.push("gp");
      if (o.group === "a") cls.push("ga");
      if (o.dashed) cls.push("dashed");
      if (cfg.forecast_entity) cls.push("lab");
      let sub = "";
      if (cfg.forecast_entity) sub = on && f ? "Auj. · Dem." : on ? "Aujourd’hui" : f ? "Demain" : "";
      return `<div class="${cls.join(" ")}" style="--c:${esc(o.color || GRY)}"><ha-icon icon="${esc(o.icon || "mdi:circle-outline")}"></ha-icon><div class="n">${esc(o.label || o.state)}</div>${cfg.forecast_entity ? `<div class="s">${esc(sub)}</div>` : ""}</div>`;
    }).join("");
    const chip = info ? `<span class="chip" style="--c:${esc(info.c)}">${info.i ? `<span class="ico"><ha-icon icon="${esc(info.i)}" style="width:12px;height:12px;--mdc-icon-size:12px"></ha-icon></span>` : ""}${esc(info.t)}</span>` : "";
    const title = cfg.show_title === false ? "" : cfg.title;
    const tag = title || chip
      ? `<div class="tag" style="${title ? "" : "justify-content:flex-end"}">${title ? `<span class="l">${cfg.icon ? `<span class="ico"><ha-icon icon="${esc(cfg.icon)}" style="width:14px;height:14px;--mdc-icon-size:14px"></ha-icon></span>` : ""}${esc(title)}</span>` : ""}${chip}</div>`
      : "";
    const html = `<div class="box">${tag}<div class="grid" style="--n:${cfg.columns}">${segs}</div></div>`;
    if (html !== this._last) {
      this._root.innerHTML = html;
      this._last = html;
    }
  }
}

const PRESET_LABELS = {
  saisons: "Saison actuelle",
  prevision: "Prévision de saison (demain)",
  saison_prevision: "Saison + prévision en même temps",
  maison: "Mode de présence",
  canicule: "Gestion canicule",
  co2: "Régulation CO₂",
  journee: "Moment de la journée",
  volets: "Volets d’hiver",
};
const PALETTE = [GRN, BLU, AMB, PUR, CAL, ORA, RED, GRY];

class SelecteurEtatCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config || {};
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._form) this._form.hass = hass;
    this._updateImport();
  }

  _data() {
    const c = this._config;
    const info = c.info;
    return {
      preset: c.preset || "custom",
      entity: c.entity || "",
      forecast_entity: c.forecast_entity || "",
      show_title: c.show_title !== false,
      title: c.title || "",
      icon: c.icon || "",
      columns: c.columns || undefined,
      soft: !!c.soft,
      options: c.options || [],
      info_mode: info === false ? "none" : info && typeof info === "object" ? "custom" : "default",
      info_entity: info && typeof info === "object" ? info.entity || "" : "",
      info_unit: info && typeof info === "object" ? info.unit || "" : "",
      info_decimals: info && typeof info === "object" ? info.decimals : undefined,
      info_icon: info && typeof info === "object" ? info.icon || "" : "",
    };
  }

  _schema(d) {
    const custom = d.preset === "custom";
    const s = [
      {
        name: "preset",
        label: "Modèle",
        selector: {
          select: {
            mode: "dropdown",
            options: [{ value: "custom", label: "Personnalisé (choisir un input_select)" }].concat(
              Object.keys(PRESETS).map((k) => ({ value: k, label: PRESET_LABELS[k] }))
            ),
          },
        },
      },
    ];
    if (custom) {
      s.push({ name: "entity", label: "Entité (input_select)", required: true, selector: { entity: { domain: "input_select" } } });
    }
    s.push({ name: "show_title", label: "Afficher le titre", selector: { boolean: {} } });
    if (d.show_title) {
      s.push({ name: "title", label: custom ? "Titre" : "Titre (vide = celui du modèle)", selector: { text: {} } });
      s.push({ name: "icon", label: custom ? "Icône du titre" : "Icône du titre (vide = celle du modèle)", selector: { icon: {} } });
    }
    if (custom) {
      s.push({ name: "columns", label: "Colonnes (vide = nombre d’options)", selector: { number: { min: 1, max: 8, mode: "box" } } });
      s.push({ name: "soft", label: "Style léger (contour pointillé)", selector: { boolean: {} } });
      s.push({ name: "forecast_entity", label: "Entité de prévision (optionnel, affichée en pointillés)", selector: { entity: { domain: "input_select" } } });
      s.push({
        name: "options",
        label: "Options (segments, dans l’ordre d’affichage)",
        selector: {
          object: {
            multiple: true,
            label_field: "label",
            description_field: "state",
            fields: {
              state: { label: "Valeur exacte de l’entité", required: true, selector: { text: {} } },
              label: { label: "Libellé affiché", selector: { text: {} } },
              icon: { label: "Icône", selector: { icon: {} } },
              color: { label: "Couleur (CSS, ex. hsl(135, 55%, 42%))", selector: { text: {} } },
              group: { label: "Groupe (fond teinté)", selector: { select: { options: [{ value: "p", label: "Présents (vert)" }, { value: "a", label: "Absents (gris)" }] } } },
              dashed: { label: "Contour pointillé", selector: { boolean: {} } },
            },
          },
        },
      });
    }
    s.push({
      name: "info_mode",
      label: "Pastille d’info à droite du titre",
      selector: {
        select: {
          mode: "dropdown",
          options: [
            { value: "default", label: custom ? "Aucune" : "Celle du modèle" },
            { value: "none", label: "Masquée" },
            { value: "custom", label: "Une entité de mon choix" },
          ],
        },
      },
    });
    if (d.info_mode === "custom") {
      s.push({ name: "info_entity", label: "Entité de la pastille", selector: { entity: {} } });
      s.push({ name: "info_unit", label: "Unité (ex. \" W\")", selector: { text: {} } });
      s.push({ name: "info_decimals", label: "Décimales (vide = valeur brute)", selector: { number: { min: 0, max: 3, mode: "box" } } });
      s.push({ name: "info_icon", label: "Icône de la pastille", selector: { icon: {} } });
    }
    return s;
  }

  _toConfig(d) {
    const cfg = { type: this._config.type || "custom:selecteur-etat-card" };
    const custom = d.preset === "custom";
    if (!custom) cfg.preset = d.preset;
    if (custom && d.entity) cfg.entity = d.entity;
    if (d.show_title === false) cfg.show_title = false;
    if (d.show_title !== false && d.title) cfg.title = d.title;
    if (d.show_title !== false && d.icon) cfg.icon = d.icon;
    if (custom) {
      if (d.columns) cfg.columns = Number(d.columns);
      if (d.soft) cfg.soft = true;
      if (d.forecast_entity) cfg.forecast_entity = d.forecast_entity;
      const opts = (d.options || []).filter((o) => o && o.state !== undefined && o.state !== "").map((o) => {
        const r = { state: String(o.state) };
        ["label", "icon", "color", "group"].forEach((k) => { if (o[k]) r[k] = o[k]; });
        if (o.dashed) r.dashed = true;
        return r;
      });
      if (opts.length) cfg.options = opts;
    }
    if (d.info_mode === "none") cfg.info = false;
    if (d.info_mode === "custom" && d.info_entity) {
      const i = { entity: d.info_entity };
      if (d.info_unit) i.unit = d.info_unit;
      if (d.info_decimals !== undefined && d.info_decimals !== null && d.info_decimals !== "") i.decimals = Number(d.info_decimals);
      if (d.info_icon) i.icon = d.info_icon;
      cfg.info = i;
    }
    return cfg;
  }

  _fire(cfg) {
    this._config = cfg;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: cfg }, bubbles: true, composed: true }));
  }

  _render() {
    if (!this._built) {
      this._built = true;
      this._root = document.createElement("div");
      this.appendChild(this._root);
      const st = document.createElement("style");
      st.textContent = ".imp { margin: 8px 0 4px; padding: 8px 14px; border-radius: 8px; border: 1px solid var(--divider-color); background: var(--secondary-background-color); color: var(--primary-text-color); font: inherit; font-weight: 600; cursor: pointer; } .imp:disabled { opacity: .5; cursor: default; } .hint { font-size: 12px; color: var(--secondary-text-color); margin: 2px 0 8px; }";
      this.appendChild(st);
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (sch) => sch.label || sch.name;
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const d = Object.assign({}, this._data(), ev.detail.value);
        this._fire(this._toConfig(d));
        this._render();
      });
      this._root.appendChild(this._form);
      this._btnBox = document.createElement("div");
      this._root.appendChild(this._btnBox);
    }
    const d = this._data();
    this._form.hass = this._hass;
    this._form.schema = this._schema(d);
    this._form.data = d;
    this._updateImport();
  }

  _updateImport() {
    if (!this._btnBox) return;
    const d = this._data();
    this._btnBox.innerHTML = "";
    if (d.preset !== "custom") return;
    const st = d.entity && this._hass ? this._hass.states[d.entity] : null;
    const opts = st && st.attributes ? st.attributes.options : null;
    const b = document.createElement("button");
    b.className = "imp";
    b.type = "button";
    b.textContent = "Importer les options de l’entité";
    b.disabled = !opts;
    b.addEventListener("click", () => {
      const list = (opts || []).map((o, i) => ({ state: o, label: o, icon: "mdi:circle-outline", color: PALETTE[i % PALETTE.length] }));
      const cfg = this._toConfig(Object.assign({}, this._data(), { options: list }));
      if (!cfg.columns) cfg.columns = Math.min(list.length, 6);
      this._fire(cfg);
      this._render();
    });
    const h = document.createElement("div");
    h.className = "hint";
    h.textContent = "Crée un segment par option de l’input_select, avec une couleur et une icône par défaut à ajuster ensuite.";
    this._btnBox.appendChild(b);
    this._btnBox.appendChild(h);
  }
}

SelecteurEtatCard.getConfigElement = function () {
  return document.createElement("selecteur-etat-card-editor");
};

if (!customElements.get("selecteur-etat-card-editor")) customElements.define("selecteur-etat-card-editor", SelecteurEtatCardEditor);
if (!customElements.get("selecteur-etat-card")) customElements.define("selecteur-etat-card", SelecteurEtatCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: "selecteur-etat-card", name: "Sélecteur d’état (affichage seul)", description: "Barre de segments en lecture seule pour un input_select" });

})();

/* ===== trace-automation-card.js ===== */
(() => {
/* trace-automation-card v1 : explique la trace d'une automatisation ou d'un script.
 * Ressource : /local/trace-automation-card.js?v=1 (type module). Aucune config obligatoire :
 * le sélecteur de la carte permet de changer d'automatisation ou de script.
 * Options : entity (automation.x ou script.x, par défaut), title,
 *   largeur_embranchement (px ajoutés au schéma par embranchement imbriqué au-delà du premier, 100 par défaut).
 */
const SECRET = /code|password|token|pin|secret|api_key|passcode/i;
const VERBS = {
  turn_on: 'Allume', turn_off: 'Coupe', toggle: 'Inverse', set_value: 'Règle', select_option: 'Choisit',
  increment: 'Incrémente', decrement: 'Décrémente', set_temperature: 'Consigne', set_hvac_mode: 'Mode',
  open_cover: 'Ouvre', close_cover: 'Ferme', set_cover_position: 'Position', media_play: 'Lecture',
  media_pause: 'Pause', play_media: 'Joue', volume_set: 'Volume', arm: 'Arme', disarm: 'Désarme',
  trigger: 'Déclenche', start: 'Démarre', stop: 'Arrête', return_to_base: 'Retour base', reload: 'Recharge', press: 'Appuie',
  lock: 'Verrouille', unlock: 'Déverrouille', send_message: 'Message', create: 'Crée',
};
const STATUS = {
  finished: ['Terminée', 'ok'], error: ['Erreur', 'err'], failed_conditions: ['Condition non remplie', 'gr'],
  failed_single: ['Déjà en cours', 'gr'], failed_max_runs: ['Trop d\u2019exécutions', 'gr'],
  aborted: ['Interrompue', 'warn'], cancelled: ['Annulée', 'warn'], running: ['En cours', 'info'],
  failed_unknown_error: ['Erreur', 'err'],
};
const STYLE = `
:host{display:block}
ha-card{display:block;container-type:inline-size;padding:12px;border-radius:10px;box-shadow:none;border:1px solid var(--divider-color);overflow:hidden}
*{box-sizing:border-box}
.c{--r:var(--charte-rouge,hsl(6,85%,56%));--a:var(--charte-ambre,hsl(38,95%,50%));--b:var(--charte-bleu,hsl(205,85%,55%));--v:var(--charte-vert,hsl(135,55%,42%));--p:var(--charte-violet,hsl(280,60%,58%));--g:var(--charte-gris,hsl(220,15%,55%));color:var(--primary-text-color);font-size:14px}
.top{display:flex;gap:8px;align-items:center;margin-bottom:8px}
.top h3{margin:0;font-size:15px;font-weight:800;flex:1}
select,.btn{font:inherit;font-weight:700;color:var(--primary-text-color);background:var(--secondary-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:8px;min-height:40px}
select{width:100%;min-width:0}.btn{cursor:pointer;flex:none;width:42px;text-align:center;padding:0}
.sub{color:var(--secondary-text-color);font-size:12px;font-weight:600;margin-top:2px}
.badge{display:inline-block;padding:2px 9px;border-radius:99px;font-size:11px;font-weight:800;color:#fff;background:var(--g);white-space:nowrap}
.badge.ok{background:var(--v)}.badge.err{background:var(--r)}.badge.warn,.badge.info{background:var(--a);color:#1c2330}
.hd{display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin:10px 0}
.hd b{font-size:15px;font-weight:800}
.chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px}
.chip{flex:1 0 62px;text-align:center;padding:6px 2px;border-radius:8px;font-size:11px;font-weight:800;border:1px solid var(--divider-color);color:var(--secondary-text-color);cursor:pointer;line-height:1.25}
.chip.on{background:color-mix(in srgb,var(--b) 18%,transparent);border-color:var(--b);color:var(--b)}
.chip i{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:4px;background:var(--g)}
.chip i.ok{background:var(--v)}.chip i.err{background:var(--r)}.chip i.warn{background:var(--a)}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}
.tile{border:1px solid var(--divider-color);border-radius:10px;padding:7px 4px;text-align:center}
.tile b{display:block;font-size:18px;font-weight:800}.tile span{font-size:11px;color:var(--secondary-text-color);font-weight:700}
.axis{display:flex;height:32px;border-radius:8px;background:var(--secondary-background-color);overflow:hidden;gap:2px;padding:3px}
.seg{border-radius:5px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#fff;overflow:hidden;white-space:nowrap;min-width:3px}
.seg.bl{background:var(--b)}.seg.gn{background:var(--v)}.seg.am{background:var(--a);color:#1c2330}.seg.rd{background:var(--r)}.seg.gy{background:var(--g)}
.ticks{display:flex;justify-content:space-between;font-size:10px;font-weight:700;color:var(--secondary-text-color);margin-top:2px}
.node{border:1.5px solid var(--col);border-radius:10px;padding:8px 10px;background:color-mix(in srgb,var(--col) 10%,transparent);text-align:center;margin:0 auto}
.t{font-weight:700;font-size:13px;overflow-wrap:anywhere}.d{color:var(--secondary-text-color);font-size:12px;margin-top:1px;overflow-wrap:anywhere}
.arrow{height:14px;width:3px;margin:0 auto;background:var(--v)}
.arrow.g{background:repeating-linear-gradient(var(--g) 0 4px,transparent 4px 7px)}
.lane{border-radius:8px;padding:6px;margin:0 0 6px}
.lane.take{border:2px solid var(--v);background:color-mix(in srgb,var(--v) 8%,transparent)}
.lane h4{margin:0 0 5px;font-size:11px;font-weight:800;text-transform:uppercase;color:var(--v)}
.hatch{background:repeating-linear-gradient(135deg,transparent 0 6px,color-mix(in srgb,var(--g) 22%,transparent) 6px 8px);border:1px dashed var(--g);color:var(--secondary-text-color);font-size:12px;font-weight:700}
.cls{margin-top:4px;display:flex;flex-direction:column;gap:3px}
.cl{display:flex;gap:5px;font-size:11px;font-weight:700;align-items:flex-start;overflow-wrap:anywhere}.cl b{flex:none;width:12px}
.cl.ok b{color:var(--v)}.cl.ko b{color:var(--r)}.cl.na{opacity:.55}.cl span{min-width:0}.cl i{display:block;font-style:normal;color:var(--secondary-text-color);font-weight:600}
.fork{display:grid;grid-template-columns:1fr 92px;gap:8px;margin:0 0 6px;align-items:stretch}.fork.lf{grid-template-columns:92px 1fr}
.fork.nb{position:relative}.fork.nb::after{content:'';position:absolute;left:calc(50% - 1.5px);top:-6px;bottom:-6px;width:3px;background:var(--v);z-index:0}.fork.nb .oc{position:relative;z-index:1}.fork .lane{margin:0}.oc{display:flex;flex-direction:column;gap:6px}
.hatch.col{flex:1;border-radius:8px;padding:6px;font-size:11px;display:flex;flex-direction:column;gap:3px;min-width:0}
.hatch.col b{text-transform:uppercase;font-size:11px}.hatch.col span{font-weight:600}.gh{opacity:.7;font-weight:600;font-size:10px;line-height:1.25;overflow-wrap:anywhere;border-top:1px dashed var(--g);padding-top:3px}
.mini{border:1px solid var(--divider-color);background:var(--card-background-color);border-radius:8px;padding:6px 8px;margin-bottom:5px;font-size:12px;font-weight:700;display:flex;justify-content:space-between;gap:8px;cursor:pointer}
.mini .n{min-width:0;overflow-wrap:anywhere}.mini small{display:block;color:var(--secondary-text-color);font-weight:600;font-size:11px}
.mini .du{color:var(--secondary-text-color);font-weight:800;font-size:11px;white-space:nowrap}
.mini.slow .du{color:var(--a)}.mini.wait{background:color-mix(in srgb,var(--a) 22%,transparent)}
.mini.bad{border-color:var(--r);background:color-mix(in srgb,var(--r) 12%,transparent)}.mini.bad .n{color:var(--r)}
.mini.sk{opacity:.55;border-style:dashed;cursor:default}
.mini.sel{border:2px solid var(--b)}
.mini.fl{background:color-mix(in srgb,var(--a) 14%,transparent)}
.detail{border:1px solid var(--b);border-radius:8px;padding:8px;background:color-mix(in srgb,var(--b) 8%,transparent);margin:-2px 0 6px;font-size:12px}
.detail pre{margin:4px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font:11px/1.35 monospace}
.eb{border:1px solid var(--r);background:color-mix(in srgb,var(--r) 10%,transparent);border-radius:10px;padding:8px 10px;margin:10px 0}
.eb .t{color:var(--r)}
.empty{padding:16px 8px;text-align:center;color:var(--secondary-text-color);font-weight:700}
.pls{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}.pl{font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;border:1px solid var(--divider-color);color:var(--secondary-text-color);background:var(--secondary-background-color)}
.hs{overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;touch-action:pan-x pan-y;padding-bottom:6px}.hsi{box-sizing:border-box}
.hint{font-size:11px;font-weight:700;color:var(--secondary-text-color);text-align:center;margin:2px 0 6px}
.grid{display:block}.side{display:none}
.tbl{display:flex;flex-direction:column;border:1px solid var(--divider-color);border-radius:10px;overflow:hidden;margin-bottom:10px}
.tr{display:grid;grid-template-columns:78px 54px 1fr 18px;gap:8px;padding:6px 8px;font-size:12px;font-weight:700;border-top:1px solid var(--divider-color);cursor:pointer;align-items:start}
.tr:first-child{border-top:0}.tr.h{background:var(--secondary-background-color);color:var(--secondary-text-color);font-size:11px;cursor:default}
.tr .m{color:var(--secondary-text-color);font-weight:700;font-variant-numeric:tabular-nums}.tr.cur{background:color-mix(in srgb,var(--b) 12%,transparent)}
.tr small.sl{color:var(--a)}.tr small.fa{color:var(--v)}.tcmp{font-size:11px;font-weight:700;color:var(--secondary-text-color);margin:-4px 0 8px}
.ec{display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:600;padding:3px 0;border-top:1px dashed var(--divider-color)}.ec span:first-child{min-width:0;overflow-wrap:anywhere}.ec span:last-child{text-align:right;flex:none;max-width:55%;overflow-wrap:anywhere}
.tr.bad{color:var(--r)}.tr small{display:block;color:var(--secondary-text-color);font-weight:600;font-size:11px}
.pan{border:1px solid var(--b);border-radius:10px;padding:10px;background:color-mix(in srgb,var(--b) 6%,transparent);margin-bottom:10px}
.pan h4{margin:0 0 6px;font-size:13px;font-weight:800}.pan pre{margin:4px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font:11px/1.4 monospace;max-height:340px;overflow:auto}
.pan .k{font-size:11px;font-weight:800;color:var(--secondary-text-color);text-transform:uppercase;margin-top:8px}
@container (min-width:720px){
  .grid{display:grid;grid-template-columns:minmax(0,min(46%,620px)) minmax(0,1fr);gap:14px;align-items:start}
  .side{display:block;position:sticky;top:8px}
  .detail{display:none}
  .mini.cur{border:2px solid var(--b)}
  .tiles{grid-template-columns:repeat(3,minmax(0,200px))}
  .hsi{min-width:0 !important}
  .tblw{max-height:40vh;overflow:auto;overflow-anchor:none;border:1px solid var(--divider-color);border-radius:10px;margin-bottom:10px}
  .tblw .tbl{overflow:visible;border:0;margin:0}
  .tr.h{position:sticky;top:0;z-index:1}
  .side .pan pre{max-height:220px}
  ha-card{padding:16px}
}
.nm{display:inline;line-height:1.5}.nm i{font-style:normal;font-size:11px;font-weight:700;color:var(--secondary-text-color);white-space:nowrap;display:inline-block;margin-right:4px}
.nm i ha-icon{--mdc-icon-size:13px;width:13px;height:13px;vertical-align:-2px;margin-right:2px}
.nm i.lf{--lc:var(--g)}.nm i.la{--lc:var(--b)}.nm i.ld{--lc:var(--p)}
.nm i ha-icon{color:var(--lc)}.nm i{color:color-mix(in srgb,var(--lc) 70%,var(--primary-text-color))}
.nm i:after{content:"›";margin-left:4px;opacity:.6}
.nt{display:flex;flex-direction:column;gap:5px}
.nth{display:flex;align-items:center;gap:5px;font-weight:800;font-size:13px}.nth ha-icon{--mdc-icon-size:16px;width:16px;height:16px}
.ntd{--c:var(--a);display:flex;flex-wrap:wrap;gap:2px 6px;align-items:baseline;border-radius:8px;padding:4px 8px;background:color-mix(in srgb,var(--c) 14%,transparent);border-left:3px solid var(--c)}
.ntd.b{--c:var(--b)}.ntd.p{--c:var(--p)}.ntd.v{--c:var(--v)}.ntd.a{--c:var(--a)}
.ntk{font-size:10px;font-weight:800;text-transform:uppercase;color:var(--secondary-text-color)}.ntv{font-size:12px;font-weight:800}.nts{width:100%;font-size:11px;font-weight:700;color:var(--secondary-text-color)}
.ntt{font-size:12px;font-weight:800}
.ntm{font-size:12px;font-weight:600;color:var(--secondary-text-color);border-left:2px solid var(--divider-color);padding-left:8px;overflow-wrap:anywhere}
.ntc{display:flex;flex-wrap:wrap;gap:4px}.ntc span{font-size:10px;font-weight:800;border:1px solid var(--divider-color);border-radius:99px;padding:1px 8px;background:var(--secondary-background-color)}.ntc i{font-style:normal;color:var(--secondary-text-color);font-weight:700}
.arrow.sm{height:9px}.mini{margin-bottom:0}
.nm b.le{font-weight:800}
.sec{font-size:11px;font-weight:800;color:var(--secondary-text-color);text-transform:uppercase;margin:10px 0 6px}
`;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);

function mask(v) {
  if (Array.isArray(v)) return v.map(mask);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) o[k] = SECRET.test(k) ? '••••' : mask(v[k]);
    return o;
  }
  return v;
}

class TraceAutomationCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._entity = null; this._runs = []; this._runId = null; this._trace = null;
    this._open = new Set(); this._err = null; this._loading = false; this._lt = null; this._gen = 0;
  }
  setConfig(config) {
    this._config = config || {};
    this._entity = this._entity || this._config.entity || localStorage.getItem('trace-auto-card:entity') || null;
    this._render();
  }
  static getConfigElement() { return document.createElement('trace-automation-card-editor'); }
  static getStubConfig() { return {}; }
  getCardSize() { return 8; }

  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    if (first) { this._render(); if (this._entity) this._loadRuns(); return; }
    const st = this._entity && h.states[this._entity];
    const lt = st && st.attributes.last_triggered;
    if (st && lt !== this._lt) { this._lt = lt; clearTimeout(this._tm); this._tm = setTimeout(() => this._loadRuns(true), 1500); }
  }

  /* ---------- données ---------- */
  _ids() {
    const e = this._entity; if (!e) return null;
    const domain = e.split('.')[0];
    const st = this._hass.states[e];
    const item = domain === 'automation' ? st && st.attributes.id : e.split('.')[1];
    return item ? { domain, item_id: item } : null;
  }
  _ensureReg() {
    if (this._regP || !this._hass) return;
    this._regP = Promise.all([this._hass.callWS({ type: 'config/entity_registry/list' }), this._hass.callWS({ type: 'config/device_registry/list' })])
      .then(([e, d]) => { this._reg = { ents: Object.fromEntries(e.map((x) => [x.id, x])), devs: Object.fromEntries(d.map((x) => [x.id, x])) }; this._render(); })
      .catch(() => { this._reg = { ents: {}, devs: {} }; });
  }
  _eid(e) {
    if (typeof e === 'string' && /^[0-9a-f]{32}$/.test(e)) {
      const r = this._reg && this._reg.ents[e];
      if (r) return r.entity_id;
      const d = this._hass && this._hass.entities && Object.values(this._hass.entities).find((x) => x.id === e);
      if (d) return d.entity_id || d.ei;
      this._ensureReg();
    }
    return e;
  }
  _pname(e) {
    const id = this._eid(e); const st = this._hass && this._hass.states[id];
    if (st && st.attributes.friendly_name) return st.attributes.friendly_name;
    if (id !== e || !/^[0-9a-f]{32}$/.test(String(e))) return id;
    return 'élément…';
  }
  _name(e) {
    /* nom avec niveaux de classement : étage / pièce / appareil / entité (repères privés, rendus par _ren) */
    const fn = this._pname(e); const h = this._hass; const id = this._eid(e);
    const reg = h && h.entities && h.entities[id];
    if (!reg) return fn;
    const dev = reg.device_id && h.devices && h.devices[reg.device_id];
    const devName = dev && (dev.name_by_user || dev.name);
    const areaId = reg.area_id || (dev && dev.area_id);
    const area = areaId && h.areas && h.areas[areaId];
    const floor = area && area.floor_id && h.floors && h.floors[area.floor_id];
    let ent = fn.replace(/^IHP preheating /i, '');
    if (devName && ent.toLowerCase().startsWith(devName.toLowerCase()) && ent.length > devName.length) ent = ent.slice(devName.length).replace(/^[\s\-–:·]+/, '') || ent;
    const dn = devName && devName.toLowerCase() !== ent.toLowerCase() ? devName : '';
    if (!area && !dn && !floor) return ent;
    return `\uE000${floor ? floor.name : ''}\uE001${area ? area.name : ''}\uE002${dn}\uE003${ent}\uE004`;
  }
  _ren(html) {
    return html.replace(/\uE000([^\uE001]*)\uE001([^\uE002]*)\uE002([^\uE003]*)\uE003([^\uE004]*)\uE004/g, (m, f, a, d, e) => `<span class="nm">${f ? `<i class="lf"><ha-icon icon="mdi:layers-outline"></ha-icon>${f}</i>` : ''}${a ? `<i class="la"><ha-icon icon="mdi:texture-box"></ha-icon>${a}</i>` : ''}${d ? `<i class="ld"><ha-icon icon="mdi:devices"></ha-icon>${d}</i>` : ''}<b class="le">${e}</b></span>`);
  }
  _plain(t) {
    return t.replace(/\uE000([^\uE001]*)\uE001([^\uE002]*)\uE002([^\uE003]*)\uE003([^\uE004]*)\uE004/g, (m, f, a, d, e) => [f, a, d, e].filter(Boolean).join(' › '));
  }
  _dev(id) {
    const d = (this._hass && this._hass.devices && this._hass.devices[id]) || (this._reg && this._reg.devs[id]);
    if (d) return d.name_by_user || d.name || id;
    if (/^[0-9a-f]{32}$/.test(String(id))) { this._ensureReg(); return 'appareil…'; }
    return id;
  }
  _area(id) { const a = this._hass && this._hass.areas && this._hass.areas[id]; return a ? a.name : id; }
  _lab(id) { const l = this._hass && this._hass.labels && this._hass.labels[id]; return l ? l.name : id; }
  _flr(id) { const f = this._hass && this._hass.floors && this._hass.floors[id]; return f ? f.name : id; }
  _fs(entity, value, attr) {
    /* état ou attribut traduit comme dans HA (« home » → « Présent ») */
    if (value === undefined || value === null) return value;
    const id = this._eid(Array.isArray(entity) ? entity[0] : entity); const h = this._hass; const st = h && h.states[id];
    if (!st) return value;
    try {
      if (attr) return h.formatEntityAttributeValue ? h.formatEntityAttributeValue(st, attr, value) : value;
      return h.formatEntityState ? h.formatEntityState(st, String(value)) : value;
    } catch (e) { return value; }
  }
  async _loadRuns(keepRun) {
    const ids = this._ids();
    const gen = ++this._gen;
    this._err = null;
    if (!ids) { this._runs = []; this._trace = null; this._err = this._entity ? 'Cette automatisation n\u2019a pas d\u2019identifiant de trace (définie en YAML sans id).' : null; return this._render(); }
    this._loading = true; this._render();
    try {
      const runs = await this._hass.callWS({ type: 'trace/list', ...ids });
      if (gen !== this._gen) return;
      this._runs = (runs || []).sort((a, b) => (a.timestamp.start < b.timestamp.start ? 1 : -1));
      this._lt = this._hass.states[this._entity]?.attributes.last_triggered;
      const keep = keepRun && this._runs.find((r) => r.run_id === this._runId);
      this._runId = keep ? keep.run_id : (this._runs[0] && this._runs[0].run_id) || null;
      this._trace = null;
      if (this._runId) await this._loadTrace();
    } catch (e) { this._err = 'Lecture impossible : ' + (e.message || e.code || e); }
    this._loading = false; this._render();
  }
  async _loadTrace() {
    const ids = this._ids(); const gen = this._gen;
    try {
      const t = await this._hass.callWS({ type: 'trace/get', ...ids, run_id: this._runId });
      if (gen === this._gen) this._trace = t;
    } catch (e) { this._err = 'Trace introuvable : ' + (e.message || e.code || e); }
    this._open.clear(); this._sel = null;
    this._prev = null;
    const rid = this._runId; const ix = (this._runs || []).findIndex((r) => r.run_id === rid); const pr = ix >= 0 ? this._runs[ix + 1] : null;
    if (pr && this._trace) {
      this._hass.callWS({ type: 'trace/get', ...ids, run_id: pr.run_id }).then((pt) => {
        if (gen !== this._gen || this._runId !== rid) return;
        this._prev = { rid, dm: this._durMap(pt), total: (new Date(pt.timestamp.finish || pt.timestamp.start).getTime() - new Date(pt.timestamp.start).getTime()) / 1000 };
        this._render();
      }).catch(() => {});
    }
  }
  _durMap(tr) {
    const T = tr.trace || {};
    const e = Object.entries(T).filter(([, x]) => x && x[0] && x[0].timestamp).map(([k, x]) => [k, new Date(x[0].timestamp).getTime()]).sort((a, b) => a[1] - b[1]);
    const end = new Date(tr.timestamp.finish || Date.now()).getTime(); const m = {};
    e.forEach(([k, t], i) => { const nx = e.slice(i + 1).find((z) => z[1] > t); m[k] = ((nx ? nx[1] : end) - t) / 1000; });
    return m;
  }
  _stepEnts(n) {
    const out = new Set(); const r = n && n.res;
    const add = (o) => { if (o) arr(o.entity_id).forEach((e) => { if (typeof e === 'string' && /^[a-z0-9_]+\.[a-z0-9_]+$/.test(e)) out.add(e); }); };
    if (r && r.params) { add(r.params.service_data); add(r.params.target); }
    return [...out];
  }
  _ensureHist(all, t0, t1) {
    const key = this._runId;
    if (this._hist && this._hist.key === key) return;
    const ents = [...new Set(all.flatMap((n) => this._stepEnts(n)))].slice(0, 40);
    const H = { key, ents, data: null, err: false };
    this._hist = H;
    if (!ents.length) { H.data = {}; return; }
    this._hass.callWS({ type: 'history/history_during_period', start_time: new Date(t0 - 2000).toISOString(), end_time: new Date(Math.min(t1 + 6000, Date.now())).toISOString(), entity_ids: ents, include_start_time_state: true, significant_changes_only: false, minimal_response: true, no_attributes: true })
      .then((d) => { H.data = d || {}; }).catch(() => { H.data = {}; H.err = true; })
      .then(() => { if (this._hist === H) this._render(); });
  }
  _stAt(e, t) {
    const l = this._hist && this._hist.data && this._hist.data[e];
    if (!l || !l.length) return null;
    let v = l[0].s;
    for (const x of l) { const ms = x.lu > 1e12 ? x.lu : x.lu * 1000; if (ms <= t) v = x.s; else break; }
    return v;
  }
  _fs(e, st) {
    try { const o = this._hass.states[e]; if (o && this._hass.formatEntityState) return this._hass.formatEntityState({ ...o, state: st }); } catch (x) {}
    return st === null ? '?' : st;
  }

  /* ---------- descriptions ---------- */
  _targets(a) {
    const out = [];
    const take = (o) => {
      if (!o) return;
      for (const e of arr(o.entity_id)) out.push(this._name(e).replace(/^IHP preheating /i, ''));
      for (const d of arr(o.device_id)) out.push(`appareil « ${this._dev(d)} »`);
      for (const x of arr(o.area_id)) out.push(`pièce « ${this._area(x)} »`);
      for (const x of arr(o.floor_id)) out.push(`étage « ${this._flr(x)} »`);
      for (const x of arr(o.label_id)) out.push(`étiquette « ${this._lab(x)} »`);
    };
    take(a.target); take(a.data);
    return out.join(', ');
  }
  _describe(a) {
    if (a.alias) return { t: a.alias, d: this._targets(a) };
    if (a.delay !== undefined) {
      const s = this._secs(a.delay);
      return { t: `Attente ${s !== null ? this._dur(s) : '(durée calculée)'}`, d: '', wait: true };
    }
    if (a.wait_template !== undefined || a.wait_for_trigger !== undefined) { const to = this._secs(a.timeout); return { t: a.wait_template !== undefined ? 'Attend que le modèle devienne vrai' : 'Attend un déclencheur', d: to ? `délai max ${this._dur(to)}${a.continue_on_timeout === false ? ' · stop si dépassé' : ''}` : 'sans délai max', wait: true }; }
    if (a.condition || a.and || a.or || a.not) return { t: 'Condition', d: '' };
    if (a.stop !== undefined) return { t: `${a.error ? '⛔ Stop (erreur)' : '⏹ Stop'}${a.stop ? ' : ' + a.stop : ''}`, d: a.response_variable ? 'réponse stockée' : '' };
    if (a.scene) return { t: `Active la scène ${arr(a.scene).map((x) => this._name(x)).join(', ')}`, d: '' };
    if (a.set_conversation_response !== undefined) return { t: 'Réponse à l\u2019assistant', d: String(a.set_conversation_response).slice(0, 80) };
    if (a.device_id && a.domain && a.type) return { t: `Appareil : ${String(a.type).replace(/_/g, ' ')}`, d: `${this._dev(a.device_id)}${a.entity_id ? ' · ' + this._name(a.entity_id) : ''}` };
    if (a.variables) return { t: 'Variables', d: Object.keys(a.variables).join(', ') };
    if (a.repeat) return { t: 'Répéter', d: '' };
    if (a.parallel) return { t: 'En parallèle', d: '' };
    if (a.choose) return { t: 'Choix', d: '' };
    if (a.if) return { t: 'Si …', d: '' };
    if (a.event) return { t: `Événement ${a.event}`, d: '' };
    const rawSvc = a.action || a.service;
    if (a.service_template || (rawSvc && String(rawSvc).includes('{{'))) return { t: 'Action choisie par un modèle', d: this._targets(a) };
    const svc = rawSvc;
    if (svc) {
      const [dom, name] = svc.split('.');
      const verb = VERBS[name];
      const tg = this._targets(a);
      if (dom === 'notify') return { t: 'Notification', d: a.data?.message ? String(a.data.message).slice(0, 80) : '' };
      if (dom === 'script' ) return { t: `Script ${this._name('script.' + name)}`, d: '' };
      const ne = arr(a.target?.entity_id || a.data?.entity_id).length;
      return { t: verb ? `${verb}${ne > 1 ? ' ' + ne + ' éléments' : tg ? ' ' + tg : ''}` : svc, d: ne > 1 ? tg : (verb ? (dom === 'alarmo' ? `${a.data?.mode || ''}${tg ? ' · ' + tg : ''}` : '') : tg) };
    }
    return { t: Object.keys(a)[0] || 'Étape', d: '' };
  }
  _secs(f) {
    if (f == null || f === false) return null;
    if (typeof f === 'number') return f;
    if (typeof f === 'string') { const m = f.match(/^(?:(\d+) days?, )?(\d+):(\d+):(\d+(?:\.\d+)?)$/); if (m) return (+(m[1] || 0)) * 86400 + (+m[2]) * 3600 + (+m[3]) * 60 + +m[4]; return Number.isFinite(+f) ? +f : null; }
    if (typeof f === 'object') { if (f.total_seconds !== undefined) return +f.total_seconds; return (+(f.days || 0)) * 86400 + (+(f.hours || 0)) * 3600 + (+(f.minutes || 0)) * 60 + +(f.seconds || 0) + (+(f.milliseconds || 0)) / 1000; }
    return null;
  }
  _trigger(step, ct) {
    ct = ct || {};
    const t = step && step.changed_variables && step.changed_variables.trigger;
    if (!t) return { t: 'Déclencheur', d: '' };
    const who = t.entity_id ? this._name(t.entity_id) : (t.device_id ? this._dev(t.device_id) : '');
    const p = String(t.platform || t.trigger || '');
    const zn = t.zone && t.zone.attributes && t.zone.attributes.friendly_name;
    const attr = t.attribute || ct.attribute;
    const val = (st) => { const v = st ? (attr ? (st.attributes || {})[attr] : st.state) : undefined; return this._fs(t.entity_id, v, attr); };
    const from = val(t.from_state), to = val(t.to_state);
    let title = '', d = [];
    const base = p.includes('.') ? p.split('.')[0] : p;
    if (base === 'zone' || base === 'geo_location') title = base === 'zone' ? `${who} ${t.event === 'enter' ? 'entre dans' : 'quitte'} « ${zn || this._name(ct.zone || '')} »` : `${who || 'Géolocalisation'} ${t.event === 'enter' ? 'entre dans' : 'quitte'} « ${zn || this._name(t.zone || '')} »`;
    else if (base === 'state') title = `${who}${attr ? ' · ' + attr : ''} : ${from === undefined ? '…' : from} → ${to === undefined ? '…' : to}`;
    else if (base === 'numeric_state') title = `${who}${attr ? ' · ' + attr : ''} ${t.above !== undefined || ct.above !== undefined ? '> ' + (t.above ?? ct.above) : ''}${t.below !== undefined || ct.below !== undefined ? ' < ' + (t.below ?? ct.below) : ''} (valeur ${to})`;
    else if (base === 'template') title = `Modèle devenu vrai${ct.value_template ? ' : ' + String(ct.value_template).replace(/\s+/g, ' ').slice(0, 60) : ''}`;
    else if (base === 'time') title = `À ${t.now ? this._hm(new Date(t.now).toISOString()) : 'l\u2019heure prévue'}${who ? ' (' + who + ')' : ''}`;
    else if (base === 'time_pattern') title = `Heure répétée${t.now ? ' · ' + this._hm(new Date(t.now).toISOString()) : ''}`;
    else if (base === 'sun') { const ev = t.event || (p.split('.')[1] || ''); const off = this._secs(t.offset ?? ct.offset); title = `${ev === 'sunrise' ? 'Lever' : ev === 'sunset' ? 'Coucher' : ev} du soleil${off ? ` (${off > 0 ? '+' : '−'}${this._dur(Math.abs(off))})` : ''}`; }
    else if (base === 'homeassistant') title = t.event === 'start' ? 'Démarrage de HA' : t.event === 'shutdown' ? 'Arrêt de HA' : 'Événement HA';
    else if (base === 'event') { const e = t.event || {}; title = `Événement ${e.event_type || ct.event_type || ''}`; if (e.data && Object.keys(e.data).length) d.push(Object.entries(mask(e.data)).slice(0, 3).map(([k, v]) => `${k} : ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ')); }
    else if (base === 'tag') title = `Badge/tag scanné${t.event && t.event.data && (t.event.data.name || t.event.data.tag_id) ? ' : ' + (t.event.data.name || t.event.data.tag_id) : ''}`;
    else if (base === 'mqtt') { title = `Message MQTT ${t.topic || ''}`; if (t.payload !== undefined) d.push(`contenu : ${String(t.payload).slice(0, 60)}`); }
    else if (base === 'webhook') title = `Webhook ${t.webhook_id ? '…' + String(t.webhook_id).slice(-6) : ''}`;
    else if (base === 'calendar') { const ce = t.calendar_event || {}; title = `Agenda ${t.event === 'end' ? 'fin' : 'début'} : ${ce.summary || who}`; const off = this._secs(t.offset); if (off) d.push(`décalage ${off > 0 ? '+' : '−'}${this._dur(Math.abs(off))}`); }
    else if (base === 'moon') title = `Phase de lune : ${t.phase || ''}`;
    else if (base === 'persistent_notification') title = `Notification persistante (${t.update_type || ''})`;
    else if (base === 'conversation' || base === 'sentence') title = `Phrase dite : « ${t.sentence || ''} »`;
    else if (base === 'device') title = `Appareil ${who ? who : ''}${t.type ? ' : ' + t.type : ''}`;
    else title = t.description || p || 'Déclencheur';
    if (t.alias) title = `${t.alias}`;
    // durée « pendant » (for) : configurée, et réellement écoulée
    const forS = this._secs(t.for) ?? this._secs(ct.for);
    const lc = t.to_state && t.to_state.last_changed ? new Date(t.to_state.last_changed).getTime() : null;
    const fired = step.timestamp ? new Date(step.timestamp).getTime() : null;
    if (forS) {
      const held = lc && fired && fired > lc ? (fired - lc) / 1000 : null;
      d.push(`⏳ après ${this._dur(forS)} d\u2019attente${held && Math.abs(held - forS) > 1 ? ` (tenu ${this._dur(held)})` : ''}${lc ? ' · depuis ' + this._hm(new Date(lc).toISOString()) : ''}`);
    }
    if (t.id) d.push(`id ${t.id}`);
    return { t: title, d: d.join(' · '), forS };
  }
  _dur(s) {
    if (s < 0.05) return '0 s';
    if (s < 10) return s.toFixed(1).replace('.', ',') + ' s';
    if (s < 60) return Math.round(s) + ' s';
    const m = Math.floor(s / 60), r = Math.round(s % 60);
    return r ? `${m} min ${r} s` : `${m} min`;
  }
  _when(iso) {
    const tz = this._hass.config && this._hass.config.time_zone;
    return new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: tz });
  }
  _hm(iso) { const tz = this._hass.config && this._hass.config.time_zone; return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: tz }); }

  /* ---------- construction de l'arbre ---------- */
  _build(tr) {
    const T = tr.trace || {}; const cfg = tr.config || {};
    const isScript = this._ids().domain === 'script';
    const flat = []; // pour la frise : feuilles exécutées
    const res = (p) => { const x = T[p]; return x && x[0] && x[0].result; };
    const ts = (p) => { const x = T[p]; return x && x[0] && new Date(x[0].timestamp).getTime(); };
    const errOf = (p) => { const x = T[p]; return x && x[0] && x[0].error; };
    const mk = (p, a) => {
      const d = this._describe(a);
      const r = res(p);
      const sd = r && r.params && r.params.service_data;
      const vals = sd ? Object.entries(mask(sd)).filter(([k]) => !/^(entity_id|device_id|area_id)$/.test(k)).slice(0, 4).map(([k, v]) => `${k} : ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ') : '';
      const svcN = String(a.action || a.service || '');
      const notif = /^(notify|persistent_notification|tts|assist_satellite)\./.test(svcN) ? this._notif(a, r) : null;
      return { p, a, ...d, ran: !!T[p], ts: ts(p), err: errOf(p), res: r, vals: notif ? '' : vals, notif, ...(notif ? { t: notif.kind, d: `→ ${this._plain(notif.label)}` } : {}) };
    };
    const zn = (z) => this._name(z);
    const DAYS = { mon: 'lun', tue: 'mar', wed: 'mer', thu: 'jeu', fri: 'ven', sat: 'sam', sun: 'dim' };
    const nm = (v) => (typeof v === 'string' && v.includes('.') && this._hass.states[v] ? this._name(v) : v);
    const norm = (c) => {
      if (typeof c === 'string') return { condition: 'template', value_template: c };
      if (c && !c.condition) { for (const k of ['and', 'or', 'not']) if (c[k]) return { ...c, condition: k, conditions: c[k] }; }
      return c || {};
    };
    const condOne = (c0, path, depth = 0) => {
      const c = norm(c0); const r = res(path); let ok = r ? r.result : null;
      const sub = res(`${path}/entity_id/0`);
      const names = arr(c.entity_id).map((e) => this._name(e)).join(', ');
      const attr = c.attribute ? ` · ${c.attribute}` : '';
      let text;
      switch (c.condition) {
        case 'state': text = `${names}${attr} = ${arr(c.state).map((v) => this._fs(c.entity_id, nm(v), c.attribute)).join(' ou ')}${c.for ? ' pendant ' + (this._secs(c.for) ? this._dur(this._secs(c.for)) : '…') : ''}${c.match === 'any' ? ' (au moins un)' : ''}`; break;
        case 'zone': text = `${names} dans « ${arr(c.zone).map((z) => this._name(z)).join(', ')} »`; break;
        case 'numeric_state': text = `${names}${attr}${c.value_template ? ' (modèle)' : ''} ${c.above !== undefined ? '> ' + nm(c.above) : ''}${c.below !== undefined ? ' < ' + nm(c.below) : ''}`; break;
        case 'template': text = 'Modèle : ' + String(c.value_template || '').replace(/\s+/g, ' ').slice(0, 70); break;
        case 'time': text = `Heure ${c.after ? 'après ' + nm(c.after) : ''}${c.before ? ' avant ' + nm(c.before) : ''}${c.weekday ? ' · ' + arr(c.weekday).map((d) => DAYS[d] || d).join(', ') : ''}`; break;
        case 'sun': text = `Soleil ${c.after ? 'après ' + ({ sunset: 'coucher', sunrise: 'lever' }[c.after] || c.after) : ''}${c.after_offset ? ' (' + c.after_offset + ')' : ''}${c.before ? ' avant ' + ({ sunset: 'coucher', sunrise: 'lever' }[c.before] || c.before) : ''}${c.before_offset ? ' (' + c.before_offset + ')' : ''}`; break;
        case 'trigger': text = `Déclenché par ${arr(c.id).join(', ')}`; break;
        case 'device': text = `Appareil${c.type ? ' : ' + String(c.type).replace(/_/g, ' ') : ''}${c.device_id ? ' · ' + this._dev(c.device_id) : ''}${names ? ' · ' + names : ''}`; break;
        case 'and': case 'or': case 'not': text = { and: 'Toutes vraies', or: 'Au moins une vraie', not: 'Aucune vraie' }[c.condition]; break;
        default: {
          const tg = arr(c.target && c.target.entity_id || c.entity_id).map((e) => this._name(e)).join(', ');
          text = c.alias || `${String(c.condition || 'condition').replace(/[._]/g, ' ')}${tg ? ' · ' + tg : ''}`;
        }
      }
      if (c.enabled === false) { ok = null; text += ' (désactivée)'; }
      const rawFound = sub && sub.state !== undefined ? sub.state : (r && r.state !== undefined ? r.state : undefined);
      const found = rawFound === undefined ? '' : String(this._fs(c.entity_id, rawFound, c.attribute));
      const me = { ok, text: c.alias || text, found, depth, p: path, ts: ts(path), a: c };
      const kids = c.conditions ? condLines(c.conditions, `${path}/conditions`, depth + 1) : [];
      return [me, ...kids];
    };
    const condLines = (list, base, depth = 0) => arr(list).flatMap((c, i) => condOne(c, `${base}/${i}`, depth));
    const seq = (list, base) => arr(list).map((a, i) => node(a, `${base}/${i}`));
    const node = (a, p) => {
      const n = mk(p, a); n.kids = [];
      if (a.if) {
        const ok = res(p + '/if') ? res(p + '/if').result : null;
        n.kind = 'if'; n.take = ok === null ? null : ok ? 'then' : 'else'; n.t = ok === null ? 'Si …' : ok ? 'Si → vrai' : 'Si → faux'; n.d = '';
        n.cl = condLines(a.if, p + '/if/condition');
        n.lanes = [['then', 'Alors', seq(a.then, p + '/then')], ['else', 'Sinon', seq(a.else, p + '/else')]].filter((l) => l[0] === 'then' || a.else);
      } else if (a.choose) {
        const ch = res(p) && res(p).choice; n.kind = 'choose'; n.take = ch === undefined ? null : String(ch); n.t = 'Choix'; n.d = '';
        n.lanes = arr(a.choose).map((o, k) => [String(k), o.alias || `Option ${k + 1}`, seq(o.sequence, `${p}/choose/${k}/sequence`), condLines(o.conditions, `${p}/choose/${k}/conditions`)]);
        if (a.default) n.lanes.push(['default', 'Par défaut', seq(a.default, p + '/default')]);
      } else if (a.repeat) {
        const cnt = (T[p + '/repeat/sequence/0'] || []).length; n.kind = 'repeat'; const rp = a.repeat;
        n.t = `Répéter${cnt ? ' ×' + cnt : ''}${rp.count !== undefined ? ' (nombre : ' + rp.count + ')' : rp.for_each !== undefined ? ' (pour chaque élément)' : rp.while ? ' tant que…' : rp.until ? ' jusqu\u2019à…' : ''}`;
        if (rp.while) n.cl = condLines(rp.while, p + '/repeat/while'); else if (rp.until) n.cl = condLines(rp.until, p + '/repeat/until');
        n.lanes = [['x', 'Corps', seq(a.repeat.sequence, p + '/repeat/sequence')]]; n.take = 'x';
      } else if (a.parallel) {
        n.kind = 'par'; n.take = 'all'; n.lanes = arr(a.parallel).map((b, k) => [String(k), `Branche ${k + 1}`, b.sequence ? seq(b.sequence, `${p}/parallel/${k}/sequence`) : [node(b, `${p}/parallel/${k}`)]]);
      } else if (a.sequence) {
        n.kind = 'par'; n.take = 'all'; n.lanes = [['0', 'Séquence', seq(a.sequence, p + '/sequence')]];
      } else n.kind = 'leaf';
      if ((a.condition || a.and || a.or || a.not) && !a.if) { n.cl = condOne(a, p, 0); const okc = n.cl[0].ok; n.t = okc === false ? 'Condition non remplie : arrêt' : 'Condition'; n.condFail = okc === false; if (okc === false) n.err = n.err || ''; }
      if (a.enabled === false) { n.disabled = true; n.t += ' (désactivée)'; }
      if (a.continue_on_error && n.err) n.ignored = true;
      return n;
    };
    const trig = arr(cfg.triggers || cfg.trigger);
    const conds = arr(cfg.conditions || cfg.condition);
    const acts = isScript ? arr(cfg.sequence) : arr(cfg.actions || cfg.action);
    const base = isScript ? 'sequence' : 'action';
    const tNode = Object.keys(T).find((k) => k.startsWith('trigger/'));
    const condNodes = condLines(conds, 'condition').map((l) => ({ p: l.p, ran: l.ok !== null, ok: l.ok, t: l.text, d: l.found !== '' ? `trouvé : ${l.found}` : '', depth: l.depth, ts: l.ts, err: errOf(l.p), res: res(l.p), a: l.a }));
    return { trig: tNode ? { p: tNode, ...this._trigger({ ...T[tNode][0], timestamp: T[tNode][0].timestamp }, trig[Number(tNode.split('/')[1])]), ts: ts(tNode), res: T[tNode][0].changed_variables && T[tNode][0].changed_variables.trigger } : null, conds: condNodes, acts: seq(acts, base), T };
  }

  /* ---------- rendu ---------- */
  _leaves(list, out) {
    for (const n of list) {
      if (n.kind === 'leaf') { if (n.ran) out.push(n); }
      else { if (n.ran) out.push(n); for (const l of n.lanes || []) this._leaves(l[2], out); }
    }
    return out;
  }
  _notif(a, r) {
    /* notification : où elle va et avec quels paramètres */
    const svc = String(a.action || a.service); const [dom, name] = svc.split('.');
    const sd = (r && r.params && r.params.service_data) || a.data || {};
    const tgEnt = arr((r && r.params && r.params.target && r.params.target.entity_id) || (a.target && a.target.entity_id));
    const rawT = arr(sd.target ?? (a.data && a.data.target));
    const nums = rawT.filter((x) => /^\d{15,20}$/.test(String(x)));
    const slug = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    let icon = 'mdi:bell-outline', cls = 'a', label = '', sub = '', kind = 'Notification';
    if (name && name.startsWith('mobile_app_')) {
      const key = name.slice(11);
      const dev = Object.values((this._hass && this._hass.devices) || {}).find((d) => slug(d.name) === key || slug(d.name_by_user) === key);
      icon = 'mdi:cellphone'; cls = 'b'; label = `Appli mobile · ${dev ? dev.name_by_user || dev.name : key.replace(/_/g, ' ')}`;
    } else if (dom === 'persistent_notification' || name === 'persistent_notification') {
      icon = 'mdi:bell-ring-outline'; cls = 'a'; label = 'Cloche de Home Assistant (panneau de notifications)';
    } else if (name === 'send_message' && tgEnt.length) {
      icon = 'mdi:message-text-outline'; cls = 'p'; label = tgEnt.map((e) => this._name(e)).join(', '); sub = 'via une entité de notification';
    } else if (dom === 'tts') {
      icon = 'mdi:bullhorn-outline'; cls = 'v'; kind = 'Annonce vocale'; label = `Voix · ${arr(sd.media_player_entity_id).map((e) => this._name(e)).join(', ') || tgEnt.map((e) => this._name(e)).join(', ') || name}`;
    } else if (dom === 'assist_satellite') {
      icon = 'mdi:bullhorn-outline'; cls = 'v'; kind = 'Annonce vocale'; label = `Assistant · ${tgEnt.map((e) => this._name(e)).join(', ') || 'satellite'}`;
    } else if (nums.length) {
      icon = 'mdi:message-text-outline'; cls = 'p'; label = `Discord · service « ${name} »`; sub = `salon n° …${String(nums[0]).slice(-4)}${nums.length > 1 ? ` (+${nums.length - 1})` : ''}`;
    } else if (name === 'notify') { icon = 'mdi:bell-outline'; cls = 'a'; label = 'Toutes les cibles « notify »'; }
    else { label = `Service « ${name || svc} »`; if (rawT.length) sub = `cible : ${rawT.join(', ')}`; }
    const L = { priority: 'Priorité', ttl: 'Durée de vie', channel: 'Canal', importance: 'Importance', tag: 'Étiquette', sticky: 'Persistante', persistent: 'Persistante', group: 'Groupe', color: 'Couleur', image: 'Image', clickAction: 'Au toucher', url: 'Lien', uri: 'Lien', timeout: 'Expire après', visibility: 'Visibilité', subject: 'Sujet', subtitle: 'Sous-titre', notification_icon: 'Icône', alert_once: 'Une seule alerte', vibrationPattern: 'Vibration', ledColor: 'Voyant', media_stream: 'Volume' };
    const data = mask(sd.data || {}); const chips = [];
    const fv = (v) => (v === true ? 'oui' : v === false ? 'non' : Array.isArray(v) ? `${v.length}` : typeof v === 'object' && v ? JSON.stringify(v).slice(0, 40) : String(v).slice(0, 40));
    for (const [k, v] of Object.entries(data)) {
      if (k === 'actions') chips.push(['Boutons', `${arr(v).length}${arr(v).length ? ' (' + arr(v).map((x) => x.title || x.action).filter(Boolean).slice(0, 3).join(', ') + ')' : ''}`]);
      else if (k === 'push' && v && typeof v === 'object') for (const [pk, pv] of Object.entries(v)) chips.push([pk.replace(/-/g, ' '), fv(pv)]);
      else if (k === 'embed' || k === 'embeds') chips.push(['Encadré Discord', 'oui']);
      else if (k === 'images') chips.push(['Images', `${arr(v).length}`]);
      else if (k === 'urls') chips.push(['Liens', `${arr(v).length}`]);
      else chips.push([L[k] || k, fv(v)]);
    }
    if (sd.title) chips.unshift(['Titre', String(sd.title)]);
    return { kind, icon, cls, label, sub, message: sd.message !== undefined ? String(sd.message) : '', chips: chips.filter((c) => c[0] !== 'Titre'), title: sd.title ? String(sd.title) : '' };
  }
  _notifHtml(n) {
    const x = n.notif; const du = n.disabled ? 'désactivée' : n.ran ? this._dur(n.dur || 0) : 'non exécutée';
    return `<div class="nt"><div class="nth"><ha-icon icon="${x.icon}"></ha-icon><b>${esc(x.kind)}</b></div>
      <div class="ntd ${x.cls}"><span class="ntk">Envoyée à</span><span class="ntv">${esc(x.label)}</span>${x.sub ? `<span class="nts">${esc(x.sub)}</span>` : ''}</div>
      ${x.title ? `<div class="ntt">${esc(x.title)}</div>` : ''}${x.message ? `<div class="ntm">${esc(x.message)}</div>` : ''}
      ${x.chips.length ? `<div class="ntc">${x.chips.map(([k, v]) => `<span><i>${esc(k)}</i> ${esc(v)}</span>`).join('')}</div>` : ''}</div>`;
  }
  _tag(n) {
    if (!n.ran) return '';
    const w = n.res && n.res.wait;
    let t = '';
    if (n.wait && w) t = w.completed === false || (w.completed === undefined && w.trigger === null && w.remaining === 0) ? '<small style="color:var(--r)">⏱ temps écoulé : l\u2019attente a expiré</small>' : '<small style="color:var(--v)">⏱ terminée avant la fin (événement reçu)</small>';
    else if (n.wait && n.res && n.res.done) t = '<small>⏱ attente terminée normalement</small>';
    if (n.slow) t += '<small style="color:var(--a)">⚠ lente (plus de 3 s)</small>';
    if (n.ignored) t += '<small style="color:var(--a)">⚠ erreur ignorée (la suite a continué)</small>';
    if (n.running) t += '<small style="color:var(--b)">⏳ en cours ou bloquée ici…</small>';
    return t;
  }
  _who(tr, tree) {
    const c = tr.context || {}; const t = tree.trig && tree.trig.res;
    const person = (uid) => { if (!uid) return null; const p = Object.values(this._hass.states).find((x) => x.entity_id.startsWith('person.') && x.attributes.user_id === uid); return p ? p.attributes.friendly_name : 'un utilisateur'; };
    const u = person(c.user_id); if (u) return `${u} (lancement manuel)`;
    const tc = t && t.to_state && t.to_state.context;
    const u2 = person(tc && tc.user_id);
    if (t && t.entity_id) {
      if (u2) return `Changement de « ${this._name(t.entity_id)} » fait par ${u2}`;
      if (tc && tc.parent_id) return `Changement de « ${this._name(t.entity_id)} » provoqué par une autre automatisation ou un service`;
      return `Changement de « ${this._name(t.entity_id)} » (appareil ou intégration)`;
    }
    const p = t && (t.platform || t.trigger);
    if (p === 'time' || p === 'time_pattern' || p === 'sun') return 'Heure planifiée';
    if (p === 'homeassistant') return 'Démarrage ou arrêt de HA';
    if (p === 'event') return 'Un événement';
    return 'Lancement manuel ou par un service / script';
  }
  _depth(list) {
    /* nombre d'embranchements imbriqués réellement dessinés avec une colonne latérale */
    let m = 0;
    for (const n of list || []) {
      if (!n.lanes || !n.ran) continue;
      const taken = n.lanes.filter((l) => n.take === l[0] || n.take === 'all');
      const side = taken.length && taken.length < n.lanes.length ? 1 : 0;
      m = Math.max(m, side + Math.max(0, ...taken.map((l) => this._depth(l[2]))));
    }
    return m;
  }
  _condHtml(cl) {
    if (!cl || !cl.length) return '';
    return '<div class="cls">' + cl.map((c) => `<div class="cl ${c.ok === null ? 'na' : c.ok ? 'ok' : 'ko'}" style="margin-left:${c.depth * 12}px"><b>${c.ok === null ? '–' : c.ok ? '✓' : '✕'}</b><span>${esc(c.text)}${c.found !== '' && c.found !== undefined ? `<i>trouvé : ${esc(c.found)}</i>` : ''}</span></div>`).join('') + '</div>';
  }
  _stepHtml(n, ctx) {
    const open = this._open.has(n.p);
    const cls = ['mini'];
    if (this._cur === n.p) cls.push('cur');
    if (!n.ran || n.disabled) cls.push('sk'); else {
      if (n.condFail) cls.push('bad');
      if (n.err && !n.ignored) cls.push('bad'); if (n.wait) cls.push('wait'); if (n.slow) cls.push('slow'); if (open) cls.push('sel');
    }
    const du = n.disabled ? 'désactivée' : n.ran ? this._dur(n.dur || 0) : 'non exécuté';
    let h = `<div class="${cls.join(' ')}" data-p="${esc(n.p)}"><div class="n">${n.notif ? this._notifHtml(n) : `${n.err ? '✕ ' : ''}${esc(n.t)}${n.d ? `<small>${esc(n.d)}</small>` : ''}${n.vals ? `<small>→ ${esc(n.vals)}</small>` : ''}`}${n.notif && n.err ? `<small style="color:var(--r)">✕ ${esc(n.err)}</small>` : ''}${this._tag(n)}${n.cl ? this._condHtml(n.cl) : ''}${n.err ? `<small>${esc(n.err)}</small>` : ''}</div><span class="du">${du}</span></div>`;
    if (open && n.ran) h += `<div class="detail"><b>${esc(n.t)}</b><pre>${esc(JSON.stringify(mask(n.res ?? n.a), null, 1))}</pre></div>`;
    return h;
  }
  _seqHtml(list) {
    return list.map((n) => {
      if (n.kind === 'leaf') return this._stepHtml(n);
      let h = '';
      if (n.ran) h += this._stepHtml({ ...n, t: n.kind === 'if' ? `⑂ ${n.take === 'then' ? 'Si → vrai' : 'Si → faux'}` : n.kind === 'choose' ? `⑂ ${n.take === 'default' ? 'Choix : par défaut' : 'Choix : option ' + (+n.take + 1)}` : n.t, a: n.a, cl: n.cl });
      else h += this._stepHtml({ ...n, t: n.kind === 'if' ? '⑂ Si …' : n.t, cl: n.cl });
      const lanes = n.lanes || [];
      const isTaken = (key) => n.ran && (n.take === key || n.take === 'all');
      const taken = lanes.filter((l) => isTaken(l[0]));
      const other = lanes.filter((l) => !isTaken(l[0]));
      const ghost = (kids) => kids.map((k) => `<div class="gh">${esc(k.t.replace(/^⑂ /, ''))}</div>`).join('');
      const takenHtml = taken.map(([key, label, kids, lc]) => `<div class="lane take"><h4>${esc(label)} ✓${n.kind === 'if' || n.kind === 'choose' ? ' pris' : ''}</h4>${this._condHtml(lc)}${this._seqHtml(kids)}</div>`).join('');
      const otherHtml = other.map(([key, label, kids, lc]) => `<div class="hatch col"><b>${esc(label)}</b><span>${n.ran ? 'non pris' : 'non atteint'}</span>${(lc || []).map((c) => `<div class="gh">${esc(c.text)}</div>`).join('')}${ghost(kids)}</div>`).join('');
      if (taken.length && other.length) {
        const thenFirst = lanes[0] && !isTaken(lanes[0][0]);
        h += `<div class="fork${thenFirst ? ' lf' : ''}">${thenFirst ? `<div class="oc">${otherHtml}</div>${takenHtml}` : `${takenHtml}<div class="oc">${otherHtml}</div>`}</div>`;
      } else h += takenHtml || (other.length ? `<div class="fork lf${n.ran ? ' nb' : ''}"><div class="oc">${otherHtml}</div><div></div></div>` : '');
      return h;
    }).map((h, i) => (i ? `<div class="arrow sm${list[i].ran ? '' : ' g'}"></div>` : '') + h).join('');
  }
  _vis() {
    const f = this._filter || 'all';
    return this._runs.filter((r) => f === 'all' || (f === 'err' && (r.script_execution === 'error' || r.script_execution === 'failed_unknown_error' || r.error)) || (f === 'cond' && r.script_execution === 'failed_conditions') || (f === 'ok' && r.script_execution === 'finished'));
  }
  _selectHtml() {
    if (!this._hass) return '';
    const mk = (dom) => Object.values(this._hass.states).filter((s) => s.entity_id.startsWith(dom + '.')).sort((a, b) => (a.attributes.friendly_name || a.entity_id).localeCompare(b.attributes.friendly_name || b.entity_id, 'fr'))
      .map((s) => `<option value="${esc(s.entity_id)}"${s.entity_id === this._entity ? ' selected' : ''}>${esc(s.attributes.friendly_name || s.entity_id)}</option>`).join('');
    return `<select id="sel"><option value=""${this._entity ? '' : ' selected'}>Choisir une automatisation ou un script…</option><optgroup label="Automatisations">${mk('automation')}</optgroup><optgroup label="Scripts">${mk('script')}</optgroup></select>`;
  }
  _render() {
    if (!this.shadowRoot) return;
    const title = (this._config && this._config.title) || 'Trace';
    let body = '';
    const tr = this._trace;
    if (!this._hass) body = '<div class="empty">Chargement…</div>';
    else if (!this._entity) body = '<div class="empty">Choisis une automatisation ou un script dans la liste.</div>';
    else if (this._loading) body = '<div class="empty">Lecture des traces…</div>';
    else if (this._err) body = `<div class="eb"><div class="t">✕ ${esc(this._err)}</div></div>`;
    else if (!this._runs.length) body = '<div class="empty">Aucune trace : jamais déclenchée depuis le dernier redémarrage, ou traces désactivées.</div>';
    else if (tr) body = this._body(tr);
    const vis = this._vis();
    const chips = vis.map((r) => {
      const i = this._runs.indexOf(r);
      const st = STATUS[r.script_execution] || ['', 'gr']; const cls = st[1] === 'gr' || st[1] === 'info' ? '' : st[1];
      return `<div class="chip${r.run_id === this._runId ? ' on' : ''}" data-run="${esc(r.run_id)}"><i class="${cls}"></i>${this._hm(r.timestamp.start).slice(0, 5)}<br>#${i + 1}</div>`;
    }).join('');
    const _sc = this.shadowRoot.querySelector('.tblw'); const _st = _sc ? _sc.scrollTop : 0;
    const _hs0 = this.shadowRoot.querySelector('.hs'); const _hl = _hs0 ? _hs0.scrollLeft : 0;
    const _h0 = this.offsetHeight; if (_h0) this.style.minHeight = _h0 + 'px';
    this.shadowRoot.innerHTML = this._ren(`<style>${STYLE}</style><ha-card><div class="c">
      <div class="top"><h3>${esc(title)}</h3><button class="btn" id="cp">📋</button><button class="btn" id="rf">↻</button></div>
      <div class="top">${this._selectHtml()}</div>
      ${this._runs.length ? `<div class="chips" style="margin-bottom:6px">${[['all', 'Toutes'], ['err', 'Erreurs'], ['cond', 'Cond. refusée'], ['ok', 'Réussies']].map(([k, l]) => `<div class="chip${(this._filter || 'all') === k ? ' on' : ''}" data-f="${k}">${l}</div>`).join('')}</div>` : ''}
      ${chips ? `<div class="chips">${chips}</div>` : this._runs.length ? '<div class="empty">Aucune exécution ne correspond à ce filtre.</div>' : ''}${vis.length || !this._runs.length ? body : ''}</div></ha-card>`);
    const sr = this.shadowRoot;
    sr.getElementById('sel')?.addEventListener('change', (e) => { this._entity = e.target.value || null; if (this._entity) localStorage.setItem('trace-auto-card:entity', this._entity); this._runs = []; this._trace = null; this._runId = null; this._loadRuns(); });
    sr.getElementById('rf').addEventListener('click', () => this._loadRuns(true));
    sr.getElementById('cp').addEventListener('click', async (e) => {
      const b = e.currentTarget; const txt = this._summary || 'Aucune trace chargée';
      try { await navigator.clipboard.writeText(txt); } catch (x) { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (y) {} ta.remove(); }
      b.textContent = '✓'; setTimeout(() => { b.textContent = '📋'; }, 1500);
    });
    sr.querySelectorAll('[data-f]').forEach((f) => f.addEventListener('click', () => { this._filter = f.dataset.f; const v = this._vis(); if (v.length && !v.find((r) => r.run_id === this._runId)) { this._runId = v[0].run_id; this._trace = null; this._loading = true; this._render(); this._loadTrace().then(() => { this._loading = false; this._render(); }); } else this._render(); }));
    sr.querySelectorAll('.chip[data-run]').forEach((c) => c.addEventListener('click', async () => { this._runId = c.dataset.run; this._trace = null; this._loading = true; this._render(); await this._loadTrace(); this._loading = false; this._render(); }));
    sr.querySelectorAll('.mini[data-p]').forEach((m) => m.addEventListener('click', () => { const p = m.dataset.p; if (m.classList.contains('sk')) return; this._open.has(p) ? this._open.delete(p) : this._open.add(p); this._sel = p; this._render(); }));
    const hs = sr.querySelector('.hs');
    if (hs) requestAnimationFrame(() => { const h = sr.querySelector('.hint'); if (h) h.hidden = !(hs.scrollWidth > hs.clientWidth + 4); });
    const _nsc = sr.querySelector('.tblw'); if (_nsc) _nsc.scrollTop = _st;
    const _hs1 = sr.querySelector('.hs'); if (_hs1 && _hl) _hs1.scrollLeft = _hl;
    const _fix = () => { const t = this.shadowRoot && this.shadowRoot.querySelector('.tblw'); if (t && _st && Math.abs(t.scrollTop - _st) > 2) t.scrollTop = _st; };
    requestAnimationFrame(() => { _fix(); requestAnimationFrame(() => { _fix(); this.style.minHeight = ''; }); });
    setTimeout(_fix, 120);
    sr.querySelectorAll('[data-tf]').forEach((f) => f.addEventListener('click', () => { this._tf = f.dataset.tf; this._render(); }));
    sr.querySelectorAll('.tr[data-sel]').forEach((r) => r.addEventListener('click', () => { this._sel = r.dataset.sel; this._render(); }));
  }
  _body(tr) {
    const run = this._runs.find((r) => r.run_id === this._runId) || {};
    const t0 = new Date(tr.timestamp.start).getTime();
    const t1 = new Date(tr.timestamp.finish || Date.now()).getTime();
    const total = Math.max((t1 - t0) / 1000, 0.001);
    const tree = this._build(tr);
    const all = [];
    if (tree.trig) all.push(tree.trig);
    tree.conds.filter((c) => c.ran && c.depth === 0).forEach((c) => all.push(c));
    this._leaves(tree.acts, all);
    all.sort((a, b) => a.ts - b.ts);
    if (tr.script_execution === 'running' || run.script_execution === 'running') { const lastN = all[all.length - 1]; if (lastN) lastN.running = true; }
    all.forEach((n, i) => { const nx = all.slice(i + 1).find((m) => m.ts > n.ts); n.dur = ((nx ? nx.ts : t1) - n.ts) / 1000; n.slow = n.dur > 3 && !n.wait; });
    const walk = (l) => l.forEach((n) => { if (!n.dur && n.ran) { const kids = []; this._leaves(n.lanes ? n.lanes.flatMap((x) => x[2]) : [], kids); n.dur = kids.reduce((s, k) => s + (k.dur || 0), 0); } (n.lanes || []).forEach((x) => walk(x[2])); });
    walk(tree.acts);
    const st = STATUS[tr.script_execution] || [tr.script_execution || '', 'gr'];
    const failedStep0 = all.find((n) => n.err && !n.ignored);
    const firstAct = all.find((n) => n.p.startsWith('action') || n.p.startsWith('sequence'));
    this._cur = (this._sel && all.find((n) => n.p === this._sel) && this._sel) || (failedStep0 && failedStep0.p) || (firstAct && firstAct.p) || (tree.trig && tree.trig.p);
    const failedStep = all.find((n) => n.err && !n.ignored);
    const waitS = all.filter((n) => n.wait).reduce((s, n) => s + n.dur, 0);
    // frise
    const segs = [];
    for (const n of all) {
      const c = n.err ? 'rd' : n.wait ? 'am' : n === tree.trig || n.p.startsWith('condition') ? 'bl' : 'gn';
      const w = Math.max((n.dur / total) * 100, 0);
      const last = segs[segs.length - 1];
      if (last && last.c === c && last.w < 4 && w < 4) { last.w += w; last.n++; } else segs.push({ c, w, n: 1, lab: n.wait ? n.t : '' });
    }
    const sum = segs.reduce((s, x) => s + x.w, 0) || 1;
    const axis = segs.map((s) => `<div class="seg ${s.c}" style="flex:${Math.max(s.w / sum * 100, 1.2)} 1 0">${s.w > 18 ? esc(s.lab || (s.c === 'rd' ? '✕' : '')) : s.c === 'rd' ? '✕' : ''}</div>`).join('');
    const cfgM = tr.config || {};
    const MODES = { single: 'unique', restart: 'redémarre', queued: 'file d\u2019attente', parallel: 'parallèle' };
    const stt = this._hass.states[this._entity];
    const modeTxt = `Mode ${MODES[cfgM.mode || 'single'] || cfgM.mode}${cfgM.max && cfgM.mode !== 'single' && cfgM.mode !== 'restart' ? ' (max ' + cfgM.max + ')' : ''}${stt && stt.attributes.current !== undefined ? ' · en cours : ' + stt.attributes.current : ''}`;
    const who = this._who(tr, tree);
    let ws = who.match(/^Changement de « (.*?) »(?: fait par (.*))?/);
    const whoS = ws ? `🔔 ${ws[1]}${ws[2] ? ' · ' + ws[2] : ''}` : /lancement manuel/.test(who) ? `👤 ${who.replace(' (lancement manuel)', '')}` : who === 'Heure planifiée' ? '🕐 Planifié' : '▶ Manuel / service';
    const mm = { single: 'unique', restart: 'redémarre', queued: 'file', parallel: 'parallèle' }[cfgM.mode || 'single'] || cfgM.mode;
    const pills = `<span class="pl">${esc(whoS)}</span><span class="pl">⚙ ${esc(mm)}${cfgM.max && (cfgM.mode === 'queued' || cfgM.mode === 'parallel') ? ' · max ' + cfgM.max : ''}</span>`;
    const head = `<div class="hd"><div><b>${esc(this._pname(this._entity))}</b><div class="sub">${esc(this._when(tr.timestamp.start))}</div></div><span class="badge ${st[1]}">${esc(st[0])}</span></div><div class="pls">${pills}</div>`;
    const tiles = `<div class="tiles"><div class="tile"><b>${this._dur(total)}</b><span>durée</span></div><div class="tile"><b>${all.filter((n) => n.kind === 'leaf' || !n.kind).length}</b><span>étapes</span></div><div class="tile"><b style="color:var(--a)">${total > 1 ? Math.round((waitS / total) * 100) : 0} %</b><span>en attente</span></div></div>`;
    const frise = `<div class="sec">Temps écoulé</div><div class="axis">${axis}</div><div class="ticks"><span>${this._hm(tr.timestamp.start)}</span><span>${this._hm(tr.timestamp.finish || tr.timestamp.start)}</span></div>`;
    let flow = '';
    if (tree.trig) {
      flow += `<div class="sec">Chemin pris</div><div class="node" style="--col:var(--b)" data-p="${esc(tree.trig.p)}"><div class="t">▶ ${esc(tree.trig.t)}</div><div class="d">${this._hm(tr.timestamp.start)}${tree.trig.d ? ' · ' + esc(tree.trig.d) : ''}</div></div><div class="arrow"></div>`;
    } else flow += `<div class="sec">Chemin pris</div><div class="node" style="--col:var(--b)"><div class="t">▶ ${esc(this._plain(who))}</div><div class="d">${this._hm(tr.timestamp.start)} · sans déclencheur (lancement direct)</div></div><div class="arrow"></div>`;
    for (const c of tree.conds) {
      const ok = c.ok; const col = !c.ran ? 'var(--g)' : ok ? 'var(--p)' : 'var(--r)';
      const ind = c.depth ? `margin-left:${c.depth * 14}px;` : '';
      flow += `<div class="node" style="--col:${col};${ind}${c.depth ? 'text-align:left;padding:5px 10px;' : ''}"><div class="t">${c.ran ? (ok ? '✓' : '✕') : '–'} ${esc(c.t)}</div>${c.d ? `<div class="d">${esc(c.d)}</div>` : ''}</div><div class="arrow${c.ran && ok ? '' : ' g'}" style="${c.depth ? 'height:6px' : ''}"></div>`;
    }
    flow += this._seqHtml(tree.acts);
    flow += `<div class="arrow"></div><div class="node" style="--col:var(--${st[1] === 'err' ? 'r' : 'v'})"><div class="t">🏁 Fin · ${this._hm(tr.timestamp.finish || tr.timestamp.start)}</div></div>`;
    let errBox = '';
    const condStop = all.find((n) => n.condFail);
    const eMsg = tr.error || (failedStep && failedStep.err);
    if (eMsg) errBox = `<div class="eb"><div class="t">✕ ${esc(eMsg)}</div><div class="d">${failedStep ? 'Étape : ' + esc(failedStep.t) : ''}</div></div>`;
    else if (condStop) errBox = `<div class="eb"><div class="t">Une condition dans les actions a arrêté la suite</div>${(condStop.cl || []).filter((c) => c.ok === false).map((c) => `<div class="d">✕ ${esc(c.text)}${c.found ? ' · trouvé : ' + esc(c.found) : ''}</div>`).join('')}</div>`;
    else if (run.script_execution === 'failed_single') errBox = '<div class="eb"><div class="t">Refusée : une exécution était déjà en cours</div><div class="d">Mode « unique » : la nouvelle a été ignorée.</div></div>';
    else if (run.script_execution === 'failed_max_runs') errBox = '<div class="eb"><div class="t">Refusée : trop d\u2019exécutions en même temps</div><div class="d">La limite « max » du mode a été atteinte.</div></div>';
    else if (run.script_execution === 'failed_conditions') {
      const bad = tree.conds.filter((c) => c.ran && c.ok === false && !tree.conds.some((k) => k.depth > c.depth && k.p.startsWith(c.p + '/') && k.ok === false));
      errBox = `<div class="eb"><div class="t">Rien n\u2019a été exécuté : condition non remplie</div>${bad.map((c) => `<div class="d">✕ ${esc(c.t)}${c.d ? ' · ' + esc(c.d) : ''}</div>`).join('')}</div>`;
    }
    const L = [`${this._pname(this._entity)} · ${this._when(tr.timestamp.start)} · ${this._dur(total)} · ${st[0]}`, `Lancé par : ${who}`, modeTxt];
    if (eMsg) L.push(`ERREUR : ${eMsg}`);
    if (tree.trig) L.push(`Déclencheur : ${tree.trig.t}`);
    tree.conds.forEach((c) => L.push(`Condition ${c.ran ? (c.ok ? 'OK' : 'REFUSÉE') : 'non évaluée'} : ${c.t}${c.d ? ' (' + c.d + ')' : ''}`));
    all.filter((n) => n.p.startsWith('action') || n.p.startsWith('sequence')).forEach((n) => L.push(`- ${n.t}${n.d ? ' [' + n.d + ']' : ''}${n.vals ? ' → ' + n.vals : ''} · ${this._dur(n.dur || 0)}${n.err ? ' · ERREUR : ' + n.err : ''}`));
    this._summary = this._plain(L.join('\n'));
    const fmt = (o) => { let j = JSON.stringify(mask(o), (k, v) => (k === 'device_trackers' || k === 'persons' ? undefined : v), 1) || ''; return j.length > 4000 ? j.slice(0, 4000) + '\n…' : j; };
    const tms = (ts) => { const d = new Date(ts); return this._hm(d.toISOString()) + ',' + String(d.getMilliseconds()).padStart(3, '0').slice(0, 1); };
    const dm = this._durMap(tr);
    const pv = this._prev && this._prev.rid === this._runId ? this._prev : null;
    const cmp = (n) => { if (!pv || n.wait) return null; const a = dm[n.p]; const b = pv.dm[n.p]; if (a === undefined || b === undefined) return null; const d = a - b; return Math.abs(d) >= 1 && Math.abs(d) >= 0.5 * Math.max(b, 0.2) ? { d, b } : null; };
    const cmpTxt = (c) => (c ? `${c.d > 0 ? '▲ +' : '▼ −'}${this._dur(Math.abs(c.d))} vs précédente (${this._dur(c.b)})` : '');
    const typ = (n) => (n === tree.trig ? 'trig' : (n.p.startsWith('condition') || n.cl || n.condFail) ? 'cond' : 'act');
    const TF = [['all', 'Tout', () => true], ['act', 'Actions', (n) => typ(n) === 'act'], ['cond', 'Conditions', (n) => typ(n) === 'cond'], ['slow', 'Lentes / erreurs', (n) => n.slow || n.err || n.condFail || (cmp(n) && cmp(n).d > 0)]];
    const tf = TF.find((x) => x[0] === (this._tf || 'all')) || TF[0];
    const tfChips = `<div class="chips" style="margin:0 0 6px">${TF.map(([k, l, f]) => `<div class="chip${tf[0] === k ? ' on' : ''}" data-tf="${k}">${l} (${all.filter(f).length})</div>`).join('')}</div>`;
    const rows = all.filter(tf[2]).map((n) => { const c = cmp(n); return `<div class="tr${n.err ? ' bad' : ''}${n.p === this._cur ? ' cur' : ''}" data-sel="${esc(n.p)}"><span class="m">${tms(n.ts)}</span><span class="m">${this._dur(n.dur || 0)}</span><span>${esc(n.t)}${n.d ? `<small>${esc(n.d)}</small>` : ''}${n.vals ? `<small>→ ${esc(n.vals)}</small>` : ''}${n.err ? `<small>${esc(n.err)}</small>` : ''}${c ? `<small class="${c.d > 0 ? 'sl' : 'fa'}">${cmpTxt(c)}</small>` : ''}</span><span>${n.err ? '✕' : '✓'}</span></div>`; }).join('') || '<div class="tr"><span></span><span></span><span class="d">Aucune étape dans ce filtre.</span><span></span></div>';
    const cur = all.find((n) => n.p === this._cur);
    const trigVars = tree.trig && tree.trig.res;
    // historique des entités ciblées (avant / après)
    this._ensureHist(all, t0, t1);
    const H = this._hist && this._hist.key === this._runId ? this._hist : null;
    const hd = H && H.data;
    const entRow = (e, b, a) => `<div class="ec"><span>${esc(this._name(e))}</span><span>${esc(this._fs(e, b))} → <b>${esc(this._fs(e, a))}</b></span></div>`;
    let entBox = '';
    if (H && H.ents.length) {
      if (!hd) entBox = '<div class="pan"><h4>Entités modifiées</h4><div class="d">Lecture de l\u2019historique…</div></div>';
      else if (H.err) entBox = '<div class="pan"><h4>Entités modifiées</h4><div class="d">Historique indisponible.</div></div>';
      else {
        const ch = H.ents.filter((e) => { const b = this._stAt(e, t0); const a = this._stAt(e, t1 + 3000); return b !== null && a !== null && b !== a; });
        const rest = H.ents.length - ch.length;
        entBox = `<div class="pan"><h4>Entités modifiées</h4>${ch.length ? ch.map((e) => entRow(e, this._stAt(e, t0), this._stAt(e, t1 + 3000))).join('') : '<div class="d">Aucune entité ciblée n\u2019a changé d\u2019état.</div>'}${ch.length && rest ? `<div class="d" style="margin-top:4px">${rest} autre${rest > 1 ? 's' : ''} ciblée${rest > 1 ? 's' : ''}, état inchangé.</div>` : ''}<div class="d" style="margin-top:4px">Entités ciblées directement par les actions (pas les pièces ni les appareils).</div></div>`;
      }
    }
    let stepEnt = '';
    if (cur && hd && !H.err) {
      const es = this._stepEnts(cur);
      if (es.length) { const w = Math.min(Math.max(cur.dur || 0, 0.5), 5) * 1000 + 500; const chg = es.slice(0, 12).map((e) => [e, this._stAt(e, cur.ts - 20), this._stAt(e, cur.ts + w)]).filter(([, b, a]) => b !== null && a !== null && b !== a); stepEnt = `<div class="k">Ce qui a changé (avant → après)</div>${chg.length ? chg.map(([e, b, a]) => entRow(e, b, a)).join('') : '<div class="d">Aucune entité ciblée n\u2019a changé d\u2019état pendant cette étape.</div>'}`; }
    }
    let cvBox = '';
    if (cur) { const raw = tr.trace && tr.trace[cur.p] && tr.trace[cur.p][0] && tr.trace[cur.p][0].changed_variables; const cv = raw ? Object.fromEntries(Object.entries(raw).filter(([k]) => k !== 'context' && k !== 'trigger')) : null; if (cv && Object.keys(cv).length) cvBox = `<div class="k">Variables modifiées par l\u2019étape</div><pre>${esc(fmt(cv))}</pre>`; }
    const curC = cur ? cmp(cur) : null;
    const pan = `<div class="sec">Étapes dans l\u2019ordre</div>${tfChips}${pv ? `<div class="tcmp">Total ${this._dur(total)} · trace précédente ${this._dur(pv.total)}</div>` : ''}<div class="tblw"><div class="tbl"><div class="tr h"><span>Heure</span><span>Durée</span><span>Étape</span><span></span></div>${rows}</div></div>
      ${cur ? `<div class="pan"><h4>${esc(cur.t)}</h4><div class="d">${cur.d ? esc(cur.d) + ' · ' : ''}début ${tms(cur.ts)} · durée ${this._dur(cur.dur || 0)}${curC ? ` · <b style="color:var(--${curC.d > 0 ? 'a' : 'v'})">${cmpTxt(curC)}</b>` : ''} · chemin <code>${esc(cur.p)}</code></div>${cur.err ? `<div class="k">Erreur</div><pre>${esc(cur.err)}</pre>` : ''}${cur.cl ? `<div class="k">Conditions</div>${this._condHtml(cur.cl)}` : ''}${stepEnt}${cvBox}<div class="k">Résultat brut</div><pre>${esc(fmt(cur.res ?? cur.a))}</pre><div class="k">Configuration de l\u2019étape</div><pre>${esc(fmt(cur.a || {}))}</pre></div>` : ''}
      ${trigVars ? `<div class="pan"><h4>Variables du déclencheur</h4><pre>${esc(fmt(trigVars))}</pre></div>` : ''}`;
    return head + tiles + frise + errBox + `<div class="grid"><div class="main"><div class="hs"><div class="hsi" style="min-width:calc(100% + ${Math.max(0, this._depth(tree.acts) - 1) * (Number((this._config || {}).largeur_embranchement) || 100)}px)">${flow}</div></div><div class="hint" hidden>↔ Glisse vers la droite pour voir tout le schéma</div></div><div class="side">${pan}</div></div>`;
  }
}
customElements.define('trace-automation-card', TraceAutomationCard);

class TraceAutomationCardEditor extends HTMLElement {
  setConfig(c) { this._c = c; this._draw(); }
  set hass(h) { this._h = h; this._draw(); }
  _draw() {
    if (!this._h || !this._c) return;
    if (!this._f) {
      this._f = document.createElement('ha-form');
      this._f.computeLabel = (s) => ({ entity: 'Automatisation ou script par défaut (facultatif)', title: 'Titre', largeur_embranchement: 'Largeur ajoutée par embranchement imbriqué (px, 100 par défaut)' }[s.name]);
      this._f.addEventListener('value-changed', (e) => this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: e.detail.value }, bubbles: true, composed: true })));
      this.appendChild(this._f);
    }
    this._f.hass = this._h; this._f.data = this._c;
    this._f.schema = [{ name: 'title', selector: { text: {} } }, { name: 'entity', selector: { entity: { filter: [{ domain: ['automation', 'script'] }] } } }, { name: 'largeur_embranchement', selector: { number: { min: 0, max: 300, step: 10, mode: 'box', unit_of_measurement: 'px' } } }];
  }
}
customElements.define('trace-automation-card-editor', TraceAutomationCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'trace-automation-card', name: 'Trace d\u2019automatisation', description: 'Chemin pris, durées et erreurs d\u2019une automatisation ou d\u2019un script, avec sélecteur intégré.' });

})();

/* ===== trajet-train-card.js ===== */
(() => {
/*
 * trajet-train-card — « Mon trajet » : position GPS du téléphone sur la carte pendant un trajet en train,
 * comparée aux horaires prévus (écart en minutes), prochaine gare, vitesse et distance restante.
 * Ressource : /local/boite-a-cartes.js?v=N (type module)
 *
 * Données :
 *  - position : un traqueur (device_tracker, appli HA : latitude, longitude, speed en m/s, gps_accuracy) ;
 *  - billet en cours : agenda « Billets » (mails SNCF Connect, comme la carte Mes billets) ou `numero` fixé à la main ;
 *  - arrêts avec heures et coordonnées : action composteur.suivi_train (Composteur 1.7.2 ou plus).
 * Fond de carte : tuiles OpenStreetMap (sans bibliothèque), foncées en thème sombre.
 */
const TT_TUILE = 'https://tile.openstreetmap.org';
const TT_CACHE = (window.__ttCache = window.__ttCache || {});

const ttRad = (d) => (d * Math.PI) / 180;
function ttKm(a, b) {
  const dLat = ttRad(b.lat - a.lat);
  const dLon = ttRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(ttRad(a.lat)) * Math.cos(ttRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
function ttMin(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
function ttHeure(ms) {
  return new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
}
const ttEsc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/* Tracé : distances cumulées, projection d'un point, point à une distance donnée. */
function ttTrace(pts) {
  let cum = 0;
  const c = [0];
  for (let i = 1; i < pts.length; i++) { cum += ttKm(pts[i - 1], pts[i]); c.push(cum); }
  return { pts, c, total: cum };
}
function ttProjeter(tr, p) {
  const k = Math.cos(ttRad(p.lat));
  let best = { off: Infinity, d: 0 };
  for (let i = 0; i < tr.pts.length - 1; i++) {
    const a = tr.pts[i];
    const b = tr.pts[i + 1];
    const ax = (a.lon - p.lon) * k, ay = a.lat - p.lat, bx = (b.lon - p.lon) * k, by = b.lat - p.lat;
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    const q = { lon: a.lon + (b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t };
    const off = ttKm(p, q);
    if (off < best.off) best = { off, seg: i, d: tr.c[i] + (tr.c[i + 1] - tr.c[i]) * t };
  }
  return best;
}
function ttPointA(tr, d) {
  d = Math.max(0, Math.min(tr.total, d));
  for (let i = 0; i < tr.pts.length - 1; i++) {
    if (d <= tr.c[i + 1] || i === tr.pts.length - 2) {
      const l = tr.c[i + 1] - tr.c[i];
      const t = l ? (d - tr.c[i]) / l : 0;
      const a = tr.pts[i], b = tr.pts[i + 1];
      return { lon: a.lon + (b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t };
    }
  }
  return tr.pts[0];
}
function ttPartie(tr, d) {
  const out = [tr.pts[0]];
  for (let i = 1; i < tr.pts.length; i++) { if (tr.c[i] < d) out.push(tr.pts[i]); else break; }
  out.push(ttPointA(tr, d));
  return out;
}
/* Horaire : noeuds (temps, distance) ; distance prévue à l'instant t et instant prévu à la distance d. */
function ttDistPrevue(kn, t) {
  if (t <= kn[0].t) return kn[0].d;
  for (let i = 1; i < kn.length; i++) {
    if (t <= kn[i].t) { const s = kn[i].t - kn[i - 1].t; return s ? kn[i - 1].d + ((t - kn[i - 1].t) / s) * (kn[i].d - kn[i - 1].d) : kn[i].d; }
  }
  return kn[kn.length - 1].d;
}
function ttTempsPrevu(kn, d) {
  if (d <= kn[0].d) return kn[0].t;
  for (let i = 1; i < kn.length; i++) {
    if (d <= kn[i].d) { const s = kn[i].d - kn[i - 1].d; return s ? kn[i - 1].t + ((d - kn[i - 1].d) / s) * (kn[i].t - kn[i - 1].t) : kn[i].t; }
  }
  return kn[kn.length - 1].t;
}

/* Passage réel à chaque gare, d'après l'historique GPS : heure du DÉPART de la gare (dernière position dans la zone de la gare),
 * sauf pour la gare d'arrivée où c'est l'ARRIVÉE (première position dans la zone). Sans position dans la zone (GPS espacé),
 * instant du point le plus proche (à moins de 3 km). */
function ttPassages(hist, arrets) {
  const R = 1.5;
  const pts = (hist || []).map((x) => {
    const a = x.a || x.attributes || {};
    const t = x.lu != null ? x.lu * 1000 : new Date(x.last_updated || x.last_changed).getTime();
    return a.latitude != null && !isNaN(t) ? { lat: +a.latitude, lon: +a.longitude, t } : null;
  }).filter(Boolean).sort((p, q) => p.t - q.t);
  const out = [];
  let prev = -Infinity;
  arrets.forEach((g, i) => {
    const derniere = i === arrets.length - 1;
    const l = pts.filter((p) => p.t > prev);
    const dist = l.map((p) => ttKm(p, g));
    let res = null;
    const j = dist.findIndex((d) => d <= R);
    if (j >= 0) {
      if (derniere) {
        res = j > 0 && dist[j] < dist[j - 1] ? l[j - 1].t + ((dist[j - 1] - R) / (dist[j - 1] - dist[j])) * (l[j].t - l[j - 1].t) : l[j].t;
      } else {
        let k = j;
        while (k + 1 < l.length && dist[k + 1] <= R) k++;
        if (k + 1 < l.length) res = l[k].t + ((R - dist[k]) / (dist[k + 1] - dist[k])) * (l[k + 1].t - l[k].t); // parti : sortie de la zone
        // sinon : encore dans la gare, pas encore parti
      }
    } else {
      // Aucune position dans la zone : point le plus proche de la trajectoire entre deux positions.
      const k = Math.cos(ttRad(g.lat));
      let best = null;
      for (let m = 0; m < l.length - 1; m++) {
        const a = l[m], b = l[m + 1];
        const ax = (a.lon - g.lon) * k, ay = a.lat - g.lat, bx = (b.lon - g.lon) * k, by = b.lat - g.lat;
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        const u = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
        const off = ttKm(g, { lon: g.lon + ax / k + (dx / k) * u, lat: g.lat + ay + dy * u });
        if (!best || off < best.off) best = { off, t: a.t + (b.t - a.t) * u };
      }
      if (best && best.off <= 3) res = best.t;
    }
    out.push(res);
    if (res != null) prev = res;
  });
  return out;
}

/* Fond de carte : tuiles OSM posées en pixels, tracé et repères dans un SVG de même repère. */
function ttCarte({ W, H, points, sombre, trace, partie, prevue, gares, moi, fantome, focus, prochain }) {
  const px = (p, z) => {
    const n = 256 * 2 ** z;
    const s = Math.sin(ttRad(p.lat));
    return { x: ((p.lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
  };
  let z = 13;
  let box;
  if (focus && moi) { z = 11; box = { cx: px(moi, z).x, cy: px(moi, z).y }; } else {
    for (; z > 3; z--) {
      const q = points.map((p) => px(p, z));
      const xs = q.map((a) => a.x), ys = q.map((a) => a.y);
      if (Math.max(...xs) - Math.min(...xs) <= W - 56 && Math.max(...ys) - Math.min(...ys) <= H - 56) break;
    }
    const q = points.map((p) => px(p, z));
    const xs = q.map((a) => a.x), ys = q.map((a) => a.y);
    box = { cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2 };
  }
  const x0 = box.cx - W / 2, y0 = box.cy - H / 2;
  const P = (p) => { const a = px(p, z); return [a.x - x0, a.y - y0]; };
  const n = 2 ** z;
  let imgs = '';
  for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + W) / 256); tx++) {
    for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + H) / 256); ty++) {
      if (ty < 0 || ty >= n) continue;
      const wx = ((tx % n) + n) % n;
      imgs += `<img src="${TT_TUILE}/${z}/${wx}/${ty}.png" alt="" loading="lazy" style="position:absolute;left:${tx * 256 - x0}px;top:${ty * 256 - y0}px;width:256px;height:256px;max-width:none">`;
    }
  }
  const poly = (arr) => arr.map((p) => P(p).map((v) => v.toFixed(1)).join(',')).join(' ');
  let svg = '';
  if (trace) svg += `<polyline points="${poly(trace.pts)}" fill="none" stroke="${sombre ? '#cfd8dc' : '#455a64'}" stroke-opacity=".8" stroke-width="3" stroke-dasharray="5 4" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (partie) svg += `<polyline points="${poly(partie)}" fill="none" stroke="#1e6fd9" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  gares.forEach((g, i) => {
    const [x, y] = P(g);
    const bout = i === 0 || i === gares.length - 1;
    svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${bout ? 5 : 3.5}" fill="#fff" stroke="#455a64" stroke-width="2"/>`;
    if (bout || focus || i === prochain) {
      svg += `<text x="${(x + 8).toFixed(1)}" y="${(y + 3).toFixed(1)}" font-size="10" font-family="Arial,sans-serif" font-weight="700" fill="${sombre ? '#eceff1' : '#263238'}" stroke="${sombre ? '#1c2226' : '#fff'}" stroke-width="3" paint-order="stroke">${ttEsc(g.nom)}</text>`;
    }
  });
  if (fantome) { const [x, y] = P(fantome); svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" fill="none" stroke="${sombre ? '#eceff1' : '#263238'}" stroke-width="2" stroke-dasharray="3 3"/>`; }
  if (moi) {
    const [x, y] = P(moi);
    svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="17" fill="#1e6fd9" opacity=".25"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="#1e6fd9" stroke="#fff" stroke-width="2.5"/>`;
  }
  const filtre = sombre ? 'filter:invert(1) hue-rotate(180deg) brightness(.85) contrast(.9);' : '';
  return `<div style="position:relative;width:${W}px;height:${H}px;overflow:hidden;background:${sombre ? '#262b2e' : '#e8ebe4'}"><div style="position:absolute;inset:0;${filtre}">${imgs}</div><svg width="${W}" height="${H}" style="position:absolute;left:0;top:0">${svg}</svg><span style="position:absolute;right:4px;bottom:2px;font-size:9px;color:#37474f;background:rgba(255,255,255,.7);padding:0 4px;border-radius:4px">© OpenStreetMap</span></div>`;
}

class TrajetTrainCard extends HTMLElement {
  setConfig(config) {
    if (!config.traqueur) throw new Error('Choisis le traqueur du téléphone (device_tracker).');
    this._config = { calendrier: 'calendar.billets', hauteur: 240, tuiles: true, ...config };
    if (!this._root) { this._root = this.attachShadow({ mode: 'open' }); this._root.innerHTML = '<ha-card></ha-card>'; }
    this._rendre();
  }
  getCardSize() { return 6; }
  static getConfigElement() { return document.createElement('trajet-train-card-editor'); }
  static getStubConfig(hass) {
    const t = Object.keys(hass.states).find((e) => e.startsWith('device_tracker.') && hass.states[e].attributes.source_type === 'gps');
    return { traqueur: t || 'device_tracker.telephone', calendrier: 'calendar.billets' };
  }
  set hass(h) {
    this._hass = h;
    const t = this._config && h.states[this._config.traqueur];
    if (t !== this._tr) { this._tr = t; this._rendre(); }
    if (!this._tick) this._tick = setInterval(() => this._rendre(), 30000);
    this._charger();
  }
  disconnectedCallback() { clearInterval(this._tick); this._tick = null; }
  connectedCallback() { if (this._config && this._hass && !this._tick) this._tick = setInterval(() => this._rendre(), 30000); }

  _lire(o) {
    if (!o) return null;
    if (o.dateTime) return new Date(o.dateTime);
    if (o.date) { const p = o.date.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
    return null;
  }
  /* Billet en cours (agenda) ou billet forcé par `numero`. */
  _billet() {
    const cfg = this._config;
    if (cfg.numero) return { num: String(cfg.numero), from: cfg.depuis || '', to: cfg.vers || '', dep: null, arr: null };
    const c = TT_CACHE[cfg.calendrier];
    if (!c || !c.d) return null;
    const now = Date.now();
    const list = c.d.map((e) => {
      const dep = this._lire(e.start), arr = this._lire(e.end);
      if (!dep || !arr) return null;
      const lignes = String(e.description || '').split('\n').map((l) => l.trim());
      const route = lignes.map((l) => l.match(/^(.+?)\s*->\s*(.+)$/)).find(Boolean);
      const sum = String(e.summary || '').split(/\s+-\s+/);
      const tm = (lignes.find((l) => /^[A-ZÀ-Ý'’ ]{3,}\s+\d{2,6}$/.test(l)) || '').match(/^(.+?)\s+(\d+)$/);
      return { dep, arr, from: route ? route[1] : sum[0] || '', to: route ? route[2] : sum[1] || '', num: tm ? tm[2] : '', kind: tm ? tm[1] : '' };
    }).filter((b) => b && b.num).sort((a, b) => a.dep - b.dep);
    // Billets du jour (départ aujourd'hui à Paris, ou voyage en cours à cheval sur minuit).
    const jour = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    const auj = jour(new Date(now));
    const duJour = list.filter((b) => jour(b.dep) === auj || jour(b.arr) === auj || (b.dep.getTime() <= now && now <= b.arr.getTime() + 30 * 6e4));
    this._duJour = duJour.length > 0;
    return duJour.find((b) => now <= b.arr.getTime() + 30 * 6e4) || duJour[duJour.length - 1] || null;
  }
  _charger() {
    const h = this._hass, cfg = this._config;
    if (!h || !cfg || cfg.numero) { this._chargerTrain(); this._chargerHisto(); return; }
    const c = (TT_CACHE[cfg.calendrier] = TT_CACHE[cfg.calendrier] || { t: 0, d: null, p: null });
    if (!c.p && Date.now() - c.t > 600000) {
      const s = new Date(Date.now() - 864e5), e = new Date(Date.now() + 2 * 864e5);
      c.p = h.callApi('GET', `calendars/${cfg.calendrier}?start=${encodeURIComponent(s.toISOString())}&end=${encodeURIComponent(e.toISOString())}`)
        .then((d) => { c.d = d; c.t = Date.now(); c.p = null; this._rendre(); this._chargerTrain(); this._chargerHisto(); })
        .catch(() => { c.t = Date.now() - 540000; c.p = null; c.err = true; this._rendre(); });
    }
    this._chargerTrain();
    this._chargerHisto();
  }
  _chargerTrain() {
    const b = this._billet();
    if (!b) return;
    const jour = (b.dep || new Date()).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    const cle = `${b.num}|${jour}`;
    const e = (TT_CACHE[cle] = TT_CACHE[cle] || { t: 0, d: null, p: null });
    const appel = (voies) => this._hass.callWS({ type: 'call_service', domain: 'composteur', service: 'suivi_train', service_data: Object.assign({ numero: b.num, jour, depuis: b.from, vers: b.to }, voies ? { voies } : {}), return_response: true });
    if (!e.p && Date.now() - e.t > 180000) {
      // Premier appel : réponse rapide en lignes droites, affichée tout de suite ; puis voies réelles (Composteur les télécharge).
      const rapide = !e.d;
      e.p = appel(rapide ? 'droite' : null)
        .then((r) => { e.d = (r && r.response) || e.d; e.err = false; e.t = Date.now(); this._rendre(); return true; })
        .catch((x) => { e.err = (x && x.message) || true; e.t = Date.now() - 120000; this._rendre(); return false; })
        .then((ok) => (ok && rapide ? appel(null).then((r) => { if (r && r.response) e.d = r.response; }).catch(() => {}) : null))
        .then(() => { e.p = null; this._rendre(); });
    }
  }

  _chargerHisto() {
    const b = this._billet();
    if (!b || this._config.frise === false) return;
    const jour = (b.dep || new Date()).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    const cle = `h|${b.num}|${jour}`;
    const e = (TT_CACHE[cle] = TT_CACHE[cle] || { t: 0, d: null, p: null });
    const debut = b.dep ? b.dep.getTime() - 20 * 6e4 : Date.now() - 14 * 36e5;
    if (Date.now() < debut || e.p || Date.now() - e.t < 120000) return;
    e.p = this._hass.callWS({ type: 'history/history_during_period', start_time: new Date(debut).toISOString(), end_time: new Date().toISOString(), entity_ids: [this._config.traqueur], include_start_time_state: true, significant_changes_only: false, minimal_response: false, no_attributes: false })
      .then((r) => { e.d = (r && r[this._config.traqueur]) || []; e.t = Date.now(); e.p = null; this._rendre(); })
      .catch(() => { e.t = Date.now() - 60000; e.p = null; });
  }

  _rendre() {
    if (!this._root || !this._config) return;
    const card = this._root.querySelector('ha-card');
    const html = this._html();
    card.innerHTML = html;
    const w = card.clientWidth;
    if (w && Math.abs(w - (this._w || 0)) > 2) { this._w = w; this._rendre(); return; }
    const bt = card.querySelector('[data-focus]');
    if (bt) bt.addEventListener('click', () => { this._focus = !this._focus; this._rendre(); });
    const rf = card.querySelector('[data-rafraichir]');
    if (rf) rf.addEventListener('click', () => { Object.keys(TT_CACHE).forEach((k) => { TT_CACHE[k].t = 0; }); this._charger(); });
  }

  _html() {
    const cfg = this._config, h = this._hass;
    const entete = (droite, lib) => `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:#1b2d5b;color:#fff;padding:8px 12px;font-family:Arial,sans-serif"><span style="font-weight:800;font-size:12px;letter-spacing:.7px">🚄 ${ttEsc(cfg.titre || lib || 'MON TRAJET')}</span><span style="background:rgba(255,255,255,.2);border-radius:10px;padding:1px 9px;font-size:11px;font-weight:700">${ttEsc(droite)}</span></div>`;
    const msg = (t, d = 'en attente') => `${entete(d)}<div style="padding:14px 12px;font-family:Arial,sans-serif;font-size:13px;color:var(--secondary-text-color)">${t}</div>`;
    if (cfg.masquer_hors_jour) {
      const c = TT_CACHE[cfg.calendrier];
      this._billet();
      const cache = !cfg.numero && !(c && c.d && this._duJour);
      this.style.display = cache ? 'none' : '';
      if (cache) return '';
    }
    if (!h) return msg('Chargement…');
    const tr = h.states[cfg.traqueur];
    if (!tr || tr.attributes.latitude == null) return msg('Position du téléphone indisponible.');
    const moi = { lat: +tr.attributes.latitude, lon: +tr.attributes.longitude };
    const b = this._billet();
    if (!b) {
      const c = TT_CACHE[cfg.calendrier];
      return msg(c && c.err ? 'Agenda des billets indisponible.' : c && c.d ? 'Le train du jour est terminé.' : 'Chargement du billet…', c && c.d ? 'pas de trajet' : '…');
    }
    const jour = (b.dep || new Date()).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    const e = TT_CACHE[`${b.num}|${jour}`];
    if (!e || !e.d) return msg(e && e.err ? `Suivi du train ${ttEsc(b.num)} impossible (Composteur 1.7.2 ou plus, clé SNCF).` : `Recherche du train ${ttEsc(b.num)}…`);
    const s = e.d;
    const tous = (s.arrets || []).filter((a) => a.lat != null && a.lon != null && !isNaN(+a.lat)).map((a) => ({
      nom: a.nom, lat: +a.lat, lon: +a.lon,
      pa: a.arrivee_prevue ? new Date(a.arrivee_prevue).getTime() : null,
      pd: a.depart_prevu ? new Date(a.depart_prevu).getTime() : null,
      ra: a.arrivee ? new Date(a.arrivee).getTime() : null,
      rd: a.depart ? new Date(a.depart).getTime() : null,
    }));
    // Uniquement la partie du billet (gare de montée → gare de descente), si on les retrouve dans les arrêts.
    const nz = (x) => String(x || '').trim().toLowerCase();
    const trouve = (n) => (n ? tous.findIndex((a) => nz(a.nom).indexOf(nz(n)) >= 0 || nz(n).indexOf(nz(a.nom)) >= 0) : -1);
    let i0 = trouve(b.from), i1 = trouve(b.to);
    if (i0 < 0 || i1 <= i0) { i0 = 0; i1 = tous.length - 1; }
    const arrets = tous.slice(i0, i1 + 1);
    const W = Math.max(280, Math.round(this._w || 366) - 26);
    const H = +cfg.hauteur || 240;
    const sombre = !!(h.themes && h.themes.darkMode);
    const titre = `${ttEsc((b.kind || s.mode || 'TRAIN').replace(/\bINTERCITES\b/i, 'INTERCITÉS'))} · N° ${ttEsc(b.num)}`;
    if (arrets.length < 2) {
      const carte = ttCarte({ W, H, points: [moi], sombre, gares: [], moi, focus: true });
      return `${entete('position seule')}<div style="padding:8px 12px;font-size:12px;color:var(--secondary-text-color);font-family:Arial,sans-serif">Coordonnées des gares absentes : mets Composteur à jour (1.7.2).</div>${carte}`;
    }
    // Tracé : voies entre gares (`jambes` de Composteur) ou, à défaut, lignes droites entre les gares.
    const jb = Array.isArray(s.jambes) && s.jambes.length === tous.length - 1 ? s.jambes.slice(i0, i1) : null;
    const trace = [{ lon: arrets[0].lon, lat: arrets[0].lat }];
    const idx = [0];
    for (let i = 1; i < arrets.length; i++) {
      (jb ? jb[i - 1].slice(1) : [[arrets[i].lon, arrets[i].lat]]).forEach((p) => trace.push({ lon: +p[0], lat: +p[1] }));
      idx.push(trace.length - 1);
    }
    const tr0 = ttTrace(trace);
    const sd = idx.map((i) => tr0.c[i]);
    const kn = [];
    arrets.forEach((a, i) => {
      const ta = a.pa != null ? a.pa : a.pd, td = a.pd != null ? a.pd : a.pa;
      if (ta == null) return;
      kn.push({ t: ta, d: sd[i] });
      if (td !== ta) kn.push({ t: td, d: sd[i] });
    });
    const now = Date.now();
    const pj = ttProjeter(tr0, moi);
    const kLeg = Math.max(0, idx.findIndex((v, k) => v > pj.seg) - 1);
    const droiteLeg = !jb || (jb[kLeg] || []).length <= 2;
    const tol = droiteLeg ? Math.max(8, 0.4 * ((sd[kLeg + 1] || 0) - (sd[kLeg] || 0))) : 8;
    const horsTrajet = pj.off > tol;
    const d = pj.d;
    const tPrevu = kn.length > 1 ? ttTempsPrevu(kn, d) : now;
    const ecart = Math.round((tPrevu - now) / 6e4);
    const debut = kn.length ? kn[0].t : now, fin = kn.length ? kn[kn.length - 1].t : now;
    const retard = s.retard_arrivee || 0;
    let etat, coul;
    if (s.annule) { etat = '❌ Train supprimé'; coul = '#d32f2f'; }
    else if (now > fin + retard * 6e4 + 15 * 6e4) { etat = '✓ Trajet terminé'; coul = '#2e7d32'; }
    else if (horsTrajet) { etat = `📍 Tu es à ${Math.round(pj.off)} km de la ligne du train`; coul = '#78909c'; }
    else if (now < debut - 5 * 6e4) { etat = `Départ dans ${ttMin(debut - now)}`; coul = '#455a64'; }
    else if (d >= tr0.total - 0.5) { etat = '✓ Arrivé'; coul = '#2e7d32'; }
    else if (ecart >= 1) { etat = `✓ En avance de ${ecart} min sur l'horaire`; coul = '#2e7d32'; }
    else if (ecart <= -1) { etat = `⏱ En retard de ${-ecart} min sur l'horaire`; coul = '#e65100'; }
    else { etat = "✓ À l'heure"; coul = '#2e7d32'; }
    const fant = !horsTrajet && now >= debut && now <= fin ? ttPointA(tr0, ttDistPrevue(kn, now)) : null;
    const suiv = arrets.findIndex((_, i) => sd[i] > d + 0.3);
    const ns = suiv >= 0 ? arrets[suiv] : null;
    const nsT = ns ? (ns.ra != null ? ns.ra : ns.pa != null ? ns.pa + retard * 6e4 : null) : null;
    const reste = Math.max(0, tr0.total - d);
    const vit = tr.attributes.speed != null ? Math.round(+tr.attributes.speed * 3.6) : null;
    const age = now - new Date(tr.last_updated).getTime();
    const ageTxt = age < 90000 ? `il y a ${Math.max(1, Math.round(age / 1000))} s` : `il y a ${ttMin(age)}`;
    const vieux = age > 600000 || +tr.attributes.gps_accuracy > 500;
    const finEst = fin + retard * 6e4;
    const tuile = (a, b2, c2) => `<div style="flex:1;min-width:0;border-radius:10px;background:color-mix(in srgb,var(--primary-text-color) 7%,transparent);padding:8px 4px;text-align:center"><div style="font-size:10px;color:var(--secondary-text-color)">${a}</div><div style="font-size:15px;font-weight:800;margin:2px 0;overflow-wrap:anywhere">${b2}</div><div style="font-size:10px;color:var(--secondary-text-color)">${c2}</div></div>`;
    // Frise « prévu / réel » gare par gare : passage GPS du téléphone, sinon heure réelle ou estimée annoncée par la SNCF.
    let frise = '';
    if (cfg.frise !== false) {
      const eh = TT_CACHE[`h|${b.num}|${jour}`];
      const gps = eh && eh.d ? ttPassages(eh.d, arrets) : arrets.map(() => null);
      const rows = arrets.map((g, i) => {
        const prevu = i === 0 ? (g.pd != null ? g.pd : g.pa) : (g.pa != null ? g.pa : g.pd);
        const sncf = i === 0 ? (g.rd != null ? g.rd : g.ra) : (g.ra != null ? g.ra : g.rd);
        const reel = gps[i] != null ? gps[i] : sncf;
        const passe = gps[i] != null || (reel != null && reel <= now);
        const dm = prevu != null && reel != null ? Math.round((reel - prevu) / 6e4) : null;
        const cd = dm == null ? 'var(--secondary-text-color)' : dm >= 10 ? '#d32f2f' : dm >= 1 ? '#e65100' : '#2e7d32';
        const pill = dm == null ? '' : `<span style="margin-left:5px;border-radius:8px;padding:0 6px;font-size:10px;font-weight:800;color:${cd};background:color-mix(in srgb,${cd} 15%,transparent);white-space:nowrap">${dm === 0 ? 'à l\'heure' : (dm > 0 ? '+' : '−') + Math.abs(dm) + ' min'}</span>`;
        const proch = i === suiv;
        const dot = passe ? '#1e6fd9' : proch ? '#1e6fd9' : 'var(--divider-color)';
        const src = gps[i] != null ? (i === arrets.length - 1 ? 'GPS · arrivée' : 'GPS · départ') : sncf != null ? (passe ? 'SNCF' : 'estimé') : '';
        return `<div style="display:flex;align-items:center;gap:8px;padding:4px 0;position:relative"><span style="flex:0 0 12px;height:12px;border-radius:50%;box-sizing:border-box;border:2px solid ${dot};background:${passe ? dot : 'var(--card-background-color)'};z-index:1;margin-left:1px"></span><span style="flex:1;min-width:0;font-size:12px;font-weight:${proch ? 800 : 600};overflow-wrap:anywhere;${passe || proch ? '' : 'opacity:.7'}">${ttEsc(g.nom)}</span><span style="flex:0 0 42px;text-align:right;font-size:12px;color:var(--secondary-text-color)">${prevu != null ? ttHeure(prevu) : '—'}</span><span style="flex:0 0 118px;text-align:right;font-size:12px;font-weight:700;${passe ? '' : 'opacity:.65;font-style:italic'}">${reel != null ? ttHeure(reel) : '—'}${pill}${src ? `<div style="font-size:9px;font-weight:400;color:var(--secondary-text-color)">${src}</div>` : ''}</span></div>`;
      }).join('');
      frise = `<div style="padding:12px 12px 0"><div style="font-weight:800;font-size:12px;margin-bottom:4px">Prévu et réel, gare par gare</div><div style="display:flex;gap:8px;font-size:10px;color:var(--secondary-text-color);padding-left:21px"><span style="flex:1">Gare</span><span style="flex:0 0 42px;text-align:right">Prévu</span><span style="flex:0 0 118px;text-align:right">Réel</span></div><div style="position:relative"><span style="position:absolute;left:6px;top:12px;bottom:12px;width:2px;background:var(--divider-color)"></span>${rows}</div></div>`;
    }
    const tuiles = cfg.tuiles === false ? '' : `<div style="display:flex;gap:8px;padding:10px 12px 0">${tuile('Prochaine gare', ns ? ttEsc(ns.nom) : '—', ns && nsT ? `${ttHeure(nsT)} · ${nsT > now ? 'dans ' + ttMin(nsT - now) : 'maintenant'}` : '')}${tuile('Vitesse', vit == null ? '—' : vit + ' km/h', 'GPS ' + ageTxt)}${tuile('Reste', Math.round(reste) + ' km', now < finEst ? '≈ ' + ttMin(finEst - now) : '')}</div>`;
    const carte = ttCarte({ W, H, points: [...trace, moi], sombre, trace: tr0, partie: horsTrajet ? null : ttPartie(tr0, d), gares: arrets, moi, fantome: fant, focus: this._focus, prochain: suiv });
    const f = 'font-family:Arial,sans-serif;color:var(--primary-text-color)';
    return `${entete(now < debut ? 'à venir' : now > finEst + 15 * 6e4 ? 'terminé' : 'en cours', titre.toUpperCase())}<div style="${f}">
<div style="display:flex;justify-content:space-between;gap:8px;padding:10px 12px 0"><div style="min-width:0"><b style="font-size:13px">${ttEsc(arrets[0].nom)}</b><div style="font-size:11px;color:var(--secondary-text-color)">${arrets[0].pd != null ? 'départ ' + ttHeure(arrets[0].pd) : ''}</div></div><div style="text-align:right;min-width:0"><b style="font-size:13px">${ttEsc(arrets[arrets.length - 1].nom)}</b><div style="font-size:11px;color:var(--secondary-text-color)">${arrets[arrets.length - 1].pa != null ? 'arrivée ' + ttHeure(arrets[arrets.length - 1].pa) + (retard >= 1 ? ` (+${retard} min)` : '') : ''}</div></div></div>
<div style="padding:8px 12px 0"><span style="display:inline-block;border-radius:10px;padding:3px 10px;font-weight:800;font-size:12px;color:${coul};background:color-mix(in srgb,${coul} 15%,transparent)">${etat}</span></div>
<div style="position:relative;margin:10px 12px 0;border-radius:10px;overflow:hidden;border:1px solid var(--divider-color)">${carte}<button data-focus style="position:absolute;left:6px;top:6px;border:0;border-radius:10px;padding:5px 10px;font-size:12px;font-weight:700;background:var(--card-background-color);color:var(--primary-text-color);box-shadow:0 1px 3px rgba(0,0,0,.35);cursor:pointer">${this._focus ? '🗺️ Tout le trajet' : '🎯 Suivre le train'}</button></div>
${tuiles}${frise}
<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px 10px;font-size:10px;color:var(--secondary-text-color)"><span>${vieux ? '⚠️ Position ancienne ou imprécise · ' : '📍 '}précision ${Math.round(+tr.attributes.gps_accuracy || 0)} m</span><button data-rafraichir style="border:0;background:none;color:var(--secondary-text-color);font-size:11px;cursor:pointer">↻ Actualiser</button></div></div>`;
  }
}

class TrajetTrainCardEditor extends HTMLElement {
  setConfig(config) { this._config = config; this._rendre(); }
  set hass(h) { this._hass = h; if (this._form) this._form.hass = h; else this._rendre(); }
  _rendre() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.computeLabel = (s) => ({ traqueur: 'Traqueur du téléphone', calendrier: 'Agenda des billets', numero: 'Numéro de train forcé (facultatif)', depuis: 'Gare de départ (si numéro forcé)', vers: "Gare d'arrivée (si numéro forcé)", titre: 'Titre', hauteur: 'Hauteur de la carte (px)', tuiles: 'Afficher les 3 tuiles', frise: 'Afficher la frise prévu / réel', masquer_hors_jour: "Masquer la carte les jours sans billet" }[s.name] || s.name);
      this._form.schema = [
        { name: 'traqueur', required: true, selector: { entity: { domain: 'device_tracker' } } },
        { name: 'calendrier', selector: { entity: { domain: 'calendar' } } },
        { name: 'titre', selector: { text: {} } },
        { name: 'hauteur', selector: { number: { min: 160, max: 480, step: 10, mode: 'box' } } },
        { name: 'tuiles', selector: { boolean: {} } },
        { name: 'frise', selector: { boolean: {} } },
        { name: 'masquer_hors_jour', selector: { boolean: {} } },
        { name: 'numero', selector: { text: {} } },
        { name: 'depuis', selector: { text: {} } },
        { name: 'vers', selector: { text: {} } },
      ];
      this._form.addEventListener('value-changed', (ev) => {
        ev.stopPropagation();
        this._config = { ...ev.detail.value };
        this.dispatchEvent(new CustomEvent('config-changed', { bubbles: true, composed: true, detail: { config: this._config } }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.data = { calendrier: 'calendar.billets', hauteur: 240, tuiles: true, frise: true, ...this._config };
  }
}

customElements.define('trajet-train-card', TrajetTrainCard);
customElements.define('trajet-train-card-editor', TrajetTrainCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'trajet-train-card',
  name: 'Mon trajet en train',
  description: 'Position GPS du téléphone sur la carte pendant un trajet en train, écart à l\'horaire, prochaine gare.',
});

})();

/* ===== transmission-gestion-card.js ===== */
(() => {
/*
 * transmission-gestion-card — gère une ou plusieurs instances Transmission (intégration officielle).
 * Un sélecteur d'instance en haut ; une instance indisponible est montrée en zone hachurée
 * (elle redevient utilisable toute seule quand l'intégration est réparée).
 * Chaque instance se déclare par son capteur « Statut » (ex. sensor.transmission_ha_status) :
 * les autres entités en sont déduites. L'entrée de configuration sert aux actions
 * (liste des torrents, ajout, démarrage, arrêt, suppression).
 * Réglages plats (éditeur ha-form) : nom_1, statut_1, entree_1, nom_2, statut_2, entree_2, nom_3…
 */
const TRM_DEFAUTS = { title: 'Transmission', plie_torrents: true, plie_ajout: true, auto_secondes: 15 };
const TRM_STATUTS = { idle: 'Inactif', up_down: 'Échange', seeding: 'Partage', downloading: 'Téléchargement' };
const TRM_TORRENT = { seeding: 'Partage', downloading: 'Téléchargement', stopped: 'Arrêté', paused: 'Arrêté', checking: 'Vérification', 'check pending': 'Vérification', 'download pending': 'En attente', 'seed pending': 'En attente' };
const trmOk = (s) => s && s.state !== 'unavailable' && s.state !== 'unknown';
const TRM_EVT = { started: 'Démarré', downloaded: 'Terminé', removed: 'Retiré' };
const trmDateHeure = (d) => { const x = new Date(d); return isNaN(x) ? '–' : x.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).replace(':', ' h '); };
const trmDate = (d) => { const x = new Date(d); return isNaN(x) ? '–' : x.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }); };
const trmNum = (s, d = 1) => { const n = parseFloat(s && s.state); return isNaN(n) ? '–' : n.toFixed(d).replace('.', ','); };
const trmEsc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

class TransmissionGestionCard extends HTMLElement {
  static getConfigElement() { return document.createElement('transmission-gestion-card-editor'); }
  static getStubConfig(hass) {
    const e = Object.keys((hass && hass.states) || {}).find((k) => /^sensor\.transmission_.*_status$/.test(k));
    return { nom_1: 'Transmission', statut_1: e || 'sensor.transmission_ha_status' };
  }
  setConfig(config) {
    if (!config || !config.statut_1) throw new Error('Choisis le capteur « Statut » de la première instance (statut_1).');
    this._c = Object.assign({}, TRM_DEFAUTS, config);
    this._inst = [1, 2, 3].filter((i) => this._c['statut_' + i]).map((i) => {
      const st = this._c['statut_' + i];
      const p = st.replace(/^sensor\./, '').replace(/_status$/, '');
      return { nom: this._c['nom_' + i] || p, statut: st, p, entree: this._c['entree_' + i] };
    });
    this._sel = Math.min(this._sel || 0, this._inst.length - 1);
    this._open = this._open || { torrents: !this._c.plie_torrents, ajout: !this._c.plie_ajout };
    this._confirm = null; this._torrents = null; this._err = null; this._charge1 = false; this._det = this._det || {};
    if (!this.shadowRoot) {
      this.attachShadow({ mode: 'open' });
      this.shadowRoot.addEventListener('click', (e) => this._clic(e));
    }
    if (this._hass) this._maj();
  }
  getCardSize() { return 8; }
  set hass(h) {
    this._hass = h;
    if (!this._c) return;
    if (!this._charge1 && this._open.torrents) { this._charge1 = true; this._charge(); }
    const sig = this._inst.map((i) => ['status', 'download_speed', 'upload_speed', 'active_torrents', 'completed_torrents', 'paused_torrents', 'started_torrents', 'session_ratio', 'session_download', 'session_upload', 'available_disk_space']
      .map((n) => (h.states[`sensor.${i.p}_${n}`] || {}).state).concat([(h.states[`switch.${i.p}_turtle_mode`] || {}).state, (h.states[`switch.${i.p}_switch`] || {}).state, (h.states[`event.${i.p}_torrent`] || {}).state]).join(',')).join('|');
    if (sig !== this._sig) { this._sig = sig; this._maj(); }
  }
  connectedCallback() { this._timer = setInterval(() => { if (this._open && this._open.torrents && this._hass) this._charge(); }, (this._c ? this._c.auto_secondes : 15) * 1000); }
  disconnectedCallback() { clearInterval(this._timer); }

  _cur() { return this._inst[this._sel]; }
  _dispo(i) { return trmOk(this._hass.states[`sensor.${i.p}_status`]); }
  _st(i, n, d = 'sensor') { return this._hass.states[`${d}.${i.p}_${n}`]; }

  async _charge() {
    const i = this._cur();
    if (!i || !i.entree || !this._dispo(i)) { this._torrents = null; return; }
    try {
      const r = await this._hass.callWS({ type: 'call_service', domain: 'transmission', service: 'get_torrents', service_data: { entry_id: i.entree, torrent_filter: 'all' }, return_response: true });
      const t = (r.response && r.response.torrents) || {};
      this._torrents = Object.keys(t).map((k) => t[k]).sort((a, b) => b.id - a.id);
      this._err = null;
    } catch (e) { this._err = 'Lecture impossible : ' + (e.message || e); }
    this._maj(true);
  }
  _action(service, data) {
    return this._hass.callService('transmission', service, Object.assign({ entry_id: this._cur().entree }, data));
  }
  async _clic(e) {
    const el = e.composedPath().find((n) => n.dataset && n.dataset.a);
    if (!el) return;
    const a = el.dataset.a, i = this._cur();
    if (a === 'inst') { this._sel = +el.dataset.i; this._torrents = null; this._confirm = null; this._maj(); if (this._open.torrents) this._charge(); }
    else if (a === 'fold') { this._open[el.dataset.k] = !this._open[el.dataset.k]; this._maj(); if (el.dataset.k === 'torrents' && this._open.torrents) this._charge(); }
    else if (a === 'tortue') this._hass.callService('switch', 'toggle', { entity_id: `switch.${i.p}_turtle_mode` });
    else if (a === 'tout') this._hass.callService('switch', 'toggle', { entity_id: `switch.${i.p}_switch` });
    else if (a === 'actualiser') this._charge();
    else if (a === 'detail') { const k = `${i.p}:${el.dataset.id}`; this._det[k] = !this._det[k]; this._maj(true); }
    else if (a === 'start' || a === 'stop') { await this._action(a === 'start' ? 'start_torrent' : 'stop_torrent', { id: el.dataset.id }); setTimeout(() => this._charge(), 1200); }
    else if (a === 'suppr' || a === 'suppr_data') {
      const cle = a + el.dataset.id;
      if (this._confirm !== cle) { this._confirm = cle; this._maj(); clearTimeout(this._tc); this._tc = setTimeout(() => { this._confirm = null; this._maj(); }, 5000); return; }
      this._confirm = null;
      await this._action('remove_torrent', { id: el.dataset.id, delete_data: a === 'suppr_data' });
      setTimeout(() => this._charge(), 1200);
    } else if (a === 'ajouter') {
      const inp = this.shadowRoot.querySelector('input[name=lien]'), lien = inp && inp.value.trim();
      if (!lien) return;
      await this._action('add_torrent', { torrent: lien });
      inp.value = ''; this._msg = 'Torrent ajouté ✓'; this._maj(); setTimeout(() => { this._msg = null; this._maj(); this._charge(); }, 1800);
    }
  }

  _maj(garde) {
    if (!this._hass || !this._c) return;
    const sr = this.shadowRoot, foc = sr.querySelector('input:focus'), val = foc ? foc.value : null;
    const i = this._cur(), ok = this._dispo(i);
    const seg = this._inst.length > 1 ? `<div class="seg">${this._inst.map((x, n) => `<div data-a="inst" data-i="${n}" class="${n === this._sel ? 'on' : ''} ${this._dispo(x) ? '' : 'hach'}">${trmEsc(x.nom)}${this._dispo(x) ? '' : ' · indisponible'}</div>`).join('')}</div>` : '';
    let corps;
    if (!ok) corps = `<div class="in"><div class="hach zone"><b>${trmEsc(i.nom)} est indisponible</b><div class="sm">L'intégration ne répond pas (connexion refusée). Elle redeviendra utilisable toute seule une fois réparée.</div></div></div>`;
    else corps = `<div class="in">${this._tuiles(i)}</div>${this._fold('torrents', '📋', 'Torrents' + (this._torrents ? ` (${this._torrents.length})` : ''), this._htmlTorrents(i))}${this._fold('ajout', '🧲', 'Ajouter un torrent', this._htmlAjout(i))}`;
    const st = ok ? this._st(i, 'status') : null;
    const pastille = ok ? `<span class="pill">${trmEsc(TRM_STATUTS[st && st.state] || (st && st.state) || 'En ligne')}</span>` : '<span class="pill b">Indisponible</span>';
    sr.innerHTML = `<style>${TRM_CSS}</style><ha-card><div class="hd"><span class="e">⬇️</span>${trmEsc(this._c.title)}<span class="r">${pastille}</span></div>${seg}${corps}</ha-card>`;
    if (foc && val != null) { const n = sr.querySelector('input[name=lien]'); if (n) { n.value = val; n.focus(); } }
  }
  _tuiles(i) {
    const u = (s) => (s && s.attributes && s.attributes.unit_of_measurement) || '';
    const d = this._st(i, 'download_speed'), up = this._st(i, 'upload_speed'), disk = this._st(i, 'available_disk_space');
    const t = (v, l, c = '', a = '') => `<div class="t ${c}" ${a}><b>${v}</b><span>${l}</span></div>`;
    const tort = this._st(i, 'turtle_mode', 'switch'), sw = this._st(i, 'switch', 'switch');
    return `<div class="grid">${t(`${trmNum(d, 2)} <small>${u(d)}</small>`, '↓ Réception', 'pri')}${t(`${trmNum(up, 2)} <small>${u(up)}</small>`, '↑ Envoi', 'ok')}${t(trmNum(this._st(i, 'session_ratio'), 2), 'Ratio session')}</div>
<div class="sp"></div><div class="grid">${t(trmNum(this._st(i, 'active_torrents'), 0), 'Actifs')}${t(trmNum(this._st(i, 'completed_torrents'), 0), 'Terminés', 'ok')}${t(trmNum(this._st(i, 'paused_torrents'), 0), 'Suspendus')}</div>
<div class="sp"></div><div class="grid">${t(`${trmNum(this._st(i, 'session_download'), 1)} <small>${u(this._st(i, 'session_download'))}</small>`, '↓ Session')}${t(`${trmNum(this._st(i, 'session_upload'), 1)} <small>${u(this._st(i, 'session_upload'))}</small>`, '↑ Session', 'ok')}${t(trmNum(this._st(i, 'started_torrents'), 0), 'Démarrés')}</div>
<div class="sp"></div><div class="grid">${t(`${trmNum(disk, 0)} <small>${u(disk)}</small>`, 'Disque libre')}${t(tort && tort.state === 'on' ? '🐢 activé' : '🐢 off', 'Mode tortue', tort && tort.state === 'on' ? 'warn' : '', 'data-a="tortue"')}${t(sw && sw.state === 'on' ? '⏸ Tout' : '▶ Tout', sw && sw.state === 'on' ? 'Tout suspendre' : 'Tout reprendre', '', 'data-a="tout"')}</div>${this._evenement(i)}`;
  }
  _evenement(i) {
    const e = this._st(i, 'torrent', 'event');
    if (!trmOk(e)) return '';
    const a = e.attributes || {}, ty = TRM_EVT[a.event_type] || a.event_type || 'Événement';
    return `<div class="evt"><b>Dernier événement</b> · ${trmEsc(ty)} · ${trmDateHeure(e.state)}${a.name ? `<div class="sm nom2">${trmEsc(a.name)}</div>` : ''}</div>`;
  }
  _fold(k, e, titre, inner) {
    const o = this._open[k];
    return `<div class="sec"><div class="hd s" data-a="fold" data-k="${k}"><span class="e">${e}</span>${titre}<span class="chev">${o ? '▾' : '▸'}</span></div>${o ? `<div class="in">${inner}</div>` : ''}</div>`;
  }
  _htmlTorrents(i) {
    if (this._err) return `<div class="sm">${trmEsc(this._err)}</div>`;
    if (!i.entree) return '<div class="sm">Choisis l\'entrée de configuration de cette instance dans les réglages de la carte pour voir et gérer les torrents.</div>';
    if (!this._torrents) return '<div class="sm">Chargement…</div>';
    const l = this._torrents.map((t) => {
      const pct = parseFloat(t.percent_done) || 0, pause = /stopped|paused/.test(t.status);
      const c1 = this._confirm === 'suppr' + t.id, c2 = this._confirm === 'suppr_data' + t.id;
      return `<div class="row"><div style="flex:1;min-width:0"><b class="nom">${trmEsc(t.name)}</b><div class="sm">${trmEsc(TRM_TORRENT[t.status] || t.status)} · ${trmEsc(t.percent_done)}${t.ratio ? ' · ratio ' + trmEsc(t.ratio) : ''}${t.eta ? ' · ' + trmEsc(t.eta) : ''}</div><div class="bar"><i style="width:${pct}%"></i></div>
<div class="acts"><span class="btn o" data-a="${pause ? 'start' : 'stop'}" data-id="${t.id}">${pause ? '▶ Reprendre' : '⏸ Pause'}</span><span class="btn o ${c1 ? 'bad' : ''}" data-a="suppr" data-id="${t.id}">${c1 ? 'Confirmer ?' : '🗑 Retirer'}</span><span class="btn o ${c2 ? 'bad' : ''}" data-a="suppr_data" data-id="${t.id}">${c2 ? 'Confirmer ?' : '🗑 + fichiers'}</span><span class="btn o" data-a="detail" data-id="${t.id}">ℹ️ Détails ${this._det[`${i.p}:${t.id}`] ? '▴' : '▾'}</span></div>${this._det[`${i.p}:${t.id}`] ? this._htmlDetail(t) : ''}</div></div>`;
    }).join('') || '<div class="sm">Aucun torrent.</div>';
    return `${l}<span class="btn o" style="margin-top:8px" data-a="actualiser">⟳ Actualiser</span>`;
  }
  _htmlDetail(t) {
    const ln = (l, v) => `<div class="dl"><span>${l}</span><b>${v}</b></div>`;
    const et = (t.labels || []).map((x) => `<span class="pill">${trmEsc(x)}</span>`).join(' ');
    return `<div class="det">${ln('Dossier', trmEsc(t.download_dir || '–'))}${ln('Étiquettes', et || '–')}${ln('Ajouté le', trmDateHeure(t.added_date))}${ln('Terminé le', t.done_date && !/^1970|^0001/.test(t.done_date) ? trmDateHeure(t.done_date) : '–')}${ln('Identifiant', '#' + t.id)}${ln('État', trmEsc(TRM_TORRENT[t.status] || t.status))}</div>`;
  }
  _htmlAjout(i) {
    if (!i.entree) return '<div class="sm">Choisis l\'entrée de configuration de cette instance dans les réglages de la carte.</div>';
    return `<input name="lien" placeholder="Lien magnet ou adresse du .torrent" autocomplete="off"><span class="btn" data-a="ajouter">＋ Ajouter</span>${this._msg ? `<div class="sm ok">${this._msg}</div>` : ''}`;
  }
}
const TRM_CSS = `
:host{display:block}ha-card{overflow:hidden;border-radius:10px;box-shadow:none;border:1px solid var(--divider-color)}
.hd{display:flex;align-items:center;gap:8px;padding:10px 12px;font-weight:800;font-size:15px}.hd.s{font-size:13px;cursor:pointer;border-top:1px solid var(--divider-color)}
.hd .r{margin-left:auto}.e{font-size:18px}.chev{margin-left:auto;color:var(--secondary-text-color)}
.seg{display:flex;gap:6px;padding:0 12px 10px}.seg div{flex:1;text-align:center;padding:7px 4px;border-radius:8px;border:1px solid var(--divider-color);font-size:13px;font-weight:700;cursor:pointer}
.seg .on{background:color-mix(in srgb,var(--primary-color) 16%,transparent);border-color:var(--primary-color);color:var(--primary-color)}
.hach{background:repeating-linear-gradient(135deg,transparent 0 6px,color-mix(in srgb,var(--secondary-text-color) 28%,transparent) 6px 8px);color:var(--secondary-text-color)}
.zone{border:1px dashed var(--divider-color);border-radius:8px;padding:14px;text-align:center}
.in{padding:0 12px 12px}.sp{height:6px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.t{border:1px solid var(--divider-color);border-radius:8px;padding:7px 4px;text-align:center;min-width:0}.t[data-a]{cursor:pointer}
.t b{display:block;font-size:16px;font-weight:800}.t b small{font-size:10px;font-weight:700;color:var(--secondary-text-color)}.t span{font-size:11px;color:var(--secondary-text-color);font-weight:600}
.t.pri b{color:var(--primary-color)}.t.ok b{color:var(--success-color,#43a047)}.t.warn b{color:var(--warning-color,#fb8c00)}
.pill{display:inline-block;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:800;background:color-mix(in srgb,var(--success-color,#43a047) 18%,transparent);color:var(--success-color,#43a047)}
.pill.b{background:color-mix(in srgb,var(--error-color,#e53935) 18%,transparent);color:var(--error-color,#e53935)}
.row{padding:8px 0;border-top:1px solid var(--divider-color);font-size:13px}.row:first-child{border-top:0}
.nom{display:block;word-break:break-word;font-size:13px}.sm{font-size:11px;color:var(--secondary-text-color);font-weight:600}.sm.ok{color:var(--success-color,#43a047);margin-top:6px}
.bar{height:6px;border-radius:3px;background:var(--divider-color);overflow:hidden;margin:5px 0}.bar i{display:block;height:100%;background:var(--primary-color)}
.acts{display:flex;flex-wrap:wrap;gap:6px}.evt{margin-top:8px;border:1px solid var(--divider-color);border-radius:8px;padding:7px 9px;font-size:12px}.nom2{word-break:break-all;margin-top:2px}.det{margin-top:6px;border-left:2px solid var(--divider-color);padding-left:8px}.dl{display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:2px 0}.dl span{color:var(--secondary-text-color);font-weight:600;flex:none}.dl b{text-align:right;word-break:break-all;font-weight:700}
.btn{display:inline-block;padding:7px 12px;border-radius:8px;background:var(--primary-color);color:var(--text-primary-color,#fff);font-weight:800;font-size:12px;cursor:pointer;text-align:center}
.btn.o{background:none;border:1px solid var(--divider-color);color:var(--primary-text-color)}.btn.bad{border-color:var(--error-color,#e53935);color:var(--error-color,#e53935)}
input{width:100%;box-sizing:border-box;border:1px solid var(--divider-color);border-radius:8px;padding:9px 10px;margin-bottom:8px;font-size:13px;background:transparent;color:var(--primary-text-color);user-select:text}
`;
customElements.define('transmission-gestion-card', TransmissionGestionCard);

class TransmissionGestionCardEditor extends HTMLElement {
  setConfig(config) { this._c = config; this._rendre(); }
  set hass(h) { this._hass = h; if (this._f) this._f.hass = h; else this._rendre(); }
  _rendre() {
    if (!this._hass || !this._c) return;
    if (!this._f) {
      this._f = document.createElement('ha-form');
      const L = { title: 'Titre', plie_torrents: 'Liste des torrents repliée', plie_ajout: 'Ajout repliée', auto_secondes: 'Actualisation de la liste (secondes)' };
      [1, 2, 3].forEach((n) => { L['nom_' + n] = `Instance ${n} : nom`; L['statut_' + n] = `Instance ${n} : capteur « Statut » (les autres entités en sont déduites)`; L['entree_' + n] = `Instance ${n} : entrée Transmission (pour gérer les torrents)`; });
      this._f.computeLabel = (s) => L[s.name] || s.name;
      const inst = (n) => [
        { name: 'nom_' + n, selector: { text: {} } },
        { name: 'statut_' + n, selector: { entity: { domain: 'sensor', integration: 'transmission' } } },
        { name: 'entree_' + n, selector: { config_entry: { integration: 'transmission' } } },
      ];
      this._f.schema = [{ name: 'title', selector: { text: {} } }, ...inst(1), ...inst(2), ...inst(3),
        { name: 'auto_secondes', selector: { number: { min: 5, max: 120, step: 5, mode: 'box' } } },
        { name: 'plie_torrents', selector: { boolean: {} } }, { name: 'plie_ajout', selector: { boolean: {} } }];
      this._f.addEventListener('value-changed', (e) => {
        const cfg = Object.assign({ type: this._c.type }, e.detail.value);
        Object.keys(cfg).forEach((k) => (cfg[k] === '' || cfg[k] == null) && delete cfg[k]);
        this._c = cfg;
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: cfg }, bubbles: true, composed: true }));
      });
      this.appendChild(this._f);
    }
    this._f.hass = this._hass;
    this._f.data = Object.assign({}, TRM_DEFAUTS, this._c);
  }
}
customElements.define('transmission-gestion-card-editor', TransmissionGestionCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'transmission-gestion-card', name: 'Transmission', description: 'Une ou plusieurs instances Transmission : stats, torrents, ajout, mode tortue', preview: false });

})();
