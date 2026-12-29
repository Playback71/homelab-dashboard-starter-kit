// js/blocage.js : v2026.12.29-1 : Light, Aurora and Classic themes injected into the shadow DOM (translucent/light cards, readable text, tree colours kept). js/blocage.js : v2026.12.26-1 : simpler first page: one status line ("Nothing to look at" or "N to check") instead of the 5 counters, its 3 round buttons (to check, protected, noise) open the list of each group, the verdict of each line comes from the n8n workflow Blocage (the 30 most refused devices) or is estimated ; tree: always the same networks (ARBRE_VLANS at the top of the code, fixed color per network), each device shows its verdict (what it tries itself) or "targeted by N devices", one sentence for the networks without refusals, legend under a button ; refusal log: Verdict column, "to check" at the top, noise behind "also show the noise", a line opens the card ; most refused devices and ports: verdict label ; the device card opens on the side (OUT or IN) where something is to check ; Tapo ports 20002 and 20004 named ; icons of the window read from ./font-awesome/ (served by your web server)
// v2026.12.23-2 : new: all the code of the Blocking page, moved out of blocage.html and blocage-neon.html (the same for
//   the 4 styles) ; pfBlockerNG DNSBL and Snort sections in the device card ; OUT / IN icons in images/blocage-out.webp and blocage-in.webp
// Goes with: blocage.html and blocage-neon.html v2026.12.23-2 (or newer)
// Full history: VERSIONS.txt
// Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
'use strict';
// ---- Settings ----
// WAN: name of the WAN interface in the pfSense firewall log (filterlog)
const WAN = 'igc3';
const PAS_INTERNE = /^ovpn|^wg|^tun|^enc/; // interfaces of the VPN tunnels: not in the tree
// NOMS: names shown for your devices (address: name). Devices not listed get their name from the pfSense DHCP leases.
// The addresses below are fictional examples: put yours, or leave the list empty.
const NOMS = {
  '192.168.100.10': 'TrueNAS',
  '192.168.100.11': 'Synology',
  '192.168.100.14': 'n8n',
  '192.168.100.15': 'Loki',
  '192.168.100.16': 'Ollama',
  '192.168.100.17': 'Home Assistant'
};
// VLAN_DEFAUT: your LAN and VLAN interfaces in the pfSense log (interface: name), used until the pfSense API answers
const VLAN_DEFAUT = { igc2: 'LAN', 'igc2.10': 'VLAN10', 'igc2.20': 'VLAN20', 'igc2.30': 'VLAN30', 'igc2.40': 'VLAN40', 'igc2.50': 'VLAN50', 'igc2.60': 'VLAN60', 'igc2.66': 'VLAN66' };
// Networks drawn in the tree, always the same ones (pfSense interface names: Interfaces > Assignments).
// Networks not in this list are not drawn in the tree, but their refusals still count in the cards, the log and the lists.
// Example: LAN, VLAN10, VLAN20, VLAN40, VLAN50 (cameras), VLAN60, GUEST: put your own interfaces.
const ARBRE_VLANS = ['igc2', 'igc2.10', 'igc2.20', 'igc2.40', 'igc2.50', 'igc2.60', 'igc2.66'];
// Fixed color per network (it does not change when you add a network); a network not listed here is cyan
const ARBRE_COUL = { igc2: '#9fb4d9', 'igc2.10': '#a66bff', 'igc2.20': '#2ee6a0', 'igc2.40': '#ffd166', 'igc2.50': '#ff7ab8', 'igc2.60': '#ff8a5c', 'igc2.66': '#5cb8ff' };
const MAX_HOTES = 6;   // devices shown per VLAN (the most refused)

const URL_LOKI = '/loki-api/loki/api/v1/';
const DNSBL_REQ = '{job="dnsbl"}';   // pfBlockerNG DNSBL sent to Loki by syslog-ng
const DNSBL_C = '#ff6b8b';            // pfBlockerNG color
const SNORT_REQ = '{job="syslog", app="snort"}';   // Snort alerts in Loki
const SNORT_C = '#ffc531';            // Snort color
const URL_N8N = '/blocage-data/';   // n8n workflow "Blocage" (v2026.12.21-15): card, 24 hour and 1 hour views
const PAS_N8N = 5;                  // the workflow runs every 5 minutes
const SERVICES = { 20: 'FTP', 21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'SMTP', 53: 'DNS', 67: 'DHCP', 68: 'DHCP', 80: 'HTTP', 110: 'POP3', 123: 'NTP', 137: 'NetBIOS', 138: 'NetBIOS', 139: 'NetBIOS', 143: 'IMAP', 161: 'SNMP', 443: 'HTTPS', 445: 'SMB', 514: 'Syslog', 853: 'DNS over TLS', 993: 'IMAPS', 1194: 'OpenVPN', 1883: 'MQTT', 1900: 'UPnP / SSDP', 2049: 'NFS', 3074: 'Xbox Live', 3306: 'MySQL', 3389: 'RDP', 3478: 'STUN (games, calls)', 3479: 'STUN', 3480: 'STUN', 5000: 'Synology DSM', 5001: 'Synology DSM', 5351: 'NAT-PMP', 5353: 'mDNS', 5355: 'LLMNR', 5900: 'VNC', 7680: 'Windows Update (sharing)', 8006: 'Proxmox', 8080: 'HTTP', 8123: 'Home Assistant', 8443: 'HTTPS', 8883: 'MQTT (cloud)', 9000: 'Portainer', 25565: 'Minecraft', 27015: 'Steam', 32400: 'Plex', 51820: 'WireGuard', 8008: 'Chromecast', 8009: 'Chromecast casting', 18555: 'Home Assistant (camera video)', 20002: 'Tapo (camera search)', 20004: 'Tapo (app)' };
const TEMPO = 49152;   // temporary ports (picked at random by the device): not in the chips
const nomPort = (pr, p) => (pr === 'icmp' ? 'ICMP · ping' : (pr ? pr.toUpperCase() + ' ' : '') + p + (SERVICES[p] ? ' · ' + SERVICES[p] : (+p >= TEMPO ? ' · temporary' : '')));
const sansPortIcmp = (l) => { if (l.proto === 'icmp') l.dport = ''; return l; };
const COUL = { vl: '#ff9f1c', gw: '#5cb8ff', out: '#2fd6ff', ail: '#2ee6a0', in: '#a66bff', bc: '#c9d6ff' };
const SENS = { vl: 'Between VLANs', gw: 'To pfSense', out: 'Out', ail: 'VPN', in: 'Incoming', bc: 'Broadcast' };

const FL = '{job="syslog", app="filterlog"} |= ",block,"';
const RE = ' | regexp `^(?:[^,]*,){3}(?P<trk>[^,]*),(?P<iface>[^,]*),[^,]*,[^,]*,(?P<dir>[^,]*),4,(?:[^,]*,){7}(?P<proto>[^,]*),[^,]*,(?P<src>[^,]*),(?P<dst>[^,]*),(?P<sport>[^,]*),(?P<dport>[^,]*),?[^,]*,?(?P<flags>[^,]*)`';
const VRAI = ' | flags="S" or proto!="tcp"';
const INT = ' | iface!="' + WAN + '" | iface!~"ovpn.*|wg.*|tun.*|enc.*"';
const PRIVE = '(10|192[.]168|172[.](1[6-9]|2[0-9]|3[01]))[.].*';

