// electricite.js : v2026.12.22-1 : "Power" card of the Supervision page: power of the UPS (read in UniFi), kWh per day and cost
// Data: n8n workflow "Électricité" (one reading per hour, 40 days), read through the Nginx relay /electricite/.
// Computation (fixed rules, in the page): one reading per hour = the power of that moment during the whole hour;
//   kWh of a day = mean of the readings of the day x 24 h / 1000 (estimated even if a few hours are missing);
//   cost = kWh x RATE; per month = last 30 full days (or mean x 30 days if there are fewer); per year = mean x 365 days.
// The UPS only measures what is plugged into it. It is not a meter: an estimate from one reading per hour.
// The card closes by default: the title shows the power and the cost per month; a click opens or closes it.
// The card places itself right after the Zigbee antenna panel (APRES_ID); without it, before the configuration panel.
// In supervision-neon.html it opens in a window from the "Power" tile.
// Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
(function () {
  'use strict';
  const TARIF = 0.11;                // $ per kWh, taxes not included: put the kWh price of your electricity bill
  const URL = '/electricite/';    // Nginx relay to the n8n webhook "electricite"
  const REFRESH_MS = 60 * 60000;  // read again every hour
  const JOURS_GRAPH = 30;         // bars of the chart
  const HEURES_JOUR_COMPLET = 20; // a day with at least 20 readings counts as complete
  const APRES_ID = 'zb-panel';    // the card places itself right after this panel (Zigbee antenna)
  const FUSEAU = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';   // your time zone

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nb = (v, d) => Number(v).toLocaleString('en-CA', { minimumFractionDigits: d, maximumFractionDigits: d });
  const argent = v => '$' + nb(v, 2);
  let carteOuverte = false;
  try { carteOuverte = localStorage.getItem('electricite-carte') === 'ouverte'; } catch (e) { /* nothing */ }

  // ---- Styles (prefix el- so nothing else is touched; same look as the Batteries card) ----
  const css = document.createElement('style');
  css.textContent =
    '#panneau-electricite h2.el-titre{cursor:pointer;user-select:none;display:flex;align-items:center;gap:10px;flex-wrap:wrap;}' +
    '#panneau-electricite .el-etat{font-size:1rem;font-weight:600;padding:2px 10px;border-radius:10px;border:1px solid rgba(0,238,255,.3);color:#e8f6ff;}' +
    '#panneau-electricite .el-etat.crit{border-color:#ff4d4d;color:#ffb3b3;background:rgba(255,77,77,.15);}' +
    '#panneau-electricite .el-fleche{margin-left:auto;transition:transform .2s;}' +
    '#panneau-electricite.ouverte .el-fleche{transform:rotate(180deg);}' +
    '#panneau-electricite #el-corps{display:none;margin-top:12px;}#panneau-electricite.ouverte #el-corps{display:block;}' +
    '#panneau-electricite .el-tuiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:14px;}' +
    '#panneau-electricite .el-tuile{padding:10px 14px;border-radius:12px;background:rgba(0,0,0,.28);border:1px solid rgba(0,238,255,.18);}' +
    '#panneau-electricite .el-lib{font-size:.95rem;color:#cfe6f2;}' +
    '#panneau-electricite .el-val{font-family:Orbitron,sans-serif;font-size:1.5rem;font-weight:700;color:#ffc107;margin-top:2px;}' +
    '#panneau-electricite .el-sous{font-size:.95rem;color:#e8f6ff;}' +
    '#panneau-electricite .el-graph{padding:12px 14px;border-radius:12px;background:rgba(0,0,0,.28);border:1px solid rgba(0,238,255,.18);}' +
    '#panneau-electricite .el-graph-titre{font-size:1rem;color:#e8f6ff;margin-bottom:8px;}' +
    '#panneau-electricite .el-barres{display:flex;align-items:flex-end;gap:3px;height:150px;border-bottom:1px solid rgba(255,255,255,.25);}' +
    '#panneau-electricite .el-barre{flex:1;min-width:4px;border-radius:3px 3px 0 0;background:#ffc107;position:relative;}' +
    '#panneau-electricite .el-barre.partiel{background:rgba(255,193,7,.45);}' +
    '#panneau-electricite .el-barre.vide{background:transparent;}' +
    '#panneau-electricite .el-barre:hover{outline:2px solid #e8f6ff;}' +
    '#panneau-electricite .el-dates{display:flex;gap:3px;margin-top:4px;}' +
    '#panneau-electricite .el-dates span{flex:1;min-width:4px;font-size:.85rem;color:#cfe6f2;text-align:center;white-space:nowrap;overflow:visible;}' +
    '#panneau-electricite .el-lecture{min-height:1.4em;margin-top:8px;font-size:.95rem;color:#e8f6ff;}' +
    '#panneau-electricite .el-note{margin-top:10px;font-size:.95rem;color:#cfe6f2;line-height:1.45;}' +
    // Light style: dark text on a pale background
    'html.light #panneau-electricite .el-etat,html.light #panneau-electricite .el-sous,html.light #panneau-electricite .el-graph-titre,' +
    'html.light #panneau-electricite .el-lecture{color:#1e293b;border-color:#cbd5e1;}' +
    'html.light #panneau-electricite .el-lib,html.light #panneau-electricite .el-note,html.light #panneau-electricite .el-dates span{color:#475569;}' +
    'html.light #panneau-electricite .el-tuile,html.light #panneau-electricite .el-graph{background:#f8fafc;border-color:#dbe4ef;}' +
    'html.light #panneau-electricite .el-val{color:#b45309;}' +
    'html.light #panneau-electricite .el-barre{background:#d97706;}html.light #panneau-electricite .el-barre.partiel{background:rgba(217,119,6,.4);}' +
    'html.light #panneau-electricite .el-barres{border-bottom-color:#cbd5e1;}html.light #panneau-electricite .el-barre:hover{outline-color:#1e293b;}' +
    '@media (max-width:900px){#panneau-electricite .el-tuiles{grid-template-columns:1fr 1fr;}#panneau-electricite .el-val{font-size:1.25rem;}' +
    '#panneau-electricite .el-barres{height:120px;gap:2px;}#panneau-electricite .el-dates{gap:2px;}}';
  document.head.appendChild(css);

  // ---- The panel ----
  const panneau = document.createElement('section');
  panneau.className = 'panel';
  panneau.id = 'panneau-electricite';
  panneau.innerHTML = '<h2 class="el-titre" id="el-titre" role="button" tabindex="0" aria-expanded="false"><i class="fa-solid fa-bolt"></i> Power' +
    '<span class="el-etat" id="el-etat">reading...</span><i class="fa-solid fa-chevron-down el-fleche"></i></h2><div id="el-corps"><p class="el-note">Reading...</p></div>';
  const appliquerOuverture = () => { panneau.classList.toggle('ouverte', carteOuverte); $('el-titre').setAttribute('aria-expanded', carteOuverte ? 'true' : 'false'); };
  const basculer = () => { carteOuverte = !carteOuverte; try { localStorage.setItem('electricite-carte', carteOuverte ? 'ouverte' : 'fermee'); } catch (e) { /* nothing */ } appliquerOuverture(); };
  const zigbee = document.getElementById(APRES_ID);
  const champ = $('ha-url-input');
  const main = document.querySelector('main');
  if (zigbee && zigbee.parentNode) zigbee.parentNode.insertBefore(panneau, zigbee.nextSibling);
  else if (champ && champ.closest('section')) champ.closest('section').parentNode.insertBefore(panneau, champ.closest('section'));
  else if (main) main.appendChild(panneau);
  else document.body.appendChild(panneau);
  $('el-titre').addEventListener('click', basculer);
  $('el-titre').addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); basculer(); } });
  appliquerOuverture();

  const jourDe = ms => new Date(ms).toLocaleDateString('sv-SE', { timeZone: FUSEAU });   // YYYY-MM-DD
  const jourCourt = j => new Date(j + 'T12:00:00').toLocaleDateString('en-CA', { day: 'numeric', month: 'short' });
  const heureDe = iso => new Date(iso).toLocaleTimeString('en-CA', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit' });

  // ---- Computation (fixed rules) ----
  function calculer(releves) {
    const parJour = new Map();
    releves.forEach(([t, w]) => {
      if (!isFinite(t) || !isFinite(w)) return;
      const j = jourDe(t);
      const o = parJour.get(j) || { jour: j, n: 0, somme: 0 };
      o.n++; o.somme += w; parJour.set(j, o);
    });
    const auj = jourDe(Date.now());
    const jours = Array.from(parJour.values()).sort((a, b) => a.jour.localeCompare(b.jour)).map(o => ({
      jour: o.jour, heures: o.n, moyW: o.somme / o.n,
      kwh: o.jour === auj ? o.somme / 1000 : (o.somme / o.n) * 24 / 1000,   // today: so far; other days: estimated over 24 h
      aujourdhui: o.jour === auj, complet: o.jour !== auj && o.n >= HEURES_JOUR_COMPLET
    }));
    const passes = jours.filter(j => !j.aujourdhui);
    const derniers = passes.slice(-30);
    const moyW = releves.length ? releves.slice(-30 * 24).reduce((a, r) => a + r[1], 0) / Math.min(releves.length, 30 * 24) : null;
    let mois = null, moisEstime = true;
    if (derniers.length >= 30) { mois = derniers.reduce((a, j) => a + j.kwh, 0); moisEstime = false; }
    else if (moyW !== null) mois = moyW * 24 * 30 / 1000;
    return {
      jours, moyW,
      aujourdhui: jours.find(j => j.aujourdhui) || null,
      hier: passes.length ? passes[passes.length - 1] : null,
      moisKwh: mois, moisEstime, joursMesures: passes.length,
      anneeKwh: moyW !== null ? moyW * 24 * 365 / 1000 : null,
      depuis: releves.length ? releves[0][0] : null
    };
  }

  function graphique(jours) {
    const fin = new Date(); const liste = [];
    for (let i = JOURS_GRAPH - 1; i >= 0; i--) {
      const j = jourDe(fin.getTime() - i * 86400000);
      liste.push(jours.find(x => x.jour === j) || { jour: j, kwh: null });
    }
    const max = Math.max(1, ...liste.map(x => x.kwh || 0));
    const barres = liste.map((x, i) => {
      if (x.kwh === null) return '<div class="el-barre vide" data-i="' + i + '" style="height:0"></div>';
      const cls = x.aujourdhui || !x.complet ? ' partiel' : '';
      return '<div class="el-barre' + cls + '" data-i="' + i + '" style="height:' + Math.max(2, Math.round(x.kwh / max * 100)) + '%"></div>';
    }).join('');
    const dates = liste.map((x, i) => '<span>' + (i % 5 === 4 || i === JOURS_GRAPH - 1 ? esc(jourCourt(x.jour)) : '') + '</span>').join('');
    return { html: '<div class="el-barres" id="el-barres">' + barres + '</div><div class="el-dates">' + dates + '</div><div class="el-lecture" id="el-lecture">Tap a bar to read the day.</div>', liste };
  }

  function texteJour(x) {
    if (!x || x.kwh === null) return x ? esc(jourCourt(x.jour)) + ': no reading' : '';
    return esc(jourCourt(x.jour)) + ': ' + nb(x.kwh, 1) + ' kWh, ' + argent(x.kwh * TARIF) + ' (' + nb(x.moyW, 0) + ' W on average, ' + x.heures + ' reading' + (x.heures > 1 ? 's' : '') +
      (x.aujourdhui ? ', day in progress' : x.complet ? '' : ', incomplete day: estimated') + ')';
  }

  function dessiner(d) {
    const m = d.maintenant || {};
    const c = calculer(Array.isArray(d.releves) ? d.releves : []);
    const etat = $('el-etat');
    if (m.sur_batterie) { etat.className = 'el-etat crit'; etat.textContent = 'on battery' + (m.w !== null ? ' · ' + m.w + ' W' : ''); }
    else { etat.className = 'el-etat'; etat.textContent = (m.w !== null ? m.w + ' W' : 'UPS unreadable') + (c.moisKwh !== null ? ' · ~$' + nb(c.moisKwh * TARIF, 0) + '/month' : ''); }

    const tuile = (lib, val, sous) => '<div class="el-tuile"><div class="el-lib">' + lib + '</div><div class="el-val">' + val + '</div>' + (sous ? '<div class="el-sous">' + sous + '</div>' : '') + '</div>';
    let h = '<div class="el-tuiles">' +
      tuile('Right now', m.w !== null ? m.w + ' W' : '--', m.erreur ? esc(m.erreur) : 'read at ' + esc(heureDe(m.lu_a || Date.now())) + (m.batterie !== null ? ' · battery ' + m.batterie + ' %' : '')) +
      tuile('Today (so far)', c.aujourdhui ? nb(c.aujourdhui.kwh, 1) + ' kWh' : '--', c.aujourdhui ? argent(c.aujourdhui.kwh * TARIF) + ' · ' + c.aujourdhui.heures + ' h measured' : 'first reading on the hour') +
      tuile('Yesterday', c.hier ? nb(c.hier.kwh, 1) + ' kWh' : '--', c.hier ? argent(c.hier.kwh * TARIF) : 'no full day yet') +
      tuile(c.moisEstime ? 'Per month (estimated)' : 'Last 30 days', c.moisKwh !== null ? argent(c.moisKwh * TARIF) : '--', c.moisKwh !== null ? nb(c.moisKwh, 0) + ' kWh' + (c.moisEstime ? ' · over ' + c.joursMesures + ' measured day' + (c.joursMesures > 1 ? 's' : '') : '') : '') +
      tuile('Per year (estimated)', c.anneeKwh !== null ? '$' + nb(c.anneeKwh * TARIF, 0) : '--', c.anneeKwh !== null ? nb(c.anneeKwh, 0) + ' kWh · ' + nb(c.moyW, 0) + ' W on average' : '') +
      '</div>';
    const g = graphique(c.jours);
    h += '<div class="el-graph"><div class="el-graph-titre">kWh per day, last ' + JOURS_GRAPH + ' days (pale bar: day in progress or incomplete)</div>' + g.html + '</div>';
    h += '<p class="el-note">Rate used: ' + nb(TARIF * 100, 2) + ' ¢/kWh, taxes not included (setting TARIF at the top of js/electricite.js). ' +
      'Estimate from one UPS reading per hour (n8n workflow "Électricité"); only the devices plugged into the UPS are counted.' +
      (c.depuis ? ' Readings since ' + esc(jourCourt(jourDe(c.depuis))).replace(/\.$/, '') + '.' : '') + '</p>';
    $('el-corps').innerHTML = h;

    const lecture = $('el-lecture');
    $('el-barres').querySelectorAll('.el-barre').forEach(b => {
      const montrer = () => { lecture.innerHTML = texteJour(g.liste[Number(b.dataset.i)]); };
      b.addEventListener('mouseenter', montrer);
      b.addEventListener('click', montrer);
    });
  }

  async function charger() {
    try {
      const r = await fetch(URL, { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      dessiner(Array.isArray(d) ? d[0] : d);
    } catch (e) {
      $('el-etat').className = 'el-etat';
      $('el-etat').textContent = 'unavailable';
      $('el-corps').innerHTML = '<p class="el-note">Data unavailable (' + esc(e.message) + '): check the Nginx relay /electricite/ and that the n8n workflow "Électricité" is published.</p>';
    }
  }

  charger();
  setInterval(() => { if (!document.hidden) charger(); }, REFRESH_MS);
})();
