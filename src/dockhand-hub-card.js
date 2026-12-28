/*
 * dockhand-hub-card — tableau de bord Dockhand : un onglet par environnement,
 * conteneurs en pastilles colorées (touche = détail et actions), ressources,
 * planifications et stacks en encarts repliables.
 * Demande l'intégration Dockhand (raetha/ha-dockhand). Les entités sont retrouvées
 * par appareil (registre des appareils), pas par nom : aucun entity_id à saisir.
 */
const DH_RE = {
  etat: /(_etat|_state|_status)$/,
  sante: /(_sante|_health)$/,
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
    this._open = this._open || {
      ressources: true, planifs: false, stacks: false, majs: true, tout_planifs: false,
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
      if (d.manufacturer === 'Dockhand') devs[id] = { id, nom: dhNom(d), model: d.model, version: d.sw_version, ents: [] };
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
      const idMem = mems.find((id) => h.states[id].attributes.unit_of_measurement !== '%');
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
        cpu: st(idCpu), mem: st(idMem), memPct: st(idMemPct), version: d.version,
        majVersion: idMaj ? h.states[idMaj].attributes.latest_version : null,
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
    const mien = tous.find((x) => x.e.id === env.id).cs;
    const total = tous.reduce((n, x) => n + x.cs.length, 0);
    const enMarche = tous.reduce((n, x) => n + x.cs.filter((k) => k.cat === 'ok' || k.cat === 'attention').length, 0);
    const pb = tous.reduce((n, x) => n + x.cs.filter((k) => k.cat === 'arrete' || k.cat === 'attention').length, 0);
    const nbMaj = tous.reduce((n, x) => n + x.cs.filter((k) => k.maj).length, 0);
    const sousTitre = pb ? `${pb} à surveiller · ${nbMaj} mise${nbMaj > 1 ? 's' : ''} à jour` : `Tout va bien · ${nbMaj} mise${nbMaj > 1 ? 's' : ''} à jour`;

    const onglets = tous.map(({ e, cs }) => {
      const ok = cs.filter((k) => k.cat === 'ok' || k.cat === 'attention').length;
      const mal = cs.some((k) => k.cat === 'arrete' || k.cat === 'attention');
      return `<button class="tab ${e.id === env.id ? 'on' : ''}" data-act="tab" data-id="${e.id}">${dhEsc(e.nom)} <small>${ok}/${cs.length}</small>${mal ? '<i class="pt"></i>' : ''}</button>`;
    }).join('');

    const pastilles = mien.map((k) => `<button class="dot ${k.cat} ${this._sel === k.d.id ? 'sel' : ''}" data-act="sel" data-id="${k.d.id}">${dhEsc(k.nom.slice(0, 2).toUpperCase())}${k.maj ? '<b class="up">↑</b>' : ''}</button>`).join('');
    const detail = this._detail(mien.find((k) => k.d.id === this._sel));

    const blocs = [];
    if (c.afficher_ressources !== false) blocs.push(this._blocRessources(env, mien));
    blocs.push(this._blocMaj(tous));
    if (c.afficher_planifications !== false) blocs.push(this._blocPlanifs(env));
    if (c.afficher_stacks !== false) blocs.push(this._blocStacks(env));

    this.shadowRoot.innerHTML = `${this._css(sombre)}
<ha-card>
  <div class="band"><b>🐳 ${dhEsc(c.title)}</b><small>${envs.length} environnement${envs.length > 1 ? 's' : ''} · ${enMarche}/${total} conteneurs · ${sousTitre}</small></div>
  <div class="pad">
    <div class="tabs">${onglets}</div>
    <div class="sec"><div class="st">Conteneurs <span>touche = détail</span></div>
      <div class="dots">${pastilles}</div>
      <div class="leg"><i class="ok"></i>marche <i class="arrete"></i>arrêté <i class="cree"></i>créé <i class="attention"></i>à voir <b class="up2">↑</b>MAJ</div>
      ${detail}
    </div>
    ${blocs.join('')}
  </div>
</ha-card>`;
    this.shadowRoot.querySelectorAll('[data-act]').forEach((el) => el.addEventListener('click', (ev) => this._clic(ev, el)));
  }

  _bloc(cle, titre, resume, contenu) {
    const o = this._open[cle];
    return `<div class="sec"><button class="st fold" data-act="fold" data-k="${cle}"><span>${titre}</span><span>${resume ? `<em>${resume}</em>` : ''}${o ? '▾' : '▸'}</span></button>${o ? `<div class="body">${contenu}</div>` : ''}</div>`;
  }

  _blocRessources(env, cs) {
    const h = this._hass;
    const g = (re, dom = 'sensor') => this._trouve(env, dom, re);
    const st = (id) => (id ? h.states[id] : null);
    const cpu = st(g(DH_RE.cpu));
    const mu = st(g(DH_RE.memUsed));
    const mt = st(g(DH_RE.memTotal));
    const di = st(g(DH_RE.disque));
    const im = st(g(DH_RE.images));
    const vo = st(g(DH_RE.volumes));
    const pct = (a, b) => (a && b && parseFloat(b.state) > 0 ? Math.min(100, (parseFloat(a.state) / parseFloat(b.state)) * 100) : 0);
    const tuile = (cls, val, lib) => `<div class="t ${cls}"><b>${val}</b><span>${lib}</span></div>`;
    const tuiles = [
      cpu ? tuile('bl', `${dhNb(cpu.state, 1)} %`, 'CPU') : '',
      mu && mt ? tuile('vi', `${dhMo(mu.state)}`, `mémoire / ${dhMo(mt.state)}`) : '',
      di ? tuile('am', dhMo(di.state), 'disque') : '',
      im ? tuile('ok', dhNb(im.state), 'images') : '',
      vo ? tuile('cy', dhNb(vo.state), 'volumes') : '',
    ].join('');
    // top consommateurs (stats par conteneur)
    const top = cs.filter((k) => k.cpu !== undefined && !isNaN(parseFloat(k.cpu))).sort((a, b) => parseFloat(b.cpu) - parseFloat(a.cpu)).slice(0, 5);
    const lignes = top.length ? `<div class="sub">Plus gourmands</div>` + top.map((k) => `<div class="li"><span>${dhEsc(k.nom)}</span><div class="bar"><u style="width:${Math.min(100, parseFloat(k.cpu) * 4)}%"></u></div><em>${dhNb(k.cpu, 1)} % · ${k.mem !== undefined ? dhMo(k.mem) : '—'}</em></div>`).join('') : '';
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
      ? liste.map(({ k }) => `<div class="li"><span>${dhEsc(k.nom)}</span><em>${dhEsc(k.version || '')} → ${dhEsc(k.majVersion || '?')}</em><button class="btn" data-act="confirm" data-do="install" data-e="${k.idMaj}">⬆️</button></div>`).join('')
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
    const { par } = this._index();
    const tous = par(env, 'Stacks').filter((d) => /Stack/.test(d.model || '')).map((d) => {
      const idS = this._trouve(d, 'sensor', DH_RE.statutStack);
      const idN = this._trouve(d, 'sensor', DH_RE.nbStack);
      const idR = this._trouve(d, 'button', /(redeployer|redeploy)$/);
      return { nom: d.nom.split(' – ').pop(), statut: idS ? h.states[idS].state : 'unknown', nb: idN ? parseFloat(h.states[idN].state) || 0 : 0, idR, idSw: d.ents.find((i) => i.startsWith('switch.') && h.states[i]) };
    });
    const vides = tous.filter((s) => s.nb === 0 && (s.statut === 'created' || s.statut === 'unknown'));
    const vus = (this._config.masquer_stacks_vides !== false ? tous.filter((s) => !vides.includes(s)) : tous).sort((a, b) => a.nom.localeCompare(b.nom));
    const coul = (s) => (s === 'running' ? 'ok' : s === 'partial' ? 'attention' : s === 'stopped' ? 'arrete' : 'cree');
    const n = (s) => vus.filter((x) => x.statut === s).length;
    const lignes = vus.map((s) => `<div class="li"><i class="${coul(s.statut)}"></i><span>${dhEsc(s.nom)}</span><em>${s.nb} cont.</em>${s.idR ? `<button class="btn" data-act="confirm" data-do="press" data-e="${s.idR}">↻</button>` : ''}</div>`).join('');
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
      <div class="mes">${etatTxt}${sante}${k.version ? ` · ${dhEsc(k.version)}` : ''}${k.maj ? ` → <b>${dhEsc(k.majVersion || 'nouvelle version')}</b>` : ''}</div>${mesures}
      <div class="row act">${actions.join('')}</div><div class="conf" data-conf></div></div>`;
  }

  /* ---------- actions ---------- */
  _clic(ev, el) {
    const h = this._hass;
    const a = el.dataset.act;
    const e = el.dataset.e;
    if (a === 'tab') { this._tab = el.dataset.id; this._sel = null; this._render(); }
    else if (a === 'sel') { this._sel = this._sel === el.dataset.id ? null : el.dataset.id; this._render(); }
    else if (a === 'fold') { this._open[el.dataset.k] = !this._open[el.dataset.k]; this._render(); }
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
.band{background:#546e7a;color:#fff;padding:12px 14px}.band b{font-size:18px;display:block}.band small{opacity:.88;font-size:12px}
.pad{padding:10px}
.tabs{display:flex;gap:6px;margin-bottom:10px}
.tab{flex:1;position:relative;text-align:center;padding:7px 4px;border-radius:10px;border:1px solid var(--gr);font-weight:700;color:var(--tx)}
.tab small{font-weight:400;color:var(--sb)}.tab.on{background:#546e7a;color:#fff;border-color:#546e7a}.tab.on small{color:#fffc}
.pt{position:absolute;top:5px;right:6px;width:8px;height:8px;border-radius:50%;background:var(--wa)}
.sec{border:1px solid var(--gr);border-radius:10px;padding:10px;margin-bottom:8px}
.st{display:flex;justify-content:space-between;align-items:center;width:100%;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:var(--sb);text-align:left}
.st span:last-child{font-weight:400;text-transform:none;letter-spacing:0;font-size:12px}.st em{font-style:normal;margin-right:8px}
.body{margin-top:8px}
.dots{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0}
.dot{position:relative;width:34px;height:30px;border-radius:8px;font-size:11px;font-weight:700;color:#fff}
.dot.ok{background:var(--ok)}.dot.arrete{background:var(--er)}.dot.attention{background:var(--wa)}
.dot.cree,.dot.indispo{background:repeating-linear-gradient(45deg,var(--gr) 0 4px,transparent 4px 8px);color:var(--tx);border:1px solid var(--gr)}
.dot.sel{outline:2px solid var(--bl);outline-offset:1px}
.up{position:absolute;top:-5px;right:-4px;background:var(--bl);color:#fff;border-radius:50%;width:15px;height:15px;font-size:10px;line-height:15px}
.leg{font-size:11px;color:var(--sb)}.leg i{display:inline-block;width:9px;height:9px;border-radius:3px;margin:0 3px 0 8px;vertical-align:middle}.leg i:first-child{margin-left:0}
i.ok{background:var(--ok)}i.arrete{background:var(--er)}i.attention{background:var(--wa)}i.cree,i.indispo{background:repeating-linear-gradient(45deg,var(--gr) 0 3px,transparent 3px 6px);border:1px solid var(--gr)}
.up2{color:var(--bl);margin:0 3px 0 8px}
.det{margin-top:8px;border-radius:10px;padding:8px 10px;background:color-mix(in srgb,var(--ok) 12%,var(--cf));border:1px solid color-mix(in srgb,var(--ok) 35%,var(--gr))}
.det.arrete{background:color-mix(in srgb,var(--er) 12%,var(--cf));border-color:color-mix(in srgb,var(--er) 35%,var(--gr))}
.det.attention{background:color-mix(in srgb,var(--wa) 14%,var(--cf));border-color:color-mix(in srgb,var(--wa) 35%,var(--gr))}
.det.cree,.det.indispo{background:var(--cf);border-color:var(--gr)}
.dh{display:flex;justify-content:space-between;font-size:15px}.x{color:var(--sb)}
.mes{font-size:12px;color:var(--sb);margin-top:2px}
.row{display:flex;flex-wrap:wrap;gap:8px}.act{margin-top:8px}
.btn{border:1px solid var(--gr);border-radius:8px;padding:4px 9px;font-size:12px;color:var(--bl);background:var(--cf)}
.btn.warn{color:#fff;background:var(--er);border-color:var(--er)}
.t{flex:1 1 calc(50% - 4px);border-radius:10px;padding:8px 10px;border:1px solid var(--gr)}
.t b{font-size:20px;display:block;color:var(--tx)}.t span{font-size:12px;color:var(--sb)}
.t.bl{background:color-mix(in srgb,var(--bl) 14%,var(--cf))}.t.vi{background:color-mix(in srgb,var(--vi) 14%,var(--cf))}.t.am{background:color-mix(in srgb,var(--wa) 14%,var(--cf))}.t.ok{background:color-mix(in srgb,var(--ok) 14%,var(--cf))}.t.cy{background:color-mix(in srgb,var(--cy) 14%,var(--cf))}
.bar{flex:1;height:7px;border-radius:4px;background:var(--gr);overflow:hidden;min-width:40px}.bar u{display:block;height:100%;background:var(--bl)}.bar.big{margin:8px 0;height:8px}
.sub{font-size:12px;color:var(--sb);margin:8px 0 2px}
.li{display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--gr);font-size:13px}.li:first-child{border-top:0}
.li>span{flex:1;min-width:0;overflow-wrap:anywhere}.li em{font-style:normal;color:var(--sb);font-size:12px;text-align:right}.li i{width:9px;height:9px;border-radius:50%;flex:none}.li.off{opacity:.5}
.vide{font-size:12px;color:var(--sb);padding:4px 0}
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
      ];
      this._form.computeLabel = (s) => s.label;
      this._form.addEventListener('value-changed', (ev) => {
        this._config = ev.detail.value;
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._config }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.data = Object.assign({ title: 'Docker', masquer_stacks_vides: true, afficher_ressources: true, afficher_planifications: true, afficher_stacks: true }, this._config);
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
