#!/usr/bin/env python3
# kit_updater.py : v2026.12.28-1 : end-of-update reminder: after a successful update the tool now prints the manual
#   follow-up steps it never does for you - copy any new Nginx relays (for example /analyse-data/) and the gzip block
#   from the example config into your real config by hand and restart Nginx, rebuild the Aurora and Light pages with
#   scripts/make_style.py, and install GeoLite yourself if you use the threat map (details in UPDATE.txt "WHAT'S NEW")
# v2026.12.24-1 : keys moved to n8n credentials: when the kit moves a key from a node header
#   (X-API-Key, Authorization) to an n8n credential, the update creates that credential with the key you already
#   typed in the node and links the node to it (nothing to type again); a credential that already exists with the
#   same name is reused; a node where the key was never filled in (A_REMPLIR) is listed, to create yourself
#   (tools/n8n/create-credentials.py)
# v2026.12.17-6 : the settings of the nodes (On Error, Retry On Fail...) and of the workflows
#   (Save successful executions...) are updated too, unless you changed the same setting (yours is kept and listed)
# v2026.12.17-2 : Android note: the app is at 1.3, same signing key from 1.2
# Full history: VERSIONS.txt
# Updates an installed MY HOMELAB starter kit (dashboard pages + n8n workflows) to the latest version on GitHub,
# whatever version you installed, and keeps your own changes (addresses, keys, edits).
#
#   python3 kit_updater.py check            show what would change, touch nothing (dry run)
#   python3 kit_updater.py update           choose what to update (check boxes), then backup, update, verify;
#                                           restores the backup by itself if anything fails
#   python3 kit_updater.py update --all     same, without the choice: everything that can be updated
#   python3 kit_updater.py backups          list the backups
#   python3 kit_updater.py restore [NAME]   put a backup back (the latest one if no name)
#
# How it keeps your changes (a "3-way merge", the same idea git uses):
#   1. for each file, it finds in the kit's history the version you most likely started from (the BASE),
#   2. it looks at what YOU changed (BASE -> your file) and what the KIT changed (BASE -> latest),
#   3. it applies both. If you and the kit changed the same lines, that is a conflict: it stops before
#      touching anything and lists the files, so you can decide.
# n8n workflows are handled the same way, node by node, through the n8n API (your key stays in the config file).
#
# Needs: Python 3.8+, git, and network access to GitHub. Settings: kit-updater.json (copy kit-updater.example.json).
# Built by Playback71 for the MY HOMELAB project, with the help of Claude (Anthropic) - December 2026

import copy
import hashlib
import datetime
import difflib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG_FILE = os.path.join(HERE, "kit-updater.json")
STATE_FILE = ".kit-updater-state.json"   # written in the dashboard folder after each update

# Files of the dashboard that hold YOUR data or are written by your own scripts: never touched
SKIP_PREFIXES = ("documents/", "nginx-example/", "images/")
SKIP_FILES = {"echeances.json", "sante-truenas.json", "apps-updates.json", STATE_FILE}
TEXT_EXT = {".html", ".js", ".css", ".txt", ".json", ".py", ".md", ".svg", ".conf"}
MIN_MATCH = 0.5          # below this similarity, a file is treated as "yours" and left alone

ANDROID_NOTE = """\
About the Android app: it is not updated by this tool, and you usually don't need to update it.
  - The app only opens your dashboard: the new pages show up in it without updating the app
    (clear the app cache after the update).
  - The app is now at version 1.3 (ready-made APK on the Releases page). From version 1.2, every APK is
    signed with the same key, so a new version installs over the old one. If your app works, you can keep it.
  - If you have 1.0 or 1.1, uninstall it once first (different signing key), then install the APK and
    type your dashboard address once.
"""

MANUAL_STEPS = """\
Things this tool never does for you (on purpose). Do them by hand if a version you just crossed
added them - the "WHAT'S NEW" sections of UPDATE.txt list the exact lines for each version:
  1. Nginx relays and options. New relays (for example /analyse-data/) and the gzip block live in
     dashboard/nginx-example/default.conf as a REFERENCE ONLY; this tool never touches your real
     config. Copy any new lines into your real config by hand (edit the file in place), then check
     and restart Nginx:
       docker exec dashboard-web nginx -t
       docker restart dashboard-web
  2. Aurora and Light pages. Rebuild them after the update:
       python3 scripts/make_style.py <site folder> all <version>
  3. GeoLite (optional, only for the map of threats). Install it yourself:
       bash tools/geolite/install-geolite.sh
This is on purpose: the tool never rewrites a running reverse-proxy config or installs system
services on its own.
"""


# ---------------------------------------------------------------- small helpers

def say(msg=""):
    print(msg, flush=True)


def die(msg):
    say("ERROR: " + msg)
    sys.exit(1)


def run(args, cwd=None, check=True):
    p = subprocess.run(args, cwd=cwd, capture_output=True, text=True)
    if check and p.returncode != 0:
        die("command failed: " + " ".join(args) + "\n" + (p.stderr or p.stdout))
    return p


def read_bytes(path):
    with open(path, "rb") as f:
        return f.read()


def h(b):
    return hashlib.sha256(b).hexdigest()


