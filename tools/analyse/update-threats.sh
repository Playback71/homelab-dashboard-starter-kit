#!/bin/sh
# update-threats.sh - v2 (starter kit)
# Fills the threat lists used by rule R9 of the Packet Analysis page, from free,
# no-API-key feeds. Run it on the host that runs the analysis service:
#   sh /opt/analyse/update-threats.sh
#
# Sources (free, plain text, no API key):
#   - IPsum (level 3)          : attacking IPs aggregated from 30+ public blocklists
#                                (incl. Binary Defense, Proofpoint ET, FireHOL, abuse.ch...).
#                                An IP must appear on >= 3 lists, which cuts false positives.
#                                Raise LEVEL to 4-5 for fewer (higher-confidence) IPs, lower to 2 for more coverage.
#   - malware-filter (URLhaus) : malicious domains + IPs (derived from URLhaus, ~12 h refresh)
#
# Needs internet access FROM this host. If blocked, fill the files by hand:
#   /opt/analyse/threat_ips.txt     (one IP per line)
#   /opt/analyse/threat_domains.txt (one domain per line)
# Tip: run it once a day from cron if you want it fresh.

BASE="/opt/analyse"
LEVEL=3                 # IPsum confidence level (2 = more IPs, 5 = fewer/safer)
TMP="$(mktemp)"
IPS="$(mktemp)"
: > "$IPS"

echo "Attacking IPs (IPsum level ${LEVEL})..."
if curl -fsS "https://raw.githubusercontent.com/stamparm/ipsum/master/levels/${LEVEL}.txt" -o "$TMP"; then
  grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+' "$TMP" | awk '{print $1}' >> "$IPS"
  echo "  -> $(grep -cE '^[0-9]' "$TMP") IPs from IPsum"
else
  echo "  !! IPsum unreachable (host internet access?)"
fi

# --- Optional extra feed: NetAPI compromised IPs (OFF by default) ---
# NetAPI (https://netapi.com) publishes a free list of IPs that attacked its
# honeypot sensors in the last ~48 h (CC BY 4.0, no API key). It is a
# single-operator feed, so the kit leaves it OFF by default. To enable it,
# uncomment the three lines below. Credit: NetAPI (CC BY 4.0).
#echo "Attacking IPs (NetAPI honeypot, last 48h)..."
#if curl -fsS "https://netapi.com/api2/netapi-compromised-ips.txt" -o "$TMP"; then
#  grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+' "$TMP" | awk '{print $1}' >> "$IPS"
#fi

echo "Malicious domains + IPs (URLhaus via malware-filter)..."
if curl -fsS "https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-domains-online.txt" -o "$TMP"; then
  # domains = lines with a dot that are NOT an IPv4
  grep -vE '^#' "$TMP" | grep -E '\.' \
    | grep -vE '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' | sort -u > "${BASE}/threat_domains.txt"
  # IPs from the list -> added to the other IPs
  grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' "$TMP" >> "$IPS"
  echo "  -> $(wc -l < "${BASE}/threat_domains.txt") domains"
else
  echo "  !! malware-filter unreachable (host internet access?)"
  : > "${BASE}/threat_domains.txt"
fi

# --- Optional extra feed: NetAPI compromised domains (OFF by default) ---
# NetAPI (https://netapi.com) also publishes a free list of compromised domains
# (~130,000 names, CC BY 4.0, no API key). It is large (higher false-positive risk
# in R9) and a single-operator feed, so it is OFF by default. To enable it,
# uncomment the three lines below (they append to threat_domains.txt).
# Credit: NetAPI (CC BY 4.0).
#echo "Malicious domains (NetAPI)..."
#if curl -fsS "https://netapi.com/api2/netapi-compromised-domains-short.txt" -o "$TMP"; then
#  grep -vE '^#' "$TMP" | grep -E '\.' | sort -u >> "${BASE}/threat_domains.txt"
#fi

sort -u "$IPS" > "${BASE}/threat_ips.txt"
echo "  -> $(wc -l < "${BASE}/threat_ips.txt") IPs total"

rm -f "$TMP" "$IPS"
echo "Done. R9 will use these lists on the next capture (re-read every time)."
