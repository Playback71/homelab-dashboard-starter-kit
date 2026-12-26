#!/usr/bin/env python3
# analyse_pcap.py - v1 (starter kit)
# Packet analysis engine for the Packet Analysis page of the dashboard.
# Takes a .pcap + one IP, extracts the domain names (plain DNS + TLS/QUIC SNI),
# ports and volumes, and applies 9 FIXED rules -> JSON for the page.
#
# The FIXED RULES decide OK/WARN/CRIT (never an AI). An AI, if any, only reads this JSON.
#
# Needs: tshark (package tshark / wireshark-common) ; optional: python3-maxminddb (owner/ASN).
# Usage:
#   python3 analyse_pcap.py --pcap capture.pcap --ip 192.168.100.40 \
#       [--watchlist watchlist.txt] [--seen seen_domains.json] \
#       [--whitelist-ports 80,443,53] [--vol-seuil 5000000] \
#       [--snort snort_alerts.json] [--out result.json]
# Note: the JSON keys stay in French (regle, nom, niveau, ...) because the page reads them.

import argparse
import concurrent.futures
import json
import os
import re
import socket
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timezone

VERSION = "v1 (starter kit)"

# Known DoH resolvers (encrypted DNS). Match by equality or suffix.
DOH_HOSTS = {
    "cloudflare-dns.com", "mozilla.cloudflare-dns.com", "chrome.cloudflare-dns.com",
    "one.one.one.one", "dns.google", "dns.google.com", "dns64.dns.google",
    "dns.quad9.net", "dns9.quad9.net", "dns10.quad9.net", "dns11.quad9.net",
    "doh.opendns.com", "doh.familyshield.opendns.com",
    "dns.nextdns.io", "dns.adguard.com", "dns-family.adguard.com",
    "doh.cleanbrowsing.org", "doh.mullvad.net", "dns.controld.com",
    "doh.dns.sb", "dns.switch.ch", "doh.libredns.gr",
}


def run_tshark(pcap, display_filter, fields):
    """Runs tshark in fields mode and returns a list of rows (lists of fields)."""
    cmd = ["tshark", "-r", pcap, "-n"]
    if display_filter:
        cmd += ["-Y", display_filter]
    cmd += ["-T", "fields"]
    for f in fields:
        cmd += ["-e", f]
    cmd += ["-E", "separator=\t"]
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, check=True).stdout
    except subprocess.CalledProcessError as e:
        sys.stderr.write("tshark failed: %s\n%s\n" % (e, e.stderr))
        sys.exit(2)
    rows = []
    for line in out.splitlines():
        if not line.strip():
            continue
        rows.append(line.split("\t"))
    return rows


def is_doh_host(host):
    h = host.lower().rstrip(".")
    if h in DOH_HOSTS:
        return True
    for d in DOH_HOSTS:
        if h == d or h.endswith("." + d):
            return True
    return False


def is_noise_domain(host):
    """Local noise not worth showing: mDNS (.local), service discovery
    (_tcp/_udp) and reverse lookups (.arpa). These are not destinations."""
    h = host.lower().rstrip(".")
    if not h:
        return True
    if h.endswith(".local") or h == "local":
        return True
    if h.endswith(".arpa"):
        return True
    if "._tcp" in h or "._udp" in h or "._sub" in h:
        return True
    return False


def is_private_ip(ip):
    p = ip.split(".")
    if len(p) != 4:
        return False
    try:
        a, b = int(p[0]), int(p[1])
    except ValueError:
        return False
    if a == 10:
        return True
    if a == 172 and 16 <= b <= 31:
        return True
    if a == 192 and b == 168:
        return True
    return False


def is_multicast_or_broadcast(ip):
    """Multicast (224-239.x.x.x, e.g. mDNS 224.0.0.251) or broadcast (255.255.255.255).
    These are not real DNS resolvers: ignored by R7."""
    p = ip.split(".")
    if len(p) != 4:
        return False
    try:
        a = int(p[0])
    except ValueError:
        return False
    if 224 <= a <= 239:
        return True
    if ip == "255.255.255.255":
        return True
    return False