def similarity(a, b):
    """How close two texts are, from 0 to 1, compared line by line (fast enough for big pages)."""
    if a == b:
        return 1.0
    la, lb = a.splitlines(), b.splitlines()
    return difflib.SequenceMatcher(None, la, lb, autojunk=False).ratio()


def load_config():
    if not os.path.exists(CONFIG_FILE):
        die("no kit-updater.json next to this script. Copy kit-updater.example.json to kit-updater.json and fill it in.")
    with open(CONFIG_FILE, encoding="utf-8") as f:
        c = json.load(f)
    c.setdefault("repo", "https://github.com/Playback71/homelab-dashboard-starter-kit.git")
    c.setdefault("branch", "main")
    c.setdefault("cache_dir", os.path.join(HERE, ".kit-cache"))
    c.setdefault("backup_dir", os.path.join(HERE, "kit-backups"))
    c.setdefault("dashboard_url", "")
    c.setdefault("n8n_url", "")
    c.setdefault("n8n_api_key", "")
    if not c.get("dashboard_dir") or not os.path.isdir(c["dashboard_dir"]):
        die("dashboard_dir in kit-updater.json must be the folder your web server serves (where index.html is).")
    return c


# ---------------------------------------------------------------- the kit repository (history)

class Kit:
    def __init__(self, cfg):
        self.dir = os.path.join(cfg["cache_dir"], "repo")
        self.branch = cfg["branch"]
        if not os.path.isdir(os.path.join(self.dir, ".git")):
            say("Downloading the kit history from GitHub (first time only)...")
            os.makedirs(cfg["cache_dir"], exist_ok=True)
            run(["git", "clone", "--quiet", cfg["repo"], self.dir])
        else:
            say("Getting the latest kit version from GitHub...")
            run(["git", "fetch", "--quiet", "origin"], cwd=self.dir)
        self.head = run(["git", "rev-parse", "origin/" + self.branch], cwd=self.dir).stdout.strip()
        self._versions = {}

    def files(self, prefix):
        out = run(["git", "ls-tree", "-r", "--name-only", self.head, "--", prefix], cwd=self.dir).stdout
        return [l for l in out.splitlines() if l]

    def show(self, commit, path):
        p = subprocess.run(["git", "show", commit + ":" + path], cwd=self.dir, capture_output=True)
        return p.stdout if p.returncode == 0 else None

    def time(self, commit):
        return int(run(["git", "show", "-s", "--format=%ct", commit], cwd=self.dir).stdout.strip() or 0)

    def versions(self, path):
        """All distinct versions of a file in the kit history: list of (commit, bytes), newest first."""
        if path in self._versions:
            return self._versions[path]
        out = run(["git", "log", "--format=%H", self.head, "--", path], cwd=self.dir).stdout.split()
        seen, res = set(), []
        for c in out:
            b = self.show(c, path)
            if b is not None and b not in seen:
                seen.add(b)
                res.append((c, b))
        self._versions[path] = res
        return res

    def best_base(self, path, mine, hint=None):
        """The kit version you most likely started from, and how close your file is to it."""
        vs = self.versions(path)
        if not vs:
            return None, None, 0.0
        for c, b in vs:
            if b == mine:
                return c, b, 1.0
        txt = mine.decode("utf-8", "replace")
        scored = [(similarity(b.decode("utf-8", "replace"), txt), c, b) for c, b in vs]
        best = max(scored, key=lambda x: x[0])
        # hint = sha256 of the kit version written by the last update: preferred when it is about as close
        for sc, c, b in scored:
            if hint and h(b) == hint and sc >= best[0] - 0.02:
                return c, b, sc
        return best[1], best[2], best[0]


def merge3(mine, base, theirs):
    """git merge-file on three texts. Returns (merged_text, had_conflict)."""
    with tempfile.TemporaryDirectory() as t:
        pm, pb, pt = (os.path.join(t, n) for n in ("mine", "base", "theirs"))
        for p, s in ((pm, mine), (pb, base), (pt, theirs)):
            with open(p, "w", encoding="utf-8", newline="") as f:
                f.write(s)
        p = subprocess.run(["git", "merge-file", "-p", "-L", "yours", "-L", "kit-old", "-L", "kit-new", pm, pb, pt],
                           capture_output=True, text=True)
        return p.stdout, p.returncode != 0


# ---------------------------------------------------------------- dashboard pages

