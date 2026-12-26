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
