#!/usr/bin/env python3
# geolite-service.py : v2026.12.22-4 (starter kit) : positions of IP addresses read from the free GeoLite2 databases of
#   MaxMind kept on your machine, for the n8n workflow "Carte des menaces" (node Collecter menaces, setting GEOLOCAL):
#   no daily limit, no IP sent to MaxMind, an answer in a few milliseconds.
#
# Where: any Linux machine that n8n can reach (for example the machine or container that runs n8n),
#   /usr/local/bin/geolite-service.py, started by the systemd service "geolite" (port 9837).
# Databases: /var/lib/geolite/GeoLite2-City.mmdb (country, city, position) and GeoLite2-ASN.mmdb (provider),
#   downloaded by /usr/local/bin/geolite-update.sh ; a replaced database is read again by itself (no restart).
# Needs: python3 and the maxminddb module (Debian/Ubuntu: apt install python3-maxminddb).
#
# Requests:
#   GET  /               state of the service: databases loaded and their date
#   GET  /ip/8.8.8.8     one IP (add ?lang=en for English names ; French by default)
#   POST /lot            several IPs at once: {"ips": ["1.2.3.4", ...], "langue": "en"} (2000 at most)
# Fields of an IP (same short names as the cache of the node Collecter menaces):
#   la, lo  latitude, longitude (null if unknown)       r  accuracy radius in km
#   c       country code (e.g. CA)                       p  country name (in the chosen language when MaxMind has it)
#   v       city                                         o  provider (organisation of the AS number)
#   trouve  true if the IP is in the database
#
# Test without starting the service:  python3 /usr/local/bin/geolite-service.py --test 8.8.8.8 1.1.1.1
# Written by Claude (Anthropic) for the MY HOMELAB project - December 2026

import ipaddress
import json
import os
import sys
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import maxminddb

VERSION = "v2026.12.22-4"
PORT = int(os.environ.get("GEOLITE_PORT", "9837"))
FOLDER = os.environ.get("GEOLITE_FOLDER", "/var/lib/geolite")
DATABASES = {"city": "GeoLite2-City.mmdb", "asn": "GeoLite2-ASN.mmdb"}
MAX_BATCH = 2000

_lock = threading.Lock()
_readers = {}   # name -> {"path", "mtime", "reader"}


def reader(name):
    """The reader of the database, opened again if the file was replaced ; None if the database is missing."""
    path = os.path.join(FOLDER, DATABASES[name])
    try:
        mtime = os.stat(path).st_mtime
    except OSError:
        return None
    with _lock:
        r = _readers.get(name)
        if r is None or r["mtime"] != mtime:
            new = maxminddb.open_database(path, maxminddb.MODE_MMAP)
            if r is not None:
                try:
                    r["reader"].close()
                except Exception:
                    pass
            r = {"path": path, "mtime": mtime, "reader": new}
            _readers[name] = r
            print("database loaded: %s (built on %s)" % (DATABASES[name], build_date(new)), flush=True)
        return r["reader"]


def build_date(r):
    try:
        return datetime.fromtimestamp(r.metadata().build_epoch, timezone.utc).strftime("%Y-%m-%d")
    except Exception:
        return None


def name_of(x, lang):
    names = (x or {}).get("names") or {}
    return names.get(lang) or names.get("en") or ""


def lookup(ip, lang="fr"):
    """The fields of one IP ; None if the address is not a valid IP."""
    try:
        ipaddress.ip_address(ip)
    except ValueError:
        return None
    rep = {"la": None, "lo": None, "r": None, "c": "", "p": "", "v": "", "o": "", "trouve": False}
    city, asn = reader("city"), reader("asn")
    d = city.get(ip) if city else None
    if d:
        loc = d.get("location") or {}
        country = d.get("country") or d.get("registered_country") or {}
        rep.update(
            la=loc.get("latitude"), lo=loc.get("longitude"), r=loc.get("accuracy_radius"),
            c=country.get("iso_code") or "", p=name_of(country, lang), v=name_of(d.get("city"), lang), trouve=True,
        )
    a = asn.get(ip) if asn else None
    if a:
        rep["o"] = str(a.get("autonomous_system_organization") or "")[:40]
    return rep


def state():
    rep = {"ok": False, "version": VERSION, "bases": {}}
    for n in DATABASES:
        r = reader(n)
        rep["bases"][n] = build_date(r) if r else None
    rep["ok"] = rep["bases"]["city"] is not None
    return rep


def clean_lang(x):
    x = str(x or "fr").strip().lower()
    return x if x.isalpha() and len(x) <= 5 else "fr"


class Service(BaseHTTPRequestHandler):
    def send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        try:
            u = urlparse(self.path)
            if u.path.startswith("/ip/"):
                ip = u.path[4:].strip()
                lang = clean_lang((parse_qs(u.query).get("lang") or ["fr"])[0])
                r = lookup(ip, lang)
                if r is None:
                    return self.send(400, {"ok": False, "error": "invalid IP address"})
                return self.send(200, dict(r, ip=ip, ok=True))
            return self.send(200, state())
        except Exception as e:
            return self.send(500, {"ok": False, "error": str(e)[:200]})

    def do_POST(self):
        try:
            if not self.path.startswith("/lot"):
                return self.send(404, {"ok": False, "error": "unknown path (POST /lot)"})
            n = int(self.headers.get("Content-Length") or 0)
            if n > 200000:
                return self.send(413, {"ok": False, "error": "request too big"})
            j = json.loads(self.rfile.read(n).decode("utf-8") or "{}")
            lang = clean_lang(j.get("langue") or j.get("lang"))
            ips = [str(x).strip() for x in (j.get("ips") or [])][:MAX_BATCH]
            res = {}
            for ip in ips:
                r = lookup(ip, lang)
                if r is not None:
                    res[ip] = r
            return self.send(200, {"ok": reader("city") is not None, "resultats": res})
        except Exception as e:
            return self.send(500, {"ok": False, "error": str(e)[:200]})

    def log_message(self, format, *args):
        pass  # no line per request (one every 5 minutes from n8n)


def main(args):
    if "--test" in args:
        ips = [a for a in args if a != "--test"] or ["8.8.8.8"]
        print(json.dumps(state(), ensure_ascii=False))
        for ip in ips:
            print(ip, json.dumps(lookup(ip, "en"), ensure_ascii=False))
        return 0
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Service)
    print("geolite-service %s: listening on port %d" % (VERSION, PORT), flush=True)
    state()
    server.serve_forever()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