// ---- outils ----
const $ = (id) => OMBRE.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nb = (n) => Number(n || 0).toLocaleString('en-CA');
const deux = (n) => String(n).padStart(2, '0');
const hms = (t) => { const d = new Date(t); return deux(d.getHours()) + ':' + deux(d.getMinutes()) + ':' + deux(d.getSeconds()); };
const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
const estDiffusion = (ip) => /^(22[4-9]|23\d)\./.test(ip || '') || /\.255$/.test(ip || '');
const estPrive = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip || '');
async function lireJSON(url, ms) {
  const c = new AbortController(); const tm = setTimeout(() => c.abort(), ms || 20000);
  try { const r = await fetch(url, { signal: c.signal, cache: 'no-store', headers: { Accept: 'application/json' } }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  finally { clearTimeout(tm); }
}
async function loki(q) { const j = await lireJSON(URL_LOKI + 'query?query=' + encodeURIComponent(q), 30000); if (j.status !== 'success') throw new Error(j.error || 'invalid Loki response'); return j.data.result; }
async function lokiPlage(q, debut, fin, pas, lim) {
  let u = URL_LOKI + 'query_range?query=' + encodeURIComponent(q) + '&start=' + debut * 1e6 + '&end=' + fin * 1e6;
  if (pas) u += '&step=' + pas; if (lim) u += '&limit=' + lim + '&direction=backward';
  const j = await lireJSON(u, 30000); if (j.status !== 'success') throw new Error(j.error || 'invalid Loki response'); return j.data.result;
}

// ---- shadow (the dark block does not take the Aurora and Light styles) ----
const HOTE = document.getElementById('bloc-hote');
const OMBRE = HOTE.attachShadow({ mode: 'open' });
OMBRE.innerHTML = '<link rel="stylesheet" href="./font-awesome/css/all.min.css"><style>' + document.getElementById('style-bloc').textContent + '</style>';
OMBRE.appendChild(document.getElementById('tpl-bloc').content.cloneNode(true));

// ---- Light / Aurora / Classic themes injected into the shadow (light.css/aurora.css do not reach the shadow DOM) ----
// The side menu comes from style.css/light.css (light DOM) and is NOT touched here.
const THEME_LIGHT = `
/* base: dark text (no globe here, all content on light cards) */
:host{color:#1e3a8a !important;}
/* the .bloc container had a DARK radial gradient -> light gradient (like #bloc in Threats) */
.bloc{background:radial-gradient(1100px 650px at 50% 35%, #e9eefb, #f4f7fc) !important;}
/* main cards (.pan: KPI, status, device sheet...) light */
.pan{background:rgba(255,255,255,.58) !important;border:1px solid rgba(37,99,235,.22) !important;box-shadow:0 6px 18px rgba(23,42,74,.08) !important;}
/* KPI colored glow softened for the light background; the accent border stays */
.kpi{box-shadow:0 6px 18px rgba(23,42,74,.08) !important;}
/* period buttons, search field and port chips -> light */
.pil{background:rgba(255,255,255,.6) !important;color:#1e3a8a !important;border:1px solid rgba(37,99,235,.25) !important;}
.pil.actif{background:linear-gradient(180deg,#2563eb,#3b82f6) !important;color:#fff !important;border-color:#2563eb !important;}
.pil.scan{color:#16a34a !important;border-color:rgba(22,163,74,.45) !important;}
.pil.retour{color:#fff !important;}
.champ input{background:rgba(255,255,255,.78) !important;color:#14306e !important;border:1px solid rgba(37,99,235,.3) !important;}
.puce{background:rgba(37,99,235,.1) !important;color:#1e3a8a !important;border:1px solid rgba(37,99,235,.28) !important;}
/* dark sub-backgrounds of the device sheet -> light */
.sec2{background:rgba(255,255,255,.5) !important;border-color:rgba(37,99,235,.2) !important;}
.lf2{background:rgba(255,255,255,.42) !important;}
.det2{background:rgba(255,255,255,.55) !important;border-color:rgba(37,99,235,.3) !important;}
.ligne{background:rgba(255,255,255,.5) !important;}
/* Stop / Close buttons (.btn2.gr: dark grey) -> light */
.btn2.gr{background:rgba(37,99,235,.12) !important;color:#14306e !important;border:1px solid rgba(37,99,235,.3) !important;}
/* "how the verdict is decided" panel: light background + legend colors kept readable (still distinct) */
details.info{background:rgba(255,255,255,.55) !important;border-color:rgba(37,99,235,.28) !important;}
details.info b[style*="2ee6a0"]{color:#16a34a !important;}
details.info b[style*="3fd0c9"]{color:#0e7490 !important;}
details.info b[style*="b6f36b"]{color:#65a30d !important;}
details.info b[style*="5cb8ff"]{color:#2563eb !important;}
details.info b[style*="ff4fd8"]{color:#be185d !important;}
details.info b[style*="d9a6ff"]{color:#7c3aed !important;}
details.info b[style*="c9d6ff"]{color:#5a6e9c !important;}
/* pale verdict pills (.pill2) -> darker on light background */
.pill2[style*="c9d6ff"]{color:#5a6e9c !important;border-color:#9aa8c8 !important;}
.pill2[style*="5cb8ff"]{color:#2563eb !important;border-color:#2563eb !important;}
.pill2[style*="3fd0c9"]{color:#0e7490 !important;border-color:#0e7490 !important;}
.pill2[style*="b6f36b"]{color:#65a30d !important;border-color:#65a30d !important;}
.conseil{background:rgba(37,99,235,.07) !important;color:#1e3a8a !important;}
/* titles (white text) -> navy */
.app,.tp,.btn2.gr,.etatb .et span,.fhaut .id span{color:#14306e !important;}
/* the black command box (.regle, #020814 background) keeps its light text */
.regle{color:#eaf2ff !important;}
/* pale blue-grey labels / text -> dark blue */
.btitre span,.kpi .t,.sous,.leg,.puce,.ligne .k,.jl.t,.jl small,.app .an small,.app .av,.vide,.note,.fhaut .tot,.fhaut .id .signe,.enr-tete .sous,.compte,.rgl,.source,.carte span,.axe,.case,.tf th,.onglets .sous,.id2 span,.tr2 small,.tr2 .go2 span,.tit2,.lf2 .t2 small,.pli2,.pli2>i,.pli2 .n2,.src2 .vide2,.bande2,.source2,.fl2,tr.lg .noms,.qrg .k,details.info,.arb-note{color:#1e3a8a !important;}
/* green accents -> darker green readable on light */
.rgl.ok b,.age.calme,.age.ancien,.rep2.ve .gros2,.rep2.ve h2,.rep2.ve p,.tr2.fin.ve .ic3,.tr2.fin.ve b,.etatb.ok .ei{color:#16a34a !important;}
/* scan (pale pink) -> darker magenta, light pill background */
.bal,.bal b,.bal-ligne,.bal-ligne b,.bal-puce,.verdict.balaye b{color:#be185d !important;}
.bal,.bal-puce,.balaye{background:rgba(190,24,93,.07) !important;}
/* count buttons (to check / protected / noise): light background like the cards */
.vrond{background:rgba(255,255,255,.6) !important;}
.vrond.br,.vt.br{color:#5a6e9c !important;}
/* tree (SVG): light box fills + dark text (variables read by the SVG generation) */
:host{--arb-vbox:#e4ecfa;--arb-dbox:#f0f4fc;--arb-nom:#14306e;--arb-txt:#14306e;--arb-sous:#5a6e9c;--arb-pfs:#d6e6fb;}
/* pale blues -> blue */
.tag.gw,.vrond.pr,.vt.pr,tr.lg .fl-g{color:#2563eb !important;}
/* pale cyans -> darker cyan */
.tag.out,.s2.on small,.lien2,.lien-leg{color:#0e7490 !important;}
/* very pale ambers -> darker amber */
.tag.vl,.age.actif,.tag.recu,.vrond.av,.vt.av,.app b,.attention,.cache-enr,.rep2.or p,.rep2.or h2,.tr2.fin.or b{color:#b45309 !important;}
/* card popup (#kliste): background stays dark -> light text (the ID beats the dark-text rules) */
#kliste, #kliste *{color:#eaf2ff !important;}
`;

const THEME_AURORA = `
.bloc{background:transparent !important;}
.pan{background:rgba(255,255,255,.05) !important;border:1px solid rgba(255,255,255,.10) !important;box-shadow:0 24px 60px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.07) !important;backdrop-filter:blur(7px) !important;-webkit-backdrop-filter:blur(7px) !important;}
.kpi{background:rgba(255,255,255,.05) !important;box-shadow:0 20px 50px rgba(0,0,0,.4) !important;}
`;
if (document.documentElement.classList.contains('light')) {
  const tcB = document.createElement('style');
  tcB.textContent = THEME_LIGHT;
  OMBRE.appendChild(tcB);
}
// Aurora AND Classic (everything that is not Light): translucent glass cards, page background left visible
if (!document.documentElement.classList.contains('light')) {
  const taB = document.createElement('style');
  taB.textContent = THEME_AURORA;
  OMBRE.appendChild(taB);
}

// ---- state ----
let per = '1h', avecInternet = false;
const ETAT = { vlans: {}, noms: Object.assign({}, NOMS), ifIp: {}, lignes: [], wan: [], hors: {}, spark: [], evts: [], erreurs: [] };

// Direction of a refusal: by its destination
function sens(l) {
  if (l.iface === WAN) return 'in';
  if (estDiffusion(l.dst)) return 'bc';
  if (!estPrive(l.dst)) return 'out';
  const v = vlanDe(l.dst);
  if (!v) return 'ail';
  if (l.dst === ETAT.ifIp[v] || /\.1$/.test(l.dst) && ETAT.vlans[v] && l.dst === ETAT.vlans[v].pre + '1') return 'gw';
  return 'vl';
}
function vlanDe(ip) { for (const k in ETAT.vlans) { if (ETAT.vlans[k].pre && ip.startsWith(ETAT.vlans[k].pre)) return k; } return null; }
const nomDe = (ip) => ETAT.noms[ip] || (/^(22[4-9]|23\d)\./.test(ip || '') ? 'Multicast ' + ip : /\.255$/.test(ip || '') ? 'The whole VLAN (broadcast)' : ip);

// ---- names: interfaces and DHCP leases of pfSense ----
async function chargerNoms() {
  Object.keys(VLAN_DEFAUT).forEach((k) => { const m = k.match(/^igc2(?:\.(\d+))?$/); ETAT.vlans[k] = { nom: VLAN_DEFAUT[k], pre: m ? '192.168.' + (m[1] || '1') + '.' : '' }; });
  try {
    const j = await lireJSON('/pfs-api/interfaces', 10000);
    (j.data || []).forEach((i) => {
      const hw = i.hwif || i.if || i.ifname || '';
      if (!hw || hw === WAN || PAS_INTERNE.test(hw)) return;
      const ip = i.ipaddr || '';
      const pre = /^\d+\.\d+\.\d+\.\d+$/.test(ip) ? ip.replace(/\d+$/, '') : (ETAT.vlans[hw] || {}).pre || '';
      ETAT.vlans[hw] = { nom: i.descr || (ETAT.vlans[hw] || {}).nom || hw, pre };
      if (ip) { ETAT.ifIp[hw] = ip; ETAT.noms[ip] = 'pfSense'; }
    });
  } catch (e) { ETAT.erreurs.push('pfSense interfaces: ' + e.message); }
  try {
    const j = await lireJSON('/pfs-api/dhcp_server/leases', 10000);
    (j.data || []).forEach((b) => { const ip = b.ip || b.address; const n = b.hostname || b.descr || b.client_hostname; if (ip && n && !NOMS[ip]) ETAT.noms[ip] = String(n).replace(/\.(lan|home|local|localdomain)$/i, ''); });
  } catch (e) { ETAT.erreurs.push('DHCP leases: ' + e.message); }
}

// ---- Loki data ----
async function charger() {
  const P = per === '1h' ? '1h' : '24h';
  const fin = Date.now(), debut = fin - (per === '1h' ? 3600e3 : 86400e3);
  const reqs = [
    loki('topk(400, sum by (iface, proto, src, dst, dport) (count_over_time(' + FL + RE + INT + VRAI + ' | dst=~`' + PRIVE + '|2(2[4-9]|3[0-9])[.].*|255[.]255[.]255[.]255` | keep iface, proto, src, dst, dport [' + P + '])))'),
    loki('topk(300, sum by (iface, proto, src, dport) (count_over_time(' + FL + RE + INT + VRAI + ' | dst!~`' + PRIVE + '|2(2[4-9]|3[0-9])[.].*|255[.]255[.]255[.]255` | keep iface, proto, src, dport [' + P + '])))'),
    loki('topk(60, sum by (proto, dport) (count_over_time(' + FL + RE + ' | iface="' + WAN + '" | dir="in"' + VRAI + ' | keep proto, dport [' + P + '])))'),
    loki('sum by (iface) (count_over_time(' + FL + RE + INT + ' | proto="tcp" | flags!="S" | keep iface [' + P + ']))'),
    lokiPlage('sum(count_over_time(' + FL + RE + INT + VRAI + ' | keep iface [' + (per === '1h' ? '5m' : '1h') + ']))', debut, fin, per === '1h' ? '5m' : '1h'),
  ];
  const r = await Promise.allSettled(reqs);
  const err = (i, n) => { if (r[i].status === 'rejected') ETAT.erreurs.push(n + ' : ' + (r[i].reason && r[i].reason.message)); return r[i].status === 'fulfilled' ? r[i].value : []; };
  ETAT.erreurs = ETAT.erreurs.filter((e) => /interfaces|baux/.test(e));
  const lignes = [];
  err(0, 'internal refusals').forEach((x) => lignes.push(Object.assign({}, x.metric, { n: +x.value[1] })));
  err(1, 'out to the internet').forEach((x) => lignes.push(Object.assign({}, x.metric, { dst: 'Internet', n: +x.value[1] })));
  lignes.forEach((l) => { sansPortIcmp(l); l.sens = l.dst === 'Internet' ? 'out' : sens(l); });
  // ICMP has no port: group its lines (the number read was the ID of the ping)
  const fus = {}; lignes.forEach((l) => { const k = [l.iface, l.proto, l.src, l.dst, l.dport].join('|'); if (fus[k]) fus[k].n += l.n; else fus[k] = l; }); lignes.length = 0; lignes.push(...Object.values(fus));
  ETAT.lignes = lignes.filter((l) => l.src);
  ETAT.wan = err(2, 'WAN').map((x) => sansPortIcmp(Object.assign({}, x.metric, { n: +x.value[1], sens: 'in', src: 'Internet', dst: 'WAN', iface: WAN })));
  ETAT.hors = {}; err(3, 'out of state').forEach((x) => { ETAT.hors[x.metric.iface] = +x.value[1]; });
  const sp = err(4, 'curve'); ETAT.spark = sp.length ? sp[0].values.map((v) => +v[1]) : [];
}
// Tree of the 1 hour view (v2026.12.21-33): refusals of the last 5 minutes only; a refusal stays while it comes back
const ARBRE_5M = 5 * 60e3, PAS_ARBRE = 60000;
async function chargerArbre5() {
  const q = (dst, keep, extra) => loki('topk(400, sum by (' + keep + ') (count_over_time(' + FL + RE + INT + VRAI + ' | dst' + dst + '`' + PRIVE + '|2(2[4-9]|3[0-9])[.].*|255[.]255[.]255[.]255` | keep ' + keep + ' [5m])))');
  const r = await Promise.allSettled([q('=~', 'iface, proto, src, dst, dport'), q('!~', 'iface, proto, src, dport')]);
  const lignes = [];
  if (r[0].status === 'fulfilled') r[0].value.forEach((x) => lignes.push(Object.assign({}, x.metric, { n: +x.value[1] })));
  if (r[1].status === 'fulfilled') r[1].value.forEach((x) => lignes.push(Object.assign({}, x.metric, { dst: 'Internet', n: +x.value[1] })));
  if (r[0].status === 'rejected' && r[1].status === 'rejected') return false;
  lignes.forEach((l) => { sansPortIcmp(l); l.sens = l.dst === 'Internet' ? 'out' : sens(l); });
  const fus = {}; lignes.forEach((l) => { const k = [l.iface, l.proto, l.src, l.dst, l.dport].join('|'); if (fus[k]) fus[k].n += l.n; else fus[k] = l; });
  ETAT.lignes5 = Object.values(fus).filter((l) => l.src && l.n > 0);
  ETAT.arbreA = Date.now();
  return true;
}
const lignesArbre = () => (per === '1h' && ETAT.lignes5 ? ETAT.lignes5 : ETAT.lignes);
async function majArbre() {
  if (per !== '1h' || document.hidden) return;
  if (await chargerArbre5() && !FICHE.ip) dessinerArbre();
}
async function chargerJournal() {
  const fin = Date.now();
  try {
    const res = await lokiPlage(FL + RE + INT + VRAI, fin - 15 * 60e3, fin, null, 300);
    const rx = /^(?:[^,]*,){3}([^,]*),([^,]*),[^,]*,[^,]*,([^,]*),4,(?:[^,]*,){7}([^,]*),[^,]*,([^,]*),([^,]*),([^,]*),([^,]*)/;
    const ev = [];
    res.forEach((s) => s.values.forEach((v) => { const m = String(v[1]).match(rx); if (!m) return; const l = { t: +v[0] / 1e6, trk: m[1], iface: m[2], proto: m[4], src: m[5], dst: m[6], dport: m[8] }; sansPortIcmp(l); l.sens = sens(l); if (l.sens === 'out') l.dstIp = l.dst; ev.push(l); }));
    ETAT.evts = ev.sort((a, b) => b.t - a.t);
  } catch (e) { ETAT.erreurs.push('log: ' + e.message); }
}

// ---- arbre ----
const NS = 'http://www.w3.org/2000/svg';
// Name too long: keep the start and the end (google_home_salon → google_…_salon)
function couper(t, max) { if (t.length <= max) return t; const a = Math.ceil((max - 1) * .55), b = max - 1 - a; return t.slice(0, a) + '…' + (b > 0 ? t.slice(-b) : ''); }
// Scans: a device that tries many ports or many devices
const BAL_PORTS = 10, BAL_APPAREILS = 8;
let BAL = {};
function trouverBalayages() {
  const b = {};
  ETAT.lignes.forEach((l) => {
    const x = b[l.src] = b[l.src] || { ports: new Set(), dst: new Set(), n: 0 };
    if (l.proto !== 'icmp') x.ports.add(l.proto + l.dport);
    if (l.sens !== 'bc' && l.sens !== 'out') x.dst.add(l.dst);
    x.n += l.n;
  });
  BAL = {};
  // Scans decided by the n8n workflow when it answers (same rules and profiles as the cards: the answers of
  // Home Assistant are no longer taken for a scan); otherwise, fallback calculation in the page
  if (ETAT.n8nApp) { ETAT.n8nApp.forEach((a) => { if (a.balayage) BAL[a.ip] = { ports: a.balayage.ports || 0, dst: a.balayage.appareils || 0, n: a.n || 0 }; }); return; }
  for (const ip in b) { const x = b[ip]; if (x.ports.size >= BAL_PORTS || x.dst.size >= BAL_APPAREILS) BAL[ip] = { ports: x.ports.size, dst: x.dst.size, n: x.n }; }
}
function phraseBalayage(ip) {
  const x = BAL[ip]; if (!x) return '';
  return nomDe(ip) + ' scanned the network: ' + x.ports + ' port' + (x.ports > 1 ? 's' : '') + ' to ' + x.dst + ' device' + (x.dst > 1 ? 's' : '') + ', ' + nb(x.n) + ' attempts ' + (per === '1h' ? 'in the last hour' : 'in 24 h');
}
function dessinerBalayages() {
  const ips = Object.keys(BAL).sort((a, b) => BAL[b].n - BAL[a].n);
  // A single compact line: one label per device (the full sentence on hover and in the card)
  $('balayages').innerHTML = ips.length ? `<div class="bal-ligne"><i class="fa-solid fa-satellite-dish" aria-hidden="true"></i><b>Scans (${ips.length})</b>${ips.map((ip) => {
    const x = BAL[ip], quoi = x.ports >= BAL_PORTS ? x.ports + ' ports' : x.dst + ' devices';
    return `<button type="button" class="bal-puce" data-ip="${esc(ip)}" title="${esc(phraseBalayage(ip))}">${esc(couper(nomDe(ip), 18))} · ${quoi}</button>`;
  }).join('')}</div>` : '';
  $('balayages').querySelectorAll('.bal-puce').forEach((b) => b.onclick = () => chercherAppareil(b.dataset.ip));
}
function el(t, a, p) { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; }
function txt(p, x, y, s, a) { const t = el('text', Object.assign({ x, y, 'dominant-baseline': 'central', 'text-anchor': 'middle', fill: '#eaf2ff', 'font-size': 17 }, a || {}), p); t.textContent = s; return t; }
const POS = {};
let GEO = { W: 1200, H: 600 };
function hotesParVlan() {
  const k = per === '1h' ? 'n' : 'n';
  const comptes = {};
  lignesArbre().forEach((l) => {
    [[l.src, 'src'], [l.sens === 'vl' && !estDiffusion(l.dst) ? l.dst : null, 'dst']].forEach(([ip]) => { if (!ip) return; const v = vlanDe(ip); if (!v) return; (comptes[v] = comptes[v] || {}); comptes[v][ip] = (comptes[v][ip] || 0) + l[k]; });
  });
  return comptes;
}
// Refusals of the period (1 h or 24 h) by VLAN of the device that tries (v2026.12.22-18)
function parVlanPeriode() {
  const m = {};
  ETAT.lignes.forEach((l) => { const v = vlanDe(l.src); if (v) m[v] = (m[v] || 0) + l.n; });
  return m;
}
function dessinerArbre() {
  const svg = $('arb'), L = $('g-liens'), N = $('g-noeuds');
  L.innerHTML = ''; N.innerHTML = ''; $('g-traj').innerHTML = ''; $('g-tirs').innerHTML = ''; $('g-vlans').innerHTML = '';
  for (const k in POS) delete POS[k];
  const comptes = hotesParVlan();
  const vl = Object.keys(ETAT.vlans).filter((k) => ETAT.vlans[k].pre && ARBRE_VLANS.includes(k))
    .sort((a, b) => (parseInt(a.split('.')[1] || 0, 10)) - (parseInt(b.split('.')[1] || 0, 10)));
  const W = 1200, n = Math.max(vl.length, 1), cw = (W - 30) / n, bw = Math.min(cw - 14, 200);
  const lignesMax = Math.max(0, ...vl.map((k) => Math.min(MAX_HOTES, Object.keys(comptes[k] || {}).length)));
  const H = lignesMax ? 330 + lignesMax * 54 + 10 : 312;
  const vides = [];
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); GEO = { W, H };
  // Internet and other networks
  const nI = el('g', {}, N);
  el('rect', { x: 440, y: 14, width: 170, height: 46, rx: 14, fill: 'rgba(30,20,70,.85)', style: 'fill:var(--arb-vbox,rgba(30,20,70,.85))', stroke: '#a66bff', 'stroke-width': 1.6, filter: 'url(#lueur)' }, nI);
  txt(nI, 525, 37, 'Internet', { 'font-size': 20, 'font-weight': 700, style: 'fill:var(--arb-nom,#eaf2ff)' });
  const nA = el('g', {}, N);
  el('rect', { x: 640, y: 18, width: 150, height: 38, rx: 12, fill: 'rgba(10,40,40,.85)', style: 'fill:var(--arb-vbox,rgba(10,40,40,.85))', stroke: '#2ee6a0', 'stroke-width': 1.3 }, nA);
  txt(nA, 715, 37, 'VPN', { 'font-size': 18, 'font-weight': 700, fill: '#bff7e0', style: 'fill:var(--arb-nom,#bff7e0)' });
  POS.Internet = { pf: 'M525 60 L525 92 L600 92 L600 112' }; POS.Ailleurs = { pf: 'M715 56 L715 92 L600 92 L600 112' };
  el('path', { d: 'M525 60 L525 92 L715 92 L715 56', fill: 'none', stroke: 'rgba(140,120,255,.45)', 'stroke-width': 1.5 }, L);
  el('path', { d: 'M600 92 L600 112', fill: 'none', stroke: 'rgba(140,180,255,.6)', 'stroke-width': 1.5 }, L);
  // pfSense
  const gp = el('g', {}, N);
  el('rect', { x: 505, y: 104, width: 190, height: 66, rx: 18, fill: 'none', stroke: '#5cb8ff', 'stroke-width': 8, opacity: .45, filter: 'url(#lueur2)', class: 'pfa' }, gp);
  el('rect', { x: 510, y: 110, width: 180, height: 56, rx: 16, fill: 'url(#gpf)', style: 'fill:var(--arb-pfs,url(#gpf))', stroke: '#9fdcff', 'stroke-width': 1.8, filter: 'url(#lueur)' }, gp);
  el('path', { d: 'M548 124 l13 -5 l13 5 v9 c0 8 -6 13 -13 16 c-7 -3 -13 -8 -13 -16z', fill: 'rgba(255,255,255,.15)', style: 'stroke:var(--arb-nom,#e6f6ff)', stroke: '#e6f6ff', 'stroke-width': 1.8 }, gp);
  txt(gp, 628, 138, 'pfSense', { 'font-size': 23, 'font-weight': 700, style: 'fill:var(--arb-nom,#eaf2ff)' });
  POS.pf = { x: 600, y: 138 };
  // VLANs and devices
  vl.forEach((k, i) => {
    const v = ETAT.vlans[k], cx = 15 + cw * i + cw / 2, x = cx - bw / 2;
    const col = ARBRE_COUL[k] || '#2fd6ff';
    el('path', { d: `M600 166 L600 205 L${cx} 205 L${cx} 240`, fill: 'none', stroke: 'rgba(120,170,255,.5)', 'stroke-width': 1.5 }, L);
    el('path', { d: `M600 166 L600 205 L${cx} 205 L${cx} 240`, fill: 'none', stroke: col, 'stroke-width': 1.5, class: 'flux', opacity: .7 }, L);
    const g = el('g', {}, $('g-vlans'));   // VLAN box above the moving dots: the dot goes into it (v2026.12.21-16)
    el('rect', { x, y: 240, width: bw, height: 58, rx: 14, fill: 'rgba(10,26,62,.92)', style: 'fill:var(--arb-vbox,rgba(10,26,62,.92))', stroke: col, 'stroke-width': 1.6, filter: 'url(#lueur)' }, g);
    txt(g, cx, 259, v.nom, { 'font-size': 20, 'font-weight': 700, fill: col, style: 'fill:var(--arb-nom,' + col + ')' });
    const tot = Object.values(comptes[k] || {}).reduce((a, b) => a + b, 0);
    txt(g, cx, 281, (v.pre ? v.pre + '0/24' : k) + (tot ? ' · ' + nb(tot) : ''), { 'font-size': 14.5, fill: '#b9cdf0', style: 'fill:var(--arb-sous,#b9cdf0)' });
    POS[k] = { cx, col };
    const hotes = Object.entries(comptes[k] || {}).sort((a, b) => b[1] - a[1]).slice(0, MAX_HOTES);
    const rail = x + 14;
    hotes.forEach(([ip, c], j) => {
      const y = 334 + j * 54;
      el('path', { d: `M${rail} 298 L${rail} ${y} L${rail + 10} ${y}`, fill: 'none', stroke: 'rgba(120,170,255,.32)', 'stroke-width': 1.2 }, L);
      const gh = el('g', { class: 'hote', tabindex: 0, role: 'button', 'aria-label': nomDe(ip) + ', ' + c + ' refusals' }, N);
      const r = el('rect', { x: rail + 10, y: y - 19, width: bw - 24, height: 38, rx: 10, fill: 'rgba(6,18,44,.94)', style: 'fill:var(--arb-dbox,rgba(6,18,44,.94))', stroke: 'rgba(110,160,240,.45)', 'stroke-width': 1, class: 'fond' }, gh);
      // Verdict = what the device tries ITSELF (like the card and "Most refused devices");
      // if it is only targeted by others, 2nd line "targeted by N devices", neutral color
      const siens = lignesArbre().filter((l) => l.src === ip), pg = pireGroupe(siens);
      const parAutres = [...new Set(lignesArbre().filter((l) => l.dst === ip && l.src !== ip).map((l) => l.src))].length;
      const nSiens = siens.reduce((a, l) => a + l.n, 0);
      const nm = nomDe(ip);
      const ouv = aOuvrir(ip);
      const maxc = Math.max(8, Math.floor((bw - (ouv ? 116 : 88)) / 8.2));
      el('title', {}, gh).textContent = nm + (nm !== ip ? ' (' + ip + ')' : '') + ' · ' + c + ' refusal' + (c > 1 ? 's' : '') + (c !== nSiens ? ' (' + nSiens + ' tried by it, ' + (c - nSiens) + ' to it)' : '') + (ouv ? ' · ' + ouv + ' port' + (ouv > 1 ? 's' : '') + ' probably legitimate' : '') + (BAL[ip] ? ' · scan' : '');
      // 2nd line = verdict of the device (worst group of its refusals); the IP address stays in the tooltip
      const COURT = { attendu: 'expected', regle: 'fixed', expres: 'protected' };   // short words for the small box
      const mot = !pg.g ? '' : pg.g === 'av' ? GRP.av.t : pg.g === 'br' ? GRP.br.t : (COURT[(pg.l.vd || verdictL(pg.l)).v] || GRP.pr.t);
      let vtx = !pg.g ? (parAutres ? 'targeted by ' + parAutres + ' device' + (parAutres > 1 ? 's' : '') : ip) : pg.g === 'br' ? mot : mot + ' · ' + nomCourt(pg.l);
      if (vtx.length > maxc + 4) vtx = pg.g ? mot : (parAutres ? 'targeted' : '');   // too long for the box: the verdict alone
      txt(gh, rail + 22, y - 6, couper(nm, maxc), { 'text-anchor': 'start', 'font-size': 15, style: 'fill:var(--arb-txt,#eaf2ff)' });
      txt(gh, rail + 22, y + 10, couper(vtx, maxc + 4), { 'text-anchor': 'start', 'font-size': 12.5, fill: pg.g ? GRP[pg.g].c : '#93acd6', style: 'fill:var(--arb-txt,' + (pg.g ? GRP[pg.g].c : '#93acd6') + ')' });
      if (BAL[ip]) { el('rect', { x: rail + 6, y: y - 23, width: bw - 16, height: 46, rx: 13, fill: 'none', stroke: '#ff4fd8', 'stroke-width': 2.4, class: 'scan', filter: 'url(#lueur)' }, gh); }
      const bx = rail + bw - 30;
      el('rect', { x: bx - 20, y: y - 11, width: 34, height: 22, rx: 11, fill: pg.g ? GRP[pg.g].c : col, opacity: .95 }, gh);
      txt(gh, bx - 3, y + .5, c > 999 ? Math.round(c / 1000) + 'k' : String(c), { 'font-size': 13, 'font-weight': 700, fill: '#071226' });
      if (ouv) { el('circle', { cx: bx - 36, cy: y, r: 10.5, fill: '#04261a', stroke: '#2ee6a0', 'stroke-width': 2.2, filter: 'url(#lueur)' }, gh); txt(gh, bx - 36, y + .5, String(ouv), { 'font-size': 13, 'font-weight': 700, fill: '#7dffc9' }); }
      POS[ip] = { x: rail + 10, y, rail, k, rect: r };
      const choisir = () => chercherAppareil(ip);
      gh.addEventListener('click', choisir);
      gh.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choisir(); } });
    });
    if (!hotes.length) vides.push(v.nom);
  });
  // One sentence for the networks without refusals (instead of "no refusal" under each one)
  const fen = per === '1h' ? 'in the last 5 minutes' : 'in 24 hours';
  // $('arb-note') can be missing in an Aurora or Light page not rebuilt yet by make_style.py
  const an = $('arb-note'); if (an) an.textContent = !vides.length ? '' : vides.length === vl.length ? 'No refusal ' + fen + '.' : 'No refusal ' + fen + ' on ' + vides.join(', ') + '.';
}
// Paths: from the source to pfSense (solid), then from pfSense to the destination (dotted)
function versPf(ip) {
  if (ip === 'Internet') return POS.Internet.pf;
  const a = POS[ip]; if (!a) return null; const v = POS[a.k];
  return `M${a.x} ${a.y} L${a.rail} ${a.y} L${a.rail} 298 L${v.cx} 298 L${v.cx} 205 L600 205 L600 166`;
}
function dePf(l) {
  if (l.sens === 'gw' || l.sens === 'bc') return null;
  if (l.sens === 'out' || l.sens === 'in') return l.sens === 'out' ? 'M600 110 L600 92 L525 92 L525 60' : null;
  if (l.sens === 'ail') return 'M600 110 L600 92 L715 92 L715 56';
  const a = POS[l.dst]; if (!a) return null; const v = POS[a.k];
  return `M600 166 L600 205 L${v.cx} 205 L${v.cx} 298 L${a.rail} 298 L${a.rail} ${a.y} L${a.x} ${a.y}`;
}
function tir(l) {
  const tirs = $('g-tirs'), traj = $('g-traj'), c = COUL[l.sens] || '#ff9f1c';
  const chemin = versPf(l.sens === 'in' ? 'Internet' : l.src); if (!chemin) return;
  const pd = dePf(l) ? el('path', { d: dePf(l), fill: 'none', stroke: c, 'stroke-width': 2.2, 'stroke-dasharray': '7 7', opacity: .85 }, traj) : null;
  const pu = el('path', { d: chemin, fill: 'none', stroke: c, 'stroke-width': 3, opacity: .95, filter: 'url(#lueur)' }, traj);
  const marques = [POS[l.src], POS[l.dst]].filter((p) => p && p.rect);
  marques.forEach((p) => { p.rect.setAttribute('stroke', c); p.rect.setAttribute('stroke-width', 2.2); });
  const fin = () => {
    const x = el('g', {}, tirs);
    const anneau = el('circle', { cx: 600, cy: 138, r: 30, fill: 'none', stroke: c, 'stroke-width': 3, opacity: .9 }, x);
    const croix = el('g', { filter: 'url(#lueur)' }, x);
    el('circle', { cx: 600, cy: 187, r: 15, fill: '#050b1c', stroke: c, 'stroke-width': 2.4 }, croix);
    el('path', { d: 'M592 179 L608 195 M608 179 L592 195', stroke: c, 'stroke-width': 3.6, 'stroke-linecap': 'round' }, croix);
    [...tirs.querySelectorAll('.etq')].forEach((n) => n.remove());
    const t = nomPort(l.proto, l.dport), w = 30 + t.length * 9.4;
    const etq = el('g', { class: 'etq', filter: 'url(#lueur)' }, tirs);
    el('rect', { x: 706, y: 118, width: w, height: 38, rx: 11, fill: 'rgba(5,12,30,.96)', style: 'fill:var(--arb-dbox,rgba(5,12,30,.96))', stroke: c, 'stroke-width': 1.8 }, etq);
    txt(etq, 706 + w / 2, 137.5, t, { 'font-size': 18, 'font-weight': 700, fill: c, style: 'fill:var(--arb-txt,' + c + ')' });
    if (!reduit) { const t0 = performance.now(); (function f(tt) { const k = Math.min(1, (tt - t0) / 900); anneau.setAttribute('r', 30 + k * 70); anneau.setAttribute('opacity', .9 * (1 - k)); if (k < 1) requestAnimationFrame(f); })(t0); }
    setTimeout(() => { x.remove(); etq.remove(); pu.remove(); if (pd) pd.remove(); marques.forEach((p) => { p.rect.setAttribute('stroke', 'rgba(110,160,240,.45)'); p.rect.setAttribute('stroke-width', 1); }); }, 2600);
  };
  if (reduit) { fin(); return; }
  const Lg = pu.getTotalLength(); const tete = []; for (let i = 0; i < 6; i++) tete.push(el('circle', { r: 7 - i, fill: c, opacity: 1 - i * .16, filter: i ? null : 'url(#lueur)' }, tirs));
  const t0 = performance.now();
  (function f(tt) {
    const k = Math.min(1, (tt - t0) / 1500);
    tete.forEach((b, i) => { const p = pu.getPointAtLength(Math.max(0, k * Lg - i * 9)); b.setAttribute('cx', p.x); b.setAttribute('cy', p.y); });
    if (k < 1) requestAnimationFrame(f); else { tete.forEach((b) => b.remove()); fin(); }
  })(t0);
}

