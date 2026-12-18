#!/usr/bin/env python3
# n8n-version.py : v2026.12.17-1 : English version for the starter kit (same answer as the original v2026.12.13-1:
#   the latest stable version comes from GitHub, because n8n 3 is not published on npm)
#
# What it does: a tiny web service for the node check_n8n_updates of the "Verifier system" workflow (morning report).
# It finds the n8n container, reads its version (n8n --version inside the container) and compares it with the latest
# stable n8n release on GitHub. "Préparer systèmes" then decides OK or WARN, never this script.
#
# Where: on the machine that runs the n8n container (it uses docker ps and docker exec, so it runs as root),
# for example /usr/local/bin/n8n-version.py, started by the systemd service n8n-version (tools/n8n-version.service).
# It answers on port 9836 (change it with the environment variable N8N_VERSION_PORT).
#
# JSON answer:
#   ok          true if everything was read; false otherwise (the reason is in error)
#   container   the n8n container found (for example n8n or root-n8n-1)
#   image       the image asked for this container (for example docker.n8n.io/n8nio/n8n:3.6.5)
#   installed   installed version (n8n --version in the container)
#   latest      latest stable n8n: the release marked "Latest" on GitHub (n8n-io/n8n);
#               betas (pre-releases) and fixes of older versions are never "Latest"
#   published   release date of latest (YYYY-MM-DD)
#   update      true if latest is newer than installed
#   major       true if latest is a new major version (for example 3.x to 4.x)
#   checked     time of the check in UTC, without time zone (for example 2026-12-17T21:00:51),
#               the way "Préparer systèmes" reads it
#   source      where latest comes from
#   error       the reason when ok is false, otherwise null
#
# Test without the service:  python3 n8n-version.py --once
# A good answer is kept 10 minutes (1 minute after an error), so GitHub is not called on every request
# (GitHub allows 60 requests per hour without a key).

import json
import os
import re
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = "v2026.12.17-1"
PORT = int(os.environ.get("N8N_VERSION_PORT", "9836"))
GITHUB = "https://api.github.com/repos/n8n-io/n8n/releases/latest"
SOURCE = "GitHub n8n-io/n8n, release marked Latest"
KEEP_OK = 600       # seconds: a good answer is kept 10 minutes
KEEP_ERROR = 60     # seconds: after an error, new try after one minute

_lock = threading.Lock()
_memory = {"time": 0.0, "keep": 0, "answer": None}


def numbers(text):
    """'n8n@3.4.2', 'v3.4.2' or '3.4.2' -> (3, 4, 2); None if no readable version."""
    m = re.search(r"(\d+)\.(\d+)\.(\d+)", str(text or ""))
    return tuple(int(x) for x in m.groups()) if m else None


def short(text):
    """'n8n@3.4.2' -> '3.4.2'; None if unreadable."""
    n = numbers(text)
    return ".".join(str(x) for x in n) if n else None


def command(args, delay):
    """Runs a command and returns what it prints; on failure, RuntimeError with a short message."""
    try:
        r = subprocess.run(args, capture_output=True, text=True, timeout=delay)
    except FileNotFoundError:
        raise RuntimeError("command not found: " + args[0])
    except subprocess.TimeoutExpired:
        raise RuntimeError("no answer after %d s: %s" % (delay, " ".join(args)))
    if r.returncode != 0:
        lines = (r.stderr or r.stdout or "").strip().splitlines()
        raise RuntimeError("%s: failed (code %d): %s"
                           % (" ".join(args[:3]), r.returncode, lines[-1][:150] if lines else "no message"))
    return r.stdout


def image_name(image):
    """'docker.n8n.io/n8nio/n8n:3.6.5' -> 'n8n': last name of the image, without the tag or the digest."""
    return image.split("@")[0].split("/")[-1].split(":")[0]


def find_container():
    """The running n8n container: first by its image (n8nio/n8n), otherwise by its name (for example root-n8n-1)."""
    out = command(["docker", "ps", "--format", "{{.Names}}\t{{.Image}}"], 20)
    containers = [line.split("\t", 1) for line in out.splitlines() if "\t" in line]
    for name, image in containers:
        if image_name(image.strip()) == "n8n":
            return name.strip()
    # Between a "docker compose pull" and the "up -d", docker ps shows the image by its id: look for the name.
    for name, image in containers:
        if re.search(r"(^|[-_])n8n([-_]\d+)?$", name.strip()):
            return name.strip()
    raise RuntimeError("no running n8n container (docker ps)")


