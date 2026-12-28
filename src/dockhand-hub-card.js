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
