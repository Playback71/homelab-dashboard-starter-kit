#!/usr/bin/env python3
# create-credentials.py : v2026.12.24-1 (starter kit) : first version
# Creates the n8n credentials used by the kit workflows (pfSense API, UniFi API, Proxmox1 API, Proxmox2 API,
# Home Assistant token), then links every kit node that uses them (Verifier system, Alertes connexions,
# Erreurs des workflows...) to the right credential. Your keys are typed here (hidden), sent once to your
# n8n over its API, and never written to any file.
#
#   python3 create-credentials.py            asks for each key (Enter = skip that credential)
#   python3 create-credentials.py --link     only links the nodes to credentials that already exist
#
# When to use it:
#   - a new install: after importing the workflows of the kit (step 7 of INSTALL_EN.txt);
#   - after kit_updater.py, if it said "create the credential ... yourself" (a key that was never filled in).
#   kit_updater.py already moves the keys you typed in the nodes to credentials by itself.
#
# Needs: Python 3.8+, network access to n8n, and an n8n API key (n8n: Settings, n8n API, Create an API key).
# If updater/kit-updater.json exists next to the kit, its n8n_url and n8n_api_key are used.
# Written by Claude (Anthropic) for the MY HOMELAB project - December 2026

import getpass
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

# name in n8n, header name, what to type, example of the value
CREDENTIALS = [
    ("pfSense API", "X-API-Key", "pfSense REST API key (System, REST API, Keys)", "the key itself"),
    ("UniFi API", "X-API-Key", "UniFi Network API key (UniFi Network, Settings, Control Plane, Integrations)", "the key itself"),
    ("Proxmox1 API", "Authorization", "Proxmox token of your first node", "PVEAPIToken=n8n@pve!monitor=xxxxxxxx-xxxx-..."),
    ("Proxmox2 API", "Authorization", "Proxmox token of your second node (Enter alone = same as Proxmox1)", "PVEAPIToken=..."),
    ("Home Assistant token", "Authorization", "Home Assistant long-lived token (your profile, Security)", "Bearer eyJ... (with 'Bearer ' in front)"),
]


def say(msg=""):
    print(msg, flush=True)