def plan_dashboard(cfg, kit, state):
    """Decide what to do with each dashboard file. Nothing is written here."""
    root = cfg["dashboard_dir"]
    hints = state.get("files", {})
    plan = []
    for kp in kit.files("dashboard/"):
        rel = kp[len("dashboard/"):]
        if rel in SKIP_FILES or rel.startswith(SKIP_PREFIXES):
            continue
        new = kit.show(kit.head, kp)
        dest = os.path.join(root, rel)
        item = {"rel": rel, "kit_path": kp, "dest": dest, "new": new}
        if not os.path.exists(dest):
            item.update(action="missing")   # decided below, once we know which kit version you installed
            plan.append(item)
            continue
        mine = read_bytes(dest)
        if mine == new:
            item.update(action="same", why="already up to date")
            plan.append(item)
            continue
        base_c, base, score = kit.best_base(kp, mine, hints.get(rel))
        item["base_commit"] = base_c
        ext = os.path.splitext(rel)[1].lower()
        if base is None or score < MIN_MATCH:
            item.update(action="skip", why="too different from any kit version: treated as yours, left alone")
        elif mine == base:
            item.update(action="replace", why="you did not change it: replaced by the new version")
        elif new == base:
            item.update(action="keep", why="the kit did not change it: your version kept")
        elif ext not in TEXT_EXT:
            item.update(action="conflict", why="binary file changed by you and by the kit")
        else:
            merged, conflict = merge3(mine.decode("utf-8", "replace"), base.decode("utf-8", "replace"),
                                      new.decode("utf-8", "replace"))
            if conflict:
                item.update(action="conflict", why="you and the kit changed the same lines")
            else:
                item.update(action="merge", why="your changes kept and the kit changes added", merged=merged.encode("utf-8"))
        plan.append(item)
    # When did you install? The newest kit version that your unchanged or merged files come from.
    times = [kit.time(i["base_commit"]) for i in plan if i.get("base_commit") and i["action"] in ("replace", "merge", "keep", "conflict")]
    times += [kit.time(kit.versions(i["kit_path"])[0][0]) for i in plan if i["action"] == "same"]
    installed = max(times) if times else 0
    for i in plan:
        if i["action"] == "missing":
            first = kit.time(kit.versions(i["kit_path"])[-1][0])   # when the file appeared in the kit
            if first > installed:
                i.update(action="add", why="new file in the kit")
            else:
                i.update(action="skip", why="not in your dashboard (you removed it?): left alone")
    return plan


# ---------------------------------------------------------------- n8n workflows (through the n8n API)

N8N_SETTINGS = ("executionOrder", "saveDataErrorExecution", "saveDataSuccessExecution", "saveManualExecutions",
                "saveExecutionProgress", "executionTimeout", "errorWorkflow", "timezone", "callerPolicy")


class N8n:
    def __init__(self, cfg):
        self.url = cfg["n8n_url"].rstrip("/")
        self.key = cfg["n8n_api_key"]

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

    def workflows(self):
        res, cursor = [], None
        while True:
            d = self.call("GET", "/workflows?limit=100" + ("&cursor=" + urllib.parse.quote(cursor, safe="") if cursor else ""))
            res += d.get("data", [])
            cursor = d.get("nextCursor")
            if not cursor:
                return res

    def get(self, wid):
        return self.call("GET", "/workflows/" + str(wid))

    def put(self, wf):
        body = {"name": wf["name"], "nodes": wf["nodes"], "connections": wf["connections"],
                "settings": {k: v for k, v in (wf.get("settings") or {}).items() if k in N8N_SETTINGS}}
        if wf.get("staticData"):
            body["staticData"] = wf["staticData"]
        self.call("PUT", "/workflows/" + str(wf["id"]), body)

    def set_active(self, wid, active):
        self.call("POST", "/workflows/%s/%s" % (wid, "activate" if active else "deactivate"))

    def credentials(self):
        """Your n8n credentials (name, type, id), or None if your n8n version cannot list them through the API."""
        res, cursor = [], None
        try:
            while True:
                d = self.call("GET", "/credentials?limit=100" + ("&cursor=" + urllib.parse.quote(cursor, safe="") if cursor else ""))
                res += d.get("data", [])
                cursor = d.get("nextCursor")
                if not cursor:
                    return res
        except RuntimeError as e:
            if "HTTP 404" in str(e) or "HTTP 405" in str(e):
                return None
            raise

    def create_header_credential(self, name, header, value):
        d = self.call("POST", "/credentials", {"name": name, "type": "httpHeaderAuth",
                                                "data": {"name": header, "value": value}})
        return d["id"]


def node_key(n):
    p = n.get("parameters") or {}
    return p.get("jsCode") if "jsCode" in p else json.dumps(p, sort_keys=True)


MISSING = object()   # a setting that does not exist on one side


def same(a, b):
    if a is MISSING or b is MISSING:
        return a is b
    return json.dumps(a, sort_keys=True) == json.dumps(b, sort_keys=True)


def merge_value(mine, base, new):
    """3-way merge of one node setting, key by key (v2026.12.17-1). Returns (value, had_conflict).
    The side that did not change takes the other side's value; a text of several lines (code, AI prompt)
    changed on both sides is merged line by line; anything else changed on both sides is a conflict."""
    if same(mine, new) or same(new, base):
        return mine, False
    if same(mine, base):
        return (new if new is MISSING else copy.deepcopy(new)), False
    if isinstance(mine, dict) and isinstance(base, dict) and isinstance(new, dict):
        out, conflict = {}, False
        for k in list(mine) + [k for k in new if k not in mine]:   # your order first, then the kit's new settings
            v, c = merge_value(mine.get(k, MISSING), base.get(k, MISSING), new.get(k, MISSING))
            conflict = conflict or c
            if v is not MISSING:
                out[k] = v
        return out, conflict
    if isinstance(mine, list) and isinstance(base, list) and isinstance(new, list) and len(mine) == len(base) == len(new):
        out, conflict = [], False
        for m, b, n in zip(mine, base, new):
            v, c = merge_value(m, b, n)
            conflict = conflict or c
            out.append(v)
        return out, conflict
    if isinstance(mine, str) and isinstance(base, str) and isinstance(new, str) and "\n" in base:
        return merge3(mine, base, new)
    return mine, True


