/*
 * insuline-stock-card — stock d'insuline d'un animal (flacon entamé + réserve), injections déduites toutes seules.
 * Les injections sont déduites par une automatisation (ici : 21 h) ; la carte affiche le stock, les jours restants,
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
  etats_deux_injections: 'Présent, Mode invité, Calcul en cours',
  script_corriger: 'script.insuline_peter_corriger',
  script_nouveau: 'script.insuline_peter_nouveau_flacon',
  script_achete: 'script.insuline_peter_flacon_achete',
  flacon_ui: 400, duree_flacon: 28, jours_alerte: 7, replie: false,
};
const IS_LABELS = {
  title: 'Titre', icon: 'Icône (emoji)', stock: 'Stock du flacon entamé (UI)', reserve: 'Flacons de réserve', ouverture: "Date d'ouverture du flacon",
  dose_jour: 'Dose déduite aujourd’hui', dose_matin: 'Dose du matin', dose_soir: 'Dose du soir', etat_maison: 'Présence (liste)',
  etats_deux_injections: 'États = 2 injections (séparés par des virgules)', script_corriger: 'Script « corriger »', script_nouveau: 'Script « nouveau flacon »',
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
    const deux = c.etats_deux_injections.split(',').map(x => x.trim()).includes(st);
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
 <div class="t"><div><span>☀️ Matin</span><b>${fmt(d.m)} UI</b><span>déduit à 21 h</span></div><div style="${d.deux ? '' : 'opacity:.45'}"><span>🌙 Soir</span><b>${fmt(d.s)} UI</b><span>${d.deux ? 'déduit à 21 h' : 'pas aujourd’hui (' + (d.st || '?') + ')'}</span></div></div>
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
      { name: 'etat_maison', selector: E('input_select') }, { name: 'etats_deux_injections', selector: { text: {} } },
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
