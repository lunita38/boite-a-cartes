/*
 * trajet-train-card — « Mon trajet » : position GPS du téléphone sur la carte pendant un trajet en train,
 * comparée aux horaires prévus (écart en minutes), prochaine gare, vitesse et distance restante.
 * Ressource : /local/boite-a-cartes.js?v=N (type module)
 *
 * Données :
 *  - position : un traqueur (device_tracker, appli HA : latitude, longitude, speed en m/s, gps_accuracy) ;
 *  - billet en cours : agenda « Billets » (mails SNCF Connect, comme la carte Mes billets) ou `numero` fixé à la main ;
 *  - arrêts avec heures et coordonnées : action composteur.suivi_train (Composteur 1.7.2 ou plus).
 * Fond de carte : tuiles OpenStreetMap (sans bibliothèque), foncées en thème sombre.
 */
const TT_TUILE = 'https://tile.openstreetmap.org';
const TT_CACHE = (window.__ttCache = window.__ttCache || {});

const ttRad = (d) => (d * Math.PI) / 180;
function ttKm(a, b) {
  const dLat = ttRad(b.lat - a.lat);
  const dLon = ttRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(ttRad(a.lat)) * Math.cos(ttRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
function ttMin(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
function ttHeure(ms) {
  return new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
}
const ttEsc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/* Tracé : distances cumulées, projection d'un point, point à une distance donnée. */
function ttTrace(pts) {
  let cum = 0;
  const c = [0];
  for (let i = 1; i < pts.length; i++) { cum += ttKm(pts[i - 1], pts[i]); c.push(cum); }
  return { pts, c, total: cum };
}
function ttProjeter(tr, p) {
  const k = Math.cos(ttRad(p.lat));
  let best = { off: Infinity, d: 0 };
  for (let i = 0; i < tr.pts.length - 1; i++) {
    const a = tr.pts[i];
    const b = tr.pts[i + 1];
    const ax = (a.lon - p.lon) * k, ay = a.lat - p.lat, bx = (b.lon - p.lon) * k, by = b.lat - p.lat;
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    const q = { lon: a.lon + (b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t };
    const off = ttKm(p, q);
    if (off < best.off) best = { off, seg: i, d: tr.c[i] + (tr.c[i + 1] - tr.c[i]) * t };
  }
  return best;
}
function ttPointA(tr, d) {
  d = Math.max(0, Math.min(tr.total, d));
  for (let i = 0; i < tr.pts.length - 1; i++) {
    if (d <= tr.c[i + 1] || i === tr.pts.length - 2) {
      const l = tr.c[i + 1] - tr.c[i];
      const t = l ? (d - tr.c[i]) / l : 0;
      const a = tr.pts[i], b = tr.pts[i + 1];
      return { lon: a.lon + (b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t };
    }
  }
  return tr.pts[0];
}
function ttPartie(tr, d) {
  const out = [tr.pts[0]];
  for (let i = 1; i < tr.pts.length; i++) { if (tr.c[i] < d) out.push(tr.pts[i]); else break; }
  out.push(ttPointA(tr, d));
  return out;
}
/* Horaire : noeuds (temps, distance) ; distance prévue à l'instant t et instant prévu à la distance d. */
function ttDistPrevue(kn, t) {
  if (t <= kn[0].t) return kn[0].d;
  for (let i = 1; i < kn.length; i++) {
    if (t <= kn[i].t) { const s = kn[i].t - kn[i - 1].t; return s ? kn[i - 1].d + ((t - kn[i - 1].t) / s) * (kn[i].d - kn[i - 1].d) : kn[i].d; }
  }
  return kn[kn.length - 1].d;
}
function ttTempsPrevu(kn, d) {
  if (d <= kn[0].d) return kn[0].t;
  for (let i = 1; i < kn.length; i++) {
    if (d <= kn[i].d) { const s = kn[i].d - kn[i - 1].d; return s ? kn[i - 1].t + ((d - kn[i - 1].d) / s) * (kn[i].t - kn[i - 1].t) : kn[i].t; }
  }
  return kn[kn.length - 1].t;
}

/* Passage réel à chaque gare, d'après l'historique GPS : heure du DÉPART de la gare (dernière position dans la zone de la gare),
 * sauf pour la gare d'arrivée où c'est l'ARRIVÉE (première position dans la zone). Sans position dans la zone (GPS espacé),
 * instant du point le plus proche (à moins de 3 km). */
function ttPassages(hist, arrets) {
  const R = 1.5;
  const pts = (hist || []).map((x) => {
    const a = x.a || x.attributes || {};
    const t = x.lu != null ? x.lu * 1000 : new Date(x.last_updated || x.last_changed).getTime();
    return a.latitude != null && !isNaN(t) ? { lat: +a.latitude, lon: +a.longitude, t } : null;
  }).filter(Boolean).sort((p, q) => p.t - q.t);
  const out = [];
  let prev = -Infinity;
  arrets.forEach((g, i) => {
    const derniere = i === arrets.length - 1;
    const l = pts.filter((p) => p.t > prev);
    const dist = l.map((p) => ttKm(p, g));
    let res = null;
    const j = dist.findIndex((d) => d <= R);
    if (j >= 0) {
      if (derniere) {
        res = j > 0 && dist[j] < dist[j - 1] ? l[j - 1].t + ((dist[j - 1] - R) / (dist[j - 1] - dist[j])) * (l[j].t - l[j - 1].t) : l[j].t;
      } else {
        let k = j;
        while (k + 1 < l.length && dist[k + 1] <= R) k++;
        if (k + 1 < l.length) res = l[k].t + ((R - dist[k]) / (dist[k + 1] - dist[k])) * (l[k + 1].t - l[k].t); // parti : sortie de la zone
        // sinon : encore dans la gare, pas encore parti
      }
    } else {
      // Aucune position dans la zone : point le plus proche de la trajectoire entre deux positions.
      const k = Math.cos(ttRad(g.lat));
      let best = null;
      for (let m = 0; m < l.length - 1; m++) {
        const a = l[m], b = l[m + 1];
        const ax = (a.lon - g.lon) * k, ay = a.lat - g.lat, bx = (b.lon - g.lon) * k, by = b.lat - g.lat;
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        const u = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
        const off = ttKm(g, { lon: g.lon + ax / k + (dx / k) * u, lat: g.lat + ay + dy * u });
        if (!best || off < best.off) best = { off, t: a.t + (b.t - a.t) * u };
      }
      if (best && best.off <= 3) res = best.t;
    }
    out.push(res);
    if (res != null) prev = res;
  });
  return out;
}

/* Fond de carte : tuiles OSM posées en pixels, tracé et repères dans un SVG de même repère. */
function ttCarte({ W, H, points, sombre, trace, partie, prevue, gares, moi, fantome, focus, prochain }) {
  const px = (p, z) => {
    const n = 256 * 2 ** z;
    const s = Math.sin(ttRad(p.lat));
    return { x: ((p.lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
  };
  let z = 13;
  let box;
  if (focus && moi) { z = 11; box = { cx: px(moi, z).x, cy: px(moi, z).y }; } else {
    for (; z > 3; z--) {
      const q = points.map((p) => px(p, z));
      const xs = q.map((a) => a.x), ys = q.map((a) => a.y);
      if (Math.max(...xs) - Math.min(...xs) <= W - 56 && Math.max(...ys) - Math.min(...ys) <= H - 56) break;
    }
    const q = points.map((p) => px(p, z));
    const xs = q.map((a) => a.x), ys = q.map((a) => a.y);
    box = { cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2 };
  }
  const x0 = box.cx - W / 2, y0 = box.cy - H / 2;
  const P = (p) => { const a = px(p, z); return [a.x - x0, a.y - y0]; };
  const n = 2 ** z;
  let imgs = '';
  for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + W) / 256); tx++) {
    for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + H) / 256); ty++) {
      if (ty < 0 || ty >= n) continue;
      const wx = ((tx % n) + n) % n;
      imgs += `<img src="${TT_TUILE}/${z}/${wx}/${ty}.png" alt="" loading="lazy" style="position:absolute;left:${tx * 256 - x0}px;top:${ty * 256 - y0}px;width:256px;height:256px;max-width:none">`;
    }
  }
  const poly = (arr) => arr.map((p) => P(p).map((v) => v.toFixed(1)).join(',')).join(' ');
  let svg = '';
  if (trace) svg += `<polyline points="${poly(trace.pts)}" fill="none" stroke="${sombre ? '#cfd8dc' : '#455a64'}" stroke-opacity=".8" stroke-width="3" stroke-dasharray="5 4" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (partie) svg += `<polyline points="${poly(partie)}" fill="none" stroke="#1e6fd9" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  gares.forEach((g, i) => {
    const [x, y] = P(g);
    const bout = i === 0 || i === gares.length - 1;
    svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${bout ? 5 : 3.5}" fill="#fff" stroke="#455a64" stroke-width="2"/>`;
    if (bout || focus || i === prochain) {
      svg += `<text x="${(x + 8).toFixed(1)}" y="${(y + 3).toFixed(1)}" font-size="10" font-family="Arial,sans-serif" font-weight="700" fill="${sombre ? '#eceff1' : '#263238'}" stroke="${sombre ? '#1c2226' : '#fff'}" stroke-width="3" paint-order="stroke">${ttEsc(g.nom)}</text>`;
    }
  });
  if (fantome) { const [x, y] = P(fantome); svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" fill="none" stroke="${sombre ? '#eceff1' : '#263238'}" stroke-width="2" stroke-dasharray="3 3"/>`; }
  if (moi) {
    const [x, y] = P(moi);
    svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="17" fill="#1e6fd9" opacity=".25"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="#1e6fd9" stroke="#fff" stroke-width="2.5"/>`;
  }
  const filtre = sombre ? 'filter:invert(1) hue-rotate(180deg) brightness(.85) contrast(.9);' : '';
  return `<div style="position:relative;width:${W}px;height:${H}px;overflow:hidden;background:${sombre ? '#262b2e' : '#e8ebe4'}"><div style="position:absolute;inset:0;${filtre}">${imgs}</div><svg width="${W}" height="${H}" style="position:absolute;left:0;top:0">${svg}</svg><span style="position:absolute;right:4px;bottom:2px;font-size:9px;color:#37474f;background:rgba(255,255,255,.7);padding:0 4px;border-radius:4px">© OpenStreetMap</span></div>`;
}

class TrajetTrainCard extends HTMLElement {
  setConfig(config) {
    if (!config.traqueur) throw new Error('Choisis le traqueur du téléphone (device_tracker).');
    this._config = { calendrier: 'calendar.billets', hauteur: 240, tuiles: true, ...config };
    if (!this._root) { this._root = this.attachShadow({ mode: 'open' }); this._root.innerHTML = '<ha-card></ha-card>'; }
    this._rendre();
  }
  getCardSize() { return 6; }
  static getConfigElement() { return document.createElement('trajet-train-card-editor'); }
  static getStubConfig(hass) {
    const t = Object.keys(hass.states).find((e) => e.startsWith('device_tracker.') && hass.states[e].attributes.source_type === 'gps');
    return { traqueur: t || 'device_tracker.telephone', calendrier: 'calendar.billets' };
  }
  set hass(h) {
    this._hass = h;
    const t = this._config && h.states[this._config.traqueur];
    if (t !== this._tr) { this._tr = t; this._rendre(); }
    if (!this._tick) this._tick = setInterval(() => this._rendre(), 30000);
    this._charger();
  }
  disconnectedCallback() { clearInterval(this._tick); this._tick = null; }
  connectedCallback() { if (this._config && this._hass && !this._tick) this._tick = setInterval(() => this._rendre(), 30000); }

  _lire(o) {
    if (!o) return null;
    if (o.dateTime) return new Date(o.dateTime);
    if (o.date) { const p = o.date.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
    return null;
  }
  /* Billet en cours (agenda) ou billet forcé par `numero`. */
  _billet() {
    const cfg = this._config;
    if (cfg.numero) return { num: String(cfg.numero), from: cfg.depuis || '', to: cfg.vers || '', dep: null, arr: null };
    const c = TT_CACHE[cfg.calendrier];
    if (!c || !c.d) return null;
    const now = Date.now();
    const list = c.d.map((e) => {
      const dep = this._lire(e.start), arr = this._lire(e.end);
      if (!dep || !arr) return null;
      const lignes = String(e.description || '').split('\n').map((l) => l.trim());
      const route = lignes.map((l) => l.match(/^(.+?)\s*->\s*(.+)$/)).find(Boolean);
      const sum = String(e.summary || '').split(/\s+-\s+/);
      const tm = (lignes.find((l) => /^[A-ZÀ-Ý'’ ]{3,}\s+\d{2,6}$/.test(l)) || '').match(/^(.+?)\s+(\d+)$/);
      return { dep, arr, from: route ? route[1] : sum[0] || '', to: route ? route[2] : sum[1] || '', num: tm ? tm[2] : '', kind: tm ? tm[1] : '' };
    }).filter((b) => b && b.num).sort((a, b) => a.dep - b.dep);
    // Billets du jour (départ aujourd'hui à Paris, ou voyage en cours à cheval sur minuit).
    const jour = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    const auj = jour(new Date(now));
    const duJour = list.filter((b) => jour(b.dep) === auj || jour(b.arr) === auj || (b.dep.getTime() <= now && now <= b.arr.getTime() + 30 * 6e4));
    this._duJour = duJour.length > 0;
    return duJour.find((b) => now <= b.arr.getTime() + 30 * 6e4) || duJour[duJour.length - 1] || null;
  }
  _charger() {
    const h = this._hass, cfg = this._config;
    if (!h || !cfg || cfg.numero) { this._chargerTrain(); this._chargerHisto(); return; }
    const c = (TT_CACHE[cfg.calendrier] = TT_CACHE[cfg.calendrier] || { t: 0, d: null, p: null });
    if (!c.p && Date.now() - c.t > 600000) {
      const s = new Date(Date.now() - 864e5), e = new Date(Date.now() + 2 * 864e5);
      c.p = h.callApi('GET', `calendars/${cfg.calendrier}?start=${encodeURIComponent(s.toISOString())}&end=${encodeURIComponent(e.toISOString())}`)
        .then((d) => { c.d = d; c.t = Date.now(); c.p = null; this._rendre(); this._chargerTrain(); this._chargerHisto(); })
        .catch(() => { c.t = Date.now() - 540000; c.p = null; c.err = true; this._rendre(); });
    }
    this._chargerTrain();
    this._chargerHisto();
  }
  _chargerTrain() {
    const b = this._billet();
    if (!b) return;
    const jour = (b.dep || new Date()).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    const cle = `${b.num}|${jour}`;
    const e = (TT_CACHE[cle] = TT_CACHE[cle] || { t: 0, d: null, p: null });
    const appel = (voies) => this._hass.callWS({ type: 'call_service', domain: 'composteur', service: 'suivi_train', service_data: Object.assign({ numero: b.num, jour, depuis: b.from, vers: b.to }, voies ? { voies } : {}), return_response: true });
    if (!e.p && Date.now() - e.t > 180000) {
      // Premier appel : réponse rapide en lignes droites, affichée tout de suite ; puis voies réelles (Composteur les télécharge).
      const rapide = !e.d;
      e.p = appel(rapide ? 'droite' : null)
        .then((r) => { e.d = (r && r.response) || e.d; e.err = false; e.t = Date.now(); this._rendre(); return true; })
        .catch((x) => { e.err = (x && x.message) || true; e.t = Date.now() - 120000; this._rendre(); return false; })
        .then((ok) => (ok && rapide ? appel(null).then((r) => { if (r && r.response) e.d = r.response; }).catch(() => {}) : null))
        .then(() => { e.p = null; this._rendre(); });
    }
  }

  _chargerHisto() {
    const b = this._billet();
    if (!b || this._config.frise === false) return;
    const jour = (b.dep || new Date()).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    const cle = `h|${b.num}|${jour}`;
    const e = (TT_CACHE[cle] = TT_CACHE[cle] || { t: 0, d: null, p: null });
    const debut = b.dep ? b.dep.getTime() - 20 * 6e4 : Date.now() - 14 * 36e5;
    if (Date.now() < debut || e.p || Date.now() - e.t < 120000) return;
    e.p = this._hass.callWS({ type: 'history/history_during_period', start_time: new Date(debut).toISOString(), end_time: new Date().toISOString(), entity_ids: [this._config.traqueur], include_start_time_state: true, significant_changes_only: false, minimal_response: false, no_attributes: false })
      .then((r) => { e.d = (r && r[this._config.traqueur]) || []; e.t = Date.now(); e.p = null; this._rendre(); })
      .catch(() => { e.t = Date.now() - 60000; e.p = null; });
  }

  _rendre() {
    if (!this._root || !this._config) return;
    const card = this._root.querySelector('ha-card');
    const html = this._html();
    card.innerHTML = html;
    const w = card.clientWidth;
    if (w && Math.abs(w - (this._w || 0)) > 2) { this._w = w; this._rendre(); return; }
    const bt = card.querySelector('[data-focus]');
    if (bt) bt.addEventListener('click', () => { this._focus = !this._focus; this._rendre(); });
    const rf = card.querySelector('[data-rafraichir]');
    if (rf) rf.addEventListener('click', () => { Object.keys(TT_CACHE).forEach((k) => { TT_CACHE[k].t = 0; }); this._charger(); });
  }

  _html() {
    const cfg = this._config, h = this._hass;
    const entete = (droite, lib) => `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:#1b2d5b;color:#fff;padding:8px 12px;font-family:Arial,sans-serif"><span style="font-weight:800;font-size:12px;letter-spacing:.7px">🚄 ${ttEsc(cfg.titre || lib || 'MON TRAJET')}</span><span style="background:rgba(255,255,255,.2);border-radius:10px;padding:1px 9px;font-size:11px;font-weight:700">${ttEsc(droite)}</span></div>`;
    const msg = (t, d = 'en attente') => `${entete(d)}<div style="padding:14px 12px;font-family:Arial,sans-serif;font-size:13px;color:var(--secondary-text-color)">${t}</div>`;
    if (cfg.masquer_hors_jour) {
      const c = TT_CACHE[cfg.calendrier];
      this._billet();
      const cache = !cfg.numero && !(c && c.d && this._duJour);
      this.style.display = cache ? 'none' : '';
      if (cache) return '';
    }
    if (!h) return msg('Chargement…');
    const tr = h.states[cfg.traqueur];
    if (!tr || tr.attributes.latitude == null) return msg('Position du téléphone indisponible.');
    const moi = { lat: +tr.attributes.latitude, lon: +tr.attributes.longitude };
    const b = this._billet();
    if (!b) {
      const c = TT_CACHE[cfg.calendrier];
      return msg(c && c.err ? 'Agenda des billets indisponible.' : c && c.d ? 'Le train du jour est terminé.' : 'Chargement du billet…', c && c.d ? 'pas de trajet' : '…');
    }
    const jour = (b.dep || new Date()).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    const e = TT_CACHE[`${b.num}|${jour}`];
    if (!e || !e.d) return msg(e && e.err ? `Suivi du train ${ttEsc(b.num)} impossible (Composteur 1.7.2 ou plus, clé SNCF).` : `Recherche du train ${ttEsc(b.num)}…`);
    const s = e.d;
    const tous = (s.arrets || []).filter((a) => a.lat != null && a.lon != null && !isNaN(+a.lat)).map((a) => ({
      nom: a.nom, lat: +a.lat, lon: +a.lon,
      pa: a.arrivee_prevue ? new Date(a.arrivee_prevue).getTime() : null,
      pd: a.depart_prevu ? new Date(a.depart_prevu).getTime() : null,
      ra: a.arrivee ? new Date(a.arrivee).getTime() : null,
      rd: a.depart ? new Date(a.depart).getTime() : null,
    }));
    // Uniquement la partie du billet (gare de montée → gare de descente), si on les retrouve dans les arrêts.
    const nz = (x) => String(x || '').trim().toLowerCase();
    const trouve = (n) => (n ? tous.findIndex((a) => nz(a.nom).indexOf(nz(n)) >= 0 || nz(n).indexOf(nz(a.nom)) >= 0) : -1);
    let i0 = trouve(b.from), i1 = trouve(b.to);
    if (i0 < 0 || i1 <= i0) { i0 = 0; i1 = tous.length - 1; }
    const arrets = tous.slice(i0, i1 + 1);
    const W = Math.max(280, Math.round(this._w || 366) - 26);
    const H = +cfg.hauteur || 240;
    const sombre = !!(h.themes && h.themes.darkMode);
    const titre = `${ttEsc((b.kind || s.mode || 'TRAIN').replace(/\bINTERCITES\b/i, 'INTERCITÉS'))} · N° ${ttEsc(b.num)}`;
    if (arrets.length < 2) {
      const carte = ttCarte({ W, H, points: [moi], sombre, gares: [], moi, focus: true });
      return `${entete('position seule')}<div style="padding:8px 12px;font-size:12px;color:var(--secondary-text-color);font-family:Arial,sans-serif">Coordonnées des gares absentes : mets Composteur à jour (1.7.2).</div>${carte}`;
    }
    // Tracé : voies entre gares (`jambes` de Composteur) ou, à défaut, lignes droites entre les gares.
    const jb = Array.isArray(s.jambes) && s.jambes.length === tous.length - 1 ? s.jambes.slice(i0, i1) : null;
    const trace = [{ lon: arrets[0].lon, lat: arrets[0].lat }];
    const idx = [0];
    for (let i = 1; i < arrets.length; i++) {
      (jb ? jb[i - 1].slice(1) : [[arrets[i].lon, arrets[i].lat]]).forEach((p) => trace.push({ lon: +p[0], lat: +p[1] }));
      idx.push(trace.length - 1);
    }
    const tr0 = ttTrace(trace);
    const sd = idx.map((i) => tr0.c[i]);
    const kn = [];
    arrets.forEach((a, i) => {
      const ta = a.pa != null ? a.pa : a.pd, td = a.pd != null ? a.pd : a.pa;
      if (ta == null) return;
      kn.push({ t: ta, d: sd[i] });
      if (td !== ta) kn.push({ t: td, d: sd[i] });
    });
    const now = Date.now();
    const pj = ttProjeter(tr0, moi);
    const kLeg = Math.max(0, idx.findIndex((v, k) => v > pj.seg) - 1);
    const droiteLeg = !jb || (jb[kLeg] || []).length <= 2;
    const tol = droiteLeg ? Math.max(8, 0.4 * ((sd[kLeg + 1] || 0) - (sd[kLeg] || 0))) : 8;
    const horsTrajet = pj.off > tol;
    const d = pj.d;
    const tPrevu = kn.length > 1 ? ttTempsPrevu(kn, d) : now;
    const ecart = Math.round((tPrevu - now) / 6e4);
    const debut = kn.length ? kn[0].t : now, fin = kn.length ? kn[kn.length - 1].t : now;
    const retard = s.retard_arrivee || 0;
    let etat, coul;
    if (s.annule) { etat = '❌ Train supprimé'; coul = '#d32f2f'; }
    else if (now > fin + retard * 6e4 + 15 * 6e4) { etat = '✓ Trajet terminé'; coul = '#2e7d32'; }
    else if (horsTrajet) { etat = `📍 Tu es à ${Math.round(pj.off)} km de la ligne du train`; coul = '#78909c'; }
    else if (now < debut - 5 * 6e4) { etat = `Départ dans ${ttMin(debut - now)}`; coul = '#455a64'; }
    else if (d >= tr0.total - 0.5) { etat = '✓ Arrivé'; coul = '#2e7d32'; }
    else if (ecart >= 1) { etat = `✓ En avance de ${ecart} min sur l'horaire`; coul = '#2e7d32'; }
    else if (ecart <= -1) { etat = `⏱ En retard de ${-ecart} min sur l'horaire`; coul = '#e65100'; }
    else { etat = "✓ À l'heure"; coul = '#2e7d32'; }
    const fant = !horsTrajet && now >= debut && now <= fin ? ttPointA(tr0, ttDistPrevue(kn, now)) : null;
    const suiv = arrets.findIndex((_, i) => sd[i] > d + 0.3);
    const ns = suiv >= 0 ? arrets[suiv] : null;
    const nsT = ns ? (ns.ra != null ? ns.ra : ns.pa != null ? ns.pa + retard * 6e4 : null) : null;
    const reste = Math.max(0, tr0.total - d);
    const vit = tr.attributes.speed != null ? Math.round(+tr.attributes.speed * 3.6) : null;
    const age = now - new Date(tr.last_updated).getTime();
    const ageTxt = age < 90000 ? `il y a ${Math.max(1, Math.round(age / 1000))} s` : `il y a ${ttMin(age)}`;
    const vieux = age > 600000 || +tr.attributes.gps_accuracy > 500;
    const finEst = fin + retard * 6e4;
    const tuile = (a, b2, c2) => `<div style="flex:1;min-width:0;border-radius:10px;background:color-mix(in srgb,var(--primary-text-color) 7%,transparent);padding:8px 4px;text-align:center"><div style="font-size:10px;color:var(--secondary-text-color)">${a}</div><div style="font-size:15px;font-weight:800;margin:2px 0;overflow-wrap:anywhere">${b2}</div><div style="font-size:10px;color:var(--secondary-text-color)">${c2}</div></div>`;
    // Frise « prévu / réel » gare par gare : passage GPS du téléphone, sinon heure réelle ou estimée annoncée par la SNCF.
    let frise = '';
    if (cfg.frise !== false) {
      const eh = TT_CACHE[`h|${b.num}|${jour}`];
      const gps = eh && eh.d ? ttPassages(eh.d, arrets) : arrets.map(() => null);
      const rows = arrets.map((g, i) => {
        const prevu = i === 0 ? (g.pd != null ? g.pd : g.pa) : (g.pa != null ? g.pa : g.pd);
        const sncf = i === 0 ? (g.rd != null ? g.rd : g.ra) : (g.ra != null ? g.ra : g.rd);
        const reel = gps[i] != null ? gps[i] : sncf;
        const passe = gps[i] != null || (reel != null && reel <= now);
        const dm = prevu != null && reel != null ? Math.round((reel - prevu) / 6e4) : null;
        const cd = dm == null ? 'var(--secondary-text-color)' : dm >= 10 ? '#d32f2f' : dm >= 1 ? '#e65100' : '#2e7d32';
        const pill = dm == null ? '' : `<span style="margin-left:5px;border-radius:8px;padding:0 6px;font-size:10px;font-weight:800;color:${cd};background:color-mix(in srgb,${cd} 15%,transparent);white-space:nowrap">${dm === 0 ? 'à l\'heure' : (dm > 0 ? '+' : '−') + Math.abs(dm) + ' min'}</span>`;
        const proch = i === suiv;
        const dot = passe ? '#1e6fd9' : proch ? '#1e6fd9' : 'var(--divider-color)';
        const src = gps[i] != null ? (i === arrets.length - 1 ? 'GPS · arrivée' : 'GPS · départ') : sncf != null ? (passe ? 'SNCF' : 'estimé') : '';
        return `<div style="display:flex;align-items:center;gap:8px;padding:4px 0;position:relative"><span style="flex:0 0 12px;height:12px;border-radius:50%;box-sizing:border-box;border:2px solid ${dot};background:${passe ? dot : 'var(--card-background-color)'};z-index:1;margin-left:1px"></span><span style="flex:1;min-width:0;font-size:12px;font-weight:${proch ? 800 : 600};overflow-wrap:anywhere;${passe || proch ? '' : 'opacity:.7'}">${ttEsc(g.nom)}</span><span style="flex:0 0 42px;text-align:right;font-size:12px;color:var(--secondary-text-color)">${prevu != null ? ttHeure(prevu) : '—'}</span><span style="flex:0 0 118px;text-align:right;font-size:12px;font-weight:700;${passe ? '' : 'opacity:.65;font-style:italic'}">${reel != null ? ttHeure(reel) : '—'}${pill}${src ? `<div style="font-size:9px;font-weight:400;color:var(--secondary-text-color)">${src}</div>` : ''}</span></div>`;
      }).join('');
      frise = `<div style="padding:12px 12px 0"><div style="font-weight:800;font-size:12px;margin-bottom:4px">Prévu et réel, gare par gare</div><div style="display:flex;gap:8px;font-size:10px;color:var(--secondary-text-color);padding-left:21px"><span style="flex:1">Gare</span><span style="flex:0 0 42px;text-align:right">Prévu</span><span style="flex:0 0 118px;text-align:right">Réel</span></div><div style="position:relative"><span style="position:absolute;left:6px;top:12px;bottom:12px;width:2px;background:var(--divider-color)"></span>${rows}</div></div>`;
    }
    const tuiles = cfg.tuiles === false ? '' : `<div style="display:flex;gap:8px;padding:10px 12px 0">${tuile('Prochaine gare', ns ? ttEsc(ns.nom) : '—', ns && nsT ? `${ttHeure(nsT)} · ${nsT > now ? 'dans ' + ttMin(nsT - now) : 'maintenant'}` : '')}${tuile('Vitesse', vit == null ? '—' : vit + ' km/h', 'GPS ' + ageTxt)}${tuile('Reste', Math.round(reste) + ' km', now < finEst ? '≈ ' + ttMin(finEst - now) : '')}</div>`;
    const carte = ttCarte({ W, H, points: [...trace, moi], sombre, trace: tr0, partie: horsTrajet ? null : ttPartie(tr0, d), gares: arrets, moi, fantome: fant, focus: this._focus, prochain: suiv });
    const f = 'font-family:Arial,sans-serif;color:var(--primary-text-color)';
    return `${entete(now < debut ? 'à venir' : now > finEst + 15 * 6e4 ? 'terminé' : 'en cours', titre.toUpperCase())}<div style="${f}">
<div style="display:flex;justify-content:space-between;gap:8px;padding:10px 12px 0"><div style="min-width:0"><b style="font-size:13px">${ttEsc(arrets[0].nom)}</b><div style="font-size:11px;color:var(--secondary-text-color)">${arrets[0].pd != null ? 'départ ' + ttHeure(arrets[0].pd) : ''}</div></div><div style="text-align:right;min-width:0"><b style="font-size:13px">${ttEsc(arrets[arrets.length - 1].nom)}</b><div style="font-size:11px;color:var(--secondary-text-color)">${arrets[arrets.length - 1].pa != null ? 'arrivée ' + ttHeure(arrets[arrets.length - 1].pa) + (retard >= 1 ? ` (+${retard} min)` : '') : ''}</div></div></div>
<div style="padding:8px 12px 0"><span style="display:inline-block;border-radius:10px;padding:3px 10px;font-weight:800;font-size:12px;color:${coul};background:color-mix(in srgb,${coul} 15%,transparent)">${etat}</span></div>
<div style="position:relative;margin:10px 12px 0;border-radius:10px;overflow:hidden;border:1px solid var(--divider-color)">${carte}<button data-focus style="position:absolute;left:6px;top:6px;border:0;border-radius:10px;padding:5px 10px;font-size:12px;font-weight:700;background:var(--card-background-color);color:var(--primary-text-color);box-shadow:0 1px 3px rgba(0,0,0,.35);cursor:pointer">${this._focus ? '🗺️ Tout le trajet' : '🎯 Suivre le train'}</button></div>
${tuiles}${frise}
<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px 10px;font-size:10px;color:var(--secondary-text-color)"><span>${vieux ? '⚠️ Position ancienne ou imprécise · ' : '📍 '}précision ${Math.round(+tr.attributes.gps_accuracy || 0)} m</span><button data-rafraichir style="border:0;background:none;color:var(--secondary-text-color);font-size:11px;cursor:pointer">↻ Actualiser</button></div></div>`;
  }
}

class TrajetTrainCardEditor extends HTMLElement {
  setConfig(config) { this._config = config; this._rendre(); }
  set hass(h) { this._hass = h; if (this._form) this._form.hass = h; else this._rendre(); }
  _rendre() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.computeLabel = (s) => ({ traqueur: 'Traqueur du téléphone', calendrier: 'Agenda des billets', numero: 'Numéro de train forcé (facultatif)', depuis: 'Gare de départ (si numéro forcé)', vers: "Gare d'arrivée (si numéro forcé)", titre: 'Titre', hauteur: 'Hauteur de la carte (px)', tuiles: 'Afficher les 3 tuiles', frise: 'Afficher la frise prévu / réel', masquer_hors_jour: "Masquer la carte les jours sans billet" }[s.name] || s.name);
      this._form.schema = [
        { name: 'traqueur', required: true, selector: { entity: { domain: 'device_tracker' } } },
        { name: 'calendrier', selector: { entity: { domain: 'calendar' } } },
        { name: 'titre', selector: { text: {} } },
        { name: 'hauteur', selector: { number: { min: 160, max: 480, step: 10, mode: 'box' } } },
        { name: 'tuiles', selector: { boolean: {} } },
        { name: 'frise', selector: { boolean: {} } },
        { name: 'masquer_hors_jour', selector: { boolean: {} } },
        { name: 'numero', selector: { text: {} } },
        { name: 'depuis', selector: { text: {} } },
        { name: 'vers', selector: { text: {} } },
      ];
      this._form.addEventListener('value-changed', (ev) => {
        ev.stopPropagation();
        this._config = { ...ev.detail.value };
        this.dispatchEvent(new CustomEvent('config-changed', { bubbles: true, composed: true, detail: { config: this._config } }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.data = { calendrier: 'calendar.billets', hauteur: 240, tuiles: true, frise: true, ...this._config };
  }
}

customElements.define('trajet-train-card', TrajetTrainCard);
customElements.define('trajet-train-card-editor', TrajetTrainCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'trajet-train-card',
  name: 'Mon trajet en train',
  description: 'Position GPS du téléphone sur la carte pendant un trajet en train, écart à l\'horaire, prochaine gare.',
});