def is_pf_resolver(ip, dns_ok):
    """A DNS resolver considered OK: the firewall (private IP ending in .1)
    or one listed in --dns-ok."""
    if ip in dns_ok:
        return True
    if is_private_ip(ip) and ip.endswith(".1"):
        return True
    return False


def _ptr_one(ip):
    try:
        return socket.gethostbyaddr(ip)[0].rstrip(".")
    except Exception:
        return None


def resolve_ptr(ips, timeout=2.5):
    """Reverse DNS (PTR) in parallel, with a time limit. Returns {ip: name|None}.
    IPs without PTR (NXDOMAIN) come back fast; the total time is capped anyway."""
    ips = [ip for ip in ips if ip]
    res = {ip: None for ip in ips}
    if not ips:
        return res
    socket.setdefaulttimeout(2.0)
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(16, len(ips))) as ex:
        futs = {ex.submit(_ptr_one, ip): ip for ip in ips}
        done, _ = concurrent.futures.wait(futs, timeout=timeout)
        for f in done:
            try:
                res[futs[f]] = f.result()
            except Exception:
                pass
    return res


def query_loki_snort(ip, base_url, hours=24, timeout=8):
    """Asks Loki for the Snort alerts that mention this IP in the last 'hours' hours.
    Returns a list of labels (grouped + counted), or None if Loki is unreachable."""
    end = int(time.time() * 1e9)
    start = end - int(hours * 3600 * 1e9)
    q = '{app="snort"} |= "%s"' % ip
    params = urllib.parse.urlencode({
        "query": q, "start": str(start), "end": str(end),
        "limit": "1000", "direction": "backward",
    })
    url = base_url.rstrip("/") + "/loki/api/v1/query_range?" + params
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            data = json.load(r)
    except Exception:
        return None
    lines = []
    for stream in data.get("data", {}).get("result", []):
        for v in stream.get("values", []):
            if len(v) > 1:
                lines.append(v[1])

    def sig(line):
        # Grouping key = the SIGNATURE only: [gid:sid:rev] + name + classification,
        # WITHOUT the variable part {proto} IP:port -> IP:port (else each port = 1 line).
        m = re.search(r'\[\d+:\d+:\d+\].*', line)
        s = m.group(0) if m else line
        c = s.find("{")
        if c >= 0:
            s = s[:c]
        return " ".join(s.split())[:160]

    c = Counter(sig(l) for l in lines if l.strip())
    # Group identical alerts, sorted by count (highest first)
    return ["%s  (x%d)" % (s, n) if n > 1 else s for s, n in c.most_common(20)]


