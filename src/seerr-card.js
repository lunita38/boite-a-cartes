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
