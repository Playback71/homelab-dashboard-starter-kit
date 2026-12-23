#!/bin/bash
# geolite-update.sh : v2026.12.22-4 (starter kit) : downloads the free GeoLite2-City and GeoLite2-ASN databases of
#   MaxMind for the local geolite service (geolite-service.py), used by the threat map (n8n node Collecter menaces).
#   Your MaxMind key is read from /etc/geolite/maxmind.conf (ACCOUNT_ID=..., LICENSE_KEY=..., root only) ; it never
#   shows in the process list or in the log. Each database is checked before it replaces the old one: if a download
#   fails, the old database stays in place.
#   Where: /usr/local/bin/geolite-update.sh ; run twice a week by /etc/cron.d/geolite ;
#   the geolite service reads a replaced database again by itself.
# Written by Claude (Anthropic) for the MY HOMELAB project - December 2026

set -euo pipefail

CONF=/etc/geolite/maxmind.conf
FOLDER=/var/lib/geolite

echo "---- $(date '+%Y-%m-%d %H:%M:%S') : update of the GeoLite2 databases"

[ -r "$CONF" ] || { echo "ERROR: $CONF not found"; exit 1; }
ACCOUNT_ID=$(sed -n 's/^ACCOUNT_ID=//p' "$CONF" | head -1)
LICENSE_KEY=$(sed -n 's/^LICENSE_KEY=//p' "$CONF" | head -1)
if [ -z "$ACCOUNT_ID" ] || [ -z "$LICENSE_KEY" ] || [ "$ACCOUNT_ID" = "A_REMPLIR" ] || [ "$LICENSE_KEY" = "A_REMPLIR" ]; then
  echo "ERROR: ACCOUNT_ID or LICENSE_KEY missing in $CONF"; exit 1
fi

mkdir -p "$FOLDER"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
ERRORS=0

# $1 = City or ASN ; $2 = test IP ; $3 = field that must exist for this IP
update() {
  local base="GeoLite2-$1" code f
  local url="https://download.maxmind.com/geoip/databases/$base/download?suffix=tar.gz"
  mkdir -p "$TMP/$1"
  # The key goes through the input of curl (-K -), not through the command line
  code=$(printf 'user = "%s:%s"\n' "$ACCOUNT_ID" "$LICENSE_KEY" | \
    curl -sSL -K - --retry 3 --max-time 300 -o "$TMP/$1/geo.tar.gz" -w '%{http_code}' "$url" || true)
  if [ "$code" != "200" ]; then
    echo "ERROR $base: MaxMind answered HTTP code ${code:-none} (401 = Account ID or License Key refused ; 429 = too many downloads today)"
    return 1
  fi
  tar -xzf "$TMP/$1/geo.tar.gz" -C "$TMP/$1"
  f=$(find "$TMP/$1" -name "$base.mmdb" | head -1)
  [ -n "$f" ] || { echo "ERROR $base: $base.mmdb missing from the archive"; return 1; }
  # Check: the database opens and finds the test IP
  python3 - "$f" "$base" "$2" "$3" <<'PY' || return 1
import sys, datetime, maxminddb
path, base, ip, field = sys.argv[1:5]
r = maxminddb.open_database(path)
m = r.metadata()
d = r.get(ip) or {}
r.close()
v = d.get(field)
if isinstance(v, dict):
    v = v.get('iso_code')
if m.database_type != base or not v:
    sys.exit('ERROR ' + base + ': database unreadable or incomplete')
built = datetime.datetime.fromtimestamp(m.build_epoch, datetime.timezone.utc).strftime('%Y-%m-%d')
print('database OK:', base, '- built on', built, '- test', ip, ':', v)
PY
  install -m 644 "$f" "$FOLDER/$base.mmdb.tmp"
  mv -f "$FOLDER/$base.mmdb.tmp" "$FOLDER/$base.mmdb"
  echo "installed: $FOLDER/$base.mmdb ($(du -h "$FOLDER/$base.mmdb" | cut -f1))"
}

update City 8.8.8.8 country || ERRORS=$((ERRORS + 1))
update ASN 8.8.8.8 autonomous_system_organization || ERRORS=$((ERRORS + 1))

[ "$ERRORS" -eq 0 ] || { echo "$ERRORS database(s) not updated: the old version stays in place"; exit 1; }
