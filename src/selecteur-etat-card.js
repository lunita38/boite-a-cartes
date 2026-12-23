/*
 * selecteur-etat-card : barre de segments en affichage seul pour un input_select.
 * Fichier : /config/www/selecteur-etat-card.js  (ressource /local/selecteur-etat-card.js, type module)
 *
 * Exemples :
 *   type: custom:selecteur-etat-card
 *   preset: maison            # saisons | prevision | saison_prevision | maison | canicule | co2 | journee | volets
 *
 *   type: custom:selecteur-etat-card
 *   entity: input_select.mon_select
 *   title: Mon titre
 *   icon: mdi:star
 *   columns: 3
 *   options:
 *     - { state: "Un", label: "Un", icon: "mdi:numeric-1", color: "hsl(135, 55%, 42%)" }
 *   info: { entity: sensor.truc, unit: " W", decimals: 0, icon: "mdi:flash", color: "hsl(38, 95%, 50%)" }
 *
 * Options d'un segment : state, label, icon, color, group (p = présents, a = absents), dashed (contour pointillé).
 * Options de la carte : entity, title, icon, columns, soft (style pointillé léger), forecast_entity
 *   (affiche aussi la valeur prévue en pointillés), info (nom d’info prédéfinie, objet générique ou false), preset,
 *   show_title (false = masque le titre et son icône, la pastille d’info reste).
 */
const GRY = "hsl(220, 15%, 55%)", AMB = "hsl(38, 95%, 50%)", ORA = "hsl(24, 92%, 52%)", RED = "hsl(6, 85%, 56%)";
const BLU = "hsl(205, 85%, 55%)", GRN = "hsl(135, 55%, 42%)", CAL = "hsl(190, 85%, 42%)", PUR = "hsl(280, 60%, 58%)";

const SEASONS = [
  { state: "Grand Froid", label: "Grand Froid", icon: "mdi:snowflake-thermometer", color: "hsl(222, 80%, 60%)" },
  { state: "Hiver", label: "Hiver", icon: "mdi:weather-snowy", color: BLU },
  { state: "Intersaison", label: "Intersaison", icon: "mdi:leaf", color: GRN },
  { state: "Eté", label: "Eté", icon: "mdi:umbrella-beach", color: AMB },
  { state: "Canicule", label: "Canicule", icon: "mdi:sun-thermometer", color: ORA },
  { state: "Chaleur Extrême", label: "Extrême", icon: "mdi:thermometer-alert", color: RED },
];
const SEASON_ORDER = SEASONS.map((o) => o.state);

