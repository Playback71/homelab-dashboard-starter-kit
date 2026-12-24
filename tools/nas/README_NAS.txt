NAS SCRIPTS FOR THE MORNING REPORT  (v2026.12.24-1)
====================================================
Full history: dashboard/documents/VERSIONS.txt

Four small Python scripts write the JSON files that n8n reads for the morning report and the health cards
of the dashboard. They are the author's own scripts, running every day on a TrueNAS SCALE and a Synology
(DSM 7). They only READ: nothing is changed on the NAS.

  truenas/apps-updates.py      -> apps-updates.json     node check_truenas_apps     line "TrueNAS Apps"
  truenas/truenas-sante.py     -> sante-truenas.json    node check_truenas_sante    lines "Sauvegardes", "Disques"
  synology/synology-updates.py -> synology-updates.json node check_synology_updates lines "Synology Mises à jour",
                                                                                    "Immich ...", "Plex ..."
  synology/synology-sante.py   -> synology-sante.json   node check_synology_sante   lines "Sauvegardes", "Disques"

You only have one of the two NAS? Use its two scripts, and remove the nodes and lines of the other one
(your AI assistant can do it with you: INSTALL_EN.txt, step 7). Another NAS brand: these scripts show
what each file must contain; the formats are also in INSTALL_EN.txt, step 7.

Each file must be reachable over HTTP by n8n. "checked" older than 24 hours = WARN in the report (the
scheduled task stopped).


TRUENAS SCALE (about 5 minutes)
-------------------------------
1) Copy the truenas folder to a dataset, for example /mnt/POOL/scripts/ (POOL = your pool name).
2) In each script, set the output file (or leave it and pass OUT / SORTIE in the cron command):
     apps-updates.py   OUT    = ".../apps-updates.json"
     truenas-sante.py  SORTIE = ".../sante-truenas.json"
   The simplest: the folder of your dashboard web server, so n8n reads them at http://NAS-IP:PORT/apps-updates.json
   (the kit updater never touches these two files).
3) Test in the TrueNAS Shell:
     sudo python3 /mnt/POOL/scripts/truenas-sante.py
   You should see "OK: 2 pool(s), 4 disk(s), 3 task(s), 0 error(s)" (your numbers).
4) System > Advanced Settings > Cron Jobs > Add, twice (one per script):
     Command     : python3 /mnt/POOL/scripts/apps-updates.py      (then the same for truenas-sante.py)
     Run As User : root
     Schedule    : Custom, every 30 minutes (*/30 * * * *)
     Hide Standard Output and Hide Standard Error: ticked


SYNOLOGY DSM 7 (about 10 minutes)
---------------------------------
1) Create a folder /volume1/scripts (File Station, or in SSH: sudo mkdir -p /volume1/scripts) and copy the two
   scripts into it. Also create the output folder: sudo mkdir -p /volume1/status
2) A small web server so n8n can read /volume1/status (Container Manager, or in SSH):
     sudo docker run -d --name status-web --restart unless-stopped -p 8088:80 -v /volume1/status:/usr/share/nginx/html:ro nginx:alpine
   n8n then reads http://SYNOLOGY-IP:8088/synology-updates.json and .../synology-sante.json
3) Test (SSH, then): sudo python3 /volume1/scripts/synology-sante.py
4) Control Panel > Task Scheduler > Create > Scheduled Task > User-defined script, twice:
     General  : User root
     Schedule : Daily, every 30 minutes (Repeat: every 30 minutes, from 00:00 to 23:30)
     Task Settings, User-defined script:
       python3 /volume1/scripts/synology-updates.py      (then the same for synology-sante.py)
   Then select the task and Run once to fill the file right away.
   Note: synology-updates.py takes about 10 seconds (it asks the Package Center to check first).

Optional parts of synology-updates.py: Immich (a Docker container named ...immich-server, version in its
image tag) and Plex Media Server (Synology package). Without them, their part says ok false and the report
shows no line for them.


CHECK
-----
Open each JSON file in a browser (http://NAS-IP:PORT/sante-truenas.json ...): "ok": true and a recent
"checked". Then run a scan (button "Lancer un scan" of the Journal page): the lines TrueNAS Apps,
Synology Mises à jour, Sauvegardes and Disques must have real values.

Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
