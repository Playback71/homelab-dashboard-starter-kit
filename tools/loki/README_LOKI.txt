LOKI + GRAFANA + ALLOY FOR THE FIREWALL LOGS  (v2026.12.24-1)
==============================================================
Full history: dashboard/documents/VERSIONS.txt

Why
---
pfSense sends its firewall and Snort logs (syslog) to Alloy, Alloy gives them to Loki, and Loki keeps
them 30 days. Five parts of the kit read Loki:
  - the pfSense page (blocks, SYN scans, Snort alerts and their history)
  - the threat map (workflow "Carte des menaces")
  - the Blocking page (workflow "Blocage")
  - the morning report: lines "pfSense Journaux (Loki)" and "Connexions refusées"
  - the phone alerts of failed sign-ins (workflow "Alertes connexions")
  - optionally, the Zigbee card of the Supervision page (the antenna log, see the end of this file)
Grafana is only there to look at the logs yourself (Explore). Nothing in the kit needs it to run.

This is the exact stack of the author's homelab (Loki 3.7.11, Grafana 13.4.1, Alloy 1.20.0), in a Proxmox
LXC container (Debian 13, 2 cores, 2 GB RAM, 20 GB disk is plenty for a home network).

Everything below only RECEIVES copies of log lines. It never touches a firewall rule, a gateway or a VPN.


PART A - THE STACK (about 10 minutes, on the machine that will run it, as root)
----------------------------------------------------------------------------
1) Docker (skip if it is already there):
     curl -fsSL https://get.docker.com | sh
   (in a Proxmox LXC container: Options > Features > nesting ticked first)

2) The files of this folder in /opt/loki-stack:
     mkdir -p /opt/loki-stack && cp docker-compose.yml loki-config.yaml grafana-datasource.yaml config.alloy env.example /opt/loki-stack/
     cd /opt/loki-stack && cp env.example .env && chmod 600 .env
     nano .env        (your Grafana password instead of A_REMPLIR, and your time zone)
   Also set your time zone in config.alloy (location = "..." in the dnsbl block), even if you do not use DNSBL yet.

3) Start:
     docker compose up -d
     docker compose ps            (loki, grafana and alloy must be "Up")
     curl -s http://127.0.0.1:3100/ready        (must answer "ready", after about 15 seconds)


PART B - PFSENSE SENDS ITS LOGS (about 3 minutes, in the pfSense web interface)
-----------------------------------------------------------------------------
Status > System Logs > Settings:
  Log Message Format : syslog (RFC 5424, with RFC 3339 microsecond-precision timestamps)
  Remote Logging Options:
    Enable Remote Logging    : ticked
    Source Address           : the interface on the same network as the Loki machine (or Default)
    IP Protocol              : IPv4
    Remote log servers       : LOKI-MACHINE-IP:1514
    Remote Syslog Contents   : Firewall Events ; also General Authentication Events (Snort alerts and
                               failed sign-ins, see README_DNSBL_SNORT.txt part A)
Save.
If the Loki machine is in another VLAN than pfSense's chosen interface, allow UDP 1514 from pfSense to it
(a rule on that interface; pfSense itself is usually already allowed).


PART C - CHECK
--------------
1) Grafana: http://LOKI-MACHINE-IP:3000 (admin and your password from .env), Explore, data source Loki:
     {job="syslog", app="filterlog"}
   Firewall lines must arrive within a minute. Also try {job="syslog"} to see every program of pfSense.
2) From the n8n machine (n8n and the dashboard read Loki on port 3100):
     curl -s "http://LOKI-MACHINE-IP:3100/loki/api/v1/labels"
   must list job, app, host...
3) Put LOKI-MACHINE-IP:3100 where the kit asks for Loki (LOKI = 'http://IP_PRIVEE_n:PORT_n' at the top of the
   n8n nodes check_pfsense_logs, check_connexions, check_loki_updates (GRAFANA too), Collecter menaces,
   Etiqueter menaces, Collecter blocage,
   Surveiller connexions, and the /loki-api/ relay of dashboard/nginx-example/default.conf).


UPDATES
-------
The morning report checks Grafana and Loki every day (line "Grafana et Loki Mises à jour") and gives the
exact commands. In short, in /opt/loki-stack: change the version in docker-compose.yml, then
     docker compose pull && docker compose up -d && docker image prune -a -f
Take a snapshot of the container first if it runs in Proxmox.

Optional, already in these files (they simply stay idle until something sends lines):
  - Zigbee antenna (Zigbee card of the Supervision page, {job="zigbee"}): in the web page of the antenna
    (for example an SMLIGHT SLZB-06), set the syslog server to LOKI-MACHINE-IP, port 28104, UDP.
  - pfBlockerNG DNSBL and Snort lines for the Blocking page: README_DNSBL_SNORT.txt (port 28105).

Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