const PRESETS = {
  saisons: { entity: "input_select.saisons", title: "Saison actuelle", icon: "mdi:calendar-today", columns: 6, options: SEASONS, info: "saison" },
  prevision: { entity: "input_select.prevision_saison", title: "Prévision · demain", icon: "mdi:calendar-clock", columns: 6, options: SEASONS, soft: true, info: "prev" },
  saison_prevision: { entity: "input_select.saisons", forecast_entity: "input_select.prevision_saison", title: "Saison · aujourd’hui et demain", icon: "mdi:calendar-clock", columns: 6, options: SEASONS, info: "saison2" },
  maison: {
    entity: "input_select.etat_maison", title: "Mode de présence", icon: "mdi:home-account", columns: 6, info: "maison",
    options: [
      { state: "Présent", label: "Présent", icon: "mdi:home-account", color: GRN, group: "p" },
      { state: "Mode CESU", label: "CESU", icon: "mdi:broom", color: AMB, group: "p" },
      { state: "Mode invité", label: "Invité", icon: "mdi:account-group", color: PUR, group: "p" },
      { state: "Calcul en cours", label: "Calcul", icon: "mdi:autorenew", color: CAL, dashed: true },
      { state: "En vacances", label: "Vacances", icon: "mdi:airplane", color: BLU, group: "a" },
      { state: "Absent", label: "Absent", icon: "mdi:home-export-outline", color: GRY, group: "a" },
    ],
  },
  canicule: {
    entity: "input_select.etat_canicule", title: "Gestion canicule", icon: "mdi:sun-thermometer", columns: 4, info: "canicule",
    options: [
      { state: "Aération", label: "Aération", icon: "mdi:window-open-variant", color: CAL },
      { state: "Volets fermés", label: "Volets fermés", icon: "mdi:window-shutter", color: AMB },
      { state: "Desactivé", label: "Désactivé", icon: "mdi:cancel", color: GRY },
      { state: "Neutre", label: "Neutre", icon: "mdi:circle-outline", color: BLU },
    ],
  },
  co2: {
    entity: "input_select.etat_co2", title: "Régulation CO₂", icon: "mdi:molecule-co2", columns: 3, info: "co2",
    options: [
      { state: "Auto", label: "Auto", icon: "mdi:autorenew", color: GRN },
      { state: "Thermoregulation", label: "Thermorégul.", icon: "mdi:thermostat", color: AMB },
      { state: "Bloque", label: "Bloqué", icon: "mdi:lock", color: RED },
    ],
  },
  journee: {
    entity: "input_select.etat_journalier", title: "Moment de la journée", icon: "mdi:theme-light-dark", columns: 3, info: "journee",
    options: [
      { state: "Jour", label: "Jour", icon: "mdi:weather-sunny", color: AMB },
      { state: "Nuit", label: "Nuit", icon: "mdi:weather-night", color: BLU },
      { state: "Pause", label: "Pause", icon: "mdi:pause-circle", color: GRY },
    ],
  },
  volets: {
    entity: "input_select.etat_volets_hiver", title: "Volets d’hiver", icon: "mdi:window-shutter", columns: 3, info: "volets",
    options: [
      { state: "Jour", label: "Jour", icon: "mdi:weather-sunny", color: AMB },
      { state: "Nuit", label: "Nuit", icon: "mdi:weather-night", color: BLU },
      { state: "Manuel", label: "Manuel", icon: "mdi:hand-back-left", color: PUR },
    ],
  },
};

const VOLETS = ["cover.velux_external_cover", "cover.velux_external_cover_2", "cover.velux_external_cover_3", "cover.velux_external_cover_5", "cover.volet_mezzanine_4"];

const ok = (x) => x !== undefined && x !== null && x !== "unknown" && x !== "unavailable" && x !== "";
const nf = (x, d) => Number(x).toFixed(d).replace(".", ",");
const esc = (x) => String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const hm = (d) => new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":00", " h").replace(":", " h ");

function computeInfo(hass, cfg) {
  const sv = (id) => (hass.states[id] ? hass.states[id].state : undefined);
  const k = cfg.info;
  if (!k) return null;
  if (typeof k === "object") {
    const v = sv(k.entity);
    if (!ok(v)) return null;
    const txt = isNaN(Number(v)) || k.decimals === undefined ? String(v) : nf(v, k.decimals);
    return { t: txt + (k.unit || ""), c: k.color || GRY, i: k.icon || "" };
  }
  if (k === "saison") {
    const v = sv("sensor.moyenne_ext");
    if (!ok(v)) return null;
    return { t: "Ext. " + nf(v, 1) + " °C", c: Number(v) < 5 ? BLU : Number(v) > 25 ? ORA : GRN, i: "mdi:thermometer" };
  }
  if (k === "prev" || k === "saison2") {
    const a = SEASON_ORDER.indexOf(sv("input_select.saisons"));
    const b = SEASON_ORDER.indexOf(String(sv("input_select.prevision_saison")).replace("Extreme", "Extrême"));
    if (a < 0 || b < 0) return null;
    if (k === "prev") {
      if (b > a) return { t: "Plus chaud", c: ORA, i: "mdi:trending-up" };
      if (b < a) return { t: "Plus froid", c: BLU, i: "mdi:trending-down" };
      return { t: "Stable", c: GRY, i: "mdi:trending-neutral" };
    }
    return a !== b ? { t: "Change demain", c: AMB, i: "mdi:swap-horizontal" } : { t: "Stable", c: GRY, i: "mdi:equal" };
  }
  if (k === "maison") {
    const v = sv("binary_sensor.presence_maison");
    if (!ok(v)) return null;
    return v === "on" ? { t: "Présence détectée", c: GRN, i: "mdi:account-check" } : { t: "Maison vide", c: GRY, i: "mdi:account-off" };
  }
  if (k === "journee") {
    const sun = hass.states["sun.sun"];
    if (!sun) return null;
    const up = sun.state === "above_horizon";
    const d = sun.attributes[up ? "next_setting" : "next_rising"];
    if (!d) return null;
    return { t: (up ? "Coucher " : "Lever ") + hm(d), c: up ? AMB : BLU, i: up ? "mdi:weather-sunset-down" : "mdi:weather-sunset-up" };
  }
  if (k === "canicule") {
    const v = sv("sensor.canicule_consigne_ouverture_aeration");
    return ok(v) ? { t: "Aération dès " + nf(v, 1) + " °C", c: CAL, i: "mdi:window-open-variant" } : null;
  }
  if (k === "co2") {
    const v = sv("sensor.capteur_velux_co2");
    if (!ok(v)) return null;
    const mx = Number(sv("input_number.co2_max")), mn = Number(sv("input_number.co2_min"));
    return { t: nf(v, 0) + " ppm", c: Number(v) > mx ? RED : Number(v) > mn ? AMB : GRN, i: "mdi:molecule-co2" };
  }
  if (k === "volets") {
    const n = VOLETS.filter((id) => sv(id) === "closed").length;
    return { t: n + "/" + VOLETS.length + " fermés", c: n === VOLETS.length ? BLU : AMB, i: "mdi:window-shutter" };
  }
  return null;
}

