/*
 * pastilles-alerte-card — pastilles d'alerte cliquables, configurables depuis l'interface.
 * Ressource : /local/pastilles-alerte-card.js?v=1 (type module)
 *
 * Chaque pastille : un nom, une icône (emoji ou mdi:xxx), une couleur,
 * une condition (entité + opérateur + valeur), éventuellement
 *   - d'autres entités « OU » (même condition),
 *   - une condition supplémentaire « ET »,
 * un texte (avec {etat}, {etat:entité}, {attr:nom}, {attr:entité:nom}) et une action au toucher.
 */
const COULEURS = {
  rouge: '#e53935', orange: '#fb8c00', jaune: '#fdd835', vert: '#43a047',
  bleu: '#1e88e5', violet: '#8e24aa', gris: '#78909c',
};
const OPERATEURS = [
  { value: 'egal', label: 'est égal à' },
  { value: 'different', label: 'est différent de' },
  { value: 'sup', label: 'est supérieur à' },
  { value: 'inf', label: 'est inférieur à' },
  { value: 'contient', label: 'contient' },
  { value: 'dans', label: 'est parmi (valeurs séparées par des virgules)' },
  { value: 'pas_dans', label: "n'est pas parmi (valeurs séparées par des virgules)" },
];
const ACTIONS = [
  { value: 'plus_infos', label: "Ouvrir le détail de l'entité" },
  { value: 'naviguer', label: 'Aller vers une page' },
  { value: 'aucune', label: 'Ne rien faire' },
];

function couleurDe(p) {
  const c = p.couleur_perso;
  if (Array.isArray(c) && c.length === 3) return `rgb(${c[0]},${c[1]},${c[2]})`;
  if (typeof c === 'string' && c) return c;
  return COULEURS[p.couleur] || COULEURS.rouge;
}

function luminance(css) {
  let r, g, b;
  const m = css.match(/rgb\((\d+),(\d+),(\d+)\)/);
  if (m) { r = +m[1]; g = +m[2]; b = +m[3]; }
  else if (/^#[0-9a-f]{6}$/i.test(css)) { r = parseInt(css.slice(1, 3), 16); g = parseInt(css.slice(3, 5), 16); b = parseInt(css.slice(5, 7), 16); }
  else return 0;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function comparer(op, actuel, valeur) {
  const a = String(actuel === undefined || actuel === null ? '' : actuel);
  const v = String(valeur === undefined || valeur === null ? '' : valeur);
  const liste = () => v.split(',').map((x) => x.trim());
  switch (op || 'egal') {
    case 'egal': return a === v;
    case 'different': return a !== v;
    case 'sup': return parseFloat(a) > parseFloat(v);
    case 'inf': return parseFloat(a) < parseFloat(v);
    case 'contient': return a.toLowerCase().includes(v.toLowerCase());
    case 'dans': return liste().includes(a);
    case 'pas_dans': return !liste().includes(a);
    default: return false;
  }
}

class PastillesAlerteCard extends HTMLElement {
  setConfig(config) {
    if (!config) throw new Error('Configuration manquante');
    this._config = { pastilles: [], ...config };
    if (!this._root) {
      this._root = this.attachShadow({ mode: 'open' });
      this._root.addEventListener('click', (e) => this._clic(e));
    }
    this._rendre();
  }

  set hass(hass) {
    this._hass = hass;
    this._rendre();
  }

  getCardSize() { return 1; }

  static getConfigElement() { return document.createElement('pastilles-alerte-card-editor'); }

  static getStubConfig() {
    return { type: 'custom:pastilles-alerte-card', pastilles: [] };
  }

  _valeur(entite, attribut) {
    const s = this._hass && this._hass.states[entite];
    if (!s) return undefined;
    return attribut ? s.attributes[attribut] : s.state;
  }

  _vrai(p) {
    if (!p.entite) return false;
    const entites = [p.entite, ...(p.ou_entites || [])];
    const ok = entites.some((e) => {
      const v = this._valeur(e, p.attribut);
      return v !== undefined && comparer(p.operateur, v, p.valeur);
    });
    if (!ok) return false;
    if (p.et_entite) {
      const v = this._valeur(p.et_entite, p.et_attribut);
      if (v === undefined || !comparer(p.et_operateur, v, p.et_valeur)) return false;
    }
    return true;
  }

  _texte(p) {
    const modele = p.texte || p.nom || '';
    return modele.replace(/\{(etat|attr)(?::([^}]*))?\}/g, (m, type, reste) => {
      const parts = (reste || '').split(':').filter((x) => x !== '');
      if (type === 'etat') return this._valeur(parts[0] || p.entite) ?? '?';
      if (parts.length >= 2) return this._valeur(parts[0], parts[1]) ?? '?';
      return this._valeur(p.entite, parts[0]) ?? '?';
    });
  }

  _rendre() {
    if (!this._root || !this._hass || !this._config) return;
    const liste = (this._config.pastilles || []).map((p, i) => ({ p, i })).filter(({ p }) => this._vrai(p));
    const html = liste.map(({ p, i }) => {
      const col = couleurDe(p);
      const ic = p.icone || '';
      const icone = ic.includes(':') ? `<ha-icon icon="${ic}"></ha-icon>` : `<span class="e">${ic}</span>`;
      const clic = (p.action || 'plus_infos') !== 'aucune';
      const seule = !!p.icone_seule && !!ic;
      const txt = seule ? '' : `<span>${this._echapper(this._texte(p))}</span>`;
      const opaque = !!p.opaque;
      const encre = opaque ? (luminance(col) > 0.65 ? '#202124' : '#ffffff') : 'var(--primary-text-color)';
      const fond = opaque ? col : `color-mix(in srgb, ${col} 18%, var(--card-background-color))`;
      return `<button class="p ${clic ? 'clic' : ''} ${seule ? 'seule' : ''}" data-i="${i}" style="--c:${col};--fond:${fond};--encre:${encre};--ic:${opaque ? encre : col}">${ic ? icone : ''}${txt}</button>`;
    }).join('');
    const nouveau = html;
    if (nouveau === this._dernier) return;
    this._dernier = nouveau;
    this._root.innerHTML = `
      <style>
        :host { display: block; }
        .zone { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }
        .p { display: inline-flex; align-items: center; gap: 5px; border-radius: 20px; padding: 5px 11px;
             font: inherit; font-size: 13px; font-weight: 700; color: var(--encre);
             border: 1px solid var(--c); background: var(--fond);
             white-space: nowrap; cursor: default; }
        .p.clic { cursor: pointer; }
        .p.seule { width: 34px; height: 34px; padding: 0; justify-content: center; border-radius: 50%; }
        .p.seule .e { font-size: 16px; }
        ha-icon { --mdc-icon-size: 16px; color: var(--ic); }
      </style>
      <div class="zone">${html}</div>`;
    this.style.display = liste.length ? 'block' : 'none';
  }

  _echapper(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  _clic(e) {
    const b = e.target.closest && e.target.closest('.p');
    if (!b) return;
    const p = (this._config.pastilles || [])[Number(b.dataset.i)];
    if (!p) return;
    const action = p.action || 'plus_infos';
    const cible = p.entite_action || p.entite;
    if (action === 'plus_infos' && cible) {
      this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: cible } }));
    } else if (action === 'naviguer' && p.chemin) {
      window.history.pushState(null, '', p.chemin);
      window.dispatchEvent(new CustomEvent('location-changed', { bubbles: true, composed: true, detail: { replace: false } }));
    }
  }
}

class PastillesAlerteCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = { pastilles: [], ...config };
    this._rendre();
  }

  set hass(hass) {
    this._hass = hass;
    this._root && this._root.querySelectorAll('ha-form').forEach((f) => { f.hass = hass; });
    if (!this._root) this._rendre();
  }

  _schema() {
    return [
      { name: 'nom', selector: { text: {} } },
      { name: 'icone', selector: { text: {} } },
      { name: 'couleur', selector: { select: { mode: 'dropdown', options: Object.keys(COULEURS).map((c) => ({ value: c, label: c[0].toUpperCase() + c.slice(1) })) } } },
      { name: 'couleur_perso', selector: { color_rgb: {} } },
      { name: 'opaque', selector: { boolean: {} } },
      { name: 'icone_seule', selector: { boolean: {} } },
      { name: 'entite', selector: { entity: {} } },
      { name: 'attribut', selector: { text: {} } },
      { name: 'operateur', selector: { select: { mode: 'dropdown', options: OPERATEURS } } },
      { name: 'valeur', selector: { text: {} } },
      { name: 'ou_entites', selector: { entity: { multiple: true } } },
      { name: 'et_entite', selector: { entity: {} } },
      { name: 'et_attribut', selector: { text: {} } },
      { name: 'et_operateur', selector: { select: { mode: 'dropdown', options: OPERATEURS } } },
      { name: 'et_valeur', selector: { text: {} } },
      { name: 'texte', selector: { text: {} } },
      { name: 'action', selector: { select: { mode: 'dropdown', options: ACTIONS } } },
      { name: 'entite_action', selector: { entity: {} } },
      { name: 'chemin', selector: { text: {} } },
    ];
  }

  _etiquette(s) {
    const noms = {
      nom: 'Nom de la pastille',
      icone: 'Icône (emoji, ou mdi:nom-icône)',
      couleur: 'Couleur (liste)',
      couleur_perso: 'Couleur personnalisée (remplace la liste)',
      opaque: 'Pastille opaque (fond plein)',
      icone_seule: 'Icône seule (sans texte)',
      entite: 'Entité à surveiller',
      attribut: "Attribut à lire (vide = l'état)",
      operateur: 'La pastille apparaît quand la valeur…',
      valeur: 'Valeur de comparaison',
      ou_entites: 'Autres entités (la pastille apparaît si UNE des entités répond à la condition)',
      et_entite: 'ET aussi : entité supplémentaire (facultatif)',
      et_attribut: 'ET aussi : attribut (vide = l\'état)',
      et_operateur: 'ET aussi : condition',
      et_valeur: 'ET aussi : valeur',
      texte: 'Texte affiché (facultatif : {etat}, {attr:attribut}, {etat:entité}, {attr:entité:attribut})',
      action: 'Au toucher',
      entite_action: "Entité à ouvrir au toucher (vide = l'entité surveillée)",
      chemin: 'Chemin de la page (ex. /lovelace-velux)',
    };
    return noms[s.name] || s.name;
  }

  _changer(pastilles) {
    this._config = { ...this._config, pastilles };
    this.dispatchEvent(new CustomEvent('config-changed', { bubbles: true, composed: true, detail: { config: this._config } }));
    this._rendre();
  }

  _rendre() {
    if (!this._config) return;
    if (!this._root) { this._root = this.attachShadow({ mode: 'open' }); }
    const ouvertes = this._ouvertes || (this._ouvertes = new Set());
    const liste = this._config.pastilles || [];
    this._root.innerHTML = `
      <style>
        .p { border: 1px solid var(--divider-color); border-radius: 10px; margin-bottom: 8px; overflow: hidden; }
        .t { display: flex; align-items: center; gap: 8px; padding: 10px 12px; cursor: pointer; font-weight: 600; }
        .t .n { flex: 1; }
        .t button { border: 1px solid var(--divider-color); background: var(--card-background-color); color: var(--primary-text-color);
                    border-radius: 8px; padding: 4px 8px; cursor: pointer; }
        .c { padding: 4px 12px 12px; }
        .ajout { width: 100%; padding: 12px; border-radius: 10px; border: 1px dashed var(--primary-color);
                 background: none; color: var(--primary-color); font-weight: 700; cursor: pointer; }
        .aide { color: var(--secondary-text-color); font-size: 12px; margin-bottom: 10px; }
      </style>
      <div class="aide">Chaque pastille s'affiche quand sa condition est vraie. Touche une pastille pour la modifier.</div>
      <div id="l"></div>
      <button class="ajout" id="a">+ Ajouter une pastille</button>`;
    const conteneur = this._root.getElementById('l');
    liste.forEach((p, i) => {
      const bloc = document.createElement('div');
      bloc.className = 'p';
      const ouverte = ouvertes.has(i);
      bloc.innerHTML = `<div class="t"><span>${ouverte ? '▾' : '▸'}</span><span class="n">${(p.icone || '') + ' ' + (p.nom || 'Pastille ' + (i + 1))}</span>
        <button data-a="haut">↑</button><button data-a="bas">↓</button><button data-a="suppr">🗑</button></div>`;
      bloc.querySelector('.t').addEventListener('click', (e) => {
        const a = e.target.dataset && e.target.dataset.a;
        const copie = [...liste];
        if (a === 'haut' && i > 0) { [copie[i - 1], copie[i]] = [copie[i], copie[i - 1]]; ouvertes.clear(); this._changer(copie); return; }
        if (a === 'bas' && i < copie.length - 1) { [copie[i + 1], copie[i]] = [copie[i], copie[i + 1]]; ouvertes.clear(); this._changer(copie); return; }
        if (a === 'suppr') { copie.splice(i, 1); ouvertes.clear(); this._changer(copie); return; }
        if (ouvertes.has(i)) ouvertes.delete(i); else ouvertes.add(i);
        this._rendre();
      });
      if (ouverte) {
        const cont = document.createElement('div');
        cont.className = 'c';
        const form = document.createElement('ha-form');
        form.hass = this._hass;
        form.data = p;
        form.schema = this._schema();
        form.computeLabel = (s) => this._etiquette(s);
        form.addEventListener('value-changed', (ev) => {
          ev.stopPropagation();
          const copie = [...liste];
          copie[i] = { ...ev.detail.value };
          this._config = { ...this._config, pastilles: copie };
          this.dispatchEvent(new CustomEvent('config-changed', { bubbles: true, composed: true, detail: { config: this._config } }));
        });
        cont.appendChild(form);
        bloc.appendChild(cont);
      }
      conteneur.appendChild(bloc);
    });
    this._root.getElementById('a').addEventListener('click', () => {
      const copie = [...liste, { nom: 'Nouvelle pastille', icone: '⚠️', couleur: 'rouge', operateur: 'egal', valeur: 'on', action: 'plus_infos' }];
      this._ouvertes = new Set([copie.length - 1]);
      this._changer(copie);
    });
  }
}

customElements.define('pastilles-alerte-card', PastillesAlerteCard);
customElements.define('pastilles-alerte-card-editor', PastillesAlerteCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'pastilles-alerte-card',
  name: "Pastilles d'alerte",
  description: "Pastilles cliquables qui s'affichent selon des conditions, configurables dans l'éditeur.",
});