# Settings of a node outside its parameters (v2026.12.17-6). The kit's change is applied unless you changed the same
# setting: then yours is kept and listed. typeVersion is merged with the parameters (a new node version can change
# them); name, id, position, credentials and webhookId are always yours.
NODE_SETTINGS = ("onError", "retryOnFail", "maxTries", "waitBetweenTries", "alwaysOutputData", "executeOnce",
                 "continueOnFail", "disabled", "notes", "notesInFlow")


def merge_settings(mine, base, new, keys):
    """3-way merge of single settings. Returns (values to write, names applied, names kept because you changed them).
    A value MISSING in the result means: remove that setting."""
    write, applied, kept = {}, [], []
    for k in keys:
        m, b, n = (x.get(k, MISSING) for x in (mine, base, new))
        if same(n, b) or same(m, n):
            continue
        if same(m, b):
            write[k] = n if n is MISSING else copy.deepcopy(n)
            applied.append(k)
        else:
            kept.append(k)
    return write, applied, kept


def merge_node(mine, base, new):
    """3-way merge of one n8n node: parameters (with typeVersion), then its settings. Returns (node, status)."""
    if base is None:
        return mine, "kept (not in the old kit)"
    if same(mine, new):
        return mine, "same"
    pm, pb, pn = ({"parameters": x.get("parameters") or {}, "typeVersion": x.get("typeVersion")}
                  for x in (mine, base, new))
    out = copy.deepcopy(mine)
    status = []
    if not same(pn, pb) and not same(pm, pn):
        if same(pm, pb):
            merged, conflict, label = pn, False, "updated"
        else:
            merged, conflict = merge_value(pm, pb, pn)
            label = "merged"
        if conflict:
            return mine, "CONFLICT"
        out["parameters"] = copy.deepcopy(merged["parameters"])
        if merged["typeVersion"] is None:
            out.pop("typeVersion", None)
        else:
            out["typeVersion"] = merged["typeVersion"]
        status.append(label)
    write, applied, kept = merge_settings(mine, base, new, NODE_SETTINGS)
    for k, v in write.items():
        if v is MISSING:
            out.pop(k, None)
        else:
            out[k] = v
    if applied:
        status.append("settings updated: " + ", ".join(applied))
    if kept:
        status.append("your settings kept: " + ", ".join(kept))
    if not status:
        status.append("kept (your version)")
    return out, "; ".join(status)


# ---------------------------------------------------------------- keys moved to n8n credentials (v2026.12.24-1)

PLACEHOLDER = ("A_REMPLIR", "COLLER_", "YOUR_")


def headers_of(node):
    p = node.get("parameters") or {}
    return list((p.get("headerParameters") or {}).get("parameters") or [])


def kit_credential(node):
    """(credential name, auth type) if this kit node uses an n8n Header Auth credential, else None."""
    p = node.get("parameters") or {}
    cred = (node.get("credentials") or {}).get("httpHeaderAuth")
    if p.get("authentication") == "genericCredentialType" and p.get("genericAuthType") == "httpHeaderAuth" and cred:
        return cred.get("name")
    return None


def without_header(node, header, new):
    """Copy of a node as if its key header had already been moved to the credential of the kit node `new`."""
    out = copy.deepcopy(node)
    p = out.setdefault("parameters", {})
    keep = [x for x in headers_of(node) if x.get("name") != header]
    p.pop("headerParameters", None)
    p.pop("sendHeaders", None)
    if keep:
        p["sendHeaders"] = True
        p["headerParameters"] = {"parameters": keep}
    p["authentication"] = new["parameters"]["authentication"]
    p["genericAuthType"] = new["parameters"]["genericAuthType"]
    return out


def key_move(mine, base, new):
    """If the kit moved a key header of this node to a credential and your node still has the header,
    returns (header name, your key or None if never filled in, base and mine rewritten as if moved). Else None."""
    cname = kit_credential(new)
    if not cname or base is None or (mine.get("credentials") or {}).get("httpHeaderAuth"):
        return None
    new_names = {x.get("name") for x in headers_of(new)}
    moved = [x.get("name") for x in headers_of(base) if x.get("name") not in new_names]
    for header in moved:
        mine_h = [x for x in headers_of(mine) if x.get("name") == header]
        if not mine_h:
            continue
        value = str(mine_h[0].get("value") or "")
        filled = value.strip() and not any(t in value for t in PLACEHOLDER)
        return header, (value if filled else None), without_header(base, header, new), without_header(mine, header, new)
    return None


def link_credentials(api, item, known):
    """Before writing a workflow: finds or creates each credential it needs and puts its id in the nodes.
    known = {name: id} of the credentials already seen (state file and your n8n). Returns the notes."""
    notes = []
    for nm, (cname, header, value) in item.get("creds", {}).items():
        cid = known.get(cname)
        if not cid and value:
            cid = api.create_header_credential(cname, header, value)
            known[cname] = cid
            notes.append("credential \"%s\" created with the key of node %s" % (cname, nm))
        for n in item["after"]["nodes"]:
            if n["name"] == nm:
                if cid:
                    n["credentials"] = {"httpHeaderAuth": {"id": cid, "name": cname}}
                else:
                    n["credentials"] = {"httpHeaderAuth": {"id": "", "name": cname}}
                    notes.append("node %s: create the credential \"%s\" (tools/n8n/create-credentials.py), then select it in the node" % (nm, cname))
    return notes