class N8n:
    def __init__(self, url, key):
        self.url, self.key = url.rstrip("/"), key

    def call(self, method, path, body=None):
        req = urllib.request.Request(self.url + "/api/v1" + path, method=method,
                                     data=json.dumps(body).encode() if body is not None else None,
                                     headers={"X-N8N-API-KEY": self.key, "Content-Type": "application/json",
                                              "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                txt = r.read().decode()
                return json.loads(txt) if txt else {}
        except urllib.error.HTTPError as e:
            raise RuntimeError("n8n API %s %s: HTTP %s %s" % (method, path, e.code, e.read().decode()[:300]))
        except urllib.error.URLError as e:
            raise RuntimeError("n8n API not reachable (%s): %s" % (self.url, e.reason))

    def pages(self, path):
        res, cursor = [], None
        while True:
            sep = "&" if "?" in path else "?"
            d = self.call("GET", path + sep + "limit=100" + ("&cursor=" + urllib.parse.quote(cursor, safe="") if cursor else ""))
            res += d.get("data", [])
            cursor = d.get("nextCursor")
            if not cursor:
                return res

    def credentials(self):
        """{name: id} of your Header Auth credentials, or None if your n8n version cannot list them."""
        try:
            return {c["name"]: c["id"] for c in self.pages("/credentials") if c.get("type") == "httpHeaderAuth"}
        except RuntimeError as e:
            if "HTTP 404" in str(e) or "HTTP 405" in str(e):
                return None
            raise


def settings():
    here = os.path.dirname(os.path.abspath(__file__))
    cfg = os.path.join(here, "..", "..", "updater", "kit-updater.json")
    url = key = ""
    if os.path.exists(cfg):
        with open(cfg, encoding="utf-8") as f:
            c = json.load(f)
        url, key = c.get("n8n_url", ""), c.get("n8n_api_key", "")
        if url and key:
            say("Using n8n_url and n8n_api_key from updater/kit-updater.json (%s)." % url)
    if not url:
        url = input("n8n address [http://localhost:5678]: ").strip() or "http://localhost:5678"
    if not key:
        key = getpass.getpass("n8n API key (hidden): ").strip()
    return N8n(url, key)


def link(api, known):
    """Puts the id of each credential in the kit nodes that use it by name (and have no valid id yet)."""
    ids = set(known.values())
    total = 0
    for w in api.pages("/workflows"):
        if w.get("isArchived"):
            continue
        wf = api.call("GET", "/workflows/" + str(w["id"]))
        changed = []
        for n in wf.get("nodes", []):
            cred = (n.get("credentials") or {}).get("httpHeaderAuth")
            if cred and cred.get("name") in known and cred.get("id") not in ids:
                cred["id"] = known[cred["name"]]
                changed.append(n["name"])
        if changed:
            body = {"name": wf["name"], "nodes": wf["nodes"], "connections": wf["connections"],
                    "settings": {k: v for k, v in (wf.get("settings") or {}).items()
                                 if k in ("executionOrder", "saveDataErrorExecution", "saveDataSuccessExecution",
                                          "saveManualExecutions", "saveExecutionProgress", "executionTimeout",
                                          "errorWorkflow", "timezone", "callerPolicy")}}
            if wf.get("staticData"):
                body["staticData"] = wf["staticData"]
            api.call("PUT", "/workflows/" + str(wf["id"]), body)
            if wf.get("active"):
                try:
                    api.call("POST", "/workflows/%s/activate" % wf["id"])
                except RuntimeError:
                    pass
            say("  %s: %d node(s) linked (%s)" % (wf["name"], len(changed), ", ".join(changed[:6]) + (" ..." if len(changed) > 6 else "")))
            total += len(changed)
    if not total:
        say("  nothing to link (every node already has its credential)")


def main():
    only_link = "--link" in sys.argv[1:]
    api = settings()
    known = api.credentials()
    if known is None:
        say("Note: your n8n version cannot list credentials through the API: a credential with the same name")
        say("      may be created twice. Skip (Enter) the ones you already have.")
        known = {}
    if not only_link:
        say("\nCredentials to create (Enter = skip). The keys are hidden while you type.")
        created, kept, proxmox1 = 0, 0, None
        for name, header, what, example in CREDENTIALS:
            if name in known:
                say("  %-22s already exists in n8n, kept" % name)
                kept += 1
                continue
            say("  %s  (%s header) : %s\n      example: %s" % (name, header, what, example))
            value = getpass.getpass("      value: ").strip()
            if not value and name == "Proxmox2 API" and proxmox1:
                value = proxmox1
            if not value:
                say("      skipped")
                continue
            if header == "Authorization" and name.startswith("Proxmox") and not value.startswith("PVEAPIToken="):
                value = "PVEAPIToken=" + value
            if name == "Home Assistant token" and not value.lower().startswith("bearer "):
                value = "Bearer " + value
            if name == "Proxmox1 API":
                proxmox1 = value
            d = api.call("POST", "/credentials", {"name": name, "type": "httpHeaderAuth",
                                                   "data": {"name": header, "value": value}})
            known[name] = d["id"]
            created += 1
            say("      created")
        say("\n%d created, %d kept. No key was written to any file." % (created, kept))
    say("\nLinking the kit nodes to their credentials...")
    link(api, known)
    say("\nDone. In n8n, open Verifier system and run a scan (button of the Journal page) to check.")


if __name__ == "__main__":
    try:
        main()
    except RuntimeError as e:
        say("ERROR: %s" % e)
        sys.exit(1)
    except KeyboardInterrupt:
        say("\nStopped: nothing more was changed.")
        sys.exit(1)
