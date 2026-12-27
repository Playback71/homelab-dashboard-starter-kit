MY HOMELAB - DASHBOARD EXAMPLE (web pages)
==========================================
Version: v2026.12.27-1

These are the real dashboard pages of the MY HOMELAB project, translated to English.
Use them as a BASE or as an EXAMPLE of the look (dark theme, neon cyan, cards).
They were written for one specific homelab: some cards will show "unavailable" until you
point them to your own devices, and some cards you will simply delete.
The easiest way to adapt them: give the files to Claude, one page at a time, with your device list.


WHAT IS IN THIS FOLDER
----------------------
  index.html           Home: TrueNAS and Synology (CPU, RAM, temperature, network, storage,
                       disks, backups), NOC summary, deadlines, restore tests, external access
  supervision.html     NOC: UniFi CloudKey and UNVR, Home Assistant, Nextcloud, rack temperature
                       (tap the card for a 1, 3 or 7 day history in bars), ping Google and LAN,
                       Ollama PC (GPU, loaded and installed models)
  reseau.html          Network: Internet diagnosis chain (switches, firewall, modem, ISP, VPN),
                       30-day outage log, network map with the Uptime Kuma history of each device;
                       tap a device card to see its history over 1, 3, 7 or 30 days (one bar per hour,
                       read from the outage log)
  journal.html         Morning report written by the local AI (n8n), "Run the Workflow" button,
                       recent activity (Kuma + Proxmox), Synology containers
  pfsense.html         pfSense: system, NVMe disk, gateways, interfaces, services,
                       firewall and Snort statistics read from Loki, attempts to watch;
                       tap the WAN blocks, SYN scans or Snort alerts card for its history
                       (1, 3, 7 or 30 days, read from Loki through /loki-api/, with a
                       comparison against the period before)
  menaces.html         Live threats (new page, v2026.12.20-1): 5 number cards with a smooth curve and a
                       trend (blocked attempts, blocked connections, different IPs and critical alerts
                       read from Loki; countries detected from n8n), a see-through 3D globe in the
                       middle (every connection pfSense blocks on the WAN and every Snort alert from
                       the internet, as an arc from the attacker's location to the house; the last 15
                       minutes replayed as animated shots; drag to turn it, tap a point for the IP
                       card), Threat details, Attack types, Top countries with a 2D map, Network
                       activity (24 h), a status bar (pfSense, Snort, pfBlockerNG) and a critical
                       alert banner; tabs 1 hour and 24 hours; 3D view switch (flat map); tap a card
                       for its history over 1, 3, 7 or 30 days. Kept from the previous page: threat
                       level LOW / MEDIUM / HIGH set by fixed rules in n8n (button in the header, with
                       its reasons), display mode, late replies switch (hidden by default), labels
                       and types from the n8n node "Etiqueter menaces" (real attempts, Sensitive port,
                       Same provider, research scanners in purple), lists Feed, Most active IPs (with
                       filters) and Admin ports (24 h), info windows. Data: workflow "Carte des
                       menaces" through /carte-menaces/ (Etiqueter menaces and Lire carte v2026.12.20-1
                       or newer for the hourly history), Loki through /loki-api/, workflow "Trafic WAN"
                       through /trafic-wan/ (optional: without it the Network activity panel says
                       so), pfSense API through /pfs-api/ ; settings at the top of the script:
                       WAN_INTERFACE (igc3 by default), HOME, LOCALE, OCEAN_OPACITE ; world map and
                       libraries stored in the site (data/world-110m.json, js/lib/d3.v7.min.js,
                       js/lib/topojson-client.min.js); fonts: Font Awesome and Barlow Semi
                       Condensed, served by your web server (font-awesome/ and polices/)
  proxmox.html         Proxmox: nodes, disks health, backups, VMs and containers, latest operations
  documentation.html   Documents list (/documents/ folder; its sub-folders are shown as collapsible
                       sections, up to 3 levels) and the version log (VERSIONS.txt)

  font-awesome/        Font Awesome Free 6.7.2 (icons) and polices/ (Fontsource fonts, SIL OFL): served by
                       your own web server since v2026.12.26-2, so the pages never wait for cdnjs or Google
                       Fonts when Internet or the VPN is down. Copy both folders with the pages.
  analyse.html         Packet Analysis (optional, advanced): type one IP, the firewall captures it for
                       30 or 60 s, 9 fixed rules give a verdict, with the contacted domains, the top
                       outgoing destinations (owner/ASN), Stop, Download the .cap and Open in Wireshark.
                       In the 4 styles since v2026.12.27-1: analyse.html (classic, code in js/analyse.js,
                       Aurora and Light built from it) and analyse-neon.html (made by hand, its own code).
                       Install: tools/analyse/README_ANALYSE.txt

  *-aurora.html        the same 8 pages in the Aurora style   (built by scripts/make_style.py)
  *-light.html         the same 8 pages in the Light style    (built by scripts/make_style.py)

  css/style.css                         the classic theme
  css/aurora.css, css/light.css         the two extra styles
  js/                                   shared scripts (clock, auto zoom, cards of the home page)
  js/aurora.js, js/light.js             additions of each style (date, links, colour adapter of Light)
  js/fit-page-aurora.js, js/fit-page-light.js   fit-to-screen of each style (10 % larger)
  js/style-switch.js                    "Aurora" and "Light" buttons in the top bar of the classic pages
  scripts/make_style.py                 builds the Aurora and Light pages from the classic pages
  images/background.jpg                 background image (replace it with yours if you like)
  echeances.json                        deadlines and restore tests, EDITED BY HAND (example)
  sante-truenas.json, apps-updates.json example data files (normally written by scripts)
  nginx-example/default.conf            example Nginx config with all the relays


