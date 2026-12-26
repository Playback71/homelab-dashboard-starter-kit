#!/bin/sh
# capture_and_analyze.sh - v1 (starter kit)
# Backend of the Packet Analysis page. Runs on the host that runs analyse_service.py.
# Chain: targeted capture on the firewall (SSH + sudo tcpdump) -> copy the pcap back
#        -> analyse (analyse_pcap.py: tshark + the fixed rules) -> JSON on stdout.
#
# Usage: sh capture_and_analyze.sh <IP> [duration_sec]
#   e.g. sh /opt/analyse/capture_and_analyze.sh 192.168.100.40 60
#
# ---- TO FILL IN (examples are fictional: 192.168.100.x is the LAN) -----------------
PF_USER="A_REMPLIR"            # a real (non-root) firewall account allowed to run sudo tcpdump
PF_HOST="192.168.100.1"        # your pfSense/OPNsense IP
KEY="/root/.ssh/id_pfsense"    # SSH private key of THIS host, its public key added to PF_USER
# -----------------------------------------------------------------------------------
# Prerequisites on the firewall (pfSense): SSH enabled (key only), the "sudo" package
# installed, and a sudo rule: PF_USER may run /usr/sbin/tcpdump as root with NOPASSWD.
# See README_ANALYSE.txt for the full setup and the SECURITY notes.

IP="$1"
DUR="${2:-30}"
BASE="/opt/analyse"
PF="${PF_USER}@${PF_HOST}"
REMOTE="/tmp/analyse_${IP}.pcap"
LOCAL="${BASE}/cap_${IP}.pcap"
SSHO="-i $KEY -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10"

if [ -z "$IP" ]; then
  echo '{"erreur":"missing IP (usage: capture_and_analyze.sh <IP> [duration_sec])"}'
  exit 1
fi

# Safety: accept only a strict IPv4 (the IP comes from the web) and a numeric duration
echo "$IP" | grep -Eq '^(25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])(\.(25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])){3}$' || {
  echo "{\"erreur\":\"invalid IP\"}"; exit 1; }
echo "$DUR" | grep -Eq '^[0-9]+$' || DUR=30
[ "$DUR" -gt 120 ] && DUR=120
[ "$DUR" -lt 5 ] && DUR=5

# 1) Find the firewall interface that serves this IP (route -n get)
IF=$(ssh $SSHO "$PF" "sh -c 'route -n get ${IP} 2>/dev/null | grep interface:'" 2>/dev/null | awk '{print $2}')
if [ -z "$IF" ]; then
  echo "{\"erreur\":\"interface not found for ${IP} (IP outside the firewall networks?)\"}"
  exit 1
fi

# 2) Capture DUR seconds.
#    NOTE: no "host" filter here. tcpdump -G only checks the timer when a packet
#    arrives: with a "host" filter on an idle device, no packet arrives and tcpdump
#    never stops. So we capture all traffic on the interface (there is always some),
#    and analyse_pcap.py filters on the IP.
ssh $SSHO "$PF" "sudo tcpdump -i ${IF} -s 0 -U -w ${REMOTE} -G ${DUR} -W 1" >/dev/null 2>&1

# 3) Copy the pcap back to this host
scp $SSHO "${PF}:${REMOTE}" "${LOCAL}" >/dev/null 2>&1
if [ ! -s "$LOCAL" ]; then
  echo "{\"erreur\":\"empty or missing pcap (no traffic for ${IP} during ${DUR}s, or permission)\",\"interface\":\"${IF}\"}"
  exit 1
fi

# 4) Analyse -> JSON (also writes last_<IP>.json for reference)
#    Watch list (R2) and threat lists (R9) are used only if the files exist in BASE.
#    ASN/owner (R-column) reuses GeoLite2-ASN.mmdb from tools/geolite if present.
WL=""
[ -f "${BASE}/watchlist.txt" ] && WL="--watchlist ${BASE}/watchlist.txt"
python3 "${BASE}/analyse_pcap.py" --pcap "${LOCAL}" --ip "${IP}" \
  --seen "${BASE}/seen_domains.json" \
  --whitelist-ports "80,443,53,123,8006" \
  --vol-seuil 5000000 \
  ${WL} \
  --out "${BASE}/last_${IP}.json" >/dev/null 2>&1
if [ ! -s "${BASE}/last_${IP}.json" ]; then
  echo "{\"erreur\":\"analysis failed\",\"interface\":\"${IF}\"}"
  exit 1
fi

cat "${BASE}/last_${IP}.json"
