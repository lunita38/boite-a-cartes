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
