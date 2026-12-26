#!/usr/bin/env python3
# analyse_service.py - v1 (starter kit)
# Small HTTP service for the Packet Analysis page of the dashboard.
#   GET /?ip=<ipv4>&dur=<sec>  -> runs capture_and_analyze.sh -> returns its JSON
#   GET /?ip=<ipv4>&dl=1       -> returns the last capture of that IP as a .pcap,
#                                 filtered on that IP (does NOT start a new capture)
# Nginx relays /analyse-data/ to this service (see dashboard/nginx-example/default.conf).
# Why not n8n: if n8n runs in Docker it is isolated from the host where tshark,
# the SSH key and the script live. This service runs directly on that host.
# Started by systemd (analyse.service), as root (to read the SSH key and run the capture).
# Note: the JSON key "erreur" (= error) is kept as-is because the page reads it.

import json
import os
import re
import subprocess
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

PORT = 8099
BASE = "/opt/analyse"
SCRIPT = "/opt/analyse/capture_and_analyze.sh"
IPV4 = re.compile(r'^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$')


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # keep the journal quiet

    def do_GET(self):
        q = parse_qs(urlparse(self.path).query)
        ip = (q.get('ip', [''])[0] or '').strip()
        try:
            dur = int(q.get('dur', ['30'])[0])
        except ValueError:
            dur = 30
        dur = max(5, min(120, dur))

        if not IPV4.match(ip):
            return self._send({"erreur": "invalid IP"})

        # Download of the last capture (does NOT start a new capture)
        if q.get('dl'):
            return self._send_pcap(ip)

        try:
            res = subprocess.run(
                ["sh", SCRIPT, ip, str(dur)],
                capture_output=True, text=True, timeout=dur + 90
            )
            try:
                data = json.loads(res.stdout)
            except Exception:
                data = {
                    "erreur": "unreadable output from the script",
                    "brut": (res.stdout or "")[:800],
                    "stderr": (res.stderr or "")[:400],
                }
        except subprocess.TimeoutExpired:
            data = {"erreur": "capture took too long (timeout)"}

        self._send(data)

    def _send_pcap(self, ip):
        path = os.path.join(BASE, "cap_%s.pcap" % ip)
        if not (os.path.isfile(path) and os.path.getsize(path) > 0):
            return self._send({"erreur": "no capture available for %s (run a capture first)" % ip})
        ts = time.strftime("%Y-%m-%d_%H-%M-%S", time.localtime(os.path.getmtime(path)))
        # The capture is NOT filtered (all traffic of the interface). Filter it on the
        # device before sending, so the .pcap only holds that device's traffic.
        serve_path = path
        filt = os.path.join(BASE, "cap_%s_filtered.pcap" % ip)
        try:
            r = subprocess.run(
                ["tshark", "-r", path, "-w", filt, "-Y", "ip.addr==%s" % ip],
                capture_output=True, text=True, timeout=60)
            if r.returncode == 0 and os.path.isfile(filt) and os.path.getsize(filt) > 0:
                serve_path = filt
        except Exception:
            serve_path = path     # if anything goes wrong: send the full capture
        try:
            with open(serve_path, "rb") as fh:
                body = fh.read()
        except Exception:
            return self._send({"erreur": "cannot read the pcap"})
        fname = "cap_%s_%s.pcap" % (ip, ts)
        self.send_response(200)
        self.send_header("Content-Type", "application/vnd.tcpdump.pcap")
        self.send_header("Content-Disposition", 'attachment; filename="%s"' % fname)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send(self, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
