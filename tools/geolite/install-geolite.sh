#!/bin/bash
# install-geolite.sh : v2026.12.24-1 (starter kit) : first version : installs the local GeoLite2 service in one command
#   (the 7 steps of README_GEOLITE.txt) : python3-maxminddb, your MaxMind key in /etc/geolite/maxmind.conf (root only),
#   the two scripts, the first download of the databases, the systemd service "geolite" (port 9837) and the cron of the
#   updates (Wednesday and Saturday at 5:17). Run it again any time: it keeps your key and replaces the scripts.
#
#   Run as root, from this folder:   bash install-geolite.sh
#   Tested on Debian 12/13 and Ubuntu 24.04 (a Proxmox LXC container is fine, the one that runs n8n for example).
# Written by Claude (Anthropic) for the MY HOMELAB project - December 2026

set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
CONF=/etc/geolite/maxmind.conf
ok()   { echo "  OK   $*"; }
fail() { echo "  ERROR $*"; exit 1; }

[ "$(id -u)" -eq 0 ] || fail "run this script as root (sudo bash install-geolite.sh)"
for f in geolite-update.sh geolite-service.py geolite.service geolite.cron; do
  [ -f "$HERE/$f" ] || fail "$f is missing next to this script (copy the whole tools/geolite folder)"
done

echo "1) Module that reads the databases (python3-maxminddb)"
if python3 -c "import maxminddb" 2>/dev/null; then ok "already installed"
else
  apt-get update -qq && apt-get install -y -qq python3-maxminddb >/dev/null || fail "apt-get install python3-maxminddb failed"
  ok "installed"
fi

echo "2) Your MaxMind key (free GeoLite account on maxmind.com: Account ID and a License Key)"
mkdir -p /etc/geolite /var/lib/geolite
if [ -r "$CONF" ] && grep -q '^ACCOUNT_ID=[0-9]' "$CONF" && grep -q '^LICENSE_KEY=.\+' "$CONF" && ! grep -q 'A_REMPLIR' "$CONF"; then
  ok "$CONF already filled in, kept"
else
  read -r -p "     Account ID (numbers only): " ACC
  read -r -s -p "     License Key (hidden): " LIC; echo
  [ -n "$ACC" ] && [ -n "$LIC" ] || fail "Account ID and License Key are both needed"
  ( umask 077; printf 'ACCOUNT_ID=%s\nLICENSE_KEY=%s\n' "$ACC" "$LIC" > "$CONF" )
  unset LIC
  chmod 600 "$CONF"
  ok "saved in $CONF (root only, never shown again)"
fi

echo "3) Scripts and first download of the databases"
install -m 755 "$HERE/geolite-update.sh" /usr/local/bin/geolite-update.sh
install -m 644 "$HERE/geolite-service.py" /usr/local/bin/geolite-service.py
/usr/local/bin/geolite-update.sh || fail "download failed (check the Account ID and License Key in $CONF, then run again)"
ok "databases in /var/lib/geolite"

echo "4) Test without the service"
python3 /usr/local/bin/geolite-service.py --test 8.8.8.8 || fail "the test lookup failed"

echo "5) Service at boot (port 9837) and automatic updates"
install -m 644 "$HERE/geolite.service" /etc/systemd/system/geolite.service
systemctl daemon-reload && systemctl enable --now geolite >/dev/null 2>&1 && systemctl restart geolite || fail "the geolite service did not start (journalctl -u geolite -n 20)"
install -m 644 "$HERE/geolite.cron" /etc/cron.d/geolite
sleep 2
curl -fs http://127.0.0.1:9837/ >/dev/null || fail "the service does not answer on port 9837 (journalctl -u geolite -n 20)"
ok "service geolite running, updates every Wednesday and Saturday at 5:17 (log: /var/log/geolite-update.log)"

IP=$(hostname -I 2>/dev/null | awk '{print $1}')
cat <<EOF

Done. Address of this service: http://${IP:-<this machine IP>}:9837

Now in n8n (2 places, use the LAN address above, not 127.0.0.1):
  a) workflow "Carte des menaces", node "Collecter menaces":  const GEOLOCAL = 'http://${IP:-<this machine IP>}:9837';
  b) workflow "Verifier system", node "check_geolite": put the same address in URL (keep the / at the end),
     then right-click the node, Activate (it is disabled in the kit) : the morning report gets a
     "GeoLite2 (positions des IP)" line that checks the databases every day.
  Save, then Publish each workflow.
If n8n runs in Docker on this machine, check that it can reach the service:
  docker exec <n8n container> node -e "fetch('http://${IP:-<this machine IP>}:9837/').then(r=>r.text()).then(console.log)"
EOF