def asked_image(name):
    """The image asked for this container, as Docker kept it (for example docker.n8n.io/n8nio/n8n:3.6.5)."""
    try:
        return command(["docker", "inspect", "--format", "{{.Config.Image}}", name], 20).strip() or None
    except RuntimeError:
        return None  # not a problem: this field is only information


def installed_version(name):
    out = command(["docker", "exec", name, "n8n", "--version"], 60)
    v = short(out)
    if not v:
        raise RuntimeError("installed version unreadable: " + out.strip()[:80])
    return v


def latest_stable():
    """(version, date) of the release marked "Latest" on GitHub."""
    request = urllib.request.Request(GITHUB, headers={
        "User-Agent": "homelab-n8n-version",  # GitHub refuses requests without a User-Agent
        "Accept": "application/vnd.github+json",
    })
    try:
        with urllib.request.urlopen(request, timeout=15) as r:
            j = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        if e.code in (403, 429) and e.headers.get("X-RateLimit-Remaining") == "0":
            raise RuntimeError("GitHub: limit of 60 requests per hour reached, new try at the next scan")
        raise RuntimeError("GitHub answered HTTP %d (%s)" % (e.code, e.reason))
    except urllib.error.URLError as e:
        raise RuntimeError("GitHub cannot be reached: %s" % e.reason)
    except Exception as e:
        raise RuntimeError("cannot read GitHub: %s" % e)
    if not isinstance(j, dict):
        raise RuntimeError("unexpected answer from GitHub")
    if j.get("prerelease") or j.get("draft"):
        raise RuntimeError("GitHub gives a pre-release as \"Latest\": %s" % j.get("tag_name"))
    v = short(j.get("tag_name"))
    if not v:
        raise RuntimeError("version unreadable on GitHub: %s" % str(j.get("tag_name"))[:60])
    return v, (str(j.get("published_at") or "")[:10] or None)


def check():
    """One full check; never raises an exception (the error goes into error)."""
    ans = {
        "ok": False, "container": None, "image": None, "installed": None, "latest": None, "published": None,
        "update": False, "major": False,
        "checked": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S"),
        "source": SOURCE, "error": None,
    }
    try:
        ans["container"] = find_container()
        ans["image"] = asked_image(ans["container"])
        ans["installed"] = installed_version(ans["container"])
        ans["latest"], ans["published"] = latest_stable()
        installed, latest = numbers(ans["installed"]), numbers(ans["latest"])
        ans["update"] = latest > installed
        ans["major"] = latest[0] > installed[0]
        ans["ok"] = True
    except Exception as e:
        ans["error"] = str(e)[:300]
    return ans


def log(ans):
    """One line in the service log per check (journalctl -u n8n-version)."""
    if ans["ok"]:
        state = ("update available" + (" (major)" if ans["major"] else "")) if ans["update"] else "up to date"
        print("%s: installed %s, latest stable %s: %s" % (ans["container"], ans["installed"], ans["latest"], state),
              flush=True)
    else:
        print("error: " + ans["error"], file=sys.stderr, flush=True)


def answer():
    """The answer kept in memory, checked again when it is too old."""
    with _lock:
        now = time.monotonic()
        if _memory["answer"] is None or now - _memory["time"] >= _memory["keep"]:
            ans = check()
            log(ans)
            _memory.update(time=now, keep=KEEP_OK if ans["ok"] else KEEP_ERROR, answer=ans)
        return _memory["answer"]


class Service(BaseHTTPRequestHandler):
    def do_GET(self):
        body = json.dumps(answer(), ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        pass  # no line per request: log() already writes one line per check


def main(args):
    if "--once" in args:
        ans = check()
        print(json.dumps(ans, ensure_ascii=False, indent=2))
        return 0 if ans["ok"] else 1
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Service)
    print("n8n-version %s: listening on port %d" % (VERSION, PORT), flush=True)
    server.serve_forever()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