def load_lines(path):
    items = set()
    if path and os.path.exists(path):
        with open(path, "r", encoding="utf-8") as fh:
            for ln in fh:
                ln = ln.strip()
                if ln and not ln.startswith("#"):
                    items.add(ln.lower())
    return items


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description="Analyses one capture for the Packet Analysis page")
    ap.add_argument("--pcap", required=True)
    ap.add_argument("--ip", required=True, help="IP of the device to analyse")
    ap.add_argument("--watchlist", help="Text file: one domain or IP to watch per line (R2)")
    ap.add_argument("--seen", help="JSON history domain->date (for rule R3 'new domain')")
    ap.add_argument("--whitelist-ports", default="80,443,53", help="Allowed TCP/UDP ports (CSV) (R4)")
    ap.add_argument("--vol-seuil", type=int, default=5_000_000, help="Outgoing bytes per destination before a warning (R6)")
    ap.add_argument("--snort", help="JSON: list of Snort alerts for this IP (otherwise Loki is asked) (R1)")
    ap.add_argument("--jours-neuf", type=int, default=7, help="Days without seeing a domain before it counts as new (R3)")
    ap.add_argument("--no-ptr", action="store_true", help="Turn off reverse DNS (PTR) on the top-volume IPs")
    ap.add_argument("--asn-db", default="/var/lib/geolite/GeoLite2-ASN.mmdb",
                    help="MaxMind ASN database (.mmdb) for the IP owners; default: the one installed by tools/geolite")
    ap.add_argument("--no-asn", action="store_true", help="Turn off the ASN / owner lookup")
    ap.add_argument("--dns-ok", default="", help="R7: DNS resolvers allowed besides the firewall (CSV of IPs). The firewall (private IP .1) is always OK.")
    ap.add_argument("--threat-domains", default=os.path.join(here, "threat_domains.txt"),
                    help="R9: file of malicious domains (one per line); default: threat_domains.txt next to this script")
    ap.add_argument("--threat-ips", default=os.path.join(here, "threat_ips.txt"),
                    help="R9: file of malicious IPs (one per line); default: threat_ips.txt next to this script")
    ap.add_argument("--beacon-min", type=int, default=5, help="R8: minimum number of connections to one destination to judge the rhythm")
    ap.add_argument("--beacon-cv", type=float, default=0.25, help="R8: max irregularity (std dev / mean of the intervals) to call it beaconing")
    ap.add_argument("--loki-url", default="http://192.168.100.15:3100", help="Base URL of Loki for R1 (Snort alerts)")
    ap.add_argument("--loki-hours", type=float, default=24, help="Window of Snort alerts to read from Loki (hours)")
    ap.add_argument("--no-loki", action="store_true", help="Do not ask Loki for Snort alerts")
    ap.add_argument("--out", help="Write the result JSON to this file")
    args = ap.parse_args()

    ip = args.ip
    whitelist_ports = {p.strip() for p in args.whitelist_ports.split(",") if p.strip()}
    watchlist = load_lines(args.watchlist)

    # --- Extraction: ONE single tshark pass over every outgoing packet of the IP ---
    # (much faster than one pass per field on large 60 s+ captures)
    # Fields: 0 time  1 ip.dst  2 ip.len  3 syn  4 ack  5 tcp.dstport
    #         6 udp.dstport  7 SNI  8 dns.response  9 dns.qry.name
    rows = run_tshark(
        args.pcap,
        "ip.src==%s" % ip,
        ["frame.time_epoch", "ip.dst", "ip.len",
         "tcp.flags.syn", "tcp.flags.ack", "tcp.dstport", "udp.dstport",
         "tls.handshake.extensions_server_name", "dns.flags.response", "dns.qry.name"],
    )

    domaines = defaultdict(lambda: {"vus": 0, "ips": set(), "source": set()})
    ports = defaultdict(int)
    vol = defaultdict(int)
    syn_times = defaultdict(list)            # R8: SYN timestamps per destination
    dns_servers = Counter()                  # R7: DNS resolver -> number of queries
    dns_clair = 0                            # number of plain-text DNS queries (with a name)

    def _truthy(x):
        return x in ("1", "True", "true")

    for r in rows:
        if len(r) < 10:
            r = r + [""] * (10 - len(r))
        t, dst, ln, syn, ack, tdp, udp_, sni, dresp, qry = r[:10]

        if dst and ln.isdigit():
            vol[dst] += int(ln)

        # Pure SYN (new TCP connection) -> port + rhythm (R8)
        if _truthy(syn) and not _truthy(ack):
            if tdp:
                ports["tcp/%s" % tdp] += 1
            if dst and t:
                try:
                    syn_times[dst].append(float(t))
                except ValueError:
                    pass

        if udp_:
            ports["udp/%s" % udp_] += 1

        # SNI (TLS / QUIC)
        if sni:
            host = sni.lower().rstrip(".")
            if host and not is_noise_domain(host):
                domaines[host]["vus"] += 1
                domaines[host]["source"].add("SNI")
                if dst:
                    domaines[host]["ips"].add(dst)

        # Plain-text DNS query: a query name is present and it is not a response.
        # (We already filter ip.src==device, so only outgoing queries pass;
        #  some tshark versions print "True"/"False" for dns.flags.response, not "1"/"0".)
        if qry and dresp.lower() != "true":
            # Only unicast counts as a "resolver": mDNS/LLMNR go to multicast
            # (224.0.0.251) or broadcast -> not a real resolver (R7).
            if dst and not is_multicast_or_broadcast(dst):
                dns_servers[dst] += 1
            host = qry.lower().rstrip(".")
            dns_clair += 1
            if not is_noise_domain(host):
                domaines[host]["vus"] += 1
                domaines[host]["source"].add("DNS")

    # --- IP -> domain (from the SNI of this capture), used by R8 and the top volume ---
    ip_to_dom = {}
    for h, vv in domaines.items():
        for ipx in vv["ips"]:
            ip_to_dom.setdefault(ipx, h)

    # --- Threat lists (R9) and allowed resolvers (R7) ---
    dns_ok = {x.strip() for x in args.dns_ok.split(",") if x.strip()}
    threat_domains = load_lines(args.threat_domains)
    threat_ips = load_lines(args.threat_ips)

    # --- History (new-domain rule) ---
    seen = {}
    if args.seen and os.path.exists(args.seen):
        try:
            with open(args.seen, "r", encoding="utf-8") as fh:
                seen = json.load(fh)
        except Exception:
            seen = {}
    maintenant = datetime.now(timezone.utc)
    first_run = (len(seen) == 0)              # nothing known before -> "new" not reliable yet
    nouveaux = []
    for host in domaines:
        if (not first_run) and (host not in seen):
            nouveaux.append(host)
        seen[host] = maintenant.isoformat()

    # --- Snort alerts: --snort file if given, otherwise a Loki query ---
    snort = None            # None = not asked/unreachable ; [] = none ; [..] = alerts
    loki_state = "off"      # for the R1 message: off / unreachable / ok
    if args.snort and os.path.exists(args.snort):
        try:
            with open(args.snort, "r", encoding="utf-8") as fh:
                snort = json.load(fh)
            loki_state = "ok"
        except Exception:
            snort = None
    elif not args.no_loki:
        snort = query_loki_snort(ip, args.loki_url, args.loki_hours)
        loki_state = "unreachable" if snort is None else "ok"

    # ================= THE 9 FIXED RULES =================
    findings = []

    # Rule 1: Snort alerts for this IP (from Loki)
    if snort is None:
        msg = ("Loki unreachable \u2014 Snort alerts not checked."
               if loki_state == "unreachable"
               else "Snort lookup turned off.")
        findings.append({"regle": 1, "nom": "Snort match (IP)", "niveau": "INFO", "detail": msg})
    elif len(snort) == 0:
        findings.append({"regle": 1, "nom": "Snort match (IP)", "niveau": "OK",
                         "detail": "No Snort alert for %s in %gh." % (ip, args.loki_hours)})
    else:
        findings.append({"regle": 1, "nom": "Snort match (IP)", "niveau": "CRIT",
                         "detail": "%d kind(s) of Snort alert in %gh." % (len(snort), args.loki_hours),
                         "elements": snort[:20]})

    # Rule 2: domain / IP on the watch list
    hits_watch = []
    if watchlist:
        for host in domaines:
            for w in watchlist:
                if host == w or host.endswith("." + w) or w in host:
                    hits_watch.append(host)
                    break
        for ipd in vol:
            if ipd.lower() in watchlist:
                hits_watch.append(ipd)
    if not watchlist:
        findings.append({"regle": 2, "nom": "Watch list", "niveau": "INFO",
                         "detail": "No watch list given."})
    elif hits_watch:
        findings.append({"regle": 2, "nom": "Watch list", "niveau": "CRIT",
                         "detail": "%d match(es)." % len(sorted(set(hits_watch))),
                         "elements": sorted(set(hits_watch))})
    else:
        findings.append({"regle": 2, "nom": "Watch list", "niveau": "OK",
                         "detail": "No match."})

    # Rule 3: domain never seen in the last N days
    if not args.seen:
        findings.append({"regle": 3, "nom": "New domain (%dd)" % args.jours_neuf,
                         "niveau": "INFO",
                         "detail": "No history given (--seen file). Gets precise after a few days."})
    elif first_run:
        findings.append({"regle": 3, "nom": "New domain (%dd)" % args.jours_neuf,
                         "niveau": "INFO",
                         "detail": "First run: building the history (%d domains remembered)." % len(domaines)})
    else:
        niveau = "WARN" if nouveaux else "OK"
        findings.append({"regle": 3, "nom": "New domain (%dd)" % args.jours_neuf,
                         "niveau": niveau,
                         "detail": "%d domain(s) never seen before." % len(nouveaux),
                         "elements": sorted(nouveaux)[:30]})

    # Rule 4: port outside the allow list
    off_list = {}
    for p, n in ports.items():
        num = p.split("/")[1]
        if num not in whitelist_ports:
            off_list[p] = n
    if off_list:
        findings.append({"regle": 4, "nom": "Port outside allow list", "niveau": "WARN",
                         "detail": "Ports: %s" % ", ".join(sorted(off_list)),
                         "elements": [{"port": k, "connexions": v} for k, v in sorted(off_list.items())]})
    else:
        findings.append({"regle": 4, "nom": "Port outside allow list", "niveau": "OK",
                         "detail": "Every port is on the allow list (%s)." % ",".join(sorted(whitelist_ports))})

    # Rule 5: encrypted DNS detected (DoH, DoT, DoQ)
    doh_hits = sorted({h for h in domaines if is_doh_host(h)})
    dot = "tcp/853" in ports          # DNS over TLS
    doq = "udp/853" in ports          # DNS over QUIC
    enc = []
    if doh_hits:
        enc.append("DoH (%s)" % ", ".join(doh_hits))
    if dot:
        enc.append("DoT (port 853)")
    if doq:
        enc.append("DoQ (QUIC port 853)")
    dns_chiffre = bool(enc)
    if dns_chiffre:
        findings.append({"regle": 5, "nom": "Encrypted DNS (DoH/DoT)", "niveau": "WARN",
                         "detail": "The device encrypts its DNS queries: %s. DNS names escape the log; the SNI of the connections stays visible." % " ; ".join(enc),
                         "elements": enc})
    else:
        findings.append({"regle": 5, "nom": "Encrypted DNS (DoH/DoT)", "niveau": "OK",
                         "detail": "No known encrypted DNS detected (no DoH, DoT or DoQ)."})

    # Rule 6: large outgoing volume
    big = [(d, o) for d, o in vol.items() if o >= args.vol_seuil]
    big.sort(key=lambda x: -x[1])
    if big:
        findings.append({"regle": 6, "nom": "Large outgoing volume", "niveau": "WARN",
                         "detail": "%d destination(s) above %d bytes." % (len(big), args.vol_seuil),
                         "elements": [{"ip": d, "octets": o} for d, o in big[:20]]})
    else:
        findings.append({"regle": 6, "nom": "Large outgoing volume", "niveau": "OK",
                         "detail": "No destination above %d bytes." % args.vol_seuil})

    # Rule 7: DNS that bypasses the firewall (filtering is skipped)
    rogue_dns = sorted({d for d in dns_servers if not is_pf_resolver(d, dns_ok)})
    if not dns_servers:
        findings.append({"regle": 7, "nom": "DNS outside the firewall", "niveau": "INFO",
                         "detail": "No plain-text DNS query seen (DoH/DoT possible: see R5)."})
    elif rogue_dns:
        findings.append({"regle": 7, "nom": "DNS outside the firewall", "niveau": "WARN",
                         "detail": "%d DNS resolver(s) other than the firewall: the device bypasses your filtering." % len(rogue_dns),
                         "elements": ["%s (%d queries)" % (d, dns_servers[d]) for d in rogue_dns]})
    else:
        findings.append({"regle": 7, "nom": "DNS outside the firewall", "niveau": "OK",
                         "detail": "Every DNS query goes through the firewall (%s)." % ", ".join(sorted(dns_servers))})

    # Rule 8: regular rhythm (beaconing) toward one destination
    def _ip_name(d):
        n = ip_to_dom.get(d)
        return "%s (%s)" % (d, n) if n else d
    beacons = []
    for dst, times in syn_times.items():
        if len(times) < args.beacon_min:
            continue
        times.sort()
        deltas = [t2 - t1 for t1, t2 in zip(times, times[1:])]
        if not deltas:
            continue
        mean = sum(deltas) / len(deltas)
        if mean < 2:                      # burst of near-simultaneous connections: not a beat
            continue
        var = sum((x - mean) ** 2 for x in deltas) / len(deltas)
        cv = (var ** 0.5) / mean if mean > 0 else 9
        if cv <= args.beacon_cv:
            beacons.append((dst, len(times), mean, cv))
    beacons.sort(key=lambda x: -x[1])
    if beacons:
        findings.append({"regle": 8, "nom": "Regular rhythm (beaconing)", "niveau": "WARN",
                         "detail": "%d destination(s) contacted at a regular interval (possible sign of C2/malware)." % len(beacons),
                         "elements": ["%s \u2014 %d connections, about every %.0f s (regularity \u00b1%.0f%%)"
                                      % (_ip_name(d), n, mean, cv * 100) for d, n, mean, cv in beacons[:20]]})
    else:
        findings.append({"regle": 8, "nom": "Regular rhythm (beaconing)", "niveau": "OK",
                         "detail": "No regular connection rhythm detected."})

    # Rule 9: match with a list of known threats (domains / IPs)
    threat_hits = []
    if threat_domains:
        for host in domaines:
            for w in threat_domains:
                if host == w or host.endswith("." + w) or w in host:
                    threat_hits.append(host)
                    break
    if threat_ips:
        cand_ips = set(vol.keys()) | set(dns_servers.keys())
        for h, vv in domaines.items():
            cand_ips |= set(vv["ips"])
        for ipd in cand_ips:
            if ipd.lower() in threat_ips:
                threat_hits.append(ipd)
    threat_hits = sorted(set(threat_hits))
    if not threat_domains and not threat_ips:
        findings.append({"regle": 9, "nom": "Threat list", "niveau": "INFO",
                         "detail": "No threat list loaded (threat_domains.txt / threat_ips.txt, see update-threats.sh)."})
    elif threat_hits:
        findings.append({"regle": 9, "nom": "Threat list", "niveau": "CRIT",
                         "detail": "%d match(es) with a list of known threats." % len(threat_hits),
                         "elements": threat_hits})
    else:
        findings.append({"regle": 9, "nom": "Threat list", "niveau": "OK",
                         "detail": "No match with the loaded threat lists."})

    # --- Overall verdict = worst level of the rules ---
    order = {"OK": 0, "INFO": 0, "WARN": 1, "CRIT": 2}
    worst = max((order.get(f["niveau"], 0) for f in findings), default=0)
    verdict = {0: "OK", 1: "WARN", 2: "CRIT"}[worst]

    # Top volumes: add the name (known SNI domain, otherwise reverse DNS PTR)
    top_vol = sorted(({"ip": d, "octets": o} for d, o in vol.items()),
                     key=lambda x: -x["octets"])[:15]
    # PTR only for top IPs without a known domain
    to_resolve = [e["ip"] for e in top_vol if e["ip"] not in ip_to_dom]
    ptr = resolve_ptr(to_resolve) if (to_resolve and not args.no_ptr) else {}
    # ASN / owner (MaxMind GeoLite2-ASN database)
    asn_reader = None
    if not args.no_asn and os.path.exists(args.asn_db):
        try:
            import maxminddb
            asn_reader = maxminddb.open_database(args.asn_db)
        except Exception:
            asn_reader = None
    for e in top_vol:
        e["nom"] = ip_to_dom.get(e["ip"]) or ptr.get(e["ip"]) or None
        e["org"] = None
        e["asn"] = None
        if asn_reader is not None:
            try:
                rec = asn_reader.get(e["ip"])
                if rec:
                    e["org"] = rec.get("name") or rec.get("autonomous_system_organization")
                    e["asn"] = rec.get("asn") or rec.get("autonomous_system_number")
                    if isinstance(e["asn"], int):
                        e["asn"] = "AS%d" % e["asn"]
            except Exception:
                pass
    if asn_reader is not None:
        try:
            asn_reader.close()
        except Exception:
            pass
    dom_list = sorted(
        ({"domaine": h, "vus": v["vus"], "ips": sorted(v["ips"]),
          "source": sorted(v["source"]), "surveille": h in set(hits_watch),
          "doh": is_doh_host(h), "nouveau": h in nouveaux} for h, v in domaines.items()),
        key=lambda x: (-x["vus"], x["domaine"]))

    resultat = {
        "version": VERSION,
        "genere": maintenant.isoformat(),
        "ip": ip,
        "pcap": os.path.basename(args.pcap),
        "verdict": verdict,
        "resume": {
            "domaines_uniques": len(domaines),
            "requetes_dns_clair": dns_clair,
            "doh": bool(dns_chiffre),
            "ports": sorted(ports.keys()),
            "octets_sortants_total": sum(vol.values()),
        },
        "regles": findings,
        "domaines": dom_list,
        "top_volume_sortant": top_vol,
    }

    # Save the updated history
    if args.seen:
        try:
            with open(args.seen, "w", encoding="utf-8") as fh:
                json.dump(seen, fh, ensure_ascii=False, indent=2)
        except Exception as e:
            sys.stderr.write("Cannot write the history: %s\n" % e)

    out_json = json.dumps(resultat, ensure_ascii=False, indent=2)
    if args.out:
        with open(args.out, "w", encoding="utf-8") as fh:
            fh.write(out_json)

    # Readable summary on standard output
    print("=" * 60)
    print("ANALYSIS %s  (IP %s)  ->  VERDICT: %s" % (VERSION, ip, verdict))
    print("=" * 60)
    print("Unique domains : %d   |   Plain DNS : %d   |   Encrypted DNS : %s"
          % (len(domaines), dns_clair, "YES" if dns_chiffre else "no"))
    print("Outgoing bytes : %d" % sum(vol.values()))
    print("Ports          : %s" % ", ".join(sorted(ports.keys())))
    print("-" * 60)
    print("THE %d RULES:" % len(findings))
    for f in findings:
        print("  [%-4s] R%d %-28s %s" % (f["niveau"], f["regle"], f["nom"], f["detail"]))
    print("-" * 60)
    print("DOMAINS (top 25):")
    for d in dom_list[:25]:
        tags = []
        if d["doh"]:
            tags.append("DoH")
        if d["surveille"]:
            tags.append("WATCHED")
        if d["nouveau"]:
            tags.append("NEW")
        tagtxt = ("  <" + ",".join(tags) + ">") if tags else ""
        print("  %3dx  %-45s [%s]%s" % (d["vus"], d["domaine"], "/".join(d["source"]), tagtxt))
    if args.out:
        print("-" * 60)
        print("Full JSON written to: %s" % args.out)


if __name__ == "__main__":
    main()
