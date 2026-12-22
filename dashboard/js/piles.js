// piles.js : v2026.12.22-1 : "Batteries" card of the Supervision page: every battery of the house read in Home Assistant
// (sensors with device_class battery in %), from the lowest to the highest; colour by fixed rules (red at 15 % or less,
// yellow at 30 % or less); drop per week, "replace in about N days", "abnormal drop" alert (more than 20 % lost in 7 days)
// and date of the last battery change, from the Home Assistant statistics (one value per day, 120 days); only the devices
// of the house: phones and tablets (Home Assistant app, mobile_app integration) are left out; a battery that is often
// recharged gets no trend and no drop alert.
// Uses the same address and token as the Home Assistant card (Configuration button, kept in the browser).
// Optional: for devices exposed to the cold (OUTSIDE, e.g. a door lock and its keypad), set OUTSIDE_TEMP to an outdoor
// temperature sensor: the 7-day average is shown, and an abnormal drop says whether the cold can explain it
// (7-day average at -5 °C or less) or not (then: check the bolt, the door alignment or the batteries).
// The card closes by default: the title shows the summary (to replace, to watch); a click on the title opens or closes it.
// The card places itself right before the panel whose title contains "Zigbee" (BEFORE_TITLE); without this panel,
// before the configuration panel. In supervision-neon.html it opens in a window from the "Batteries" tile.
// Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
(function () {
  'use strict';
  const SEUIL_CRIT = 15;          // %: red
  const SEUIL_WARN = 30;          // %: yellow
  const CHUTE_ANORMALE = 20;      // points lost in 7 days: alert
  const SAUT_CHANGEMENT = 30;     // rise of at least 30 points in one day: batteries replaced
  const JOURS_STATS = 120;        // statistics read over 120 days
  const VISIBLES = 8;             // batteries shown at first (the lowest); the others behind a button
  const REFRESH_MS = 30 * 60000;  // read again every 30 minutes
  const AVANT_TITRE = 'Zigbee';   // the card places itself right before the panel whose title contains this word
  const TEMP_EXT = '';            // optional outdoor temperature sensor, e.g. 'sensor.outdoor_temperature' ('' = not used)
  const DEHORS = [];              // optional devices exposed to the cold, e.g. ['sensor.front_door_lock_battery']
  const FROID = -5;               // °C: 7-day average from which the cold can explain a drop

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lireLS = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  let ouvert = false, carteOuverte = false;
  try { ouvert = localStorage.getItem('piles-tout') === '1'; carteOuverte = localStorage.getItem('piles-carte') === 'ouverte'; } catch (e) { /* nothing */ }

  // ---- Card styles (prefix pl- so nothing else is touched) ----
  const css = document.createElement('style');
  css.textContent =
    '#panneau-piles h2.pl-titre{cursor:pointer;user-select:none;display:flex;align-items:center;gap:10px;flex-wrap:wrap;}' +
    '#panneau-piles .pl-etat{font-size:1rem;font-weight:600;padding:2px 10px;border-radius:10px;border:1px solid rgba(0,238,255,.3);color:#e8f6ff;}' +
    '#panneau-piles .pl-etat.crit{border-color:#ff4d4d;color:#ffb3b3;background:rgba(255,77,77,.15);}' +
    '#panneau-piles .pl-etat.warn{border-color:#ffc107;color:#ffe08a;background:rgba(255,193,7,.12);}' +
    '#panneau-piles .pl-fleche{margin-left:auto;transition:transform .2s;}' +
    '#panneau-piles.ouverte .pl-fleche{transform:rotate(180deg);}' +
    '#panneau-piles #pl-corps{display:none;margin-top:12px;}#panneau-piles.ouverte #pl-corps{display:block;}' +
    '#panneau-piles .pl-resume{font-size:1.05rem;margin:0 0 12px;color:#e8f6ff;}' +
    '#panneau-piles .pl-liste{display:flex;flex-direction:column;gap:8px;}' +
    '#panneau-piles .pl-ligne{display:grid;grid-template-columns:minmax(160px,1.6fr) minmax(120px,2fr) 70px minmax(150px,1.6fr);gap:12px;align-items:center;' +
    'padding:10px 14px;border-radius:12px;background:rgba(0,0,0,.28);border:1px solid rgba(0,238,255,.18);}' +
    '#panneau-piles .pl-ligne.crit{border-color:#ff4d4d;box-shadow:0 0 10px rgba(255,77,77,.25);}' +
    '#panneau-piles .pl-ligne.warn{border-color:#ffc107;}' +
    '#panneau-piles .pl-nom{font-weight:600;font-size:1rem;color:#e8f6ff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}' +
    '#panneau-piles .pl-lieu{display:block;font-weight:400;font-size:.9rem;color:#b9d7e6;}' +
    '#panneau-piles .pl-barre{height:14px;border-radius:7px;background:rgba(255,255,255,.1);overflow:hidden;}' +
    '#panneau-piles .pl-barre span{display:block;height:100%;border-radius:7px;}' +
    '#panneau-piles .pl-val{font-family:Orbitron,sans-serif;font-size:1.15rem;font-weight:700;text-align:right;}' +
    '#panneau-piles .pl-info{font-size:.95rem;color:#e8f6ff;line-height:1.35;}' +
    '#panneau-piles .pl-alerte{display:inline-block;margin-top:2px;padding:1px 8px;border-radius:8px;background:rgba(255,77,77,.18);' +
    'border:1px solid #ff4d4d;color:#ffb3b3;font-weight:600;font-size:.9rem;}' +
    '#panneau-piles .pl-plus{margin-top:10px;padding:7px 14px;border-radius:10px;border:1px solid rgba(0,238,255,.35);background:rgba(0,0,0,.3);' +
    'color:#e8f6ff;font-size:.95rem;cursor:pointer;}' +
    '#panneau-piles .pl-note{margin-top:10px;font-size:.95rem;color:#cfe6f2;}' +
    '@media (max-width:900px){#panneau-piles .pl-ligne{grid-template-columns:1fr 64px;gap:6px 10px;}' +
    '#panneau-piles .pl-barre{grid-column:1 / -1;order:3;}#panneau-piles .pl-info{grid-column:1 / -1;order:4;}}';
  document.head.appendChild(css);

  // ---- The panel: placed before the Zigbee panel, or before the configuration panel ----
  const panneau = document.createElement('section');
  panneau.className = 'panel';
  panneau.id = 'panneau-piles';
  panneau.innerHTML = '<h2 class="pl-titre" id="pl-titre" role="button" tabindex="0" aria-expanded="false"><i class="fa-solid fa-battery-quarter"></i> Batteries' +
    '<span class="pl-etat" id="pl-etat">reading...</span><i class="fa-solid fa-chevron-down pl-fleche"></i></h2><div id="pl-corps"><p class="pl-resume">Reading the batteries...</p></div>';
  const appliquerOuverture = () => { panneau.classList.toggle('ouverte', carteOuverte); panneau.querySelector('#pl-titre').setAttribute('aria-expanded', carteOuverte ? 'true' : 'false'); };
  const basculer = () => { carteOuverte = !carteOuverte; try { localStorage.setItem('piles-carte', carteOuverte ? 'ouverte' : 'fermee'); } catch (e) { /* nothing */ } appliquerOuverture(); };
  panneau.querySelector('#pl-titre').addEventListener('click', basculer);
  panneau.querySelector('#pl-titre').addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); basculer(); } });
  appliquerOuverture();
  const parTitre = Array.from(document.querySelectorAll('section, .panel')).find(el => {
    const h = el.querySelector(':scope > h2, :scope > .panel-header h2, :scope > div > h2'); return h && h.textContent.indexOf(AVANT_TITRE) !== -1;
  });
  const champ = $('ha-url-input');
  const avant = parTitre || (champ && champ.closest('section'));
  const main = document.querySelector('main');
  if (avant && avant.parentNode) avant.parentNode.insertBefore(panneau, avant);
  else if (main) main.appendChild(panneau);
  else document.body.appendChild(panneau);

  const couleur = v => v <= SEUIL_CRIT ? '#ff4d4d' : v <= SEUIL_WARN ? '#ffc107' : '#00ff88';
  const dateCourte = ms => new Date(ms).toLocaleDateString('en-CA', { day: 'numeric', month: 'short' });

  // ---- Home Assistant statistics (one row per day: min, mean, max) through the WebSocket ----
  function lireStats(haUrl, token, ids) {
    return new Promise((ok, ko) => {
      let ws;
      try { ws = new WebSocket(haUrl.replace(/^http/, 'ws').replace(/\/+$/, '') + '/api/websocket'); } catch (e) { ko(e); return; }
      const fin = setTimeout(() => { try { ws.close(); } catch (e) { /* nothing */ } ko(new Error('timeout')); }, 15000);
      ws.onerror = () => { clearTimeout(fin); ko(new Error('WebSocket refused')); };
      ws.onmessage = ev => {
        let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.type === 'auth_required') ws.send(JSON.stringify({ type: 'auth', access_token: token }));
        else if (m.type === 'auth_invalid') { clearTimeout(fin); ws.close(); ko(new Error('token refused')); }
        else if (m.type === 'auth_ok') ws.send(JSON.stringify({
          id: 1, type: 'recorder/statistics_during_period', period: 'day', statistic_ids: ids,
          start_time: new Date(Date.now() - JOURS_STATS * 86400000).toISOString(), types: ['mean', 'min', 'max']
        }));
        else if (m.id === 1) { clearTimeout(fin); ws.close(); m.success ? ok(m.result || {}) : ko(new Error((m.error && m.error.message) || 'statistics refused')); }
      };
    });
  }

  function moyenne7(jours) {
    const J = (jours || []).map(d => ({ t: typeof d.start === 'number' ? d.start : Date.parse(d.start), m: d.mean }))
      .filter(d => isFinite(d.t) && d.m != null && d.t >= Date.now() - 7 * 86400000);
    return J.length ? J.reduce((a, d) => a + d.m, 0) / J.length : null;
  }

  // ---- Analysis of one battery from its days (fixed rules) ----
  function analyser(v, jours) {
    const r = { recharge: false, changeLe: null, parSemaine: null, joursRestants: null, chute: null };
    const J = (jours || []).map(d => ({ t: typeof d.start === 'number' ? d.start : Date.parse(d.start), min: d.min, max: d.max, moy: d.mean }))
      .filter(d => isFinite(d.t) && d.max != null && d.min != null).sort((a, b) => a.t - b.t);
    if (J.length < 2) return r;
    // rises: batteries replaced (30 points or more); recharges (10 points or more, at least 3 times in 28 days = rechargeable)
    let debut = 0, nbRemontees = 0;
    for (let i = 1; i < J.length; i++) {
      const saut = J[i].max - J[i - 1].min;
      if (saut >= SAUT_CHANGEMENT) { debut = i; r.changeLe = J[i].t; }
      if (saut >= 10 && J[i].t > Date.now() - 28 * 86400000) nbRemontees++;
    }
    if (nbRemontees >= 3) { r.recharge = true; r.changeLe = null; return r; }
    // trend: daily mean since the change, over the last 28 days at most
    const pts = J.slice(debut).filter(d => d.t >= Date.now() - 28 * 86400000 && d.moy != null);
    if (pts.length >= 4) {
      const n = pts.length, xs = pts.map(d => (d.t - pts[0].t) / 86400000), ys = pts.map(d => d.moy);
      const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
      let num = 0, den = 0;
      for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) * (xs[i] - mx); }
      const pente = den ? num / den : 0;            // % per day
      r.parSemaine = pente * 7;
      if (pente < -0.05) r.joursRestants = v > SEUIL_CRIT ? Math.round((v - SEUIL_CRIT) / -pente) : 0;
    }
    // abnormal drop: more than 20 points lost in 7 days, since the last change
    const sept = J.slice(debut).filter(d => d.t >= Date.now() - 7 * 86400000);
    if (sept.length) { const haut = Math.max(...sept.map(d => d.max)); if (haut - v >= CHUTE_ANORMALE) r.chute = Math.round(haut - v); }
    return r;
  }

  function ligne(p) {
    const a = p.a, cls = (p.v <= SEUIL_CRIT || a.chute) ? 'crit' : p.v <= SEUIL_WARN ? 'warn' : '';
    const infos = [];
    if (a.recharge) infos.push('Recharged often (no trend)');
    else {
      if (a.parSemaine != null) infos.push(a.parSemaine < -0.3 ? '-' + Math.abs(a.parSemaine).toFixed(1) + ' % per week' : 'Stable');
      if (a.joursRestants != null) infos.push(a.joursRestants === 0 ? 'Replace now' : 'Replace in about ' + a.joursRestants + ' days');
      else if (p.v <= SEUIL_CRIT) infos.push('Replace now');
      if (a.changeLe) infos.push('Batteries replaced on ' + dateCourte(a.changeLe));
    }
    return '<div class="pl-ligne ' + cls + '">' +
      '<div class="pl-nom" title="' + esc(p.id) + '">' + esc(p.nom) + (p.lieu ? '<span class="pl-lieu">' + esc(p.lieu) + '</span>' : '') + '</div>' +
      '<div class="pl-barre"><span style="width:' + Math.max(2, Math.min(100, p.v)) + '%;background:' + couleur(p.v) + '"></span></div>' +
      '<div class="pl-val" style="color:' + couleur(p.v) + '">' + Math.round(p.v) + ' %</div>' +
      '<div class="pl-info">' + esc(infos.join(' · ')) +
      (p.dehors != null ? '<br>Outside: ' + p.dehors.toFixed(1) + ' °C on average over 7 days' : '') +
      (a.chute ? '<br><span class="pl-alerte">Abnormal drop: -' + a.chute + ' % in 7 days</span>' +
        (p.dehors != null ? ' ' + (p.dehors <= FROID ? 'The cold can explain it (batteries read lower in the cold).' :
          'Not the cold: check the bolt, the door alignment or the battery quality.') : '') : '') + '</div></div>';
  }

  let derniere = [];
  function dessiner(piles, note) {
    derniere = piles;
    const nCrit = piles.filter(p => p.v <= SEUIL_CRIT || p.a.chute).length, nWarn = piles.filter(p => !(p.v <= SEUIL_CRIT || p.a.chute) && p.v <= SEUIL_WARN).length;
    const resume = piles.length + ' batter' + (piles.length > 1 ? 'ies' : 'y') + ' · ' +
      (nCrit ? nCrit + ' to replace' : 'none to replace') + (nWarn ? ' · ' + nWarn + ' to watch' : '');
    const etat = $('pl-etat');
    etat.className = 'pl-etat' + (nCrit ? ' crit' : nWarn ? ' warn' : '');
    etat.textContent = nCrit ? nCrit + ' to replace' + (nWarn ? ' · ' + nWarn + ' to watch' : '') : nWarn ? nWarn + ' to watch' : 'all OK';
    const montrees = ouvert ? piles : piles.slice(0, VISIBLES);
    $('pl-corps').innerHTML = '<p class="pl-resume">' + esc(resume) + '</p><div class="pl-liste">' + montrees.map(ligne).join('') + '</div>' +
      (piles.length > VISIBLES ? '<button type="button" class="pl-plus" id="pl-plus">' + (ouvert ? 'Show only the ' + VISIBLES + ' lowest' : 'Show the ' + (piles.length - VISIBLES) + ' others') + '</button>' : '') +
      (note ? '<p class="pl-note">' + esc(note) + '</p>' : '');
    const b = $('pl-plus');
    if (b) b.addEventListener('click', () => { ouvert = !ouvert; try { localStorage.setItem('piles-tout', ouvert ? '1' : '0'); } catch (e) { /* nothing */ } dessiner(derniere, note); });
  }

  async function charger() {
    const haUrl = (lireLS('ha_url') || '').replace(/\/+$/, ''), token = lireLS('ha_token');
    if (!haUrl || !token) { $('pl-etat').textContent = 'not set'; $('pl-corps').innerHTML = '<p class="pl-resume">Home Assistant not set: put its address and token with the Configuration button.</p>'; return; }
    try {
      const r = await fetch(haUrl + '/api/states', { headers: { Authorization: 'Bearer ' + token } });
      if (!r.ok) throw new Error('Home Assistant HTTP ' + r.status);
      const etats = await r.json();
      // phones and tablets (Home Assistant app): left out, only the devices of the house
      let mobiles = null;
      try {
        const t = await fetch(haUrl + '/api/template', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ template: "{{ integration_entities('mobile_app') | tojson }}" }) });
        if (t.ok) mobiles = new Set(JSON.parse(await t.text()));
      } catch (e) { /* list unavailable: fallback rule below */ }
      const estMobile = id => mobiles ? mobiles.has(id) : /_battery_level$/.test(id);
      const piles = etats.filter(s => s.entity_id.startsWith('sensor.') && !estMobile(s.entity_id) && s.attributes && s.attributes.device_class === 'battery' &&
        s.attributes.unit_of_measurement === '%' && isFinite(parseFloat(s.state)))
        .map(s => ({ id: s.entity_id, nom: s.attributes.friendly_name || s.entity_id, lieu: '', v: parseFloat(s.state), a: {} }));
      let note = '';
      try {
        const stats = await lireStats(haUrl, token, piles.map(p => p.id).concat(TEMP_EXT ? [TEMP_EXT] : []));
        const ext = TEMP_EXT ? moyenne7(stats[TEMP_EXT]) : null;
        piles.forEach(p => { p.a = analyser(p.v, stats[p.id]); p.dehors = DEHORS.includes(p.id) ? ext : null; });
      } catch (e) {
        piles.forEach(p => { p.a = analyser(p.v, []); });
        note = 'Trends unavailable (' + e.message + '): only the current levels are shown.';
      }
      // the most urgent on top: abnormal drop, then the lowest level
      piles.sort((x, y) => (y.a.chute ? 1 : 0) - (x.a.chute ? 1 : 0) || x.v - y.v);
      dessiner(piles, note);
    } catch (e) {
      $('pl-etat').textContent = 'unavailable';
      $('pl-corps').innerHTML = '<p class="pl-resume">Batteries unavailable (' + esc(e.message) + '): check the Home Assistant address and token.</p>';
    }
  }

  charger();
  setInterval(() => { if (!document.hidden) charger(); }, REFRESH_MS);
})();