const CSS = `
:host { display: block; }
.box { border-radius: 14px; overflow: hidden; background: color-mix(in srgb, var(--primary-text-color) 5%, var(--card-background-color)); border: 1px solid var(--divider-color); cursor: default; }
.tag { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 10px 0; font-size: 10px; font-weight: 800; letter-spacing: .4px; text-transform: uppercase; color: var(--secondary-text-color); }
.tag .l { display: flex; align-items: center; gap: 5px; min-width: 0; }
.ico { display: inline-flex; flex: none; line-height: 0; }
.ico ha-icon { display: flex; }
.chip { display: inline-flex; align-items: center; gap: 3px; padding: 1px 8px 1px 5px; border-radius: 9px; font-size: 10px; font-weight: 800; letter-spacing: 0; text-transform: none; white-space: nowrap; background: color-mix(in srgb, var(--c) 16%, transparent); color: color-mix(in srgb, var(--c) 85%, var(--primary-text-color)); }
.grid { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 2px; padding: 3px; }
.seg { min-width: 0; min-height: 44px; padding: 4px 0; border-radius: 11px; border: 1.5px solid transparent; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; background: transparent; }
.seg.lab { min-height: 56px; }
.seg.gp { background: color-mix(in srgb, hsl(135, 55%, 42%) 12%, transparent); }
.seg.ga { background: color-mix(in srgb, hsl(220, 15%, 55%) 14%, transparent); }
.seg.dashed { border: 1.5px dashed color-mix(in srgb, var(--c) 60%, transparent); }
.seg ha-icon { display: flex; width: 18px; height: 18px; --mdc-icon-size: 18px; color: color-mix(in srgb, var(--c) 80%, var(--primary-text-color)); }
.seg .n { width: 100%; margin-top: 1px; font-size: 10.5px; line-height: 1.1; font-weight: 700; letter-spacing: -.1px; color: var(--primary-text-color); }
.seg .s { margin-top: 0; font-size: 8.5px; font-weight: 800; line-height: 1.1; white-space: nowrap; color: color-mix(in srgb, var(--c) 85%, var(--primary-text-color)); }
.seg.on { border-color: transparent; background: linear-gradient(135deg, var(--c), color-mix(in srgb, var(--c) 68%, #000)); box-shadow: 0 2px 8px color-mix(in srgb, var(--c) 45%, transparent); }
.seg.on ha-icon, .seg.on .n { color: #fff; }
.seg.on .n { font-weight: 800; }
.seg.on .s { color: rgba(255, 255, 255, .92); }
.seg.fc, .seg.soft { border: 1.5px dashed var(--c); background: color-mix(in srgb, var(--c) 20%, transparent); box-shadow: none; }
.seg.fc ha-icon, .seg.soft ha-icon { color: var(--c); }
.seg.fc .n, .seg.soft .n { color: var(--primary-text-color); font-weight: 800; }
.seg.fc .s { color: color-mix(in srgb, var(--c) 85%, var(--primary-text-color)); }
.seg.on.fc { border: 1.5px dashed rgba(255, 255, 255, .9); background: linear-gradient(135deg, var(--c), color-mix(in srgb, var(--c) 68%, #000)); box-shadow: 0 2px 8px color-mix(in srgb, var(--c) 45%, transparent); }
.seg.on.fc ha-icon, .seg.on.fc .n { color: #fff; }
.seg.on.fc .s { color: rgba(255, 255, 255, .92); }
`;