def plan_n8n(cfg, kit, state, api):
    plan = []
    mine_by_name, twice = {}, set()
    for w in api.workflows():
        if w.get("isArchived"):
            continue   # an archived workflow is not used: never touched
        if w["name"] in mine_by_name:
            twice.add(w["name"])
        mine_by_name[w["name"]] = w
    for kp in kit.files("n8n/"):
        if not kp.endswith(".json"):
            continue
        newwf = json.loads(kit.show(kit.head, kp))
        name = newwf.get("name")
        item = {"file": kp, "name": name}
        if name not in mine_by_name:
            item.update(action="missing", why="not in your n8n: import n8n/%s yourself if you want it" % os.path.basename(kp))
            plan.append(item)
            continue
        if name in twice:
            item.update(action="conflict", why="2 workflows have this name in your n8n: rename or archive one, then run again")
            plan.append(item)
            continue
        mine = api.get(mine_by_name[name]["id"])
        # BASE: the kit version of this workflow closest to yours (compared on the node code)
        hint = state.get("workflows", {}).get(name)
        best, best_score = None, -1.0
        mine_txt = "\n".join(node_key(n) for n in sorted(mine["nodes"], key=lambda n: n["name"]))
        scored = []
        for c, b in kit.versions(kp):
            wf = json.loads(b)
            txt = "\n".join(node_key(n) for n in sorted(wf["nodes"], key=lambda n: n["name"]))
            scored.append((similarity(txt, mine_txt), c, wf, h(b)))
        top = max(x[0] for x in scored)
        for sc, c, wf, hb in sorted(scored, key=lambda x: -x[0]):
            if hint and hb == hint and sc >= top - 0.02:   # the version written by the last update, if about as close
                best, best_score = (c, wf), sc
                break
        if best is None:
            sc, c, wf, hb = max(scored, key=lambda x: x[0])
            best, best_score = (c, wf), sc
        base_c, basewf = best
        base_nodes = {n["name"]: n for n in basewf["nodes"]}
        new_nodes = {n["name"]: n for n in newwf["nodes"]}
        out_nodes, notes, conflicts, creds, cred_values = [], [], [], {}, {}
        for n in mine["nodes"]:
            nm = n["name"]
            if nm in new_nodes:
                base_n, mine_n = base_nodes.get(nm), n
                mv = key_move(n, base_n, new_nodes[nm])
                if mv:
                    header, value, base_n, mine_n = mv
                    cname = kit_credential(new_nodes[nm])
                    if value and cred_values.get(cname, value) != value:
                        notes.append("%s: CONFLICT, another node has a different key for the credential \"%s\"" % (nm, cname))
                        conflicts.append(nm)
                        out_nodes.append(n)
                        continue
                    if value:
                        cred_values[cname] = value
                    creds[nm] = (cname, header, value)
                    notes.append("%s: your %s key moves to the n8n credential \"%s\"%s" % (
                        nm, header, cname, "" if value else " (key never filled in: create the credential yourself)"))
                merged, status = merge_node(mine_n, base_n, new_nodes[nm])
                if mv and status in ("same", "kept (your version)"):
                    status = "same"   # only the key move, already listed
                out_nodes.append(merged)
                if status not in ("same",):
                    notes.append("%s: %s" % (nm, status))
                if status == "CONFLICT":
                    conflicts.append(nm)
            else:
                out_nodes.append(n)
                if nm in base_nodes:
                    notes.append("%s: removed from the kit, kept in yours" % nm)
        mine_names = {n["name"] for n in mine["nodes"]}
        for nm, n in new_nodes.items():
            if nm not in mine_names and nm not in base_nodes:
                out_nodes.append(copy.deepcopy(n))
                if n.get("disabled"):
                    notes.append("%s: new node added, disabled (optional: read its note in n8n before enabling it)" % nm)
                else:
                    notes.append("%s: new node added (fill in what it needs: A_REMPLIR, IP_PRIVEE_n, PORT_n)" % nm)
        conns = copy.deepcopy(mine.get("connections") or {})
        for src, c in (newwf.get("connections") or {}).items():
            if src not in conns or json.dumps(conns[src], sort_keys=True) == json.dumps((basewf.get("connections") or {}).get(src), sort_keys=True):
                conns[src] = copy.deepcopy(c)
        out = copy.deepcopy(mine)
        out["nodes"], out["connections"] = out_nodes, conns
        # Settings of the workflow (Save successful executions...): same rule as the node settings (v2026.12.17-6)
        ms, bs, ns = (dict(x.get("settings") or {}) for x in (mine, basewf, newwf))
        write, applied, kept = merge_settings(ms, bs, ns, N8N_SETTINGS)
        if write:
            out["settings"] = dict(ms)
            for k, v in write.items():
                if v is MISSING:
                    out["settings"].pop(k, None)
                else:
                    out["settings"][k] = v
        if applied:
            notes.append("workflow settings updated: " + ", ".join(applied))
        if kept:
            notes.append("your workflow settings kept: " + ", ".join(kept))
        changed = json.dumps(out["nodes"], sort_keys=True) != json.dumps(mine["nodes"], sort_keys=True) or \
            json.dumps(out["connections"], sort_keys=True) != json.dumps(mine.get("connections"), sort_keys=True) or \
            json.dumps(out.get("settings"), sort_keys=True) != json.dumps(mine.get("settings"), sort_keys=True) or bool(creds)
        item.update(creds=creds)
        item.update(id=mine["id"], before=mine, after=out, base_commit=base_c, kit_hash=h(kit.show(kit.head, kp)), notes=notes, active=mine.get("active"),
                    action="conflict" if conflicts else ("update" if changed else "same"),
                    why=("conflict in node(s): " + ", ".join(conflicts)) if conflicts else ("" if changed else "already up to date"))
        plan.append(item)
    return plan


