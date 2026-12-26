#!/bin/sh
# update-threats.sh - v1 (starter kit)
# Fills the threat lists used by rule R9 of the Packet Analysis page, from free,
# no-API-key feeds. Run it on the host that runs the analysis service:
#   sh /opt/analyse/update-threats.sh
# Sources:
#   - Feodo Tracker (abuse.ch)  : C2 server IPs
#   - malware-filter (URLhaus)  : malicious domains + IPs (derived from URLhaus, ~12 h refresh)
# Needs internet access FROM this host. If blocked, fill the files by hand:
#   /opt/analyse/threat_ips.txt     (one IP per line)
#   /opt/analyse/threat_domains.txt (one domain per line)
# Tip: run it once a day from cron if you want it fresh.

BASE="/opt/analyse"
TMP="$(mktemp)"
IPS="$(mktemp)"

echo "C2 IPs (Feodo Tracker / abuse.ch)..."
if curl -fsS "https://feodotracker.abuse.ch/downloads/ipblocklist.txt" -o "$TMP"; then
  grep -E '^[0-9]' "$TMP" | awk '{print $1}' > "$IPS"
else
  echo "  !! Feodo unreachable (host internet access?)"
  : > "$IPS"
fi

echo "Malicious domains + IPs (URLhaus via malware-filter)..."
if curl -fsS "https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-domains-online.txt" -o "$TMP"; then
  # domains = lines with a dot that are NOT an IPv4
  grep -vE '^#' "$TMP" | grep -E '\.' \
    | grep -vE '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' | sort -u > "${BASE}/threat_domains.txt"
  # IPs from the list -> added to the Feodo IPs
  grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' "$TMP" >> "$IPS"
  echo "  -> $(wc -l < "${BASE}/threat_domains.txt") domains"
else
  echo "  !! malware-filter unreachable (host internet access?)"
  : > "${BASE}/threat_domains.txt"
fi

sort -u "$IPS" > "${BASE}/threat_ips.txt"
echo "  -> $(wc -l < "${BASE}/threat_ips.txt") IPs"

rm -f "$TMP" "$IPS"
echo "Done. R9 will use these lists on the next capture (re-read every time)."