// ---- top cards ----
function courbe(vals, c) {
  if (!vals.length) return '';
  const mx = Math.max(...vals, 1), n = vals.length, pts = vals.map((v, i) => [i / Math.max(n - 1, 1) * 300, 42 - v / mx * 32]);
  let d = 'M' + pts[0][0] + ' ' + pts[0][1];
  for (let i = 1; i < n; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], mxx = (x0 + x1) / 2; d += ` C${mxx} ${y0} ${mxx} ${y1} ${x1} ${y1}`; }
  return `<svg viewBox="0 0 300 46" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="kg${c.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".45"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><path d="${d} L300 46 L0 46Z" fill="url(#kg${c.slice(1)})"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2.4" style="filter:drop-shadow(0 0 4px ${c})"/></svg>`;
}
function dessinerKpis() {
  // One status line instead of the 5 counters; each round button opens the list of its group
  const G = { av: [], pr: [], br: [] };
  ETAT.lignes.forEach((l) => { l.vd = verdictL(l); l.grp = groupeDe(l.vd); G[l.grp].push(l); });
  const som = (L) => L.reduce((a, l) => a + l.n, 0);
  const tot = som(ETAT.lignes), quand = per === '1h' ? 'Last hour' : '24 hours';
  const phrase = (L) => L.slice().sort((a, b) => b.n - a.n).slice(0, 2).map((l) => nomDe(l.src) + ' → ' + versTxt(l) + ': ' + nomCourt(l)).join('; ') + (L.length > 2 ? '; and ' + (L.length - 2) + ' other' + (L.length > 3 ? 's' : '') : '');
  let ic, cls, titre, det;
  if (!tot) { ic = 'fa-circle-check'; cls = 'ok'; titre = 'No refusal'; det = quand + ': no real attempt refused.'; }
  else if (G.av.length) { ic = 'fa-triangle-exclamation'; cls = 'av'; titre = G.av.length + ' to check'; det = quand + ': ' + phrase(G.av) + '. Tap "to check" for the list, or a device in the tree.'; }
  else {
    ic = 'fa-circle-check'; cls = 'ok'; titre = 'Nothing to look at';
    const p = [];
    if (G.pr.length) p.push('protected: ' + phrase(G.pr));
    if (G.br.length) p.push(nb(som(G.br)) + ' noise refusals (announcements, answers, device searches)');
    det = quand + ': ' + nb(tot) + ' refusals, all normal (' + p.join('; ') + '). Nothing that should pass is blocked.';
  }
  if (tot && !VL_OK) det += ' Estimated verdicts: the n8n workflow Blocage does not answer.';
  const rond = (g) => `<button type="button" class="vrond ${g}${KCHOIX === g ? ' choisi' : ''}" data-g="${g}" aria-expanded="${KCHOIX === g}" title="${esc(GRP[g].T + ': ' + G[g].length + ' case' + (G[g].length > 1 ? 's' : '') + ' (device, destination, port), ' + nb(som(G[g])) + ' refusals · tap for the list')}"><b>${nb(G[g].length)}</b> ${GRP[g].t}</button>`;
  $('kpis').innerHTML = `<div class="pan etatb ${cls}"><i class="fa-solid ${ic} ei" aria-hidden="true"></i><div class="et"><b>${esc(titre)}</b><span>${esc(det)}</span></div><div class="vronds">${rond('av')}${rond('pr')}${rond('br')}</div></div>`;
  $('kpis').querySelectorAll('.vrond').forEach((b) => b.onclick = () => { KCHOIX = KCHOIX === b.dataset.g ? null : b.dataset.g; dessinerKpis(); });
  dessinerKliste(G);
  $('hors').textContent = 'Not counted here: ' + nb(Object.values(ETAT.hors).reduce((a, b) => a + b, 0)) + ' out-of-state TCP packets (the end of a connection already closed, sent again by a device) ' + (per === '1h' ? 'in the last hour' : 'in 24 h') + '. pfSense refuses and logs them, it is normal and harmless.';
}

// ---- list of a top card (v2026.12.23-8: tapping a card shows its list) ----
let KCHOIX = null;
const KMAX = 40;
function dessinerKliste(G) {
  const z = $('kliste');
  if (KCHOIX == null || !GRP[KCHOIX]) { KCHOIX = null; z.hidden = true; z.innerHTML = ''; return; }
  const k = [null, GRP[KCHOIX].T, 0, GRP[KCHOIX].c], quand = per === '1h' ? 'last hour' : '24 h';
  const port = (l) => l.proto === 'icmp' ? 'ping' : titrePort(l) + ' · ' + l.proto.toUpperCase() + ' ' + l.dport;
  const rangs = G[KCHOIX].slice().sort((a, b) => b.n - a.n).map((l) => ({ ip: l.src, t: nomDe(l.src) + ' → ' + (l.sens === 'out' ? 'Internet (' + l.dst + ')' : versTxt(l)), s: etiquette(l) + ' · ' + port(l), n: l.n, u: 'times', L: [l] }));
  const aide = 'The most frequent at the top. Tap a line to open the card of the device that tries.';
  z.style.setProperty('--kc', k[3]);
  z.hidden = false;
  z.innerHTML = `<div class="kf3" role="dialog" aria-modal="true" aria-label="${esc(k[1])}"><div class="kt3"><h3>${esc(k[1])}</h3><span>${esc(quand)} · ${nb(rangs.length)} line${rangs.length > 1 ? 's' : ''}</span><button type="button" class="kx3" id="kx3">Close</button></div><div class="kc3">`
    + (rangs.length ? rangs.slice(0, KMAX).map((r, i) => `<div class="kr3${r.ip ? ' ip' : ''}"${r.ip ? ` data-ip="${esc(r.ip)}" role="button" tabindex="0"` : ''}><span class="pt3" data-i="${i}"></span><b>${esc(r.t)}</b><small>${esc(r.s)}</small><span class="n3">${nb(r.n)}<em>${r.u}</em></span></div>`).join('') : '<div class="kp3">Nothing in this period.</div>')
    + `</div><div class="kp3">${esc(aide)}${rangs.length > KMAX ? ' The first ' + KMAX + ' lines only.' : ''}</div></div>`;
  $('kx3').onclick = () => { KCHOIX = null; dessinerKpis(); };
  colorerKliste(rangs.slice(0, KMAX));
  const fermer = () => { KCHOIX = null; dessinerKpis(); };
  z.onclick = (e) => { if (e.target === z) { fermer(); return; } const r = e.target.closest('.kr3.ip'); if (r) { KCHOIX = null; z.hidden = true; chercherAppareil(r.dataset.ip); } };
  if (!dessinerKliste.esc) { dessinerKliste.esc = true; document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && KCHOIX != null) { KCHOIX = null; dessinerKpis(); } }); }
  z.onkeydown = (e) => { const r = e.target.closest('.kr3.ip'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); KCHOIX = null; z.hidden = true; chercherAppareil(r.dataset.ip); } };
}

// Colored dot of each line: the verdict of the n8n workflow (the same as in the card of the device that tries)
const KCACHE = {};
async function verdictsDe(ip) {
  const k = per + '|' + ip, c = KCACHE[k];
  if (c && Date.now() - c.t < 60000) return c.p;
  const pr = fetch(URL_N8N + '?appareil=' + encodeURIComponent(ip) + (per === '1h' ? '&periode=1h' : ''), { cache: 'no-store' })
    .then((r) => r.json()).then((d) => (d && d.ok && d.appareil ? d.appareil.lignes || [] : [])).catch(() => []);
  KCACHE[k] = { t: Date.now(), p: pr };
  return pr;
}
async function colorerKliste(rangs) {
  const z = $('kliste'), quel = KCHOIX, ips = new Set();
  rangs.forEach((r) => r.L.forEach((l) => ips.add(l.src)));
  const V = {};
  await Promise.all(Array.from(ips).map(async (ip) => { V[ip] = await verdictsDe(ip); }));
  if (KCHOIX !== quel || z.hidden) return;
  rangs.forEach((r, i) => {
    let meilleur = null, action = false;
    r.L.forEach((l) => {
      const x = (V[l.src] || []).find((y) => y.cote === 'src' && y.autre === l.dst && y.proto === l.proto && String(y.port) === String(l.dport));
      if (!x || !VERDICTS[x.classe]) return;
      const v = { v: x.classe, regle_pf: x.regle_pf };
      if (ACTION(v)) action = true;
      if (!meilleur || VERDICTS[x.classe].o < VERDICTS[meilleur].o) meilleur = x.classe;
    });
    const pt = z.querySelector('.pt3[data-i="' + i + '"]'); if (!pt || !meilleur) return;
    const c = VERDICTS[meilleur].c;
    pt.style.cssText = 'background:' + c + ';border-color:' + c + ';box-shadow:0 0 8px ' + c + ';color:' + c;
    pt.title = VERDICTS[meilleur].t;
    if (action) pt.classList.add('pt2', 'cli2');
  });
}

// ---- most refused ports ----
const VL = {};          // key device|destination|proto|port -> { v, regle_pf }
const VL_MAX = 30;      // devices read in n8n at most (the most refused); the others: estimated verdict
let VL_OK = false;      // at least one verdict read in n8n
const cleL = (l) => [l.src, l.sens === 'out' ? 'Internet' : l.dst, l.proto, String(l.dport == null ? '' : l.dport)].join('|');
async function chargerVerdicts() {
  const poids = {};
  ETAT.lignes.forEach((l) => { poids[l.src] = (poids[l.src] || 0) + l.n; });
  (ETAT.lignes5 || []).forEach((l) => { if (!(l.src in poids)) poids[l.src] = l.n; });
  const ips = Object.keys(poids).sort((a, b) => poids[b] - poids[a]).slice(0, VL_MAX);
  const res = await Promise.all(ips.map((ip) => verdictsDe(ip).then((L) => [ip, L])));
  for (const k in VL) delete VL[k];
  VL_OK = false;
  res.forEach(([ip, L]) => (L || []).forEach((y) => {
    if (y.cote !== 'src' || !VERDICTS[y.classe]) return;
    VL_OK = true;
    const k = [ip, y.sens === 'out' ? 'Internet' : y.autre, y.proto, String(y.port == null ? '' : y.port)].join('|');
    if (!VL[k] || VERDICTS[y.classe].o < VERDICTS[VL[k].v].o) VL[k] = { v: y.classe, regle_pf: y.regle_pf };
  }));
}
function verdictL(l) {
  const x = VL[cleL(l)];
  return x || { v: verdict({ cote: 'src', sens: l.sens, proto: l.proto, dport: l.dport, n: l.n, b: null, autre: l.dst }, l.src), estime: true };
}
// 3 groups: to check (probably legitimate, to check, rule that does not act), protected (protected, expected, fixed), noise
const GRP = { av: { t: 'to check', T: 'To check', c: '#ff9f1c', o: 0 }, pr: { t: 'protected', T: 'Protected, expected or fixed', c: '#5cb8ff', o: 1 }, br: { t: 'noise', T: 'Noise', c: '#9fb2d6', o: 2 } };
const groupeDe = (x) => (ACTION(x) ? 'av' : NORMAL(x) ? 'pr' : 'br');
const versTxt = (l) => (l.sens === 'out' ? 'Internet' : l.sens === 'gw' ? 'pfSense' : l.sens === 'ail' ? 'the VPN' : nomDe(l.dst));
const nomCourt = (l) => (l.proto === 'icmp' ? 'ping' : (SERVICES[+l.dport] || (l.proto || '').toUpperCase() + ' ' + l.dport));
// Label of a line: "to check", or the exact verdict ("protected", "expected (profile)"…); v = verdictL(l)
const etiquette = (l) => { const x = l.vd || verdictL(l); if (groupeDe(x) === 'av' && !(x.v === 'legit' || x.v === 'verifier')) return 'rule to review'; return VERDICTS[x.v].t.toLowerCase(); };
// Worst group of a list of lines, with the line that gives it (the most frequent of this group)
function pireGroupe(L) {
  let g = null, l0 = null;
  L.forEach((l) => { const x = l.vd || verdictL(l), gg = groupeDe(x); if (g == null || GRP[gg].o < GRP[g].o || (gg === g && l.n > l0.n)) { g = gg; l0 = l; } });
  return { g, l: l0 };
}
const vtag = (g, txt) => `<span class="vt ${g}">${esc(txt || GRP[g].t)}</span>`;