HOW IT WORKS
------------
The pages are plain HTML + JavaScript: no framework, no build step, no database.
Every few seconds, each page asks NGINX for data, on paths like /kuma-api/ or /pfs-api/.
Nginx RELAYS each path to the right device and adds the API key itself.
So the browser never sees a key, and the pages work the same on the local network
and through WireGuard from a phone.

  Browser  --->  Nginx (dashboard web server)  --->  Kuma, pfSense, Proxmox, Glances, n8n, Ollama...
                 keys live HERE, in default.conf

The relays used by the pages (see nginx-example/default.conf):
  /kuma-api/          Uptime Kuma public status page "homelab"   (every page)
  /glances-truenas/   Glances on the TrueNAS                      (index)
  /glances-syno/      Glances on the Synology                     (index, journal)
  /syno-status/       Synology health JSON file                   (index)
  /pfs-api/           pfSense REST API, status only               (pfsense, menaces, NOC cards)
  /pve/<node>/        Proxmox API, one per node                   (proxmox, journal)
  /unvr-api/          UniFi Protect cameras and alarm             (supervision)
  /gpu-api/           nvidia-smi as JSON on the Ollama PC         (supervision)
  /ollama-api/        Ollama, 3 read-only routes                  (supervision)
  /loki-api/          Loki, 2 read-only routes                    (pfsense, menaces)
  /rapport-matin/     n8n: latest morning report                  (journal)
  /lancer-scan        n8n: run the report now                     (journal)
  /n8n-tunnels/       n8n: tunnels and VPN status                 (index)
  /journal-pannes/    n8n: 30-day outage log                      (reseau)
  /carte-menaces/     n8n: threat map data and hourly history     (menaces)
  /trafic-wan/        n8n: WAN traffic history (Trafic WAN)       (menaces)
  /analyse-data/      analyse_service.py on the analysis host     (analyse, optional)
Home Assistant and Nextcloud are set on the Supervision page itself (Configuration box at the
bottom): URL and token stay in YOUR browser only (localStorage).


INSTALL
-------
1. Copy this folder to the web server folder, for example ~/dashboard/site
   (see INSTALL_EN.txt, step 5).
2. Copy nginx-example/default.conf to ~/dashboard/nginx/default.conf, change the addresses,
   put your keys where you see A_REMPLIR ("to fill in"), delete the blocks you do not need.
   Do not leave the nginx-example folder inside the site folder (the site is public on your network).
3. Restart:  docker restart dashboard-web
4. Open http://IP-OF-THE-MACHINE:8085 and look at each page. A card that says "unavailable"
   tells you which relay to check.
5. Create a folder "documents" in the site folder and put VERSIONS.txt in it
   (the Documentation page reads it).

After each change on a phone app (WebView), clear the app cache, or you will see the old page.


