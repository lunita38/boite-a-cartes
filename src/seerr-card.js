/*
 * seerr-card — demandes Seerr/Overseerr avec leur VRAI statut, recherche et demande de média.
 * Passe par l'API de Seerr (commandes REST `rest_command.seerr_get` et `rest_command.seerr_demande`
 * à déclarer dans configuration.yaml, clé API dans secrets.yaml), car le service get_requests de
 * l'intégration plante sur certaines séries. Les compteurs de secours viennent des capteurs de l'intégration.
 * Statut d'un média Seerr : 2 en attente, 3 en cours, 4 partiel, 5 disponible, 6 bloqué, 7 supprimé.
 */
const SRR_DEFAUTS = { title: 'Seerr', plie_demandes: false, plie_recherche: true, commande_lecture: 'rest_command.seerr_get', commande_demande: 'rest_command.seerr_demande', max_demandes: 100 };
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
    this._open = this._open || { demandes: !this._c.plie_demandes, recherche: !this._c.plie_recherche };
    this._filtre = this._filtre || 'recherche'; this._qual = this._qual || 'toutes';
    this._titres = this._titres || this._lireCache();
    if (!this.shadowRoot) { this.attachShadow({ mode: 'open' }); this.shadowRoot.addEventListener('click', (e) => this._clic(e)); this.shadowRoot.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.name === 'q') this._chercher(); }); }
    if (this._hass) this._maj();
  }
  getCardSize() { return 8; }
  set hass(h) {
    this._hass = h;
    if (!this._c) return;
    if (!this._lance) { this._lance = true; this._charge(); }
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
    if (this._demandes) this._chargeTitres();
  }
  async _chargeTitres() {
    const manque = this._demandes.filter((r) => r.media && !this._titres[`${r.type}${r.media.tmdbId}`]);
    let i = 0, n = 0;
    const worker = async () => {
      while (i < manque.length) {
        const r = manque[i++];
        try {
          const d = await this._get(`${r.type === 'tv' ? 'tv' : 'movie'}/${r.media.tmdbId}`);
          this._titres[`${r.type}${r.media.tmdbId}`] = { t: d.title || d.name || '?', a: String(d.releaseDate || d.firstAirDate || '').slice(0, 4), p: d.posterPath || '' };
        } catch (e) { this._titres[`${r.type}${r.media.tmdbId}`] = { t: `#${r.media.tmdbId}`, a: '', p: '' }; }
        if (++n % 5 === 0) this._maj();
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    this._ecrireCache(); this._maj();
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
    const a = el.dataset.a;
    if (a === 'fold') { this._open[el.dataset.k] = !this._open[el.dataset.k]; this._maj(); }
    else if (a === 'filtre') { this._filtre = el.dataset.f; this._maj(); }
    else if (a === 'qual') { this._qual = el.dataset.q; this._maj(); }
    else if (a === 'actualiser') this._charge();
    else if (a === 'chercher') this._chercher();
    else if (a === 'demander') {
      const [d, s] = this._c.commande_demande.split('.');
      try {
        const r = await this._hass.callWS({ type: 'call_service', domain: d, service: s, service_data: { media_type: el.dataset.t, media_id: +el.dataset.id, is4k: el.dataset.k === '1' }, return_response: true });
        const st = r.response && r.response.status;
        this._msg = st && st >= 400 ? `Seerr a refusé la demande (${st}).` : 'Demande envoyée ✓';
      } catch (err) { this._msg = 'Échec : ' + (err.message || err); }
      this._maj(); setTimeout(() => { this._msg = null; this._maj(); this._charge(); }, 2500);
    }
  }

  _maj() {
    if (!this._hass || !this._c) return;
    const sr = this.shadowRoot, foc = sr.querySelector('input:focus'), val = foc ? foc.value : null;
    const S = this._hass.states, sn = (n) => { const s = S[`sensor.seerr_${n}`]; return s && !isNaN(parseFloat(s.state)) ? parseInt(s.state, 10) : null; };
    const D = this._demandes, cnt = { recherche: 0, cours: 0, attente: 0, dispo: 0, supprime: 0, refusee: 0, inconnu: 0 };
    const qok = (r) => this._qual === 'toutes' || (this._qual === '4k') === !!r.is4k;
    if (D) D.filter(qok).forEach((r) => { cnt[srrStatut(r).cle]++; });
    const films = D ? D.filter((r) => qok(r) && r.type === 'movie').length : sn('movie_requests'), series = D ? D.filter((r) => qok(r) && r.type === 'tv').length : sn('tv_requests');
    const tot = D ? D.filter(qok).length : sn('total_requests');
    const v = (x) => (x == null ? '–' : x);
    const t = (val2, l, c = '') => `<div class="t ${c}"><b>${v(val2)}</b><span>${l}</span></div>`;
    const pb = sn('total_issues');
    const pastille = pb ? `<span class="pill b">${pb} problème(s)</span>` : '<span class="pill">0 problème</span>';
    const tuiles = `<div class="in"><div class="grid">${t(tot, 'Total')}${t(films, 'Films')}${t(series, 'Séries')}</div><div class="sp"></div><div class="grid">${t(D ? cnt.recherche : sn('processing_requests'), 'Pas trouvé', 'warn')}${t(D ? cnt.cours : '–', 'Téléchargement', 'pri')}${t(D ? cnt.dispo : sn('available_requests'), 'Disponibles', 'ok')}</div>${D ? `<div class="sm" style="margin-top:6px">En attente ${cnt.attente} · supprimés ${cnt.supprime} · refusées ${cnt.refusee}${cnt.inconnu ? ' · inconnu ' + cnt.inconnu : ''}</div>` : ''}${this._err ? '' : !D ? '<div class="sm" style="margin-top:6px">Compteurs de l’intégration (statut réel en cours de lecture…)</div>' : ''}</div>`;
    let demandes;
    if (this._err) demandes = `<div class="hach zone">${srrEsc(this._err)}</div><span class="btn o" style="margin-top:8px" data-a="actualiser">⟳ Réessayer</span>`;
    else if (!D) demandes = '<div class="sm">Chargement…</div>';
    else {
      const gp = {}, ordre = [];
      D.filter(qok).forEach((r) => { const k = r.type + (r.media && r.media.tmdbId); if (!gp[k]) { gp[k] = []; ordre.push(k); } gp[k].push(r); });
      const liste = ordre.map((k) => gp[k].sort((a, b) => !!a.is4k - !!b.is4k)).filter((g) => this._filtre === 'toutes' || g.some((r) => srrStatut(r).cle === this._filtre));
      demandes = `<div class="chips">${SRR_QUALITES.map(([k, l]) => `<span class="chip ${k === this._qual ? 'on' : ''}" data-a="qual" data-q="${k}">${l}</span>`).join('')}</div><div class="chips">${SRR_FILTRES.map(([k, l]) => `<span class="chip ${k === this._filtre ? 'on' : ''}" data-a="filtre" data-f="${k}">${l}${k !== 'toutes' ? ' ' + (cnt[k] || 0) : ''}</span>`).join('')}</div>` +
        (liste.slice(0, 40).map((g) => {
          const r = g[0], ti = (r.media && this._titres[`${r.type}${r.media.tmdbId}`]) || {};
          const qui = r.requestedBy && (r.requestedBy.displayName || r.requestedBy.username), date = g.map((x) => x.updatedAt || x.createdAt).sort().pop();
          const pills = g.map((x) => { const st = srrStatut(x); const sn = (x.seasons || []).map((y) => y.seasonNumber).filter((n) => n > 0).sort((a, b) => a - b), sl = [];
            sn.forEach((n) => { const l = sl[sl.length - 1]; if (l && l[1] === n - 1) l[1] = n; else sl.push([n, n]); });
            const sx = sl.map((l) => (l[0] === l[1] ? 'S' + l[0] : `S${l[0]}-${l[1]}`)).join(', ');
            return `<div class="st ${st.c}">${x.is4k ? '4K' : 'HD'}${sx ? ' · ' + sx : ''} · ${st.l}</div>`; }).join('');
          return `<div class="row">${this._poster(ti.p, [...new Set(g.map((x) => (x.is4k ? '4K' : 'HD')))].sort().reverse())}<div style="flex:1;min-width:0"><b class="nom">${srrEsc(ti.t || '…')}${ti.a ? ` <span class="sm">(${ti.a})</span>` : ''}</b><div class="sm">${r.type === 'tv' ? 'Série' : 'Film'}${qui ? ' · ' + srrEsc(qui) : ''}${date ? ' · ' + new Date(date).toLocaleDateString('fr-FR') : ''}</div></div><div class="sts">${pills}</div></div>`;
        }).join('') || '<div class="sm">Aucune demande dans cette catégorie.</div>') + (liste.length > 40 ? `<div class="sm">… et ${liste.length - 40} autres</div>` : '') +
        `<span class="btn o" style="margin-top:8px" data-a="actualiser">⟳ Actualiser</span>`;
    }
    let rech = `<input name="q" placeholder="Chercher un film ou une série…" autocomplete="off"><span class="btn" data-a="chercher">🔍 Chercher</span>`;
    if (this._recherche === 'charge') rech += '<div class="sm" style="margin-top:8px">Recherche…</div>';
    else if (Array.isArray(this._recherche)) rech += (this._recherche.map((x) => {
      const lab = { 2: 'En attente', 3: 'Demandé', 4: 'Partiel', 5: 'Disponible' };
      const q = (k) => { const ms = x.mediaInfo && (k ? x.mediaInfo.status4k : x.mediaInfo.status); return ms >= 2 && ms <= 5 ? `<span class="pill ${ms === 5 ? '' : 'p'}">${k ? '4K' : 'HD'} · ${lab[ms]}</span>` : `<span class="btn" data-a="demander" data-t="${x.mediaType}" data-id="${x.id}" data-k="${k ? 1 : 0}">＋ ${k ? '4K' : 'HD'}</span>`; };
      return `<div class="row">${this._poster(x.posterPath)}<div style="flex:1;min-width:0"><b class="nom">${srrEsc(x.title || x.name)}</b><div class="sm">${x.mediaType === 'tv' ? 'Série' : 'Film'} · ${String(x.releaseDate || x.firstAirDate || '').slice(0, 4) || '–'}</div></div><div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end">${q(false)}${q(true)}</div></div>`;
    }).join('') || '<div class="sm" style="margin-top:8px">Aucun résultat.</div>');
    if (this._msg) rech += `<div class="sm ok">${srrEsc(this._msg)}</div>`;
    const fold = (k, e, ti, inner) => `<div class="sec"><div class="hd s" data-a="fold" data-k="${k}"><span class="e">${e}</span>${ti}<span class="chev">${this._open[k] ? '▾' : '▸'}</span></div>${this._open[k] ? `<div class="in">${inner}</div>` : ''}</div>`;
    sr.innerHTML = `<style>${SRR_CSS}</style><ha-card><div class="hd"><span class="e">🍿</span>${srrEsc(this._c.title)}<span class="r">${pastille}</span></div>${tuiles}${fold('demandes', '⏳', 'Demandes' + (D ? ` (${D.length})` : ''), demandes)}${fold('recherche', '🔍', 'Chercher et demander', rech)}</ha-card>`;
    if (foc && val != null) { const n = sr.querySelector('input[name=q]'); if (n) { n.value = val; n.focus(); } }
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
`;
customElements.define('seerr-card', SeerrCard);

class SeerrCardEditor extends HTMLElement {
  setConfig(config) { this._c = config; this._rendre(); }
  set hass(h) { this._hass = h; if (this._f) this._f.hass = h; else this._rendre(); }
  _rendre() {
    if (!this._hass || !this._c) return;
    if (!this._f) {
      this._f = document.createElement('ha-form');
      const L = { title: 'Titre', commande_lecture: 'Commande de lecture (rest_command)', commande_demande: 'Commande de demande (rest_command)', max_demandes: 'Demandes lues par page', plie_demandes: 'Demandes repliées', plie_recherche: 'Recherche repliée' };
      this._f.computeLabel = (s) => L[s.name] || s.name;
      this._f.schema = [{ name: 'title', selector: { text: {} } }, { name: 'commande_lecture', selector: { text: {} } }, { name: 'commande_demande', selector: { text: {} } },
        { name: 'max_demandes', selector: { number: { min: 10, max: 100, step: 10, mode: 'box' } } },
        { name: 'plie_demandes', selector: { boolean: {} } }, { name: 'plie_recherche', selector: { boolean: {} } }];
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
window.customCards.push({ type: 'seerr-card', name: 'Seerr', description: 'Demandes avec leur vrai statut, recherche et demande de film ou série (API Seerr)', preview: false });
