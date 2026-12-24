#!/usr/bin/env python3
# apps-updates.py : v2026.12.24-1 (starter kit) : the author's script, comments in English, output folder in OUT
# TrueNAS SCALE apps with an update available, for the morning report (n8n node check_truenas_apps, line "TrueNAS Apps")
# and the dashboard. Writes apps-updates.json (format in INSTALL_EN.txt, step 7).
# Where: anywhere on TrueNAS, for example /mnt/POOL/scripts/apps-updates.py ; run as root every 30 minutes
#   (System, Advanced, Cron Jobs: python3 /mnt/POOL/scripts/apps-updates.py). See README_NAS.txt.
# Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
import json, subprocess, datetime, os

# The file must be reachable over HTTP by n8n: the simplest is the folder of your dashboard web server.
OUT = os.environ.get("OUT", "/mnt/POOL/dashboard/apps-updates.json")

r = subprocess.run(["midclt", "call", "app.query"], capture_output=True, text=True, timeout=120)
try:
    apps = json.loads(r.stdout)
    ups = [
        {"name": a.get("name"),
         "version": a.get("human_version") or a.get("version"),
         "latest": a.get("latest_version")}
        for a in apps if a.get("upgrade_available") or a.get("image_updates_available")
    ]
    data = {"ok": True, "total": len(apps), "count": len(ups), "updates": ups}
except Exception as e:
    data = {"ok": False, "error": (str(e) + " " + r.stderr[:200]).strip()}

data["checked"] = datetime.datetime.now().isoformat(timespec="seconds")
tmp = OUT + ".tmp"
with open(tmp, "w") as f:
    f.write(json.dumps(data))
os.replace(tmp, OUT)