// ---- most refused ports ----
function dessinerTop() {
  const src = ETAT.lignes.concat(avecInternet ? ETAT.wan : []);
  const parPort = {};
  src.forEach((l) => { const k = l.proto + '|' + l.dport; parPort[k] = parPort[k] || { proto: l.proto, dport: l.dport, n: 0, sens: {}, L: [] }; parPort[k].n += l.n; parPort[k].sens[l.sens] = (parPort[k].sens[l.sens] || 0) + l.n; if (l.sens !== 'in') parPort[k].L.push(l); });
  const L = Object.values(parPort).sort((a, b) => b.n - a.n).slice(0, 8);
  const mx = L.length ? L[0].n : 1;
  $('top-sous').textContent = avecInternet ? 'House and internet' : 'Inside the house';
  $('top').innerHTML = L.length ? L.map((p) => { const s = Object.keys(p.sens).sort((a, b) => p.sens[b] - p.sens[a])[0]; return `<button type="button" class="tp" data-port="${esc(p.dport)}" data-proto="${esc(p.proto)}"><span style="color:${COUL[s]}">${esc(nomPort(p.proto, p.dport))}${(() => { const pg = pireGroupe(p.L); return pg.g ? ' ' + vtag(pg.g, pg.g === 'pr' ? etiquette(pg.l) : null) : ''; })()}</span><span class="barre"><span style="width:${Math.max(4, p.n / mx * 100)}%;background:${COUL[s]};box-shadow:0 0 10px ${COUL[s]}"></span></span><span class="n">${nb(p.n)}</span></button>`; }).join('') : '<p class="vide">No refusal for this period.</p>';
  $('top').querySelectorAll('.tp').forEach((b) => b.onclick = () => (b.dataset.proto === 'icmp' ? chercherIcmp() : chercherPort(b.dataset.port)));
  const puces = L.filter((p) => p.proto !== 'icmp' && +p.dport > 0 && +p.dport < TEMPO).slice(0, 6).map((p) => p.dport).concat(['3074', '25565', '32400']).filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 8);
  $('puces').innerHTML = puces.map((p) => `<button type="button" class="puce" data-port="${esc(p)}">${esc(nomPort('', p))}</button>`).join('');
  $('puces').querySelectorAll('.puce').forEach((b) => b.onclick = () => chercherPort(b.dataset.port));
}

