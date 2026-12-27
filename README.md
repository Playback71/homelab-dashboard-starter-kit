# Homelab Dashboard — Starter Kit

![License: MIT](https://img.shields.io/badge/license-MIT-00eaff)
![n8n](https://img.shields.io/badge/automation-n8n-ea4b71)
![Ollama](https://img.shields.io/badge/local%20AI-Ollama-ffffff)
![pfSense](https://img.shields.io/badge/firewall-pfSense-212121)
![Uptime Kuma](https://img.shields.io/badge/monitoring-Uptime%20Kuma-5cdd8b)

A home-built homelab dashboard plus a **morning report written by a local AI** that
diagnoses problems and proposes fixes you can copy-paste. This kit is the sanitized,
shareable base of my own setup: a dark NOC-style dashboard, an outage log, and the
n8n workflows behind the morning report.

<p align="center">
  <img src="screenshots/dashboard.png" alt="Main dashboard in the Neon style: live CPU, RAM, temperature, network, storage, disks and backups for each NAS, and the NOC cards (network, UPS, security, deadlines, restore test, external access)" width="100%">
</p>

<p align="center"><b><a href="https://claude.ai/artifact/UrTWWs2ZfZcS3ZK2A4ynHq">Take the full tour →</a></b> &nbsp;·&nbsp; firewall, AI report, GPU, outages, storage and the Android app on one page.</p>

## Four looks, one dashboard — Neon in the spotlight

<p align="center">
  <img src="screenshots/styles-others.png" alt="The same home page in the three other styles: Classic (dark NOC theme), Aurora (dark frosted glass) and Light (white)" width="100%">
</p>

The big screenshot at the top is **Neon**; the image just above shows the three other looks. Every page comes in four styles, with the **same data and the same scripts** — you switch with one click
(buttons in the top bar of the classic pages, links at the bottom of the side menu in the other three).
**Neon** is the newest and the most polished: glowing panels, big rings and numbers, and every page made
to fit one 1920×1080 screen.

| Style | Look | Pages |
|---|---|---|
| **Neon** | dark blue glass, glowing neon panels, side menu, each page fits one screen | `index-neon.html`… |
| **Classic** | dark NOC theme, neon cyan, menu at the top | `index.html`, `pfsense.html`… |
| **Aurora** | dark frosted glass, slowly moving auroras, side menu, text 10 % larger | `index-aurora.html`… |
| **Light** | white panels with a pale blue title band, side menu, text 10 % larger | `index-light.html`… |

You only ever edit the classic pages: `dashboard/scripts/make_style.py` rebuilds the Aurora and Light
pages (and the Neon journal) from them in one command. The other Neon pages are made by hand, and the
script never replaces them. The Light style even converts, on the fly, the neon colours the scripts
write for a black background (status colours stay meaningful: green, amber, red).

<details>
<summary>Full-size screenshots of each style</summary>

<p align="center"><img src="screenshots/style-neon.png" alt="Neon style" width="100%"><br><sub><b>Neon</b></sub></p>
<p align="center"><img src="screenshots/style-classic.png" alt="Classic style" width="100%"><br><sub><b>Classic</b></sub></p>
<p align="center"><img src="screenshots/style-aurora.png" alt="Aurora style" width="100%"><br><sub><b>Aurora</b></sub></p>
<p align="center"><img src="screenshots/style-light.png" alt="Light style" width="100%"><br><sub><b>Light</b></sub></p>

<sub>Style screenshots are taken from the pages of this kit with sample data (no real device, address or domain).</sub>
</details>

> **It's a recipe, not an installer.** You don't install this — you cook it, with Claude
> as your sous-chef. Bring your own ingredients (your hardware, your firewall, your NAS,
> your network), follow along at your own pace, and season it to taste. The result is
> *your* dashboard, not a copy of mine.

So treat it as a reference and a starting point, not a plug-and-play product. The easiest
way to adapt it is with Claude, step by step — see `2_PROMPT_FOR_CLAUDE.txt`.

> No keys, passwords, real IP addresses or domains are in this repository.
> Addresses shown are examples (`192.168.100.x`), and secrets are marked `A_REMPLIR`
> ("to fill in"). The sample data files hold fictitious values. The screenshots are taken from
> the pages of this kit with sample data (example addresses, documentation IP ranges, invented
> providers); the one taken on the live dashboard (outage tests) has its addresses blurred.

---

## What it does

- **Neon style**: every page in a glowing neon look made to fit one screen, plus the Classic,
  Aurora and Light styles — see above.
- **Power, Batteries and UPS cards** (optional): UPS state on the home page, power use with kWh
  per day and a monthly cost estimate, and the battery level of every Zigbee device with its history.
- **Blocking page**: what pfSense refuses *inside* the house (between VLANs, to pfSense, out to the
  internet). Each blocked port gets a verdict from fixed rules, and the advice says whether to leave it
  or which narrow pfSense rule would fix it. A 3-minute recording helps when an app does not work.
  Lines that need an action blink; information-only lines stay still. A device that knocks on the same
  unknown port of many devices is shown as a "Device search" (antivirus or app network scans).
  The first page answers in one line: "Nothing to look at" or "N to check", with 3 round buttons
  (to check, protected, noise) that open the list of each group; every device in the tree, every line of
  the refusal log and every most refused port carries its verdict. A device card opens on the side
  (what it tries, or what tries to reach it) where something is to check, and has an "Analysis"
  button for the optional Packet Analysis page.
  The device card has one section per source, each one can be folded: the pfSense firewall, the
  domain names blocked by pfBlockerNG (an app that retries nonstop is flagged) and the Snort alerts
  (with a ready-to-paste suppress line). The last two are optional — see tools/loki/README_DNSBL_SNORT.txt.
- **Phone notifications** (optional, Home Assistant app): one "No Internet" message with the probable
  cause when Internet goes down for 2 minutes or more, one when it comes back (a domain monitor only
  alerts when everything upstream works), and one message per real attack on the firewall.
- **Works without Internet**: icons and fonts are served by your own web server, so the dashboard opens
  at once even when Internet or the VPN is down — exactly when you need it.
- **Packet Analysis page** (optional, advanced): type the IP of one device, the firewall captures its
  traffic for 30 or 60 seconds and 9 fixed rules give a verdict (Snort matches, watch list, new domains,
  unusual ports, encrypted DNS, large uploads, DNS that bypasses the firewall, regular "phone home"
  rhythm, known threat lists). You see the domains it reached and who receives its data — not the
  content, which stays encrypted. Download the capture or open it in Wireshark in one click.
  Needs SSH access to the firewall and a small Linux service — see tools/analyse/README_ANALYSE.txt.
- **One dashboard for 20+ systems**, sorted into categories (network, storage, hosts,
  security, updates). Fixed rules decide OK / WARN / CRIT — the AI never decides a status.
- **A morning report** built every night by a local model (Ollama). It only receives
  verified facts and a short card per device, then explains each problem and proposes a
  fix in strict JSON.
- **An Internet diagnosis chain**: switches → firewall → modem → ISP → VPN tunnel.
  The lowest failing link is the cause; the ones above are consequences.
- **A 30-day outage log** that records, to the second, the order devices dropped and
  came back — a 3 a.m. outage is still there in the morning.
- **Phone alerts that don't spam**: someone fails to sign in to the firewall (pfSense web
  interface or SSH), three typos from home or a single try from the Internet, and you get
  one notification for the whole attack, even for 200 tries. A second workflow tells you
  when any workflow fails (one notification per workflow and per hour).
- **Per-device history**: tap any card on the network map for its timeline over 1, 3, 7
  or 30 days (one bar per hour).
- **About the pfSense and threat map sections**: they are not a firewall and they don't
  block anything. pfSense does the blocking. These pages only read the logs pfSense already
  writes (filterlog and Snort, stored in Loki) and interpret them with fixed rules. The
  labels, types and threat level are an interpretation of those logs, not proof of who is
  behind an IP. The only part that writes to pfSense is the optional auto-blocklist (see
  Security), which ships in simulation mode: when turned on, it adds IPs to an alias, and
  your own pfSense rule does the blocking.
- **Attack history**: on the pfSense page, tap the WAN blocks, SYN scans or Snort alerts
  card for its history read from Loki (1, 3, 7 or 30 days), with a comparison against
  the period before — handy to see whether a change actually reduced the noise.
- **Live threat map**: every connection the firewall blocks on the WAN, and every Snort alert
  from the internet, drawn on a 3D globe as an arc from the attacker to the house. Live view
  (last 15 minutes replayed), last hour and last 24 hours, top countries and ports, an
  AbuseIPDB link for each IP. Located with the free MaxMind GeoLite2 data: either the web service
  (1,000 lookups a day) or, better, the free databases kept at home by a small service
  (`tools/geolite`: no daily limit, no IP sent out, no key in n8n); your own
  devices (WireGuard) are hidden automatically, and a line under the map says how many.
  Each IP gets a label and a type from fixed rules (never the AI): **late replies** (replies to
  your own devices that arrive after the connection is over, hidden by default), **research
  scanners** (ranges published by Palo Alto Networks for Cortex Xpanse, or a known reverse DNS
  name such as Censys or Shadowserver), and a type from the ports it hits: **scan**, **targeted
  (one port)**, **mixed** or **noise (low volume)**, decided on **real attempts** (when the firewall
  drops a packet without answering, the other machine sends the same try again 5 or 6 times; these
  resends count once). On top of the type, a **Sensitive port** label as soon as an IP tries an admin
  port (SSH, Telnet, RDP, SMB, MSSQL, MySQL, VNC, FTP), even once, and a **Same provider** label when 3
  IPs or more come from the same provider in the same period. A collapsible **Admin ports (24 h)** list
  shows every IP that tried one of these ports, not only the 40 most active, and the threat level goes
  to MEDIUM above a set number of them in an hour. An info button explains each rule. The
  SANS Internet Storm Center also keeps a public list of research scanners, useful to compare.
- **Four styles** (Neon, Classic, Aurora, Light) for every page, one click apart — see above.
- **Documents by folder**: the Documentation page shows the sub-folders of `documents/` as
  collapsible sections, so you can sort your cheat sheets.

## Screenshots

<p align="center">
  <img src="screenshots/noc-supervision.png" alt="Supervision page in the Neon style: UniFi controller and recorder, Home Assistant and Nextcloud reachable locally and through their domain, Ollama GPU server, Zigbee antenna, rack temperature, ping, power and batteries" width="100%">
  <br><sub><b>Supervision</b> — every device at a glance: the GPU server of the local AI, the Zigbee antenna, power and batteries. Home Assistant and Nextcloud show two checks: <i>Local</i> (the service itself) and <i>Domain</i> (access from outside, through the Cloudflare tunnel).</sub>
</p>

<p align="center">
  <img src="screenshots/network-diagnosis.png" alt="Network page in the Neon style: topology from the internet to your most important devices with their state, Uptime Kuma ping and availability, WAN traffic, security, Internet diagnosis and recent outages" width="100%">
  <br><sub><b>Network and Internet diagnosis</b> — the topology from the internet down to each VLAN, the ping of the key links, and the 30-day outage log with the exact order devices dropped and came back. The diagnosis names the lowest failing link as the cause, not the devices it hides.</sub>
</p>

<p align="center">
  <img src="screenshots/outage-tests.png" alt="Two outage tests side by side: ISP cable unplugged (ISP is the cause) and modem powered off (modem is the cause, ISP is a consequence)" width="100%">
  <br><sub><b>Two real outage tests</b> — ISP cable unplugged, then modem powered off. The diagnosis walks up the chain and names the right link each time: the ISP on the left, the modem on the right, where the ISP failure is only a consequence.</sub>
</p>

<p align="center">
  <img src="screenshots/firewall-snort.png" alt="pfSense page in the Neon style: system rings, interfaces, firewall and Snort over 24 h with the IPs to watch, gateways, services and most targeted IPs" width="100%">
  <br><sub><b>pfSense, firewall &amp; Snort (24 h)</b> — external IPs to watch, checked on AbuseIPDB, plus blocks, SYN scans, Snort alerts and the most targeted IPs and ports, read from Loki.</sub>
</p>

<p align="center">
  <img src="screenshots/threat-map-live.png" alt="Threat map: 3D globe with arcs from blocked IPs to the house, threat level, blocked connections per hour and per day" width="100%">
  <br><sub><b>Threat map</b> — every connection blocked on the WAN, drawn on a 3D globe from the attacker's location to the house. Tap a point for the city, the provider, its label and type, and an AbuseIPDB link.</sub>
</p>

<p align="center">
  <img src="screenshots/threat-map-top-ips.png" alt="Most active IPs of the last 24 hours with their type, real attempts, Sensitive port and Same provider labels; research scanners labelled" width="49%">
  <img src="screenshots/threat-map-type-rules.png" alt="Info window: how the type of an IP is decided, Sensitive port and Same provider rules" width="49%">
  <br><sub><b>Types and labels, decided by fixed rules</b> — the most active IPs with their type, real attempts and labels, and the info window that explains each rule.</sub>
</p>

<p align="center">
  <img src="screenshots/threat-map-admin-ports-list.png" alt="Admin ports (24 h): every IP blocked on SSH, Telnet, RDP, MSSQL and other admin ports, with ports hit, type, attempts and last try" width="100%">
  <br><sub><b>Admin ports (24 h)</b> — every IP that tried SSH, Telnet, RDP or another admin port, even once, with the ports hit, its type and when it last tried. The threat map screenshots use sample data (documentation IP ranges, invented providers).</sub>
</p>

<p align="center">
  <img src="screenshots/blocking.png" alt="Blocking page in the Neon style: one status line with 4 cases to check, network tree with pfSense and the VLANs where each device shows its verdict, port check, most refused devices, refusal log with a Verdict column and most refused ports" width="100%">
  <br><sub><b>Blocking</b> — what pfSense refuses inside the house, device by device, with one line that says if anything needs a look.</sub>
</p>

<p align="center">
  <img src="screenshots/blocking-card.png" alt="Device card on the Blocking page for a camera: it opens on the IN side because a phone tries to reach it, one thing to check, the Find what blocks button and the Analysis button" width="100%">
  <br><sub><b>Device card</b> — each blocked port with its verdict (fixed rules, never the AI), the advice, and the pfSense rule to copy only when it is needed.</sub>
</p>

<p align="center">
  <img src="screenshots/packet-analysis.png" alt="Packet Analysis page in the Neon style: one device captured for 60 seconds, 5 number cards, contacted domains with DNS and SNI sources, top outgoing destinations with their owner, and the 9 rules with their verdict" width="100%">
  <br><sub><b>Packet Analysis</b> (optional) — one device captured on the firewall, 9 fixed rules give the verdict; the domains and destinations are visible, the encrypted content is not.</sub>
</p>

<sub>Screenshots are taken from the pages of this kit with sample data, except the outage tests (original dashboard, addresses blurred).</sub>

## What's in the package

```
README.md                      this page
INSTALL_EN.txt                 full installation guide (start here)
1_FILL_IN_FIRST.txt            questions about your setup, to fill in
2_PROMPT_FOR_CLAUDE.txt         instructions to paste into a Claude Project
WORKING_WITH_AI.md             the method: how to build your homelab with an AI without breaking it
dashboard/                     the 9 dashboard web pages (HTML/CSS/JS), in English
   *-neon.html                     the same 9 pages in the Neon style (made by hand; the journal is built)
   *-aurora.html, *-light.html     the same 9 pages in the Aurora and Light styles (built, don't edit)
   blocage.html                    the Blocking page (refusals inside the house); its code is in js/blocage.js
   analyse.html                    the Packet Analysis page (optional; in the 4 styles, its code is in js/analyse.js)
   menaces.html                    the threat map (js/lib/ and data/world-110m.json go with it)
   css/neon.css, css/aurora.css, css/light.css   the three extra styles (js/neon.js, js/aurora.js, js/light.js go with them)
   font-awesome/, polices/         icons and fonts served by your web server (the pages work without Internet)
   js/electricite.js, js/piles.js, js/ups-etat.js  Power, Batteries and UPS cards (optional)
   scripts/make_style.py           rebuilds the Aurora and Light pages after you change a classic page
   README_DASHBOARD.txt            what each page shows, the relays, the styles, what to change first
   nginx-example/default.conf      example Nginx config with all the relays (no keys) and gzip compression
n8n/                           the 12 n8n workflows, cleaned
   Verifier_system.json            the morning report (37 nodes; keys in n8n credentials)
   Journal_des_pannes.json         outage log, 30 days, and a "No Internet" phone notification (optional)
   Kuma_Statut_resume.json         Uptime Kuma summary
   Statut_tunnels_et_VPN.json      tunnels and firewall gateways status
   Rapport-matin.json              serves the latest report to the dashboard
   Alertes_temps_reel.json         phone notifications
   Alertes_connexions.json         one phone notification per attack on the firewall sign-in
   Erreurs_des_workflows.json      phone notification when a workflow fails
   Carte_des_menaces.json          threat map data (Loki + MaxMind GeoLite), and a phone notification per real attack (optional)
   Trafic_WAN.json                 WAN traffic history (pfSense API), for the threat page
   Electricite.json                power of the UPS, one reading per hour, for the Power card (optional)
   Blocage.json                    Blocking page data: device types and verdicts (Loki + pfSense API)
tools/n8n-version.py           small service for the n8n version check of the morning report (+ .service file)
tools/n8n/create-credentials.py  creates the 5 n8n credentials of the workflows and links the nodes (keys typed hidden)
tools/geolite/                 optional local GeoLite2 service for the threat map, one-command install — see tools/geolite/README_GEOLITE.txt
tools/loki/                    Loki + Grafana + Alloy in one docker compose (firewall logs) — see tools/loki/README_LOKI.txt;
                               pfBlockerNG DNSBL and Snort alerts for the Blocking page — see tools/loki/README_DNSBL_SNORT.txt
tools/nas/                     the scripts that write the NAS files of the report (TrueNAS SCALE, Synology DSM 7) — see tools/nas/README_NAS.txt
tools/analyse/                 optional Packet Analysis module (capture on pfSense, tshark analysis, 9 rules) — see tools/analyse/README_ANALYSE.txt
tools/site/                    snapshot.sh (local git history of your dashboard, undo in one command) and page tests — see tools/site/README_SITE.txt
android/                       optional Android app (WebView) — see android/README.md
UPDATE.txt                     how to update an installed kit without losing your work
updater/                       kit-updater: update an installed kit, keep your changes — see updater/README.md
```

In the workflows: `A_REMPLIR` = a key/token/password was removed;
`IP_PRIVEE_n`, `PORT_n`, `DOMAINE_n` = an address, port or domain was hidden. The
comments inside the workflows are in French; Claude can translate or explain them.

**The morning report is written in French**: the AI prompt (node "Prompt Ollama") and the rules of
"Préparer systèmes" produce French text, and the report page shows it as is. If you want it in English,
ask Claude to translate the prompt and the reasons of the rules with you; keep the JSON field names.

## Getting started

1. Read **`INSTALL_EN.txt`** — it walks through Docker, Uptime Kuma, the dashboard web
   server (Nginx), Glances, n8n and Ollama, one step at a time.
2. The fastest way to adapt it to your own hardware is with Claude: fill in
   `1_FILL_IN_FIRST.txt`, paste `2_PROMPT_FOR_CLAUDE.txt` into a Claude Project, and go
   one page at a time.
3. Before you start, read **`WORKING_WITH_AI.md`**: ask for an example first, one step at a time,
   secrets never in the chat, and a way to undo every change.

## Updating

Already installed an older version? The `updater/` folder holds **kit-updater**, a small
Python tool that updates your dashboard pages and n8n workflows to the latest version
**whatever version you installed**, and keeps your own changes (addresses, keys, edits). It
makes a backup first, checks the result, and restores the backup by itself if anything goes
wrong, and lets you choose each file and workflow with check boxes. Read **UPDATE.txt**
first: it explains the process step by step and shows the choice menu. Setup details in
`updater/README.md`.

## Android app (optional)

The `android/` folder holds a tiny Android app that opens the dashboard full-screen in a
WebView, with its own home-screen icon. The easiest way: download the ready-made APK from
**Releases**, install it, and type your dashboard address on the first screen (the app
asks because every homelab has its own address; it is saved on the phone only). You can
also build it yourself in Android Studio. See `android/README.md`.

## Security

- Keys and passwords live in n8n nodes or in the Nginx config only — never in web pages,
  never in a chat.
- Don't expose n8n, Uptime Kuma, Ollama or the dashboard to the Internet. Use a VPN
  (WireGuard) for remote access.
- The optional Packet Analysis module captures real traffic: keep its service on your LAN only, use a
  dedicated SSH key and user on the firewall, and only capture devices you own or manage.
- Before sharing any n8n export, remove keys, tokens, passwords, addresses and domains.

### Optional — firewall auto-blocklist

The `check_pfsense_logs` node can read the firewall logs and, if you turn it on, add
abusive IPs to a pfSense block list (an alias) automatically. An IP goes in when it has an
AbuseIPDB score of 75 or more, OR at least 200 attempts in 24 hours, OR at least 50
different ports probed. The reason and the date are written in the alias comment.

The list cleans itself: an IP is removed after 60 days, and a network after 90 days
(several IPs from the same /24 are grouped into one network entry). If it starts
scanning again, it comes back with a new date. Entries you add by hand without a date are
never removed, and the list stays under 200 entries.

It's handy but **not required**, and it ships in "simulation" mode — it only proposes, it
writes nothing — until you decide otherwise. If you'd rather nothing ever touches your
firewall, just remove that node and the rest of the kit keeps working. Firewalls also
differ from brand to brand (this kit uses pfSense), so this is one of the parts you'll
adapt to your own gear.

## Credits

Built by **Playback71** for the MY HOMELAB project, with the help of Claude (Anthropic).
November–December 2026.

Shared so others can build their own. If it helps you, a star is welcome — and feel free
to open an issue with questions.
