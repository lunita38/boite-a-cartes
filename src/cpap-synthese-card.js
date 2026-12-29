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
