/*
 * repli-card — un encart repliable (bandeau charte Paramètres) qui contient d'autres cartes.
 * Les cartes contenues sont créées au premier dépliage ; l'état ouvert/fermé est gardé pendant la session.
 * Exemple : { type: 'custom:repli-card', title: 'Dextro', icon: '🩸', open: true, cards: [ { type: 'entities', ... } ] }
 */
const RC_LABELS = { title: 'Titre', subtitle: 'Sous-titre', icon: 'Icône (emoji)', open: 'Ouvert au départ', color: 'Couleur du bandeau', cards: 'Cartes contenues (YAML)' };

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
  setConfig(c) { this._c = Object.assign({ color: '#546e7a' }, c || {}); this._build(); }
  set hass(h) { this._hass = h; if (this._f) this._f.hass = h; }
  _build() {
    if (!this._f) {
      this._f = document.createElement('ha-form');
      this._f.computeLabel = s => RC_LABELS[s.name] || s.name;
      this._f.addEventListener('value-changed', e => { e.stopPropagation(); this._c = e.detail.value; this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._c }, bubbles: true, composed: true })); });
      this.appendChild(this._f);
    }
    this._f.hass = this._hass;
    this._f.schema = [
      { type: 'grid', name: '', schema: [{ name: 'title', selector: { text: {} } }, { name: 'icon', selector: { text: {} } }] },
      { name: 'subtitle', selector: { text: {} } },
      { type: 'grid', name: '', schema: [{ name: 'open', selector: { boolean: {} } }, { name: 'color', selector: { text: {} } }] },
      { name: 'cards', selector: { object: {} } },
    ];
    this._f.data = this._c;
  }
}

if (!customElements.get('repli-card')) customElements.define('repli-card', RepliCard);
if (!customElements.get('repli-card-editor')) customElements.define('repli-card-editor', RepliCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'repli-card', name: 'Encart repliable', description: 'Un encart repliable (bandeau charte Paramètres) qui contient d’autres cartes', preview: false });
