LOCAL GEOLITE2 SERVICE FOR THE THREAT MAP  (v2026.12.24-1)
==========================================

Why
---
The threat map finds the country, city and provider of each attacking IP with MaxMind. The free MaxMind
web service allows 1000 lookups a day: on a busy day the quota runs out and many countries show as
"Unknown". MaxMind also gives the same data for free as two database files (GeoLite2-City and
GeoLite2-ASN). With this small service, the databases stay on one of your machines:

  - no daily limit: every IP of the map gets a position on each run
  - no IP is sent to MaxMind, and no MaxMind key in n8n
  - the databases update themselves twice a week

What you need
-------------
  - a free MaxMind GeoLite account (maxmind.com): Account ID and a License Key
    (the same key as pfBlockerNG if you already use it)
  - a Linux machine that n8n can reach, with python3 (Debian 12 or Ubuntu: tested in a Proxmox
    LXC container, the one that runs n8n). Port 9837 must be free.

Quick install (one command, as root on that machine, from this folder)
---------------------------------------------------------------------
     bash install-geolite.sh
It does the 5 steps below by itself (it asks for your Account ID and License Key, hidden), then shows the
address to put in n8n (steps 6 and 7). Run it again any time: it keeps your key.

Install step by step (what the script does, as root on that machine)
--------------------------------------------------------------------
1) Module that reads the databases:
     apt-get update && apt-get install -y python3-maxminddb

2) Your MaxMind key, in a file only root can read (never paste the key in a chat):
     mkdir -p /etc/geolite /var/lib/geolite
     printf 'ACCOUNT_ID=A_REMPLIR\nLICENSE_KEY=A_REMPLIR\n' > /etc/geolite/maxmind.conf
     chmod 600 /etc/geolite/maxmind.conf
     nano /etc/geolite/maxmind.conf        (replace the two A_REMPLIR, no spaces, no quotes)

3) The two scripts:
     cp geolite-update.sh /usr/local/bin/ && chmod +x /usr/local/bin/geolite-update.sh
     cp geolite-service.py /usr/local/bin/
     /usr/local/bin/geolite-update.sh
   You should see two "database OK" lines (City: US, ASN: Google LLC for 8.8.8.8).

4) Test the service by hand:
     python3 /usr/local/bin/geolite-service.py --test 8.8.8.8 1.1.1.1

5) Start it at boot, and update the databases twice a week:
     cp geolite.service /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now geolite
     cp geolite.cron /etc/cron.d/geolite
     curl -s http://127.0.0.1:9837/ip/8.8.8.8?lang=en

6) If n8n runs in Docker on the same machine, check that n8n can reach it (use the LAN address of
   the machine, not 127.0.0.1):
     docker exec <n8n container> node -e "fetch('http://<machine IP>:9837/').then(r=>r.text()).then(console.log)"

7) In n8n, workflow "Carte des menaces", node "Collecter menaces": set
     const GEOLOCAL = 'http://<machine IP>:9837';
   Save, then Publish. You can then remove your Account ID and License Key from the MAXMIND block of
   the node (they stay only in /etc/geolite/maxmind.conf). With GEOLOCAL = '' the node uses the
   MaxMind web service as before.

8) Optional, recommended: a daily check in the morning report. In n8n, workflow "Verifier system", node
   "check_geolite" (disabled in the kit): put http://<machine IP>:9837/ in URL, then right-click the node,
   Activate. Save, Publish. The report gets a line "GeoLite2 (positions des IP)": OK while the databases are
   8 days old or less, WARN if the automatic update stopped or the service does not answer (with the exact
   commands to check and fix it). Disabled = no line at all, nothing else changes.

Check
-----
After the next run (at most 5 minutes), open the last execution of "Carte des menaces", node
"Collecter menaces": "geo_erreur" should be null and "source_positions" should say "local geolite
service". A few IPs can still have no position: some addresses are used everywhere at once
(for example 1.1.1.1) and MaxMind gives them a country but no point on the map.

The log of the automatic updates: /var/log/geolite-update.log

This product includes GeoLite2 data created by MaxMind, available from https://www.maxmind.com.

Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
