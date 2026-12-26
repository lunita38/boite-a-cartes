/*
 * transmission-gestion-card — gère une ou plusieurs instances Transmission (intégration officielle).
 * Un sélecteur d'instance en haut ; une instance indisponible est montrée en zone hachurée
 * (elle redevient utilisable toute seule quand l'intégration est réparée).
 * Chaque instance se déclare par son capteur « Statut » (ex. sensor.transmission_ha_status) :
 * les autres entités en sont déduites. L'entrée de configuration sert aux actions
 * (liste des torrents, ajout, démarrage, arrêt, suppression).
 * Détail des fichiers d'un torrent : l'intégration ne le fournit pas, la carte interroge donc l'API de
 * Transmission (torrent-get) par la commande REST `transmission_rpc` (à déclarer dans configuration.yaml)
 * avec l'adresse de l'instance (adresse_1…, ex. 192.168.1.48:9091).
 * Réglages plats (éditeur ha-form) : nom_1, statut_1, entree_1, adresse_1, nom_2, statut_2, entree_2, adresse_2, nom_3…
 */
const TRM_DEFAUTS = { title: 'Transmission', plie_torrents: true, plie_ajout: true, auto_secondes: 15, commande_rpc: 'rest_command.transmission_rpc' };
const trmTaille = (o) => { const n = +o || 0; if (n >= 1e9) return (n / 1e9).toFixed(2).replace('.', ',') + ' Go'; if (n >= 1e6) return (n / 1e6).toFixed(0) + ' Mo'; if (n >= 1e3) return (n / 1e3).toFixed(0) + ' Ko'; return n + ' o'; };
const TRM_STATUTS = { idle: 'Inactif', up_down: 'Échange', seeding: 'Partage', downloading: 'Téléchargement' };
const TRM_TORRENT = { seeding: 'Partage', downloading: 'Téléchargement', stopped: 'Arrêté', paused: 'Arrêté', checking: 'Vérification', 'check pending': 'Vérification', 'download pending': 'En attente', 'seed pending': 'En attente' };
const trmOk = (s) => s && s.state !== 'unavailable' && s.state !== 'unknown';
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
      return { nom: this._c['nom_' + i] || p, statut: st, p, entree: this._c['entree_' + i], adresse: (this._c['adresse_' + i] || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '') };
    });
    this._sel = Math.min(this._sel || 0, this._inst.length - 1);
    this._open = this._open || { torrents: !this._c.plie_torrents, ajout: !this._c.plie_ajout };
    this._confirm = null; this._torrents = null; this._err = null; this._charge1 = false; this._sess = this._sess || {}; this._fich = this._fich || {}; this._fichOuv = this._fichOuv || {};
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
    const sig = this._inst.map((i) => ['status', 'download_speed', 'upload_speed', 'active_torrents', 'completed_torrents', 'paused_torrents', 'session_ratio', 'available_disk_space']
      .map((n) => (h.states[`sensor.${i.p}_${n}`] || {}).state).concat([(h.states[`switch.${i.p}_turtle_mode`] || {}).state, (h.states[`switch.${i.p}_switch`] || {}).state]).join(',')).join('|');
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
    Object.keys(this._fichOuv).filter((k) => this._fichOuv[k] && k.startsWith(i.p + ':')).forEach((k) => this._chargeFichiers(i, +k.split(':')[1], true));
  }
  // fichiers d'un torrent : API Transmission (torrent-get) via la commande REST transmission_rpc, avec la poignée de main « session id »
  async _rpc(i, methode, args) {
    const [d, s] = this._c.commande_rpc.split('.');
    const appel = async () => {
      const r = await this._hass.callWS({ type: 'call_service', domain: d, service: s, service_data: { adresse: i.adresse, session: this._sess[i.p] || '', payload: JSON.stringify({ method: methode, arguments: args }) }, return_response: true });
      return r.response || {};
    };
    let rep = await appel();
    if (rep.status === 409) {
      const h = rep.headers || {}, k = Object.keys(h).find((x) => x.toLowerCase() === 'x-transmission-session-id');
      if (k) { this._sess[i.p] = h[k]; rep = await appel(); }
    }
    if (rep.status === 401) throw new Error('Transmission refuse l’identifiant : vérifie transmission_auth dans secrets.yaml.');
    if (rep.status >= 400) throw new Error('Transmission a répondu ' + rep.status);
    let c = rep.content;
    if (typeof c === 'string') { try { c = JSON.parse(c); } catch (e) { throw new Error('Réponse inattendue de Transmission (adresse correcte ?)'); } }
    if (!c || c.result !== 'success') throw new Error((c && c.result) || 'Réponse vide');
    return c.arguments || {};
  }
  async _chargeFichiers(i, id, silencieux) {
    const k = `${i.p}:${id}`;
    if (!silencieux) { this._fich[k] = 'charge'; this._maj(true); }
    try {
      const a = await this._rpc(i, 'torrent-get', { ids: [id], fields: ['id', 'files', 'fileStats'] }), t = (a.torrents || [])[0];
      this._fich[k] = t ? (t.files || []).map((f, n) => Object.assign({}, f, { st: (t.fileStats || [])[n] || {} })) : [];
    } catch (e) {
      const m = (e && e.message) || String(e);
      this._fich[k] = { err: /not found|introuvable/i.test(m) ? 'Commande transmission_rpc introuvable : ajoute-la dans configuration.yaml (voir la documentation de la carte).' : m };
    }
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
    else if (a === 'fichiers') {
      const k = `${i.p}:${el.dataset.id}`; this._fichOuv[k] = !this._fichOuv[k]; this._maj(true);
      if (this._fichOuv[k]) { if (!i.adresse) { this._fich[k] = { err: 'Indique l’adresse de cette instance (ex. 192.168.1.48:9091) dans les réglages de la carte.' }; this._maj(true); } else this._chargeFichiers(i, +el.dataset.id); }
    }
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
<div class="sp"></div><div class="grid">${t(`${trmNum(disk, 0)} <small>${u(disk)}</small>`, 'Disque libre')}${t(tort && tort.state === 'on' ? '🐢 activé' : '🐢 off', 'Mode tortue', tort && tort.state === 'on' ? 'warn' : '', 'data-a="tortue"')}${t(sw && sw.state === 'on' ? '⏸ Tout' : '▶ Tout', sw && sw.state === 'on' ? 'Tout suspendre' : 'Tout reprendre', '', 'data-a="tout"')}</div>`;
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
<div class="acts"><span class="btn o" data-a="${pause ? 'start' : 'stop'}" data-id="${t.id}">${pause ? '▶ Reprendre' : '⏸ Pause'}</span><span class="btn o ${c1 ? 'bad' : ''}" data-a="suppr" data-id="${t.id}">${c1 ? 'Confirmer ?' : '🗑 Retirer'}</span><span class="btn o ${c2 ? 'bad' : ''}" data-a="suppr_data" data-id="${t.id}">${c2 ? 'Confirmer ?' : '🗑 + fichiers'}</span></div>${this._htmlFichiers(i, t)}</div></div>`;
    }).join('') || '<div class="sm">Aucun torrent.</div>';
    return `${l}<span class="btn o" style="margin-top:8px" data-a="actualiser">⟳ Actualiser</span>`;
  }
  _htmlFichiers(i, t) {
    const k = `${i.p}:${t.id}`, ouv = this._fichOuv[k], F = this._fich[k];
    let corps = '';
    if (ouv) {
      if (F === 'charge' || !F) corps = '<div class="sm" style="margin-top:6px">Chargement des fichiers…</div>';
      else if (F.err) corps = `<div class="hach zone" style="margin-top:6px;font-size:12px">${trmEsc(F.err)}</div>`;
      else if (!F.length) corps = '<div class="sm" style="margin-top:6px">Aucun fichier.</div>';
      else {
        const L = F.slice().sort((a, b) => a.name.localeCompare(b.name)), tot = L.reduce((n, f) => n + (f.length || 0), 0), fait = L.reduce((n, f) => n + (f.bytesCompleted || 0), 0);
        corps = `<div class="fic"><div class="sm" style="margin:6px 0 2px">${L.length} fichier${L.length > 1 ? 's' : ''} · ${trmTaille(fait)} sur ${trmTaille(tot)}</div>` + L.slice(0, 100).map((f) => {
          const parts = f.name.split('/'), base = parts.pop(), dir = parts.slice(1).join('/'), pc = f.length ? Math.round(((f.bytesCompleted || 0) / f.length) * 100) : 0, ign = f.st.wanted === false;
          return `<div class="fi ${ign ? 'ign' : ''}"><div class="fn">${trmEsc(base)}</div><div class="sm">${dir ? trmEsc(dir) + ' · ' : ''}${trmTaille(f.length)} · ${ign ? 'ignoré' : pc + ' %'}</div><div class="bar"><i style="width:${ign ? 0 : pc}%"></i></div></div>`;
        }).join('') + (L.length > 100 ? `<div class="sm">… et ${L.length - 100} autres</div>` : '') + '</div>';
      }
    }
    return `<div class="acts" style="margin-top:6px"><span class="btn o" data-a="fichiers" data-id="${t.id}">📄 Fichiers ${ouv ? '▴' : '▾'}</span></div>${corps}`;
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
.acts{display:flex;flex-wrap:wrap;gap:6px}.fic{margin-top:4px;border-left:2px solid var(--divider-color);padding-left:8px}.fi{padding:4px 0}.fn{font-size:12px;font-weight:700;word-break:break-word}.fi .bar{height:4px;margin:3px 0 0}.fi.ign{opacity:.55}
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
      const L = { title: 'Titre', plie_torrents: 'Liste des torrents repliée', plie_ajout: 'Ajout repliée', auto_secondes: 'Actualisation de la liste (secondes)', commande_rpc: 'Commande REST pour les fichiers (rest_command)' };
      [1, 2, 3].forEach((n) => { L['adresse_' + n] = `Instance ${n} : adresse pour les fichiers (ex. 192.168.1.48:9091)`; L['nom_' + n] = `Instance ${n} : nom`; L['statut_' + n] = `Instance ${n} : capteur « Statut » (les autres entités en sont déduites)`; L['entree_' + n] = `Instance ${n} : entrée Transmission (pour gérer les torrents)`; });
      this._f.computeLabel = (s) => L[s.name] || s.name;
      const inst = (n) => [
        { name: 'nom_' + n, selector: { text: {} } },
        { name: 'statut_' + n, selector: { entity: { domain: 'sensor', integration: 'transmission' } } },
        { name: 'entree_' + n, selector: { config_entry: { integration: 'transmission' } } },
        { name: 'adresse_' + n, selector: { text: {} } },
      ];
      this._f.schema = [{ name: 'title', selector: { text: {} } }, ...inst(1), ...inst(2), ...inst(3),
        { name: 'commande_rpc', selector: { text: {} } },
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
window.customCards.push({ type: 'transmission-gestion-card', name: 'Transmission', description: 'Une ou plusieurs instances Transmission : stats, torrents et leurs fichiers, ajout, mode tortue', preview: false });