// ---- journal ----
// Most refused devices of the period (v2026.12.22-18): name, VLAN, where to most often, how many; tapping opens the card
function dessinerApps() {
  const m = {};
  ETAT.lignes.forEach((l) => {
    const a = m[l.src] = m[l.src] || { ip: l.src, n: 0, vers: {} };
    a.n += l.n;
    const k = (l.sens === 'out' ? 'Internet' : nomDe(l.dst)) + ' · ' + nomPort(l.proto, l.dport);
    a.vers[k] = (a.vers[k] || 0) + l.n;
  });
  const L = Object.values(m).sort((a, b) => b.n - a.n).slice(0, 5);
  $('app-sous').textContent = per === '1h' ? 'last hour' : '24 h';
  if (!L.length) { $('apps').innerHTML = '<p class="vide">No device refused ' + (per === '1h' ? 'in the last hour.' : 'in 24 h.') + '</p>'; return; }
  const mx = L[0].n || 1;
  $('apps').innerHTML = L.map((a) => {
    const v = ETAT.vlans[vlanDe(a.ip)] || {}, top = Object.entries(a.vers).sort((x, y) => y[1] - x[1])[0];
    const pg = pireGroupe(ETAT.lignes.filter((l) => l.src === a.ip));
    return `<button type="button" class="app" data-ip="${esc(a.ip)}" title="${esc(nomDe(a.ip) + (nomDe(a.ip) !== a.ip ? ' (' + a.ip + ')' : '') + ' : ouvrir sa fiche')}"><span class="an">${esc(couper(nomDe(a.ip), 26))}<small>${esc(v.nom || '')}</small></span><b>${nb(a.n)}</b>` +
      `<span class="av">${pg.g ? vtag(pg.g, pg.g === 'br' ? null : etiquette(pg.l)) + ' ' : ''}to ${esc(top ? top[0] : '?')}${Object.keys(a.vers).length > 1 ? ' + ' + (Object.keys(a.vers).length - 1) + ' other' + (Object.keys(a.vers).length > 2 ? 's' : '') : ''}</span><span class="ab"><i style="width:${Math.max(4, Math.round(a.n / mx * 100))}%"></i></span></button>`;
  }).join('');
  $('apps').querySelectorAll('.app').forEach((b) => b.onclick = () => chercherAppareil(b.dataset.ip));
}
let JL_BRUIT = false;   // noise shown in the log (button)
function dessinerJournal() {
  // Chosen period (1 h or 24 h), same lines grouped; time of the last refusal seen in the last 15 minutes (v2026.12.22-18)
  const dernier = {};
  ETAT.evts.forEach((e) => { const k = [e.src, e.sens === 'out' ? 'Internet' : e.dst, e.proto, e.dport].join('|'); if (!dernier[k] || e.t > dernier[k]) dernier[k] = e.t; });
  const tous = ETAT.lignes.map((l) => { if (!l.vd) { l.vd = verdictL(l); l.grp = groupeDe(l.vd); } return l; });
  const bruit = tous.filter((l) => l.grp === 'br');
  const L = tous.filter((l) => JL_BRUIT || l.grp !== 'br').sort((a, b) => GRP[a.grp].o - GRP[b.grp].o || b.n - a.n).slice(0, 14);
  const bouton = bruit.length ? ` · <button type="button" class="lien-leg" id="b-bruit">${JL_BRUIT ? 'hide the noise' : 'also show the noise (' + nb(bruit.length) + ')'}</button>` : '';
  $('jl-sous').innerHTML = esc(per === '1h' ? 'Last hour' : '24 hours') + ' · "To check" at the top' + bouton;
  const bb = $('b-bruit'); if (bb) bb.onclick = () => { JL_BRUIT = !JL_BRUIT; dessinerJournal(); };
  $('journal').innerHTML = L.length ? L.map((l) => {
    const t = dernier[[l.src, l.sens === 'out' ? 'Internet' : l.dst, l.proto, l.dport].join('|')];
    return `<div class="jl" data-ip="${esc(l.src)}" role="button" tabindex="0" title="Open the card of ${esc(nomDe(l.src))}"><span>${vtag(l.grp, l.grp === 'br' ? null : etiquette(l))}</span><span title="${t ? 'Last refusal seen at ' + hms(t) : 'Not seen in the last 15 minutes'}"><b class="fois">×${nb(l.n)}</b>${t ? '<small>' + hms(t) + '</small>' : ''}</span><span class="c3">${esc(nomDe(l.src))}</span><span class="c4">${esc(versTxt(l))}</span><span class="port" style="color:${COUL[l.sens]}" title="${esc(SENS[l.sens] || '')}">${esc(nomPort(l.proto, l.dport))}</span></div>`;
  }).join('') : (bruit.length ? '<p class="vide">Nothing to check and nothing protected ' + (per === '1h' ? 'in the last hour' : 'in 24 hours') + ': only noise.</p>' : '<p class="vide">No real attempt refused ' + (per === '1h' ? 'in the last hour.' : 'in 24 hours.') + '</p>');
  $('journal').onclick = (e) => { const r = e.target.closest('.jl[data-ip]'); if (r) chercherAppareil(r.dataset.ip); };
  $('journal').onkeydown = (e) => { const r = e.target.closest('.jl[data-ip]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); chercherAppareil(r.dataset.ip); } };
}

// ---- "Check a port" tool ----
function conseil(s) {
  return {
    vl: "The two devices are in separate VLANs and a rule isolates them. If the app needs it, add in pfSense a Pass rule from this device to this destination and this port only, above the rule that blocks (Firewall, Rules, tab of the device's VLAN).",
    bc: "The device sends a message to the whole VLAN (broadcast or multicast, for example UPnP, mDNS or device discovery) and pfSense does not let it through to the other VLANs. It is normal; for an app to find a device in another VLAN (Chromecast, printer, AirPlay), you need an mDNS relay (Avahi package) or both devices in the same VLAN.",
    gw: "The device asks pfSense itself for something (for example DNS, or NAT-PMP or UPnP to open a port by itself) and pfSense refuses. For a game console, you can enable UPnP and NAT-PMP for this device only (Services, UPnP & NAT-PMP).",
    out: "The device tries to go out to the internet on this port and a rule of its VLAN stops it. If the app needs it, add a Pass rule for this device and this port only, above the rule that blocks.",
    ail: "The device looks for a private address that is in none of your networks (often a network used before: work, a friend, a hotel). These packets would leave by the VPN tunnel or to the ISP modem; pfSense blocks them. It is harmless.",
    in: "A connection comes from the internet on this port and pfSense refuses it: nothing is forwarded to a device. A game or an app that must receive connections from outside needs a forward (Firewall, NAT, Port Forward) to its device, or UPnP for this device only.",
  }[s];
}
function afficher(liste, titre) {
  const quand = per === '1h' ? 'in the last hour' : 'in the last 24 hours';
  if (!liste.length) { $('res').innerHTML = `<div class="verdict ok"><b>Nothing refused</b>${esc(titre)}: pfSense refused no real attempt ${quand}. If the app does not work, the problem is probably elsewhere (app, device, provider).${avecInternet ? '' : ' The "Internet too" switch adds the refusals from outside.'}</div>`; return; }
  const tot = liste.reduce((a, l) => a + l.n, 0);
  const groupes = {};
  liste.forEach((l) => { const k = [l.sens, l.src, l.sens === 'out' ? 'Internet' : l.dst, l.proto, l.dport].join('|'); groupes[k] = groupes[k] || Object.assign({}, l, { n: 0 }); groupes[k].n += l.n; });
  const G = Object.values(groupes).sort((a, b) => b.n - a.n).slice(0, 6);
  let h = `<div class="verdict bloque"><b>Refused by pfSense · ${nb(tot)} times</b>${esc(titre)} ${quand}</div>`;
  const vus = new Set();
  G.forEach((l) => {
    h += `<div class="ligne"><span class="k">Direction</span><span><span class="tag ${l.sens}">${SENS[l.sens]}</span></span><span class="k">Port</span><span style="color:${COUL[l.sens]};font-weight:600">${esc(nomPort(l.proto, l.dport))}</span><span class="k">From</span><span>${esc(l.sens === 'in' ? 'Internet' : nomDe(l.src) + (nomDe(l.src) !== l.src ? ' (' + l.src + ')' : ''))}</span><span class="k">To</span><span>${esc(l.sens === 'in' ? 'pfSense WAN' : l.sens === 'out' ? 'Internet' : nomDe(l.dst) + (nomDe(l.dst) !== l.dst ? ' (' + l.dst + ')' : ''))}</span><span class="k">Times</span><span>${nb(l.n)}</span></div>`;
    if (!vus.has(l.sens)) { vus.add(l.sens); h += `<div class="conseil">${esc(conseil(l.sens))}</div>`; }
  });
  $('res').innerHTML = h;
}
const sources = () => ETAT.lignes.concat(avecInternet ? ETAT.wan : []);
function chercherPort(v) {
  const p = parseInt(String(v).trim(), 10);
  if (!(p >= 1 && p <= 65535)) { $('res').innerHTML = '<div class="verdict bloque"><b>Invalid port number</b>Type a number from 1 to 65535.</div>'; return; }
  $('q').value = p;
  const L = sources().filter((l) => +l.dport === p);
  afficher(L, 'Port ' + nomPort('', p));
  const e = ETAT.evts.find((x) => +x.dport === p) || L[0]; if (e) tir(e);
}
function chercherIcmp() {
  const L = sources().filter((l) => l.proto === 'icmp');
  afficher(L, 'Ping (ICMP)');
  const e = ETAT.evts.find((x) => x.proto === 'icmp') || L[0]; if (e) tir(e);
}
// ---- card of a device (v2026.12.21-1): a click on a device opens its card (blocage.html?appareil=IP) ----
// Verdict by fixed rules, never by the AI. Add or remove a line as needed.
const BRUIT = { 67: 1, 68: 1, 137: 1, 138: 1, 1900: 1, 5353: 1, 5355: 1 };   // announcements and discovery of the local network
const EXPRES = { 853: 'DNS over TLS is blocked on purpose: the devices must use the DNS of pfSense.' };
// PF_ADMIN: admin ports of pfSense, never open to the VLANs (add the port of the web interface or of the REST API if you changed it)
const PF_ADMIN = { 22: 1, 80: 1, 443: 1 };
// Source ports of an answer: a packet that COMES from one of these ports and GOES to an unknown high port is the answer to a request
// (often a device search by broadcast: SSDP, mDNS), blocked because it crosses the VLANs
const SPORTS_REPONSE = ['53', '67', '68', '80', '123', '137', '138', '443', '1900', '5351', '5353', '8009'];
const TEMPO_LINUX = 32768;
const RAFALE_PORTS = 3;    // burst answer: 3 different source ports or more, from the same device to the same high port
const PF_SERVICES = { 53: 1, 123: 1 };   // pfSense services a VLAN can ask for (a rule has a direction); NAT-PMP and UPnP handled apart  // Linux and Android take their temporary ports from 32768
const SENSIBLES = { 21: 1, 22: 1, 23: 1, 1433: 1, 2222: 1, 2323: 1, 3306: 1, 3389: 1, 5900: 1 };   // administration ports: never "legitimate" by default
const LEGIT_MIN = 5;        // at least 5 refusals…
const LEGIT_TRANCHES = 2;   // …in at least 2 time slots (hours in 24 h, 5 minutes in 1 h): an app that retries needs it
const BAL_ESSAIS = 2;       // device that scans: a line of 2 attempts or less counts as a scan
const VERDICTS = {
  legit: { t: 'Probably legitimate', c: '#16a34a', o: 1 },
  verifier: { t: 'To check', c: '#ff9f1c', o: 2 },
  attendu: { t: 'Expected (profile)', c: '#3fd0c9', o: 3 },
  regle: { t: 'Fixed (pfSense rule)', c: '#b6f36b', o: 4 },
  expres: { t: 'Protected', c: '#5cb8ff', o: 5 },
  balayage: { t: 'Scan', c: '#ff4fd8', o: 6 },
  recherche: { t: 'Device search', c: '#d9a6ff', o: 6 },
  bruit: { t: 'Noise', c: '#c9d6ff', o: 7 },
};
const LIGNES_MAX = 60;      // lines shown in the table (a scan can give hundreds)
const nomRegle = (t) => !t ? 'unknown (fallback reading)' : t === '1000000103' ? 'Default block (no rule lets it through)' : /^17700/.test(t) ? 'pfBlockerNG (rule ' + t + ')' : 'pfSense rule, ID ' + t;
const ipValide = (s) => /^\d{1,3}(\.\d{1,3}){3}$/.test(s || '');

function verdict(r, ipApp) {
  if (r.classe && VERDICTS[r.classe]) return r.classe;   // classified by the n8n workflow (profiles and fixed rules)
  const p = +r.dport;
  if (r.sens === 'bc' || r.sens === 'ail' || r.proto === 'icmp' || BRUIT[p] || p >= TEMPO) return 'bruit';
  if ((r.rsp || r.recherche || r.rafale) && p >= 1024 && !SERVICES[p]) return 'bruit';
  if (EXPRES[p] || (r.sens === 'out' && p === 53)) return 'expres';
  if (r.sens === 'gw' && p === 5351) return FICHE.n8n && FICHE.n8n.type_nom === 'Game console' ? 'verifier' : 'expres';
  const versPf = r.sens === 'gw' && (PF_ADMIN[p] || (!PF_SERVICES[p] && p !== 5351 && p !== 1900));
  const qui = r.cote === 'src' ? ipApp : r.autre;
  const tranches = r.b ? r.b.filter((x) => x > 0).length : LEGIT_TRANCHES;
  const legit = !versPf && SERVICES[p] && !SENSIBLES[p] && r.n >= LEGIT_MIN && tranches >= LEGIT_TRANCHES;
  if (BAL[qui] && (!legit || r.n <= BAL_ESSAIS)) return 'balayage';
  if (versPf) return 'expres';
  return legit ? 'legit' : 'verifier';
}
// For the green dot of the tree: "probably legitimate" ports of the device (estimate on the totals)
function aOuvrir(ip) {
  const vus = new Set();
  ETAT.lignes.forEach((l) => { if (l.src === ip && verdict({ cote: 'src', sens: l.sens, proto: l.proto, dport: l.dport, n: l.n, b: null, autre: l.dst }, ip) === 'legit') vus.add(l.proto + l.dport); });
  return vus.size;
}

const FICHE = { dnsbl: [], snort: [], cote: 'src', ouverts: new Set(), ip: null, rows: [], secours: false, choisi: null, bruit: false, jeton: 0, debut: 0, pas: 0, N: 0, n8n: null, n8nErreur: '' };

// Card read in the n8n workflow "Blocage" (24 h by hour, 1 h by 5 minutes). Returns true if done, false to read Loki as before.
async function chargerFicheN8n(ip, jeton) {
  let d;
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
    const r = await fetch(URL_N8N + '?appareil=' + encodeURIComponent(ip) + (per === '1h' ? '&periode=1h' : ''), { cache: 'no-store', signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) throw new Error('code ' + r.status);
    d = await r.json();
    if (!d || !d.ok) throw new Error((d && d.message) || 'empty answer');
  } catch (e) { FICHE.n8nErreur = 'n8n workflow unreachable (' + String(e && e.message || e).slice(0, 90) + ')'; return false; }
  if (jeton !== FICHE.jeton) return true;
  // names known by the workflow (ARP table and DHCP leases of pfSense) when the page has none
  const a0 = d.appareil;
  if (a0 && a0.nom && !ETAT.noms[ip]) ETAT.noms[ip] = a0.nom;
  ((a0 && a0.lignes) || []).forEach((l) => { if (l.autre_nom && l.autre_nom !== l.autre && l.sens === 'vl' && !ETAT.noms[l.autre]) ETAT.noms[l.autre] = l.autre_nom; });
  const pas = per === '1h' ? 300e3 : 3600e3, N = per === '1h' ? 12 : 24, fin = Date.now(), debut = fin - N * pas + pas;
  if ((d.heures || []).length !== N) { FICHE.n8nErreur = 'the n8n workflow does not give this view yet (update the Lire blocage node)'; return false; }
  const idx = (d.heures || []).map((h) => Math.round((Date.parse(h) - debut) / pas));
  const a = d.appareil;
  FICHE.rows = ((a && a.lignes) || []).map((l) => {
    const b = new Array(N).fill(0);
    (l.h || []).forEach((n, i) => { const k = idx[i]; if (n && k >= 0 && k < N) b[k] += n; });
    return { cote: l.cote, iface: l.iface || '', trk: l.regle || '', proto: l.proto || '', dport: l.proto === 'icmp' ? '' : (l.port || ''), autre: l.cote === 'src' && l.sens === 'out' ? 'Internet' : l.autre,
      sens: l.sens, b, n: l.n, classe: l.classe, raison: l.raison || '', profil: l.profil || '', dernier: l.dernier || 0, regle_pf: l.regle_pf || null };
  }).filter((x) => x.n > 0);
  FICHE.n8n = { maj: d.maj, version: d.version, type_nom: a ? a.type_nom : '', signe: a ? a.signe : '', fabricant: a ? a.fabricant : '', balayage: a ? a.balayage : null,
    plus: a ? Math.max(0, (a.lignes_total || 0) - (a.lignes || []).length) : 0 };
  FICHE.dnsbl = (d.dnsbl && Array.isArray(d.dnsbl.domaines)) ? d.dnsbl.domaines : [];
  FICHE.snort = (d.snort && Array.isArray(d.snort.alertes)) ? d.snort.alertes : [];
  FICHE.n8nErreur = ''; FICHE.secours = false; FICHE.debut = debut; FICHE.pas = pas; FICHE.N = N;
  return true;
}

async function chargerFiche(ip) {
  const jeton = ++FICHE.jeton;
  FICHE.n8n = null; FICHE.dnsbl = []; FICHE.snort = [];
  if (await chargerFicheN8n(ip, jeton)) return jeton === FICHE.jeton;
  const span = per === '1h' ? 3600e3 : 86400e3, pas = per === '1h' ? 300e3 : 3600e3, N = Math.round(span / pas);
  const fin = Date.now(), debut = fin - span + pas, w = per === '1h' ? '5m' : '1h';
  const base = FL + ' |= ",' + ip + ',"' + RE + INT + VRAI
    + ' | label_format rsp=`{{ if or ' + SPORTS_REPONSE.map((p) => '(eq .sport "' + p + '")').join(' ') + ' }}{{ .sport }}{{ end }}`';
  const DI = '`' + PRIVE + '|2(2[4-9]|3[0-9])[.].*|255[.]255[.]255[.]255`';
  const q = [
    'sum by (iface, trk, proto, dst, dport, rsp) (count_over_time(' + base + ' | src="' + ip + '" | dst=~' + DI + ' | keep iface, trk, proto, dst, dport, rsp [' + w + ']))',
    'sum by (iface, trk, proto, dport, rsp) (count_over_time(' + base + ' | src="' + ip + '" | dst!~' + DI + ' | keep iface, trk, proto, dport, rsp [' + w + ']))',
    'sum by (iface, trk, proto, src, dport, rsp) (count_over_time(' + base + ' | dst="' + ip + '" | keep iface, trk, proto, src, dport, rsp [' + w + ']))',
  ];
  // 4th reading: device searches (broadcast) of each device, to recognize the answers
  const qDiff = 'sum by (src) (count_over_time(' + FL + RE + INT + VRAI + ' | dst=~`2(2[4-9]|3[0-9])[.].*|.*[.]255` | keep src [' + w + ']))';
  // 5th reading: number of different source ports to each high port (UDP, between devices of the house), for the bursts
  const qRaf = 'count by (src, dst, dport) (sum by (src, dst, dport, sport) (count_over_time(' + base + ' | proto="udp" | src=~`' + PRIVE + '` | dst=~`' + PRIVE + '` | dport=~`[1-9][0-9]{3,4}` | keep src, dst, dport, sport [' + w + '])))';
  const [r, rd, rr] = await Promise.all([Promise.allSettled(q.map((x) => lokiPlage(x, debut, fin, w))), lokiPlage(qDiff, debut, fin, w).catch(() => null), lokiPlage(qRaf, debut, fin, w).catch(() => null)]);
  const rafale = {};
  (rr || []).forEach((s) => { const m = s.metric || {}; if (!m.src || !m.dst || !m.dport) return; const k = m.src + '|' + m.dst + '|' + m.dport; (s.values || []).forEach((v) => { rafale[k] = Math.max(rafale[k] || 0, +v[1]); }); });
  if (jeton !== FICHE.jeton) return false;
  const diffDe = {};
  (rd || []).forEach((s) => { const src = (s.metric || {}).src; if (!src) return; const b = diffDe[src] = diffDe[src] || new Array(N).fill(0); (s.values || []).forEach((v) => { const k = Math.round((v[0] * 1000 - debut) / pas); if (k >= 0 && k < N) b[k] += +v[1]; }); });
  let rows = [];
  const ok = r.every((x) => x.status === 'fulfilled');
  if (ok) {
    r.forEach((x, i) => x.value.forEach((s) => {
      const m = s.metric || {}, b = new Array(N).fill(0);
      (s.values || []).forEach((v) => { const k = Math.round((v[0] * 1000 - debut) / pas); if (k >= 0 && k < N) b[k] += +v[1]; });
      const row = sansPortIcmp({ cote: i === 2 ? 'dst' : 'src', iface: m.iface || '', trk: m.trk || '', proto: m.proto || '', dport: m.dport || '', rsp: m.rsp || '', autre: i === 0 ? m.dst : i === 1 ? 'Internet' : m.src, b });
      row.sens = i === 1 ? 'out' : sens({ iface: row.iface, dst: i === 0 ? row.autre : ip });
      rows.push(row);
    }));
  } else {
    // Fallback reading: the totals already read for the tree (no curve, no rule)
    const raison = r.filter((x) => x.status === 'rejected').map((x) => x.reason && x.reason.message).join(' · ');
    FICHE.raison = raison;
    ETAT.lignes.forEach((l) => {
      if (l.src === ip) rows.push({ cote: 'src', iface: l.iface, trk: '', proto: l.proto, dport: l.dport, autre: l.sens === 'out' ? 'Internet' : l.dst, b: null, n: l.n, sens: l.sens });
      else if (l.dst === ip) rows.push({ cote: 'dst', iface: l.iface, trk: '', proto: l.proto, dport: l.dport, autre: l.src, b: null, n: l.n, sens: l.sens });
    });
  }
  // group (ICMP has no port) and make the totals
  const g = {};
  rows.forEach((x) => {
    const k = [x.cote, x.iface, x.trk, x.proto, x.autre, x.dport, x.rsp || ''].join('|');
    if (!g[k]) { g[k] = Object.assign({}, x, { b: x.b ? x.b.slice() : null, n: x.b ? 0 : x.n }); }
    else if (x.b) x.b.forEach((n, i) => { g[k].b[i] += n; }); else g[k].n += x.n;
  });
  rows = Object.values(g);
  rows.forEach((x) => { if (x.b) x.n = x.b.reduce((a, b) => a + b, 0); });
  FICHE.rows = rows.filter((x) => x.n > 0);
  // Answer to a search: UDP to an unknown high port, and the device that receives made a search by broadcast at the same moment
  const diffSoi = new Array(N).fill(0);
  FICHE.rows.forEach((x) => { if (x.cote === 'src' && x.sens === 'bc' && x.b) x.b.forEach((n, i) => { diffSoi[i] += n; }); });
  FICHE.rows.forEach((x) => {
    x.recherche = false; x.rafale = 0;
    if (!x.b || x.proto !== 'udp' || +x.dport < 1024 || SERVICES[+x.dport] || x.sens === 'bc') return;
    const nr = rafale[(x.cote === 'src' ? ip + '|' + x.autre : x.autre + '|' + ip) + '|' + x.dport] || 0;
    if (nr >= RAFALE_PORTS) x.rafale = nr;
    const d = x.cote === 'dst' ? diffSoi : diffDe[x.autre];
    if (!d) return;
    x.recherche = x.b.every((n, i) => !n || d[i] > 0 || (i > 0 && d[i - 1] > 0));
  });
  FICHE.secours = !ok; FICHE.debut = debut; FICHE.pas = pas; FICHE.N = N;
  return true;
}

function etiquetteTranche(i) {
  const d = new Date(FICHE.debut + i * FICHE.pas);
  return per === '1h' ? deux(d.getHours()) + ':' + deux(d.getMinutes()) : deux(d.getHours()) + ':00';
}
function premiereDerniere(r) {
  if (!r.b) return '—';
  const a = r.b.findIndex((n) => n > 0); if (a < 0) return '—';
  let z = r.b.length - 1; while (z > 0 && !r.b[z]) z--;
  return etiquetteTranche(a) + ' · ' + (z === r.b.length - 1 ? 'now' : etiquetteTranche(z));
}
// Line "where the data comes from" of the card, with the time of the next pass of the workflow
function sourceFiche() {
  if (!FICHE.n8n) return 'Read directly in Loki' + (FICHE.n8nErreur ? ': ' + FICHE.n8nErreur : '') + '.';
  const maj = Date.parse(FICHE.n8n.maj), age = Math.max(0, Math.round((Date.now() - maj) / 60000));
  const proch = maj + PAS_N8N * 60000, hm = (t) => { const d = new Date(t); return deux(d.getHours()) + ':' + deux(d.getMinutes()); };
  return 'Data of the n8n workflow "Blocage": updated at ' + hm(maj) + ' (' + (age < 1 ? 'less than a minute ago' : age + ' min ago') + ') · '
    + (proch > Date.now() ? 'next around ' + hm(proch) + ' (in ' + dans(proch - Date.now()) + ')' : 'next any moment') + '.';
}
function nomAvecIp(ip) { const n = nomDe(ip); return n !== ip ? n + ' (' + ip + ')' : ip; }

function conseilFiche(r, ip, v) {
  const p = +r.dport, svc = SERVICES[p] ? ' (' + SERVICES[p] + ')' : '';
  const de = r.cote === 'src' ? nomDe(ip) : nomDe(r.autre);
  const vers = r.cote === 'src' ? (r.sens === 'out' ? 'Internet' : nomDe(r.autre)) : nomDe(ip);
  const quoi = r.proto === 'icmp' ? 'a ping' : 'port ' + r.proto.toUpperCase() + ' ' + r.dport + svc;
  if (r.regle_pf && (r.regle_pf.etat === 'encore' || r.regle_pf.etat === 'dessous')) return de + ' tries to reach ' + vers + ' by ' + quoi + ', ' + nb(r.n) + ' times. A pfSense Pass rule covers this refusal, but pfSense still blocks: see the orange box below to fix it.';
  if (v === 'regle') return 'Nothing more to do for this port: one of your rules lets it through (details in the green box). The line stays visible while its old refusals are in the period, then it disappears.';
  if (v === 'attendu') return (r.profil && r.raison.indexOf(r.profil) !== 0 ? 'Profile ' + r.profil + ': ' : '') + r.raison + '. This refusal is normal for this type of device: pfSense blocks these packets because they cross the VLANs, and everything works anyway. If an app does not work between ' + de + ' and ' + vers + ', say so: the profile will be reviewed.';
  if (r.classe && r.raison && (v === 'bruit' || v === 'balayage')) return (v === 'bruit' ? 'Noise: ' : 'Scan: ') + r.raison + '. ' + (v === 'bruit' ? 'No app depends on this refusal. Nothing to do.' : 'If it is you with an app like Network Analyzer or Fing, it is normal. Otherwise, check what this device does. Open nothing for a scan.');
  if (v === 'bruit') {
    if (r.sens === 'bc' || r.sens === 'ail') return conseil(r.sens);
    if (r.rafale) return de + ' sent ' + nb(r.n) + ' packets to port ' + r.dport + ' of ' + vers + ' from ' + r.rafale + ' different ports at the same time. It is the signature of several services of ' + de + ' answering together a request of ' + vers + ' (the request itself went through). pfSense blocks these answers because they do not come from the port that received the request. If everything works between the two devices, it has no effect: nothing to open.';
    if (r.recherche) return de + ' answers a device search of ' + vers + ': at the same moment, ' + vers + ' asked the whole network "who is there?" (SSDP, mDNS…), and port ' + r.dport + ' is the one it had taken for its request. pfSense blocks the answer because it crosses the VLANs. It is normal, nothing to open, unless an app on ' + vers + ' doit trouver ' + de + ' in the other VLAN (you would then need a relay: Avahi for mDNS).';
    if (r.rsp && p >= 1024 && !SERVICES[p]) return de + ' answers from its port ' + r.rsp + (SERVICES[+r.rsp] ? ' (' + SERVICES[+r.rsp] + ')' : '') + ' to a request of ' + vers + ', on port ' + r.dport + ' that ' + vers + ' had chosen for its request. The request was often a device search (SSDP, mDNS) sent to the whole network; pfSense blocks the answer because it crosses the VLANs. It is normal and has no effect, unless an app on ' + vers + ' must find the devices of the other VLAN (you would then need a relay: Avahi for mDNS).';
    if (r.proto === 'icmp') return de + ' sent a ping to ' + vers + ' and pfSense refused it. No app depends on that. Nothing to do.';
    if (p >= TEMPO) return 'Temporary port: often the end or the late answer of a connection already finished. No app depends on this refusal. Nothing to do.';
    return 'Announcement or discovery of the local network' + svc + ': the device announces itself to the others. No app depends on this refusal. Nothing to do.';
  }
  if (v === 'expres' && r.sens === 'gw' && p === 5351) return de + ' asks pfSense to open a port by itself (NAT-PMP). Windows and many apps do it automatically. pfSense refuses, and it is on purpose: automatic opening is for game consoles only. Nothing to do.';
  if (v === 'expres' && r.sens === 'gw' && !PF_ADMIN[p] && !EXPRES[p]) return de + ' tries to reach pfSense itself on ' + quoi + '. pfSense offers no service on this port: even with a rule, nothing would answer. Nothing to open. If an app on ' + de + ' does not work, it probably looks for another device (or the router of another network).';
  if (v === 'expres' && r.sens === 'out' && p === 53) return de + ' tries to use a DNS server on the internet (port 53) instead of the one of pfSense. It is blocked on purpose: all the devices must use the DNS of pfSense (filtering, VPN, logs). Nothing to do; the device falls back on the DNS of pfSense. Often a DNS typed by hand in the device (8.8.8.8, 1.1.1.1) or an app that has its own.';
  if (v === 'expres') return (r.sens === 'gw' && PF_ADMIN[p] ? de + ' tries to open the administration of pfSense (' + (SERVICES[p] || 'port ' + p) + '). It is not open to this VLAN, and it is on purpose: do not add a rule. Often an app that tests the connection or looks for the router.' : EXPRES[p]) + ' Nothing to do: your rule does its job.';
  if (v === 'recherche') return de + ' tried ' + quoi + ' over ' + ((/sur (\d+) appareils/.exec(r.raison || '') || [])[1] ? (/sur (\d+) appareils/.exec(r.raison))[1] + ' devices' : 'several devices') + ' of the house at the same time, once or twice each. It is not an app that needs this port: it is often an antivirus (like Norton 360) or an app (like Google Home) that goes around the network to see who answers. Nothing to open.';
  if (v === 'balayage') return (phraseBalayage(r.cote === 'src' ? ip : r.autre) || de + ' tried many different ports') + '. If it is you with an app like Network Analyzer or Fing, it is normal. Otherwise, check what this device does. Open nothing for a scan.';
  let t = de + ' tries to reach ' + vers + ' by ' + quoi + ', ' + nb(r.n) + ' times ' + (r.enr ? 'during the recording' : per === '1h' ? 'in the last hour' : 'in 24 h') + '. ';
  if (v === 'legit') t += 'A known service that retries often: an app probably needs it. ';
  else if (SENSIBLES[p]) t += 'Administration port: open it only if you know who uses it and why. ';
  else if (r.sens === 'gw' && (p === 5351 || p === 1900)) t += '';
  else if (p === 18555) t += 'It is the live video of the cameras in Home Assistant (WebRTC), for example the doorbell camera in the dashboard. Blocked, the camera still shows, but more slowly. For fast video, add the rule on the right (TCP and UDP). ';
  else if (p === 20002 || p === 20004) t += 'This is the Tapo app looking for cameras on the network. Between two VLANs this search does not pass: the app then goes through the cloud and the camera still shows. Nothing to do if the Tapo app shows the camera. ';
  else if (p === 8008 || p === 8009) t += 'It is the Chromecast: the Google Home app (or an app that casts) looks for it, controls it or casts to it, often by itself in the background. If you want to cast to or control this Chromecast from this device, add the rule on the right. ';
  else if (SERVICES[p]) {
    const tr = r.b ? r.b.filter((x) => x > 0).length : LEGIT_TRANCHES;
    if (r.n < LEGIT_MIN) t += 'Known port (' + SERVICES[p] + '), mais seulement ' + nb(r.n) + ' refusals: it takes at least ' + LEGIT_MIN + ', at different moments, to know if an app really needs it. If the app does not work, this is probably why. ';
    else if (tr < LEGIT_TRANCHES) t += 'Known port (' + SERVICES[p] + '), but all the refusals came at once: it takes some at different moments to know if an app really needs it. If the app does not work, this is probably why. ';
    else t += 'Known port (' + SERVICES[p] + '): check which app of this device needs it. ';
  } else t += 'Unknown port: first find which app uses this port. ';
  if (r.sens === 'gw' && (p === 5351 || p === 1900)) {
    const serveur = /20|serv/i.test((ETAT.vlans[r.iface] || {}).nom || r.iface) || /synology|truenas|nas|proxmox|ollama|n8n|loki/i.test(de);
    t += serveur
      ? 'It is a request to open a port automatically (NAT-PMP or UPnP) from a server: keep it blocked, a port opened by itself to a server or a NAS would expose it to the internet. For it to stop asking, turn the option off in the device (Synology: Control Panel, External Access, Router Configuration; also turn off the automatic port forwarding of QuickConnect).'
      : 'It is a request to open a port automatically (NAT-PMP or UPnP). For a game console only, you can enable UPnP & NAT-PMP for this device alone (Services, UPnP & NAT-PMP), rather than a rule. For any other device, keep it blocked.';
  }
  else if (r.sens === 'gw') t += 'The device asks pfSense itself for a service and pfSense refuses. Open only if you know which pfSense service the app expects (for example DNS 53 or NTP 123).';
  else t += conseil(r.sens) || '';
  if (p >= TEMPO_LINUX && !SERVICES[p]) t += ' Port ' + p + ' changes every time (temporary port, 32768 and higher): it is often a live video (WebRTC, camera in an app) or an answer. A rule on this port alone would not work the next time; if it must be opened, it is a range from 32768 to 65535 between these two devices only (proposed rule).';
  return t;
}
function regleFiche(r, ip, v) {
  if (v !== 'legit' && v !== 'verifier') return '';
  if (r.regle_pf && r.regle_pf.etat !== 'incertaine') return '';   // a Pass rule already exists (read in pfSense by the workflow)
  if (!['vl', 'out', 'gw'].includes(r.sens)) return '';
  const p = r.dport;
  if (r.sens === 'gw' && (+p === 5351 || +p === 1900)) return '';
  const src = r.cote === 'src' ? ip : r.autre, dst = r.cote === 'src' ? r.autre : ip;
  const vl = (ETAT.vlans[r.iface] || {}).nom || r.iface;
  const PR = r.proto === 'icmp' ? 'ICMP' : +p === 18555 ? 'TCP/UDP' : r.proto.toUpperCase();
  const svc = SERVICES[+p] ? ' ' + SERVICES[+p] : '';
  const L = [
    'Firewall > Rules > ' + vl + ' > Add (arrow up)',
    'Action : Pass',
    'Interface : ' + vl,
    'Address Family : IPv4',
    'Protocol : ' + PR,
    'Source : Address or Alias ' + src + ' (' + nomDe(src) + ')',
    'Destination: ' + (r.sens === 'out' ? 'Any' : r.sens === 'gw' ? 'This Firewall (self)' : 'Address or Alias ' + dst + ' (' + nomDe(dst) + ')'),
  ];
  const tempo = r.proto !== 'icmp' && +p >= TEMPO_LINUX && !SERVICES[+p];
  if (r.proto !== 'icmp') L.push('Destination Port Range: ' + (tempo ? TEMPO_LINUX + ' to 65535' : p + ' to ' + p));
  L.push('Description: ' + nomDe(src) + ' → ' + (r.sens === 'out' ? 'Internet' : r.sens === 'gw' ? 'pfSense' : nomDe(dst)) + ' ' + PR + (tempo ? ' ' + TEMPO_LINUX + '-65535 (temporary ports, live video)' : r.proto !== 'icmp' ? ' ' + p : '') + svc);
  L.push(r.trk === '1000000103' ? 'Place: anywhere in the list (it is the default block: no rule to get above)'
    : r.trk ? 'Place: above the rule that blocks (Rule tracking ID ' + r.trk + ')' : 'Place: above the rule that blocks');
  L.push('Then Save and Apply Changes');
  return L.join('\n');
}
function detailFiche(r, ip, v) {
  const vv = VERDICTS[v], regle = regleFiche(r, ip, v), id = 'regle-' + Math.abs(hash(cle(r)));
  let att = '';
  if (regle) att = 'Nothing applies by itself. If you add the rule, keep it narrow (this device, this destination, ' + (+r.dport >= TEMPO_LINUX && !SERVICES[+r.dport] ? 'this port range' : 'this port') + '). ' + (r.enr ? 'Then record again while doing the same thing: this line must not come back, and the app must work.' : 'Then, in the 1 hour view, the curve of this port must drop to zero.');
  if (+r.dport === 8009 || +r.dport === 7000) att += (att ? ' ' : '') + 'To cast to a device in another VLAN (Chromecast, AirPlay), it must also be visible (mDNS): Services, Avahi, with the relay between the two VLANs.';
  return `<div class="dgrid"><div>
      <div class="conseil"><b style="color:${vv.c}">${vv.t}</b><br>${esc(conseilFiche(r, ip, v))}</div>
      <div class="qrg"><span class="k">Rule that blocks:</span> ${esc(nomRegle(r.trk))}${r.iface ? ' · interface ' + esc((ETAT.vlans[r.iface] || {}).nom || r.iface) : ''}</div>
      ${att ? `<div class="attention">${esc(att)}</div>` : ''}${boiteRegle(r)}
    </div><div>${regle ? `<div class="sous">${v === 'legit' ? 'If needed, to fix this block, you can add this rule in pfSense' : 'Only if you know which app needs it, you can add this rule in pfSense'}</div>
      <div class="regle" id="${id}">${esc(regle)}</div>
      <button type="button" class="pil copier" data-cible="${id}">Copy the text</button>` : `<div class="sous">${r.regle_pf && (r.regle_pf.etat === 'encore' || r.regle_pf.etat === 'dessous') ? 'A rule already exists: fix it rather than adding another one (see on the left).' : r.regle_pf && r.regle_pf.etat === 'regle' ? 'A rule already exists: nothing to add.' : 'No rule to add.'}</div>`}</div></div>`;
}
// Pass rule found in pfSense by the workflow (v2026.12.21-17)
function boiteRegle(r) {
  const g = r.regle_pf; if (!g) return '';
  const hm = (t) => { const d = new Date(t); return deux(d.getHours()) + ':' + deux(d.getMinutes()); };
  const cree = g.cree ? ' (created at ' + hm(g.cree) + (new Date(g.cree).toDateString() !== new Date().toDateString() ? ' on ' + new Date(g.cree).toLocaleDateString('en-CA', { day: 'numeric', month: 'short' }) : '') + ')' : '';
  const passe = g.log ? 'Passes: ' + nb(g.passe_24h || 0) + ' times in 24 h, ' + nb(g.passe_1h || 0) + ' in the last hour (log of the rule).' : 'To see the passes, tick "Log packets that are handled by this rule" in this rule.';
  if (g.etat === 'regle') return `<div class="rgl ok"><b>Fixed by your rule</b>"${esc(g.descr)}"${esc(cree)}. No refusal since. ${esc(passe)}</div>`;
  if (g.etat === 'dessous') return `<div class="rgl encore"><b>Your rule is below the one that blocks</b>"${esc(g.descr)}"${esc(cree)} covers this refusal, but in the list of Firewall, Rules, tab ${esc((ETAT.vlans[r.iface] || {}).nom || r.iface)}, it is placed BELOW the rule that blocks (Rule tracking ID ${esc(r.trk)}). pfSense reads the rules from top to bottom and stops at the first one that matches: your rule is never read. Drag it above the rule that blocks, then Save and Apply Changes. The next pass of the workflow will confirm it.</div>`;
  if (g.etat === 'encore') return `<div class="rgl encore"><b>Still blocks despite the rule</b>"${esc(g.descr)}"${esc(cree)} covers this refusal, but pfSense still blocked at ${esc(hm(g.dernier))}. Check: 1) in Firewall, Rules, tab ${esc((ETAT.vlans[r.iface] || {}).nom || r.iface)}, that it is ABOVE the rule that blocks (Rule tracking ID ${esc(r.trk)}); 2) the protocol, the destination and the ports; 3) Apply Changes. The next pass of the workflow will tell. ${esc(passe)}</div>`;
  return `<div class="rgl"><b>Rule to confirm</b>"${esc(g.descr)}" could cover this refusal, but it uses a host name or an item that the workflow cannot link to an address.</div>`;
}
// Age of a line: blocks now (less than 15 min) or quiet for…
function ageLigne(r) {
  if (!r.dernier) return null;
  const m = Math.floor((Date.now() - r.dernier) / 60000);
  if (m < 15) return { cls: 'actif', t: 'blocking now' };
  return { cls: m < 120 ? 'calme' : 'ancien', t: 'quiet for ' + (m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 >= 10 ? ' ' + deux(m % 60) : '')) };
}
const cle = (r) => [r.cote, r.iface, r.trk, r.proto, r.autre, r.dport, r.rsp || ''].join('|');
function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

// ---- Simplified card (v2026.12.22-26: easy to read, clear for another person) ----
// One answer at the top (green: nothing to fix; orange: N things to check), the "Find what blocks" button,
// only the lines that need an action, the rest folded (Normal: protected by pfSense; Ignored: scan, search
// and noise), neon OUT and IN icons with no frame and no numbers.
const PHRASES_PORT = { 20002: 'Tapo app (camera search)', 20004: 'Tapo app', 5351: 'Open ports by itself (NAT-PMP)', 1900: 'Device search (UPnP / SSDP)', 5353: 'Device search (mDNS)', 5355: 'Name search (LLMNR)', 53: 'Domain names (DNS)', 853: 'Encrypted DNS (DNS over TLS)', 123: 'Time (NTP)', 3074: 'Online games (Xbox Live)', 3478: 'Games and calls (STUN)', 8009: 'Chromecast casting', 7000: 'Diffusion AirPlay', 32400: 'Plex', 3389: 'Remote desktop (RDP)', 22: 'Connexion SSH', 443: 'Secure website (HTTPS)', 80: 'Site web (HTTP)', 7680: 'Windows Update sharing', 445: 'Windows file sharing (SMB)', 8123: 'Home Assistant', 25565: 'Minecraft', 27015: 'Steam' };
const ACTION = (r) => r.v === 'legit' || r.v === 'verifier' || (r.regle_pf && (r.regle_pf.etat === 'encore' || r.regle_pf.etat === 'dessous'));
const NORMAL = (r) => !ACTION(r) && (r.v === 'expres' || r.v === 'attendu' || r.v === 'regle');
const IGNORE = (r) => !ACTION(r) && (r.v === 'balayage' || r.v === 'bruit' || r.v === 'recherche');
const SVG_OUT = '<img class="im2" alt="" aria-hidden="true" src="./images/blocage-out.webp?v=v2026.12.23-2">';   // OUT icon (laptop, arrow going out, purple circle), v2026.12.23-7
const SVG_IN = '<img class="im2" alt="" aria-hidden="true" src="./images/blocage-in.webp?v=v2026.12.23-2">';   // IN icon (laptop, arrow coming in, green circle), v2026.12.23-7
function titrePort(r) {
  if (r.proto === 'icmp') return 'Ping';
  const p = +r.dport;
  return PHRASES_PORT[p] || SERVICES[p] || (p >= TEMPO ? 'Temporary port ' + p : 'Port ' + p + ' (unknown)');
}
function versOu(r) {
  if (r.cote !== 'src') return 'from ' + nomDe(r.autre);
  if (r.sens === 'out') return 'to the internet';
  if (r.sens === 'gw') return 'to pfSense';
  if (r.sens === 'ail') return 'to the VPN';
  if (r.sens === 'bc') return 'broadcast on the network';
  return 'to ' + nomDe(r.autre);
}
// One line (action, normal or ignored); group = several devices for the same port and the same verdict
function ligneF(r, ip, groupe) {
  const x = VERDICTS[r.v], k = cle(r), ouvert = FICHE.choisi === k;
  const ag = ageLigne(groupe ? { dernier: Math.max(...groupe.map((g) => g.dernier || 0)) } : r);
  const n = groupe ? groupe.reduce((a, g) => a + g.n, 0) : r.n;
  const ou = groupe && r.cote === 'src' && groupe.every((g) => g.sens === 'out') ? 'to the internet (' + groupe.length + ' addresses)' : groupe ? (r.cote === 'src' ? 'to ' : 'from ') + groupe.length + ' devices (' + couper(groupe.map((g) => g.sens === 'out' ? 'Internet' : nomDe(g.autre)).slice(0, 3).join(', ') + (groupe.length > 3 ? ', …' : ''), 60) + ')' : versOu(r);
  const port = r.proto === 'icmp' ? 'ICMP' : r.proto.toUpperCase() + ' ' + r.dport;
  const encore = r.regle_pf && r.regle_pf.etat === 'encore' ? '<span class="pill2 ro">despite your rule</span>' : r.regle_pf && r.regle_pf.etat === 'dessous' ? '<span class="pill2 ro">rule in the wrong place</span>' : '';
  let h = `<div class="lf2${ouvert ? ' ouvert' : ''}${groupe ? ' grp' : ''}" data-k="${esc(groupe ? 'g|' + k : k)}" tabindex="0" role="button" aria-expanded="${ouvert}">
    <span class="pt2${ACTION(r) ? ' cli2' : ''}" style="color:${x.c};background:${x.c};box-shadow:0 0 10px ${x.c}"></span>
    <div class="t2"><b>${esc(titrePort(r))}</b><small>${esc(ou)} · ${nb(n)} times${ag ? ' · ' + esc(ag.t) : ''} · ${esc(port)}</small></div>
    ${encore}<span class="pill2" style="color:${x.c};border-color:${x.c};background:${x.c}1a">${x.t}</span><i class="fa-solid fa-chevron-down fl2" aria-hidden="true"></i></div>`;
  if (ouvert && !groupe) h += `<div class="det2">${detailFiche(r, ip, r.v)}</div>`;
  if (groupe && FICHE.ouverts.has('g|' + k)) groupe.forEach((g) => { h += '<div class="sous2">' + ligneF(g, ip, null) + '</div>'; });
  return h;
}
// Lines of a section, same port and same verdict to several devices grouped
const nGrp = (liste) => new Set(liste.map((r) => [r.cote, r.proto, r.dport, r.v, r.cote === 'src' ? r.sens : 'recu'].join('|'))).size;
function lignesSection(liste, ip) {
  const grp = [], parG = {};
  liste.forEach((r) => { const g = [r.cote, r.proto, r.dport, r.v, r.cote === 'src' ? r.sens : 'recu'].join('|'); if (!parG[g]) { parG[g] = []; grp.push(parG[g]); } parG[g].push(r); });
  let h = '', n = 0;
  grp.forEach((l) => { if (n++ < LIGNES_MAX) h += l.length === 1 ? ligneF(l[0], ip, null) : ligneF(l[0], ip, l); });
  if (grp.length > LIGNES_MAX) h += `<p class="vide">${grp.length - LIGNES_MAX} more lines are not shown.</p>`;
  return h;
}
// ---- pfBlockerNG DNSBL: domain names blocked for this device (read by the n8n workflow) ----
function dnsblDetail(x, k) {
  const id = 'dnsbl-' + Math.abs(hash(k));
  const etapes = 'Firewall > pfBlockerNG > Reports > Alerts\nDNSBL section: line ' + x.d + '\nClick the + of the line: Whitelist\n(or: Firewall > pfBlockerNG > DNSBL > DNSBL Whitelist: add ' + x.d + ', then Save)\nThen Firewall > pfBlockerNG > Update: Run';
  return `<div class="dgrid"><div>
      <div class="conseil"><b style="color:${DNSBL_C}">Blocked by pfBlockerNG</b><br>${esc(x.premier ? 'During the recording, this device asked for ' + x.d + ' (' + nb(x.n) + (x.n === 1 ? ' time' : ' times') + ') and pfBlockerNG blocked it. If the app or the game did not work, it is a good suspect.' : x.insiste
        ? 'An app of this device asks for ' + x.d + ' nonstop (' + nb(x.n) + ' times in 24 hours): pfBlockerNG answers that this name does not exist, so it tries again. If this app has a problem (antivirus, VPN, game, smart home app), this is probably the cause.'
        : 'pfBlockerNG blocks this domain name because it is in an ad or tracking list. Most of the time it is wanted: nothing to do.')}</div>
      <div class="qrg"><span class="k">List:</span> ${esc(x.liste || 'unknown')}${x.groupe ? ' · group ' + esc(x.groupe) : ''}</div>
      <div class="attention">${esc('Do not create a Pass rule in pfSense: this block happens when the address is looked up (DNS), not in the firewall. If an app needs it, put this name in the pfBlockerNG whitelist instead. Then restart the app (it sometimes keeps the answer in memory for a few minutes).')}</div>
    </div><div><div class="sous">To let this domain name through</div>
      <div class="regle" id="${id}">${esc(etapes)}</div>
      <button type="button" class="pil copier" data-cible="${id}">Copy the text</button></div></div>`;
}
function ligneDnsbl(x, ouvrable, enr) {
  const k = 'd|' + x.d, ouvert = ouvrable && FICHE.choisi === k;
  const fois = (k) => nb(k) + (k === 1 ? ' time' : ' times');
  const quand = enr ? fois(x.n) + ' since ' + hms(x.premier) : per === '1h' ? fois(x.n1) + ' in the last hour · ' + nb(x.n) + ' in 24 h' : fois(x.n) + ' in 24 h' + (x.n1 ? ' · ' + nb(x.n1) + ' in the last hour' : '');
  let h = `<div class="lf2${ouvert ? ' ouvert' : ''}" data-k="${esc(k)}" tabindex="0" role="button" aria-expanded="${ouvert}">
    <span class="pt2" style="color:${DNSBL_C};background:${DNSBL_C};box-shadow:0 0 10px ${DNSBL_C}"></span>
    <div class="t2"><b>${esc(x.d)}</b><small>${x.insiste ? 'an app retries nonstop · ' : ''}${esc(quand)}${x.liste ? ' · list ' + esc(x.liste) : ''}</small></div>
    <span class="pill2" style="color:${DNSBL_C};border-color:${DNSBL_C};background:${DNSBL_C}1a">pfBlockerNG</span><i class="fa-solid fa-chevron-down fl2" aria-hidden="true"></i></div>`;
  if (ouvert) h += `<div class="det2">${dnsblDetail(x, k)}</div>`;
  return h;
}
// Sentence of the answer box when pfBlockerNG also blocks domain names
function phraseDnsbl() {
  if (FICHE.cote !== 'src') return '';
  const vue = (FICHE.dnsbl || []).filter((x) => per === '1h' ? x.n1 > 0 : x.n > 0);
  if (!vue.length) return '';
  const ins = vue.some((x) => x.insiste);
  return ' pfBlockerNG also blocks ' + vue.length + ' domain name' + (vue.length > 1 ? 's' : '') + (ins ? ', one of them retried nonstop by an app' : ' (ads or tracking)') + ': see below.';
}
// One section per source: open or closed as last chosen (kept in the browser); a section
// that holds an action opens by itself as long as you have not closed it for this device
const SEC_CLE = 'blocage-sections';
function prefSections() { try { return JSON.parse(localStorage.getItem(SEC_CLE) || '{}') || {}; } catch (e) { return {}; } }
function srcOuvert(k, auto, defaut) {
  if (FICHE.choix && k in FICHE.choix) return FICHE.choix[k];
  if (auto) return true;
  const p = prefSections();
  return k in p ? !!p[k] : defaut;
}
function choisirSection(k, ouvert) {
  FICHE.choix = FICHE.choix || {}; FICHE.choix[k] = ouvert;
  try { const p = prefSections(); p[k] = ouvert; localStorage.setItem(SEC_CLE, JSON.stringify(p)); } catch (e) { /* storage refused: for this card only */ }
}
function sectionDnsbl(ip) {
  const L = FICHE.dnsbl || [];
  if (FICHE.cote !== 'src' || !L.length) return '';
  const vue = per === '1h' ? L.filter((x) => x.n1 > 0) : L;
  if (!vue.length) return '';
  const ins0 = vue.some((x) => x.insiste), ouvert = srcOuvert('dnsbl', ins0, false), total = vue.reduce((a, x) => a + (per === '1h' ? x.n1 : x.n), 0);
  const ins = vue.filter((x) => x.insiste).length;
  let h = `<div class="sec2 src2"><div class="pli2 hsrc${ouvert ? ' ouvert' : ''}" data-pli="dnsbl" data-src="1" tabindex="0" role="button" aria-expanded="${ouvert}"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i><span class="pt2" style="background:${DNSBL_C}"></span>pfBlockerNG (domain names)${ins ? ' · ' + ins + ' app' + (ins > 1 ? 's' : '') + ' that keep' + (ins > 1 ? '' : 's') + ' trying' : ''}<span class="n2">${vue.length} domain${vue.length > 1 ? 's' : ''} · ${nb(total)} block${total > 1 ? 's' : ''}</span></div>`;
  if (ouvert) vue.slice(0, LIGNES_MAX).forEach((x) => { h += ligneDnsbl(x, true, false); });
  return h + '</div>';
}
// ---- Snort: alerts only ----
const PRIO_TXT = { 1: 'priority 1 (serious)', 2: 'priority 2', 3: 'priority 3 (information)' };
function snortVue() {
  return (FICHE.snort || []).filter((x) => x.cote === FICHE.cote && (per === '1h' ? x.n1 > 0 : x.n > 0));
}
function phraseSnort() {
  const v = snortVue(); if (!v.length) return '';
  const n = v.reduce((a, x) => a + (per === '1h' ? x.n1 : x.n), 0), p1 = v.some((x) => x.prio === 1);
  return ' Snort also noted ' + n + ' alert' + (n > 1 ? 's' : '') + (p1 ? ', one of them priority 1' : '') + ': see below.';
}
const hmSn = (t) => { const d = new Date(t); return deux(d.getHours()) + ':' + deux(d.getMinutes()); };
const sansAccents = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '');
function snortDetail(x, k, ip) {
  const id = 'snort-' + Math.abs(hash(k)), nom = nomDe(ip), autrePublic = !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.autre || '');
  const lignes = '# ' + sansAccents(x.msg) + ' - ' + sansAccents(nom) + ' ' + ip + '\nsuppress gen_id ' + x.gid + ', sig_id ' + x.sid + ', track ' + (x.cote === 'src' ? 'by_src' : 'by_dst') + ', ip ' + ip;
  const qui = x.cote === 'src' ? nom + ' to ' + (x.autre_nom || x.autre) : (x.autre_nom || x.autre) + ' to ' + nom;
  const txt = 'Snort noticed this connection (' + qui + (x.port ? ', ' + x.proto.toUpperCase() + ' ' + x.port : '') + ') and noted it, ' + (PRIO_TXT[x.prio] || 'priority ' + x.prio) + '. It never blocks a device of the house (your Pass List protects them).'
    + (autrePublic && x.cote === 'src' ? ' However, it can block the address ' + x.autre + ' on the internet for a while: if an app stops working, look at Services > Snort > Blocked.' : '');
  return `<div class="dgrid"><div>
      <div class="conseil"><b style="color:${SNORT_C}">Snort alert</b><br>${esc(txt)}</div>
      <div class="qrg"><span class="k">Rule:</span> ${esc(x.gid + ':' + x.sid)}${x.classe ? ' · ' + esc(x.classe) : ''}</div>
      <div class="attention">${esc('If this alert is normal for this device and comes back often, you can silence it for this device only with the line on the right. The other devices stay watched.')}</div>
    </div><div><div class="sous">Line for your Suppress List (Services > Snort > Suppress, pencil of your list, paste at the end, Save; then restart Snort on the interface)</div>
      <div class="regle" id="${id}">${esc(lignes)}</div>
      <button type="button" class="pil copier" data-cible="${id}">Copy the text</button></div></div>`;
}
function ligneSnort(x, ip, enr) {
  const base = 's|' + x.gid + ':' + x.sid + '|' + x.cote + '|' + x.autre + '|' + x.port, k = (enr ? 'e|' : '') + base;
  const ouvert = enr ? ENR.choisi === k : FICHE.choisi === k;
  const n = enr ? x.n : (per === '1h' ? x.n1 : x.n);
  const quand = nb(n) + (n === 1 ? ' time' : ' times') + (enr ? ' since ' + hms(x.premier) : ' ' + (per === '1h' ? 'in the last hour' : 'in 24 h')) + (x.dernier && !enr ? ' · last at ' + hmSn(x.dernier) : '');
  const vers = (x.cote === 'src' ? 'to ' : 'from ') + (x.autre_nom || x.autre) + (x.port ? ' · ' + x.proto.toUpperCase() + ' ' + x.port : '');
  let h = `<div class="lf2${enr ? ' le2' : ''}${ouvert ? ' ouvert' : ''}" data-k="${esc(k)}" tabindex="0" role="button" aria-expanded="${ouvert}">
    <span class="pt2" style="color:${SNORT_C};background:${SNORT_C};box-shadow:0 0 10px ${SNORT_C}"></span>
    <div class="t2"><b>${esc(x.msg)}</b><small>${esc(vers + ' · ' + quand + ' · ' + (PRIO_TXT[x.prio] || 'priority ' + x.prio))}</small></div>
    <span class="pill2" style="color:${SNORT_C};border-color:${SNORT_C};background:${SNORT_C}1a">Snort alert</span><i class="fa-solid fa-chevron-down fl2" aria-hidden="true"></i></div>`;
  if (ouvert) h += `<div class="det2">${snortDetail(x, k, ip)}</div>`;
  return h;
}
function sectionSnort(ip) {
  const vue = snortVue(); if (!vue.length) return '';
  const p1 = vue.some((x) => x.prio === 1), ouvert = srcOuvert('snort', p1, false), total = vue.reduce((a, x) => a + (per === '1h' ? x.n1 : x.n), 0);
  let h = `<div class="sec2 src2"><div class="pli2 hsrc${ouvert ? ' ouvert' : ''}" data-pli="snort" data-src="1" tabindex="0" role="button" aria-expanded="${ouvert}"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i><span class="pt2" style="background:${SNORT_C}"></span>Snort (alerts)${p1 ? ' · priority 1' : ''}<span class="n2">${vue.length} rule${vue.length > 1 ? 's' : ''} · ${nb(total)} alert${total > 1 ? 's' : ''} · nothing blocked here</span></div>`;
  if (ouvert) vue.slice(0, LIGNES_MAX).forEach((x) => { h += ligneSnort(x, ip, false); });
  return h + '</div>';
}
function dessinerFiche() {
  const ip = FICHE.ip; if (!ip) return;
  const f = $('fiche'), quand = per === '1h' ? 'in the last hour' : 'in 24 hours';
  const tous = FICHE.rows.map((r) => Object.assign(r, { v: verdict(r, ip) }));
  const cotes = { src: tous.filter((r) => r.cote === 'src'), dst: tous.filter((r) => r.cote !== 'src') };
  const rows = cotes[FICHE.cote === 'src' ? 'src' : 'dst'];
  const autre = cotes[FICHE.cote === 'src' ? 'dst' : 'src'];
  const enEnr = ENR.ip === ip && ENR.etat === 'enr';
  const nom = nomDe(ip), nomC = esc(couper(nom, 28));
  const v = vlanDe(ip), vNom = v ? ETAT.vlans[v].nom : 'outside the known VLANs';
  const type = FICHE.n8n && FICHE.n8n.type_nom ? FICHE.n8n.type_nom : '';

  // Header: name, and the OUT / IN icons (no frame; orange dot on the other side if there is something to look at)
  const sensIc = (cote, svg, mot, txt) => {
    const actif = (FICHE.cote === 'src') === (cote === 'src');
    const point = !actif && autre.some(ACTION) ? '<i class="pt-or" title="Something to look at on this side"></i>' : '';
    return `<div class="s2 ong${actif ? ' on' : ''}" data-cote="${cote}" role="tab" tabindex="0" aria-selected="${actif}"><div class="ic2">${point}${svg}</div><span>${mot}</span><small>${txt}</small></div>`;
  };
  let h = `<div class="fhaut2"><div class="id2"><button type="button" class="retour2" id="retour" title="All devices" aria-label="All devices"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i></button>
    <div><b>${esc(nom)}</b><span>${esc([type, ip, vNom].filter(Boolean).join(' · '))}</span></div></div>
    <div class="sens2" role="tablist">${sensIc('src', SVG_OUT, 'OUT', 'what it tries to reach')}${sensIc('dst', SVG_IN, 'IN', 'what tries to reach it')}</div></div>`;
  if (FICHE.secours) h += `<div class="alerte">Detailed reading impossible (${esc(FICHE.raison || 'Loki')}): totals only.</div>`;

  // The answer
  const actions = rows.filter(ACTION).sort((a, b) => VERDICTS[a.v].o - VERDICTS[b.v].o || (b.dernier || 0) - (a.dernier || 0));
  const bal = FICHE.n8n ? FICHE.n8n.balayage : BAL[ip];
  const phraseBal = bal ? (FICHE.n8n ? ' It also scanned ' + bal.ports + ' port' + (bal.ports > 1 ? 's' : '') + (bal.appareils > 1 ? ' over ' + bal.appareils + ' devices' : '') + ': a program that goes around the network (in "Ignored").' : ' ' + phraseBalayage(ip) + ' (in "Ignored").') : '';
  if (!enEnr) {
    if (actions.length) {
      const a = actions[0];
      const quoi = FICHE.cote === 'src' ? nom + ' tries to reach: ' + titrePort(a) + ' (' + versOu(a) + ')' : nomDe(a.autre) + ' tries to reach ' + nom + ': ' + titrePort(a);
      h += `<div class="rep2 or"><i class="fa-solid fa-triangle-exclamation gros2" aria-hidden="true"></i>
        <div><h2>${actions.length} thing${actions.length > 1 ? 's' : ''} to check${nGrp(actions) < actions.length ? ' (' + nGrp(actions) + ' line' + (nGrp(actions) > 1 ? 's' : '') + ')' : ''}</h2><p>${esc(quoi + '.' + (actions.length > 1 ? ' And ' + (actions.length - 1) + ' other' + (actions.length > 2 ? 's' : '') + '.' : ' Everything else is normal.') + phraseBal + phraseDnsbl() + phraseSnort())}</p></div>
        <button type="button" class="btn2 or" id="que-faire">What to do?</button></div>`;
    } else {
      h += `<div class="rep2 ve"><i class="fa-solid fa-circle-check gros2" aria-hidden="true"></i>
        <div><h2>Nothing to fix</h2><p>${esc((rows.length ? 'Everything pfSense blocks ' + (FICHE.cote === 'src' ? 'for ' + nom : 'to ' + nom) + ' ' + quand + ' is normal.' : (FICHE.cote === 'src' ? 'pfSense blocks nothing for ' + nom : 'Nobody was blocked trying to reach ' + nom) + ' ' + quand + '.') + phraseBal + phraseDnsbl() + phraseSnort())}</p></div></div>`;
    }
  }

  // Find what blocks (recording)
  h += `<div class="enr" id="enr">${enrInterieur(ip)}</div>`;

  if (enEnr) { f.innerHTML = h; brancherFiche(ip); return; }

  // One section per source: the firewall (To look at, Normal, Ignored), then pfBlockerNG, then Snort
  const normaux = rows.filter(NORMAL), ignores = rows.filter(IGNORE);
  const pli = (cle2, couleur, txt, liste) => {
    if (!liste.length) return '';
    const ouvert = FICHE.ouverts.has(cle2), ports = new Set(liste.map((r) => r.proto + r.dport)).size, refus = liste.reduce((a, r) => a + r.n, 0);
    return `<div class="pli2${ouvert ? ' ouvert' : ''}" data-pli="${cle2}" tabindex="0" role="button" aria-expanded="${ouvert}"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i><span class="pt2" style="background:${couleur}"></span>${txt}<span class="n2">${ports} port${ports > 1 ? 's' : ''} · ${nb(refus)} refusal${refus > 1 ? 's' : ''}</span></div>` + (ouvert ? lignesSection(liste, ip) : '');
  };
  {
    const ouvPf = srcOuvert('pf', actions.length > 0, true), refusPf = rows.reduce((a, r) => a + r.n, 0), nl = nGrp(rows);
    const resume = rows.length ? (actions.length ? actions.length + ' to look at · ' : '') + nl + ' line' + (nl > 1 ? 's' : '') + ' · ' + nb(refusPf) + ' refusals' : 'nothing blocked';
    h += `<div class="sec2 src2"><div class="pli2 hsrc${ouvPf ? ' ouvert' : ''}" data-pli="pf" data-src="1" tabindex="0" role="button" aria-expanded="${ouvPf}"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i><span class="pt2" style="background:#5cb8ff"></span>pfSense firewall<span class="n2">${resume}</span></div>`;
    if (ouvPf) {
      if (!rows.length) h += `<div class="vide2">The firewall blocked nothing ${FICHE.cote === 'src' ? 'for' : 'to'} ${esc(nom)} ${quand}.</div>`;
      if (actions.length) h += `<div class="tit2">TO LOOK AT</div>${lignesSection(actions, ip)}`;
      h += pli('normal', '#5cb8ff', 'Normal: protected by pfSense', normaux) + pli('ignore', '#aab6c9', 'Ignored: scans, searches and noise', ignores);
    }
    h += '</div>';
  }
  h += sectionDnsbl(ip);
  h += sectionSnort(ip);

  h += `<div class="source2">${esc(sourceFiche())}</div>`;
  h += `<details class="info"><summary>How the verdict is decided (fixed rules, no AI)</summary><ul>
    <li><b style="color:#2ee6a0">Probably legitimate</b>: known service, at least ${LEGIT_MIN} refusals, in at least ${LEGIT_TRANCHES} time slots. An app that retries is an app that needs it. Never for an administration port.</li>
    <li><b style="color:#ff9f1c">To check</b>: unknown port, administration port, or too few refusals to conclude.</li>
    <li><b style="color:#3fd0c9">Expected (profile)</b>: the type of the device is recognized by the n8n workflow, and this refusal is part of its profile. Nothing to open.</li>
    <li><b style="color:#b6f36b">Fixed (pfSense rule)</b>: a Pass rule covers this refusal and there was no refusal since it was created.</li>
    <li><b style="color:#5cb8ff">Protected</b>: wanted block (encrypted DNS 853, DNS to the internet, administration of pfSense, pfSense port without a service).</li>
    <li><b style="color:#ff4fd8">Scan</b>: the device goes around the network (${BAL_PORTS} ports or ${BAL_APPAREILS} devices and more).</li>
    <li><b style="color:#c9d6ff">Noise</b>: answers, local network announcements, broadcast, ping, temporary ports.</li>
  </ul></details>`;
  f.innerHTML = h;
  brancherFiche(ip, actions);
}
function brancherFiche(ip, actions) {
  const f = $('fiche');
  brancherRetour(); brancherOnglets(); brancherEnr();
  const qf = $('que-faire');
  if (qf && actions && actions.length) qf.onclick = () => { FICHE.choix = FICHE.choix || {}; FICHE.choix.pf = true; FICHE.choisi = cle(actions[0]); dessinerFiche(); const el = f.querySelector('.lf2.ouvert'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  f.querySelectorAll('.lf2').forEach((d) => {
    const go = () => {
      const k = d.dataset.k;
      if (k.startsWith('g|')) { if (FICHE.ouverts.has(k)) FICHE.ouverts.delete(k); else FICHE.ouverts.add(k); }
      else FICHE.choisi = FICHE.choisi === k ? null : k;
      dessinerFiche();
    };
    d.onclick = go; d.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });
  f.querySelectorAll('.pli2').forEach((d) => {
    const go = () => { const k = d.dataset.pli; if (d.dataset.src) choisirSection(k, !d.classList.contains('ouvert')); else if (FICHE.ouverts.has(k)) FICHE.ouverts.delete(k); else FICHE.ouverts.add(k); dessinerFiche(); };
    d.onclick = go; d.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });
  f.querySelectorAll('.det2 .copier').forEach((b) => b.onclick = (e) => { e.stopPropagation(); copier(b); });
  f.querySelectorAll('.det2').forEach((d) => { d.onclick = (e) => e.stopPropagation(); });
}
function brancherOnglets() {
  $('fiche').querySelectorAll('.ong').forEach((b) => {
    const go = () => { if ((FICHE.cote === 'src') === (b.dataset.cote === 'src')) return; FICHE.cote = b.dataset.cote; FICHE.choisi = null; dessinerFiche(); };
    b.onclick = go; b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });
}

// ---- "Something does not work?" mode (v2026.12.21-18): record the refusals of a device for a short time ----
const ENR_DUREES = [[30000, '30 s'], [60000, '1 min'], [180000, '3 min']], ENR_PAS = 5000;   // v2026.12.21-20
const ENR = { ip: null, etat: 'pret', debut: 0, fin: 0, rows: [], dns: [], sn: [], choisi: null, err: '', minuteur: null };
function enrDemarrer(ip, duree) {
  enrArreter(true);
  Object.assign(ENR, { ip, etat: 'enr', duree, debut: Date.now(), fin: Date.now() + duree, rows: [], dns: [], sn: [], choisi: null, err: '' });
  enrLire(); ENR.minuteur = setInterval(enrLire, ENR_PAS); dessinerFiche();   // the curve and the table of the period hide
}
function enrArreter(silence) {
  if (ENR.minuteur) clearInterval(ENR.minuteur); ENR.minuteur = null;
  if (ENR.etat === 'enr') { ENR.etat = 'fini'; ENR.fin = Math.min(ENR.fin, Date.now()); if (!silence) { setTimeout(enrLire, 12000); dessinerFiche(); } }   // the table of the period comes back
}
async function enrLire() {
  const ip = ENR.ip; if (!ip) return;
  const maintenant = Date.now();
  if (ENR.etat === 'enr' && maintenant >= ENR.fin) { enrArreter(); return; }
  let res;
  // pfBlockerNG DNSBL during the recording: no effect if the lines are not in Loki yet
  lokiPlage(DNSBL_REQ + ' |= ",' + ip + ',"', ENR.debut - 5000, Math.max(maintenant, ENR.fin + 20000), null, 1000).then((rd) => {
    if (ENR.ip !== ip) return;
    const par = {};
    (rd || []).forEach((st) => (st.values || []).forEach((v) => {
      const t = +v[0] / 1e6; if (t < ENR.debut || t > ENR.fin + 15000) return;
      const m = String(v[1]).match(/DNSBL[^,]*,[^,]*,([^,]*),([^,]*),[^,]*,[^,]*,([^,]*),[^,]*,([^,]*)/); if (!m || m[2] !== ip) return;
      const x = par[m[1]] || (par[m[1]] = { d: m[1], n: 0, premier: t, liste: m[4] || '', groupe: m[3] || '' });
      x.n++; x.premier = Math.min(x.premier, t);
    }));
    const avant = (ENR.dns || []).length; ENR.dns = Object.values(par).sort((a, b) => a.premier - b.premier);
    if (ENR.dns.length !== avant) enrRedessiner();
  }).catch(() => {});
  // Snort during the recording
  lokiPlage(SNORT_REQ + ' |= "' + ip + '"', ENR.debut - 5000, Math.max(maintenant, ENR.fin + 20000), null, 500).then((rs) => {
    if (ENR.ip !== ip) return;
    const par = {}, RE_SN = /\[(\d+):(\d+):\d+\]\s+(.*?)\s+(?:\[Classification: ([^\]]*)\]\s+)?\[Priority: (\d)\]\s+\{(\w+)\}\s+([0-9.]+)(?::(\d+))?\s+->\s+([0-9.]+)(?::(\d+))?/;
    (rs || []).forEach((st) => (st.values || []).forEach((v) => {
      const t = +v[0] / 1e6; if (t < ENR.debut || t > ENR.fin + 15000) return;
      const m = String(v[1]).match(RE_SN); if (!m) return;
      const cote = m[7] === ip ? 'src' : m[9] === ip ? 'dst' : ''; if (!cote) return;
      const autre = cote === 'src' ? m[9] : m[7], kk = [m[1], m[2], cote, autre, m[10] || ''].join('|');
      const x = par[kk] || (par[kk] = { gid: m[1], sid: m[2], msg: m[3], classe: m[4] || '', prio: +m[5], proto: m[6].toLowerCase(), cote, autre, autre_nom: nomDe(autre) !== autre ? nomDe(autre) : '', port: m[10] || '', n: 0, premier: t });
      x.n++; x.premier = Math.min(x.premier, t);
    }));
    const avant = (ENR.sn || []).length; ENR.sn = Object.values(par).sort((a, b) => a.premier - b.premier);
    if (ENR.sn.length !== avant) enrRedessiner();
  }).catch(() => {});
  try { res = await lokiPlage(FL + ' |= ",' + ip + ',"' + RE + INT + VRAI, ENR.debut - 5000, Math.max(maintenant, ENR.fin + 20000), null, 3000); ENR.err = ''; }
  catch (e) { ENR.err = 'Loki reading impossible (' + String(e && e.message || e).slice(0, 80) + ')'; enrRedessiner(); return; }
  if (ENR.ip !== ip) return;
  const rx = /^(?:[^,]*,){3}([^,]*),([^,]*),[^,]*,[^,]*,([^,]*),4,(?:[^,]*,){7}([^,]*),[^,]*,([^,]*),([^,]*),([^,]*),([^,]*)/;
  const parCle = {};
  res.forEach((st) => st.values.forEach((v) => {
    const t = +v[0] / 1e6; if (t < ENR.debut || t > ENR.fin + 15000) return;
    const m = String(v[1]).match(rx); if (!m) return;
    const l = { trk: m[1], iface: m[2], proto: m[4], src: m[5], dst: m[6], sport: m[7], dport: m[8] }; sansPortIcmp(l);
    const cote = l.src === ip ? 'src' : (l.dst === ip ? 'dst' : ''); if (!cote) return;
    const sn = cote === 'src' ? sens(l) : 'vl';
    const autre = cote === 'src' ? (sn === 'out' ? 'Internet' : l.dst) : l.src;
    const k = [cote, l.iface, l.proto, autre, l.dport].join('|');
    const r = parCle[k] || (parCle[k] = { enr: true, cote, iface: l.iface, trk: l.trk, proto: l.proto, dport: l.dport, autre, sens: sn, b: null, n: 0, premier: t, dernierEnr: t, sports: new Set(), rsp: '' });
    r.n++; r.premier = Math.min(r.premier, t); r.dernierEnr = Math.max(r.dernierEnr, t);
    if (l.sport) r.sports.add(l.sport);
    if (SPORTS_REPONSE.includes(l.sport)) r.rsp = l.sport;
  }));
  ENR.rows = Object.values(parCle).map((r) => {
    r.rafale = r.sports.size >= RAFALE_PORTS;
    // same line known by the workflow (view of the card): take its verdict, its reason and its rule
    const w = (FICHE.ip === ip ? FICHE.rows : []).find((x) => x.classe && x.cote === r.cote && x.proto === r.proto && String(x.dport) === String(r.dport) && (x.autre === r.autre || (r.autre === 'Internet' && x.sens === 'out')));
    if (w) Object.assign(r, { classe: w.classe, raison: w.raison, profil: w.profil, regle_pf: w.regle_pf });
    r.v = verdict(r, ip);
    return r;
  }).sort((a, b) => VERDICTS[a.v].o - VERDICTS[b.v].o || a.premier - b.premier);
  enrRedessiner();
}
// "Find what blocks" (the "Something does not work?" mode of v2026.12.21-18, simpler)
function enrInterieur(ip) {
  const nom = nomDe(ip), hm = (t) => { const d = new Date(t); return deux(d.getHours()) + ':' + deux(d.getMinutes()); };
  const autres = (d) => ENR_DUREES.filter(([x]) => x !== d).map(([x, t]) => `<button type="button" class="lien2" data-duree="${x}">${t}</button>`).join(' ');
  if (ENR.ip !== ip || ENR.etat === 'pret') return `<div class="tr2"><i class="fa-solid fa-gamepad ic3" aria-hidden="true"></i>
      <div><b>An app or a game does not work on ${esc(nom)}?</b><small>Tap the button, then open your app or your game right away: the page shows you only what pfSense, pfBlockerNG and Snort see during this time.</small></div>
      <div class="go2"><button type="button" class="btn2 cy" data-duree="60000"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i> Find what blocks</button><span>1 minute · or ${autres(60000)}</span></div></div>`;
  let h;
  if (ENR.etat === 'enr') h = `<div class="tr2 ro"><span class="enr-point"></span>
      <div><b>Open your app or your game now… <span id="enr-reste">${esc(dans(ENR.fin - Date.now()))} left</span></b><small>The page notes everything pfSense and pfBlockerNG block, and what Snort notices, for ${esc(nom)}. As soon as you see the line you care about, tap "Stop": it stays.</small></div>
      <div class="go2"><button type="button" class="btn2 gr" id="enr-stop">Stop</button></div></div>`;
  else {
    // The answer right away (v2026.12.23-2): green "nothing to unblock", orange "N things to unblock"
    const nD = (ENR.dns || []).length + (ENR.sn || []).filter((x) => x.cote === FICHE.cote).length, nA = ENR.rows.filter(ACTION).length + nD, nT = ENR.rows.length + nD, s2 = (n) => n > 1 ? 's' : '';
    const coul = nA ? 'or' : 've', ic = nA ? 'fa-triangle-exclamation' : 'fa-circle-check';
    const titre = !nT ? 'Done: nothing blocked' : nA ? 'Done: ' + nA + ' thing' + s2(nA) + ' to unblock' : 'Done: nothing to unblock';
    const sous = !nT ? 'pfSense blocked nothing' : nA ? nT + ' thing' + s2(nT) + ' blocked, ' + nA + ' to look at, below' : nT + ' thing' + s2(nT) + ' blocked, ' + (nT > 1 ? 'all normal' : 'normal');
    h = `<div class="tr2 fin ${coul}"><i class="fa-solid ${ic} ic3" aria-hidden="true"></i>
      <div><b>${titre}</b><small>${esc(sous)} · from ${esc(hm(ENR.debut))} to ${esc(hm(ENR.fin))}.</small></div>
      <div class="go2"><button type="button" class="btn2 cy" data-duree="${ENR.duree || 60000}">Recommencer</button><button type="button" class="btn2 gr" id="enr-fermer">Close</button></div></div>`;
  }
  if (ENR.err) h += `<div class="alerte">${esc(ENR.err)}</div>`;
  const lignesE = ENR.rows.filter((r) => (FICHE.cote === 'src') === (r.cote === 'src'));
  const autresE = ENR.rows.length - lignesE.length;
  if (FICHE.cote === 'src' && (ENR.dns || []).length) {
    h += '<div class="sec2 ro"><div class="tit2">BLOCKED BY <span style="text-transform:none">pfBlockerNG</span> DURING THIS TIME (DOMAIN NAMES)</div>';
    ENR.dns.forEach((x) => {
      const k = 'e|d|' + x.d, ouvert = ENR.choisi === k;
      h += ligneDnsbl(x, false, true).replace('data-k="' + esc('d|' + x.d) + '"', 'data-k="' + esc(k) + '"').replace('class="lf2', 'class="lf2 le2' + (ouvert ? ' ouvert' : ''));
      if (ouvert) h += `<div class="det2">${dnsblDetail(x, k)}</div>`;
    });
    h += '</div>';
  }
  const snE = (ENR.sn || []).filter((x) => x.cote === FICHE.cote);
  if (snE.length) {
    h += '<div class="sec2 ro"><div class="tit2">SNORT ALERTS DURING THIS TIME</div>';
    snE.forEach((x) => { h += ligneSnort(x, ip, true); });
    h += '</div>';
  }
  if (!lignesE.length && (((ENR.dns || []).length && FICHE.cote === 'src') || snE.length)) {
    h += `<p class="vide">The pfSense firewall blocked nothing during this time: only what is above.</p>`;
  } else if (!lignesE.length) {
    h += `<p class="vide">${ENR.etat === 'enr' ? 'Nothing blocked yet. A refusal shows up here 5 to 15 seconds later.' : 'Nothing was blocked during this time: if the game or the app did not work, the problem is not pfSense (or it tried nothing: start again while using it).'}</p>`;
  } else {
    h += '<div class="sec2 ro"><div class="tit2">BLOCKED DURING THIS TIME</div>';
    lignesE.forEach((r) => {
      const x = VERDICTS[r.v], k = 'e|' + cle(r), ouvert = ENR.choisi === k;
      const port = r.proto === 'icmp' ? 'ICMP' : r.proto.toUpperCase() + ' ' + r.dport;
      h += `<div class="lf2 le2${ouvert ? ' ouvert' : ''}" data-k="${esc(k)}" tabindex="0" role="button" aria-expanded="${ouvert}">
        <span class="pt2" style="background:${x.c};box-shadow:0 0 10px ${x.c}"></span>
        <div class="t2"><b>${esc(titrePort(r))}</b><small>${esc(versOu(r))} · ${nb(r.n)} times since ${esc(hms(r.premier))} · ${esc(port)}</small></div>
        <span class="pill2" style="color:${x.c};border-color:${x.c};background:${x.c}1a">${x.t}</span><i class="fa-solid fa-chevron-down fl2" aria-hidden="true"></i></div>`;
      if (ouvert) h += `<div class="det2">${detailFiche(r, ip, r.v)}</div>`;
    });
    h += '</div>';
  }
  if (autresE) h += `<p class="vide">And ${autresE} on the other side (${FICHE.cote === 'src' ? 'IN' : 'OUT'}).</p>`;
  return h;
}
function enrRedessiner() {
  const z = $('enr'); if (!z || !FICHE.ip) return;
  z.innerHTML = enrInterieur(FICHE.ip); brancherEnr();
}
function brancherEnr() {
  const z = $('enr'); if (!z) return;
  z.querySelectorAll('[data-duree]').forEach((b) => { b.onclick = () => enrDemarrer(FICHE.ip, +b.dataset.duree); });
  const st = $('enr-stop'); if (st) st.onclick = () => enrArreter();
  const fe = $('enr-fermer'); if (fe) fe.onclick = () => { enrArreter(true); ENR.ip = null; ENR.etat = 'pret'; dessinerFiche(); };
  z.querySelectorAll('.le2').forEach((d) => {
    const go2 = () => { ENR.choisi = ENR.choisi === d.dataset.k ? null : d.dataset.k; enrRedessiner(); };
    d.onclick = go2; d.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go2(); } };
  });
  z.querySelectorAll('.det2').forEach((d) => { d.onclick = (e) => e.stopPropagation(); });
  z.querySelectorAll('.copier').forEach((b) => b.onclick = (e) => { e.stopPropagation(); copier(b); });
}
function copier(b) {
  const el = $(b.dataset.cible), texte = el.textContent;
  const ok = () => { b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = 'Copy the text'; }, 1600); };
  const secours = () => {
    try { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); if (document.execCommand('copy')) ok(); else b.textContent = 'Text selected: copy it'; }
    catch (e) { b.textContent = 'Text selected: copy it'; }
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(texte).then(ok, secours); else secours();
}