WHAT TO CHANGE FIRST
--------------------
- Uptime Kuma monitor IDs: in journal.html, reseau.html and supervision.html the cards use the
  monitor numbers of the original homelab (look for "ID" in the comments). Some monitors are
  found by NAME (pfSense, "NordVPN (tunnel)", "ISP (WAN)", "USW Pro Max-1"...). Rename them, or change the names in the code.
- The Internet diagnosis chain (reseau.html, const CHAINE): one entry per link, from the bottom
  (your switch) to the top (the Internet or your VPN). Keep only the links you have.
- The network map (reseau.html, rows 1 to 5): your own devices. In reseau-neon.html, the 5 boxes under the
  switches are your most important devices: edit their name, small line, icon and data-monitor (part of the
  Uptime Kuma monitor name) so each box shows the state of your own device.
- Thresholds: rack temperature 30 / 35 °C (supervision.html), disks and backups (js/sante.js),
  attempts to watch (pfsense.html, SURV). They must match the fixed rules of your n8n report.
- echeances.json: your own deadlines (domain, certificates) and restore tests.
- The navigation menu is the same block at the top of every page: change it once, copy it everywhere,
  then run scripts/make_style.py so the Aurora and Light pages follow.

Good to know:
- The JSON field names stay in French (etat = state, nom = name, disques = disks, taches = tasks,
  echeances = deadlines, restaurations = restore tests...), because the scripts and n8n
  workflows of the original homelab write them that way. The visible texts are in English.
- The morning report and the cause text of the outage log come from the n8n workflows, in the
  language of those workflows (French in the original). Change the texts in n8n if you want them in English.
- fit-page.js zooms the page out a little on a computer so it fits the screen without scrolling.
  Add ?fit=0 to the address to turn it off.


THE THREE STYLES (Classic, Aurora, Light)
-----------------------------------------
Every page exists in three styles, with the same data and the same scripts:
  Classic   index.html ...           dark NOC theme, neon cyan, menu at the top
  Aurora    index-aurora.html ...    dark frosted glass, moving auroras, side menu, text 10 % larger
  Light     index-light.html ...     white panels with a pale blue title band, side menu, text 10 % larger
Switch with one click: "Aurora" and "Light" buttons in the top bar of the classic pages, and links at the
bottom of the side menu in the other two. Each style opens the SAME page you are on.

Only ever edit the CLASSIC pages. Then rebuild the other two styles with one command:
    python3 ~/dashboard/site/scripts/make_style.py ~/dashboard/site all v2026.11.28-1
(use your own version number). The script copies each classic page, points its menu to the pages of the
same style, adds the style sheet and script, and removes the style buttons. A page you add later is
picked up if its name is in the PAGES list at the top of the script.

How each style works:
- Aurora only changes the look (css/aurora.css). Status colours written by the scripts stay as they are.
- Light also runs a small colour adapter (js/light.js): the scripts write colours meant for a black
  background (neon green, cyan, yellow, white text); on white, any colour that is too pale is replaced by a
  darker version of the same hue, dark backgrounds become white, neon status dots get a deeper colour, and
  SVG charts are adjusted. It follows the changes made by the scripts, and also works inside the morning
  report (iframe of the journal page).
- Both are 10 % larger than the classic pages: js/fit-page-aurora.js and js/fit-page-light.js fit the page
  to the screen, then add 10 %, and never go below 85 % (the page scrolls a little instead).
  To change the size: ECHELLE in those two files and in js/aurora.js / js/light.js, and --a-echelle /
  --c-echelle and the phone zoom in the CSS files.
- Don't want a style? Delete its pages, its css/js files, and the matching button in js/style-switch.js.

Text size of the classic pages: fit-page.js zooms a page out so it fits the screen, down to 70 %. On pages
with many cards you can stop it earlier with data-min on the script tag, as Supervision, Proxmox and pfSense
do:  <script src="./js/fit-page.js" data-min="0.85"></script>


SECURITY
--------
- Never put a key or a password in the HTML or JS files. Keys go in the Nginx config only.
- Do not expose the dashboard to the internet. Use WireGuard (VPN) for phone access.
- Relays to device APIs: GET only (limit_except GET) unless a button really needs POST.
- Never relay the whole Ollama API: it has no password. Only tags, ps and version.

----------------------------------------------------------------------
Built by Playback71 (MY HOMELAB project), with the help of Claude (Anthropic) - November 2026