# ---------------------------------------------------------------- checks after the update

def check_pages(cfg, rels):
    if not cfg["dashboard_url"]:
        return []
    errs = []
    for rel in rels:
        if not rel.endswith(".html"):
            continue
        url = cfg["dashboard_url"].rstrip("/") + "/" + rel
        try:
            with urllib.request.urlopen(url, timeout=15) as r:
                if r.status != 200:
                    errs.append("%s answered HTTP %s" % (url, r.status))
        except Exception as e:
            errs.append("%s: %s" % (url, e))
    return errs


# ---------------------------------------------------------------- backup and restore

def make_backup(cfg, dash_plan, n8n_plan):
    name = datetime.datetime.now().strftime("%Y-%m-%d_%H-%M-%S")
    bdir = os.path.join(cfg["backup_dir"], name)
    os.makedirs(os.path.join(bdir, "dashboard"))
    os.makedirs(os.path.join(bdir, "n8n"))
    touched = [i for i in dash_plan if i["action"] in ("replace", "merge", "add")]
    manifest = {"created": name, "dashboard_dir": cfg["dashboard_dir"], "files": [], "added": [], "workflows": []}
    for i in touched:
        if i["action"] == "add":
            manifest["added"].append(i["rel"])
        else:
            dst = os.path.join(bdir, "dashboard", i["rel"])
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy2(i["dest"], dst)
            manifest["files"].append(i["rel"])
    st = os.path.join(cfg["dashboard_dir"], STATE_FILE)
    if os.path.exists(st):
        shutil.copy2(st, os.path.join(bdir, STATE_FILE))
    for w in n8n_plan:
        if w["action"] == "update":
            fn = "%s.json" % w["id"]
            with open(os.path.join(bdir, "n8n", fn), "w", encoding="utf-8") as f:
                json.dump(w["before"], f, ensure_ascii=False, indent=2)
            manifest["workflows"].append({"id": w["id"], "name": w["name"], "file": fn, "active": w["active"]})
    with open(os.path.join(bdir, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    return bdir


def restore(cfg, bdir):
    with open(os.path.join(bdir, "manifest.json"), encoding="utf-8") as f:
        m = json.load(f)
    say("Restoring the backup %s ..." % os.path.basename(bdir))
    for rel in m["files"]:
        dst = os.path.join(m["dashboard_dir"], rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(os.path.join(bdir, "dashboard", rel), dst)
    for rel in m["added"]:
        p = os.path.join(m["dashboard_dir"], rel)
        if os.path.exists(p):
            os.remove(p)
    st, cur = os.path.join(bdir, STATE_FILE), os.path.join(m["dashboard_dir"], STATE_FILE)
    if os.path.exists(st):
        shutil.copy2(st, cur)
    elif os.path.exists(cur):
        os.remove(cur)   # there was no state before this backup
    if m["workflows"]:
        api = N8n(cfg)
        for w in m["workflows"]:
            with open(os.path.join(bdir, "n8n", w["file"]), encoding="utf-8") as f:
                wf = json.load(f)
            api.put(wf)
            if w["active"]:
                try:
                    api.set_active(w["id"], True)
                except RuntimeError:
                    pass
            say("  n8n workflow restored: %s" % w["name"])
    say("  %d dashboard file(s) restored, %d new file(s) removed." % (len(m["files"]), len(m["added"])))
    say("Restore done.")


# ---------------------------------------------------------------- commands

def show_plan(dash_plan, n8n_plan, n8n_note):
    groups = {}
    for i in dash_plan:
        groups.setdefault(i["action"], []).append(i)
    say("\nDASHBOARD (%s)" % ("files of the kit"))
    for act, label in (("replace", "Updated (you had not changed them)"), ("merge", "Updated, your changes kept"),
                       ("add", "New files"), ("keep", "Kept as yours (the kit did not change them)"),
                       ("skip", "Left alone"), ("conflict", "CONFLICTS (you and the kit changed the same lines)")):
        items = groups.get(act, [])
        if items:
            say("  %s: %d" % (label, len(items)))
            if act in ("merge", "add", "skip", "conflict") or len(items) <= 12:
                for i in items:
                    say("    - %s%s" % (i["rel"], "  (" + i["why"] + ")" if act in ("skip", "conflict") else ""))
    say("  Already up to date: %d" % len(groups.get("same", [])))
    say("\nN8N WORKFLOWS")
    if n8n_note:
        say("  " + n8n_note)
    for w in n8n_plan:
        if w["action"] == "update":
            say("  %s: will be updated" % w["name"])
            for n in w["notes"]:
                say("    - " + n)
        elif w["action"] == "conflict":
            say("  %s: CONFLICT, %s" % (w["name"], w["why"]))
            for n in w["notes"]:
                say("    - " + n)
        else:
            say("  %s: %s" % (w["name"], w["why"]))


def prepare(cfg):
    kit = Kit(cfg)
    state = {}
    sp = os.path.join(cfg["dashboard_dir"], STATE_FILE)
    if os.path.exists(sp):
        with open(sp, encoding="utf-8") as f:
            state = json.load(f)
    say("Comparing your dashboard with every version of the kit...")
    dash_plan = plan_dashboard(cfg, kit, state)
    n8n_plan, n8n_note, api = [], "", None
    if cfg["n8n_url"] and cfg["n8n_api_key"]:
        api = N8n(cfg)
        say("Reading your n8n workflows through the API...")
        try:
            n8n_plan = plan_n8n(cfg, kit, state, api)
        except RuntimeError as e:
            n8n_note = "skipped: " + str(e)
            api = None
    else:
        n8n_note = "skipped: n8n_url or n8n_api_key is empty in kit-updater.json"
    return kit, state, dash_plan, n8n_plan, n8n_note, api


def cmd_check(cfg):
    say(ANDROID_NOTE)
    kit, state, dash_plan, n8n_plan, n8n_note, api = prepare(cfg)
    show_plan(dash_plan, n8n_plan, n8n_note)
    say("\nNothing was changed (check mode). Run 'update' to apply.")


def show_diff(old, new, title):
    a = old.decode("utf-8", "replace").splitlines() if isinstance(old, bytes) else old.splitlines()
    b = new.decode("utf-8", "replace").splitlines() if isinstance(new, bytes) else new.splitlines()
    lines = list(difflib.unified_diff(a, b, "yours", "after the update", lineterm="", n=1))
    say("\n--- Changes for %s (%d lines; - removed, + added) ---" % (title, len(lines)))
    for l in lines[:120]:
        say(l[:160])
    if len(lines) > 120:
        say("... (%d more lines)" % (len(lines) - 120))
    say("--- end ---")


def choose(dash_plan, n8n_plan, state):
    """Check boxes: you decide, file by file and workflow by workflow, what gets updated."""
    items = []
    for i in dash_plan:
        if i["action"] in ("replace", "merge", "add"):
            items.append({"kind": "file", "ref": i, "label": i["rel"], "why": i["why"],
                          "on": state.get("declined", {}).get(i["rel"]) != h(i["new"])})
    for w in n8n_plan:
        if w["action"] == "update":
            items.append({"kind": "wf", "ref": w, "label": "n8n: " + w["name"],
                          "why": "; ".join(w["notes"]) or "changed", "on": True})
    if not items:
        return
    if not sys.stdin.isatty():
        die("no keyboard to choose: run 'update' in a terminal, or 'update --all' to take everything.")
    while True:
        say("\nCHOOSE WHAT TO UPDATE  ([x] = will be updated, [ ] = left as it is now)")
        for n, it in enumerate(items, 1):
            say("  %2d [%s] %s" % (n, "x" if it["on"] else " ", it["label"]))
            say("          %s" % it["why"][:150])
        say("\nType numbers to check or uncheck (e.g. 2 5 or 3-7), a = all, n = none,")
        say("d NUMBER = show the changes of one line, Enter = update the checked ones, q = quit without changes")
        ans = input("> ").strip().lower()
        if ans == "":
            break
        if ans == "q":
            say("Nothing was changed.")
            sys.exit(0)
        if ans in ("a", "n"):
            for it in items:
                it["on"] = ans == "a"
            continue
        if ans.startswith("d"):
            try:
                it = items[int(ans[1:].strip()) - 1]
            except (ValueError, IndexError):
                say("Unknown number.")
                continue
            if it["kind"] == "file":
                r = it["ref"]
                old = read_bytes(r["dest"]) if os.path.exists(r["dest"]) else b""
                show_diff(old, r["merged"] if r["action"] == "merge" else r["new"], r["rel"])
            else:
                w = it["ref"]
                before = {n["name"]: n for n in w["before"]["nodes"]}
                for node in w["after"]["nodes"]:
                    b = before.get(node["name"])
                    if b is None or json.dumps(b, sort_keys=True) != json.dumps(node, sort_keys=True):
                        old = (b or {}).get("parameters", {})
                        new = node.get("parameters", {})
                        show_diff(old.get("jsCode", json.dumps(old, indent=1)), new.get("jsCode", json.dumps(new, indent=1)),
                                  "n8n node " + node["name"])
            continue
        for part in ans.replace(",", " ").split():
            try:
                if "-" in part:
                    lo, hi = (int(x) for x in part.split("-", 1))
                    nums = range(lo, hi + 1)
                else:
                    nums = [int(part)]
                for k in nums:
                    items[k - 1]["on"] = not items[k - 1]["on"]
            except (ValueError, IndexError):
                say("Unknown choice: %s" % part)
    for it in items:
        if not it["on"]:
            it["ref"]["action"] = "declined"


def cmd_update(cfg, take_all=False):
    say(ANDROID_NOTE)
    kit, state, dash_plan, n8n_plan, n8n_note, api = prepare(cfg)
    show_plan(dash_plan, n8n_plan, n8n_note)
    conflicts = [i for i in dash_plan if i["action"] == "conflict"] + [w for w in n8n_plan if w["action"] == "conflict"]
    if conflicts:
        say("\nNote: %d item(s) in conflict (listed above) will be left as they are now." % len(conflicts))
    if not take_all:
        choose(dash_plan, n8n_plan, state)
    todo = [i for i in dash_plan if i["action"] in ("replace", "merge", "add")]
    todo_wf = [w for w in n8n_plan if w["action"] == "update"]
    if not todo and not todo_wf:
        declined = [i for i in dash_plan + n8n_plan if i["action"] == "declined"]
        say("\nNothing selected: nothing was changed." if declined else "\nEverything is already up to date.")
        save_state(cfg, kit, dash_plan, n8n_plan, state)
        return
    bdir = make_backup(cfg, dash_plan, n8n_plan)
    say("\nBackup saved: %s" % bdir)
    try:
        for i in todo:
            os.makedirs(os.path.dirname(i["dest"]), exist_ok=True)
            data = i["merged"] if i["action"] == "merge" else i["new"]
            with open(i["dest"], "wb") as f:
                f.write(data)
        say("Dashboard: %d file(s) written." % len(todo))
        known = dict(state.get("credentials", {}))
        if any(w.get("creds") for w in todo_wf):
            mine_creds = api.credentials()
            for cr in mine_creds or []:
                if cr.get("type") == "httpHeaderAuth":
                    known.setdefault(cr.get("name"), cr.get("id"))
        for w in todo_wf:
            for note in link_credentials(api, w, known):
                say("n8n: " + note)
            api.put(w["after"])
            if w["active"]:
                api.set_active(w["id"], True)
            say("n8n: %s updated." % w["name"])
        say("\nChecking...")
        errs = check_pages(cfg, [i["rel"] for i in todo])
        for w in todo_wf:
            now = api.get(w["id"])
            if bool(now.get("active")) != bool(w["active"]):
                errs.append("n8n workflow %s is no longer active" % w["name"])
        if errs:
            raise RuntimeError("check failed:\n  " + "\n  ".join(errs))
        if not cfg["dashboard_url"]:
            say("  (pages not checked: dashboard_url is empty in kit-updater.json)")
    except Exception as e:
        say("\nPROBLEM: %s" % e)
        restore(cfg, bdir)
        say("Everything was put back as it was before the update.")
        sys.exit(3)
    state["credentials"] = known if todo_wf else state.get("credentials", {})
    save_state(cfg, kit, dash_plan, n8n_plan, state)
    say("\nUpdate done. Backup kept in %s (restore with: python3 kit_updater.py restore)." % bdir)
    say("Clear your browser cache (Ctrl+F5) and the Android app cache to see the new pages.")
    say("\n" + MANUAL_STEPS)


def save_state(cfg, kit, dash_plan, n8n_plan, old):
    st = {"kit_commit": kit.head, "updated": datetime.datetime.now().isoformat(timespec="seconds"),
          "files": dict(old.get("files", {})), "workflows": dict(old.get("workflows", {})),
          "declined": dict(old.get("declined", {})), "credentials": dict(old.get("credentials", {}))}
    for i in dash_plan:   # files you chose not to update: unchecked by default next time (same kit version)
        if i["action"] == "declined":
            st["declined"][i["rel"]] = h(i["new"])
        elif i["action"] in ("replace", "merge", "add", "same"):
            st["declined"].pop(i["rel"], None)
    for i in dash_plan:   # sha256 of the kit version each file is now based on
        if i["action"] in ("replace", "merge", "add", "same"):
            st["files"][i["rel"]] = h(i["new"])
    for w in n8n_plan:
        if w["action"] in ("update", "same"):
            st["workflows"][w["name"]] = w["kit_hash"]
    with open(os.path.join(cfg["dashboard_dir"], STATE_FILE), "w", encoding="utf-8") as f:
        json.dump(st, f, indent=2)


def list_backups(cfg):
    d = cfg["backup_dir"]
    return sorted(n for n in os.listdir(d) if os.path.exists(os.path.join(d, n, "manifest.json"))) if os.path.isdir(d) else []


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "help"
    if cmd not in ("check", "update", "backups", "restore"):
        say(__doc__ or "")
        say("Usage: python3 kit_updater.py check | update [--all] | backups | restore [NAME]")
        return
    for tool in ("git",):
        if shutil.which(tool) is None:
            die("%s is not installed on this machine." % tool)
    cfg = load_config()
    if cmd == "check":
        cmd_check(cfg)
    elif cmd == "update":
        cmd_update(cfg, take_all="--all" in sys.argv[2:])
    elif cmd == "backups":
        b = list_backups(cfg)
        say("\n".join(b) if b else "No backup yet.")
    else:
        b = list_backups(cfg)
        if not b:
            die("no backup to restore.")
        name = sys.argv[2] if len(sys.argv) > 2 else b[-1]
        if name not in b:
            die("unknown backup %s. Available: %s" % (name, ", ".join(b)))
        restore(cfg, os.path.join(cfg["backup_dir"], name))


if __name__ == "__main__":
    main()