// ---- navigation: the device is in the address (?appareil=IP), the Back button goes back to the tree ----
function ipDeAdresse() { const p = new URLSearchParams(location.search).get('appareil'); return ipValide(p) ? p : null; }
function brancherRetour() { const b = $('retour'); if (b) b.onclick = retour; }
function retour() {
  enrArreter(true); ENR.ip = null; ENR.etat = 'pret';
  if (history.state && history.state.depuisArbre) history.back();
  else { history.replaceState(null, '', location.pathname); montrer(null); }
}
function chercherAppareil(ip) {
  if (!ipValide(ip)) return;
  history.pushState({ appareil: ip, depuisArbre: true }, '', location.pathname + '?appareil=' + ip);
  montrer(ip);
}
async function montrer(ip) {
  const f = $('fiche'), a = $('vue-arbre');
  if (!ip) { FICHE.ip = null; FICHE.jeton++; f.hidden = true; a.hidden = false; $('b-int').hidden = false; return; }
  if (FICHE.ip !== ip) { FICHE.choisi = null; FICHE.cote = 'src'; FICHE.ouverts = new Set(); FICHE.choix = {}; FICHE.autoIn = true; }
  FICHE.ip = ip; a.hidden = true; f.hidden = false; $('b-int').hidden = true;
  f.innerHTML = `<div class="pan fhaut"><button type="button" class="pil retour" id="retour"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> All devices</button><div class="id"><b>${esc(nomDe(ip))}</b><span>${esc(ip)} · reading…</span></div></div>`;
  brancherRetour();
  HOTE.scrollIntoView({ block: 'start' });
  if (await chargerFiche(ip) && FICHE.ip === ip) {
    // When the card opens: open it on the side (OUT or IN) where something is "to check";
    // otherwise the side that has lines (OUT first). A camera targeted by an attempt "to check" opens on IN,
    // a device that only others try to reach opens on IN; changing the tab stays free
    if (FICHE.autoIn) {
      FICHE.autoIn = false;
      const vv = (r) => { if (r.v == null) r.v = verdict(r, ip); return r; };
      const out = FICHE.rows.filter((r) => r.cote === 'src').map(vv);
      const inn = FICHE.rows.filter((r) => r.cote !== 'src').map(vv);
      const outAct = out.some(ACTION) || (FICHE.dnsbl || []).length || (FICHE.snort || []).some((x) => x.cote === 'src' && (per === '1h' ? x.n1 > 0 : x.n > 0));
      const inAct = inn.some(ACTION) || (FICHE.snort || []).some((x) => x.cote === 'dst' && (per === '1h' ? x.n1 > 0 : x.n > 0));
      FICHE.cote = outAct ? 'src' : inAct ? 'dst' : out.length ? 'src' : inn.length ? 'dst' : 'src';
    }
    dessinerFiche();
  }
}
window.addEventListener('popstate', () => montrer(ipDeAdresse()));