class SelecteurEtatCard extends HTMLElement {
  setConfig(config) {
    if (!config) throw new Error("Configuration manquante");
    const base = config.preset ? PRESETS[config.preset] : {};
    if (config.preset && !base) throw new Error("Preset inconnu : " + config.preset);
    const cfg = Object.assign({}, base, config);
    if (!cfg.entity) throw new Error("entity ou preset requis");
    if (!cfg.options || !cfg.options.length) throw new Error("options requises");
    cfg.columns = cfg.columns || cfg.options.length;
    this._cfg = cfg;
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      const st = document.createElement("style");
      st.textContent = CSS;
      this.shadowRoot.appendChild(st);
      this._root = document.createElement("div");
      this.shadowRoot.appendChild(this._root);
    }
    this._last = "";
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._cfg) this._render();
  }

  getCardSize() { return 2; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
  static getStubConfig() { return { preset: "saisons" }; }

  _render() {
    const hass = this._hass, cfg = this._cfg;
    const st = hass.states[cfg.entity];
    const cur = st ? st.state : undefined;
    const fcSt = cfg.forecast_entity ? hass.states[cfg.forecast_entity] : null;
    const fc = fcSt ? String(fcSt.state).replace("Extreme", "Extrême") : undefined;
    const info = computeInfo(hass, cfg);
    const segs = cfg.options.map((o) => {
      const on = cur === o.state;
      const f = fc !== undefined && fc === o.state;
      const cls = ["seg"];
      if (on) cls.push("on");
      if (f) cls.push("fc");
      if (cfg.soft && on) cls.push("soft");
      if (o.group === "p") cls.push("gp");
      if (o.group === "a") cls.push("ga");
      if (o.dashed) cls.push("dashed");
      if (cfg.forecast_entity) cls.push("lab");
      let sub = "";
      if (cfg.forecast_entity) sub = on && f ? "Auj. · Dem." : on ? "Aujourd’hui" : f ? "Demain" : "";
      return `<div class="${cls.join(" ")}" style="--c:${esc(o.color || GRY)}"><ha-icon icon="${esc(o.icon || "mdi:circle-outline")}"></ha-icon><div class="n">${esc(o.label || o.state)}</div>${cfg.forecast_entity ? `<div class="s">${esc(sub)}</div>` : ""}</div>`;
    }).join("");
    const chip = info ? `<span class="chip" style="--c:${esc(info.c)}">${info.i ? `<span class="ico"><ha-icon icon="${esc(info.i)}" style="width:12px;height:12px;--mdc-icon-size:12px"></ha-icon></span>` : ""}${esc(info.t)}</span>` : "";
    const title = cfg.show_title === false ? "" : cfg.title;
    const tag = title || chip
      ? `<div class="tag" style="${title ? "" : "justify-content:flex-end"}">${title ? `<span class="l">${cfg.icon ? `<span class="ico"><ha-icon icon="${esc(cfg.icon)}" style="width:14px;height:14px;--mdc-icon-size:14px"></ha-icon></span>` : ""}${esc(title)}</span>` : ""}${chip}</div>`
      : "";
    const html = `<div class="box">${tag}<div class="grid" style="--n:${cfg.columns}">${segs}</div></div>`;
    if (html !== this._last) {
      this._root.innerHTML = html;
      this._last = html;
    }
  }
}

const PRESET_LABELS = {
  saisons: "Saison actuelle",
  prevision: "Prévision de saison (demain)",
  saison_prevision: "Saison + prévision en même temps",
  maison: "Mode de présence",
  canicule: "Gestion canicule",
  co2: "Régulation CO₂",
  journee: "Moment de la journée",
  volets: "Volets d’hiver",
};
const PALETTE = [GRN, BLU, AMB, PUR, CAL, ORA, RED, GRY];

class SelecteurEtatCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config || {};
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._form) this._form.hass = hass;
    this._updateImport();
  }

  _data() {
    const c = this._config;
    const info = c.info;
    return {
      preset: c.preset || "custom",
      entity: c.entity || "",
      forecast_entity: c.forecast_entity || "",
      show_title: c.show_title !== false,
      title: c.title || "",
      icon: c.icon || "",
      columns: c.columns || undefined,
      soft: !!c.soft,
      options: c.options || [],
      info_mode: info === false ? "none" : info && typeof info === "object" ? "custom" : "default",
      info_entity: info && typeof info === "object" ? info.entity || "" : "",
      info_unit: info && typeof info === "object" ? info.unit || "" : "",
      info_decimals: info && typeof info === "object" ? info.decimals : undefined,
      info_icon: info && typeof info === "object" ? info.icon || "" : "",
    };
  }

  _schema(d) {
    const custom = d.preset === "custom";
    const s = [
      {
        name: "preset",
        label: "Modèle",
        selector: {
          select: {
            mode: "dropdown",
            options: [{ value: "custom", label: "Personnalisé (choisir un input_select)" }].concat(
              Object.keys(PRESETS).map((k) => ({ value: k, label: PRESET_LABELS[k] }))
            ),
          },
        },
      },
    ];
    if (custom) {
      s.push({ name: "entity", label: "Entité (input_select)", required: true, selector: { entity: { domain: "input_select" } } });
    }
    s.push({ name: "show_title", label: "Afficher le titre", selector: { boolean: {} } });
    if (d.show_title) {
      s.push({ name: "title", label: custom ? "Titre" : "Titre (vide = celui du modèle)", selector: { text: {} } });
      s.push({ name: "icon", label: custom ? "Icône du titre" : "Icône du titre (vide = celle du modèle)", selector: { icon: {} } });
    }
    if (custom) {
      s.push({ name: "columns", label: "Colonnes (vide = nombre d’options)", selector: { number: { min: 1, max: 8, mode: "box" } } });
      s.push({ name: "soft", label: "Style léger (contour pointillé)", selector: { boolean: {} } });
      s.push({ name: "forecast_entity", label: "Entité de prévision (optionnel, affichée en pointillés)", selector: { entity: { domain: "input_select" } } });
      s.push({
        name: "options",
        label: "Options (segments, dans l’ordre d’affichage)",
        selector: {
          object: {
            multiple: true,
            label_field: "label",
            description_field: "state",
            fields: {
              state: { label: "Valeur exacte de l’entité", required: true, selector: { text: {} } },
              label: { label: "Libellé affiché", selector: { text: {} } },
              icon: { label: "Icône", selector: { icon: {} } },
              color: { label: "Couleur (CSS, ex. hsl(135, 55%, 42%))", selector: { text: {} } },
              group: { label: "Groupe (fond teinté)", selector: { select: { options: [{ value: "p", label: "Présents (vert)" }, { value: "a", label: "Absents (gris)" }] } } },
              dashed: { label: "Contour pointillé", selector: { boolean: {} } },
            },
          },
        },
      });
    }
    s.push({
      name: "info_mode",
      label: "Pastille d’info à droite du titre",
      selector: {
        select: {
          mode: "dropdown",
          options: [
            { value: "default", label: custom ? "Aucune" : "Celle du modèle" },
            { value: "none", label: "Masquée" },
            { value: "custom", label: "Une entité de mon choix" },
          ],
        },
      },
    });
    if (d.info_mode === "custom") {
      s.push({ name: "info_entity", label: "Entité de la pastille", selector: { entity: {} } });
      s.push({ name: "info_unit", label: "Unité (ex. \" W\")", selector: { text: {} } });
      s.push({ name: "info_decimals", label: "Décimales (vide = valeur brute)", selector: { number: { min: 0, max: 3, mode: "box" } } });
      s.push({ name: "info_icon", label: "Icône de la pastille", selector: { icon: {} } });
    }
    return s;
  }

  _toConfig(d) {
    const cfg = { type: this._config.type || "custom:selecteur-etat-card" };
    const custom = d.preset === "custom";
    if (!custom) cfg.preset = d.preset;
    if (custom && d.entity) cfg.entity = d.entity;
    if (d.show_title === false) cfg.show_title = false;
    if (d.show_title !== false && d.title) cfg.title = d.title;
    if (d.show_title !== false && d.icon) cfg.icon = d.icon;
    if (custom) {
      if (d.columns) cfg.columns = Number(d.columns);
      if (d.soft) cfg.soft = true;
      if (d.forecast_entity) cfg.forecast_entity = d.forecast_entity;
      const opts = (d.options || []).filter((o) => o && o.state !== undefined && o.state !== "").map((o) => {
        const r = { state: String(o.state) };
        ["label", "icon", "color", "group"].forEach((k) => { if (o[k]) r[k] = o[k]; });
        if (o.dashed) r.dashed = true;
        return r;
      });
      if (opts.length) cfg.options = opts;
    }
    if (d.info_mode === "none") cfg.info = false;
    if (d.info_mode === "custom" && d.info_entity) {
      const i = { entity: d.info_entity };
      if (d.info_unit) i.unit = d.info_unit;
      if (d.info_decimals !== undefined && d.info_decimals !== null && d.info_decimals !== "") i.decimals = Number(d.info_decimals);
      if (d.info_icon) i.icon = d.info_icon;
      cfg.info = i;
    }
    return cfg;
  }

  _fire(cfg) {
    this._config = cfg;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: cfg }, bubbles: true, composed: true }));
  }

  _render() {
    if (!this._built) {
      this._built = true;
      this._root = document.createElement("div");
      this.appendChild(this._root);
      const st = document.createElement("style");
      st.textContent = ".imp { margin: 8px 0 4px; padding: 8px 14px; border-radius: 8px; border: 1px solid var(--divider-color); background: var(--secondary-background-color); color: var(--primary-text-color); font: inherit; font-weight: 600; cursor: pointer; } .imp:disabled { opacity: .5; cursor: default; } .hint { font-size: 12px; color: var(--secondary-text-color); margin: 2px 0 8px; }";
      this.appendChild(st);
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (sch) => sch.label || sch.name;
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const d = Object.assign({}, this._data(), ev.detail.value);
        this._fire(this._toConfig(d));
        this._render();
      });
      this._root.appendChild(this._form);
      this._btnBox = document.createElement("div");
      this._root.appendChild(this._btnBox);
    }
    const d = this._data();
    this._form.hass = this._hass;
    this._form.schema = this._schema(d);
    this._form.data = d;
    this._updateImport();
  }

  _updateImport() {
    if (!this._btnBox) return;
    const d = this._data();
    this._btnBox.innerHTML = "";
    if (d.preset !== "custom") return;
    const st = d.entity && this._hass ? this._hass.states[d.entity] : null;
    const opts = st && st.attributes ? st.attributes.options : null;
    const b = document.createElement("button");
    b.className = "imp";
    b.type = "button";
    b.textContent = "Importer les options de l’entité";
    b.disabled = !opts;
    b.addEventListener("click", () => {
      const list = (opts || []).map((o, i) => ({ state: o, label: o, icon: "mdi:circle-outline", color: PALETTE[i % PALETTE.length] }));
      const cfg = this._toConfig(Object.assign({}, this._data(), { options: list }));
      if (!cfg.columns) cfg.columns = Math.min(list.length, 6);
      this._fire(cfg);
      this._render();
    });
    const h = document.createElement("div");
    h.className = "hint";
    h.textContent = "Crée un segment par option de l’input_select, avec une couleur et une icône par défaut à ajuster ensuite.";
    this._btnBox.appendChild(b);
    this._btnBox.appendChild(h);
  }
}

SelecteurEtatCard.getConfigElement = function () {
  return document.createElement("selecteur-etat-card-editor");
};

if (!customElements.get("selecteur-etat-card-editor")) customElements.define("selecteur-etat-card-editor", SelecteurEtatCardEditor);
if (!customElements.get("selecteur-etat-card")) customElements.define("selecteur-etat-card", SelecteurEtatCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: "selecteur-etat-card", name: "Sélecteur d’état (affichage seul)", description: "Barre de segments en lecture seule pour un input_select" });