// ---- shots: replay the last 15 minutes, otherwise the refusals of the period ----
let file = [], pos = 0;
function prochainTir() {
  if (document.hidden || FICHE.ip) return;
  if (pos >= file.length) {
    const depuis = per === '1h' ? Date.now() - ARBRE_5M : 0;   // 1 hour view: only the refusals of the last 5 minutes
    file = ETAT.evts.filter((e) => e.t >= depuis).slice(0, 60).reverse();
    if (!file.length) file = lignesArbre().slice().sort((a, b) => b.n - a.n).slice(0, 12);
    pos = 0;
  }
  const l = file[pos++]; if (l && (POS[l.src] || l.sens === 'in')) tir(l);
}

// ---- header, alerts, start ----
function etat() {
  const s = document.getElementById('status'), sp = s.querySelector('span');
  const nbErr = ETAT.erreurs.length;
  s.className = 'online' + (nbErr ? ' degraded' : '');
  sp.textContent = nbErr ? 'Partial data' : 'Data up to date';
  $('alerts').innerHTML = nbErr ? '<div class="alerte">Reading partly impossible: ' + esc(ETAT.erreurs.join(' · ')) + '</div>' : '';
  document.getElementById('updated').textContent = 'Read from Loki at ' + hms(Date.now()) + ' · ' + nb(ETAT.lignes.length) + ' device, destination and port combinations · names: pfSense DHCP leases and the NOMS list';
}
// Countdown of the readings (v2026.12.21-17): the page reads Loki again every 2 minutes; the workflow runs every 5 minutes
const PAS_PAGE = 120000;
let enScan = false;   // Scan in progress (Scan button)
async function majN8n() {
  try { const r = await fetch(URL_N8N + (per === '1h' ? '?periode=1h' : ''), { cache: 'no-store' }); const d = await r.json(); ETAT.n8nMaj = d && d.ok ? Date.parse(d.maj) : 0; ETAT.n8nApp = d && d.ok && Array.isArray(d.appareils) ? d.appareils : null; } catch (e) { ETAT.n8nMaj = 0; ETAT.n8nApp = null; }
}
function dans(ms) { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + deux(s % 60) + ' s'; }
function afficherCompte() {
  const hm = (t) => { const d = new Date(t); return deux(d.getHours()) + ':' + deux(d.getMinutes()); };
  const c = $('compte');
  if (c && ETAT.luA) {
    let t = per === '1h' && ETAT.arbreA
      ? 'Tree: refusals of the last 5 minutes (a refusal stays 5 min after its last pass) · read at ' + hm(ETAT.arbreA)
      : 'Tree read in Loki at ' + hm(ETAT.luA);
    if (ETAT.n8nMaj) { const p = ETAT.n8nMaj + PAS_N8N * 60000 - Date.now(); t += ' · n8n workflow: updated at ' + hm(ETAT.n8nMaj) + ', next run ' + (p > 0 ? 'in ' + dans(p) : 'any moment'); }
    c.textContent = t;
    const am = $('arb-maj'); if (am) am.textContent = ' · read at ' + hm(per === '1h' && ETAT.arbreA ? ETAT.arbreA : ETAT.luA);
  }
  // Time before the next reading, in the Scan button (v2026.12.22-4)
  const bs = $('b-scan');
  if (bs && !enScan && ETAT.luA) {
    const prochaine = per === '1h' && ETAT.arbreA ? ETAT.arbreA + PAS_ARBRE : ETAT.luA + PAS_PAGE;
    const r = Math.max(0, Math.round((prochaine - Date.now()) / 1000));
    bs.querySelector('span').textContent = 'Scan · ' + Math.floor(r / 60) + ':' + deux(r % 60);
    bs.title = 'Read the refusals from Loki right now (otherwise: next reading in ' + dans(prochaine - Date.now()) + ')';
  }
  const sf = OMBRE.querySelector('#fiche .source'); if (sf && FICHE.ip) sf.textContent = sourceFiche();
  const er = $('enr-reste'); if (er && ENR.etat === 'enr') er.textContent = dans(ENR.fin - Date.now());
}
async function tout() {
  ETAT.luA = Date.now(); const pN8n = majN8n().then(afficherCompte);
  await charger(); await chargerJournal(); await pN8n;
  if (per === '1h') await chargerArbre5(); else ETAT.lignes5 = null;
  trouverBalayages(); dessinerBalayages();
  await chargerVerdicts();
  dessinerArbre(); dessinerKpis(); dessinerTop(); dessinerJournal(); dessinerApps(); etat();
  const df = OMBRE.querySelector('.defile'); if (df && df.scrollWidth > df.clientWidth && !df.dataset.centre) { df.scrollLeft = (df.scrollWidth - df.clientWidth) / 2; df.dataset.centre = '1'; }
  if ($('q').value) chercherPort($('q').value);
  if (FICHE.ip) { const ip = FICHE.ip; if (await chargerFiche(ip) && FICHE.ip === ip) dessinerFiche(); }
}
// Automatic readings planned again after each reading (v2026.12.22-3): the page every 2 minutes, the tree of the 1 hour view every minute
let minPage = 0, minArbre = 0;
function planifier() {
  clearTimeout(minPage); clearTimeout(minArbre);
  minPage = setTimeout(async () => { await tout(); planifier(); }, PAS_PAGE);
  const boucleArbre = () => { minArbre = setTimeout(async () => { await majArbre(); boucleArbre(); }, PAS_ARBRE); };
  boucleArbre();
}
// Scan button: reads Loki again right away
$('b-scan').onclick = async () => {
  if (enScan) return;
  enScan = true;
  const b = $('b-scan'); b.setAttribute('aria-busy', 'true'); b.querySelector('span').textContent = 'Scan…';
  try { await tout(); } finally {
    planifier();
    b.removeAttribute('aria-busy'); b.querySelector('span').textContent = 'Scan';
    enScan = false;
  }
};
OMBRE.querySelectorAll('[data-per]').forEach((b) => b.onclick = () => {
  per = b.dataset.per;
  OMBRE.querySelectorAll('[data-per]').forEach((x) => { x.classList.toggle('actif', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
  tout().then(planifier);
});
$('b-int').onclick = () => { avecInternet = !avecInternet; $('b-int').setAttribute('aria-pressed', avecInternet ? 'true' : 'false'); dessinerTop(); if ($('q').value) chercherPort($('q').value); };
$('go').onclick = () => chercherPort($('q').value);
// Legend and explanation of the tree under a button
if ($('b-leg') && $('leg-zone')) $('b-leg').onclick = () => { const z = $('leg-zone'), o = z.hidden; z.hidden = !o; $('b-leg').setAttribute('aria-expanded', o ? 'true' : 'false'); };
$('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') chercherPort($('q').value); });

(async () => {
  await chargerNoms();
  await tout();
  if (ipDeAdresse()) montrer(ipDeAdresse());
  planifier();
  if (!reduit) setInterval(prochainTir, 2400);
  setInterval(afficherCompte, 1000);
})();
