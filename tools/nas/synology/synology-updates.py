#!/usr/bin/env python3
# synology-updates.py : v2026.12.24-1 (starter kit) : the author's script, comments and messages in English
# Updates available on a Synology (DSM 7): DSM, the Package Center packages, and optionally Immich (Docker container
# immich-server) and Plex Media Server, for the morning report (n8n node check_synology_updates, lines
# "Synology Mises à jour", "Immich Mises à jour", "Plex Mises à jour"). Writes synology-updates.json.
# No Immich or no Plex: their part says ok false with the reason, and the report simply shows no line for them.
# Where: /volume1/scripts/synology-updates.py ; run as root every 30 minutes (Control Panel, Task Scheduler,
#   user root: python3 /volume1/scripts/synology-updates.py). See README_NAS.txt.
# Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
import datetime, json, os, re, shutil, subprocess, time, urllib.request

# Folder served over HTTP to n8n (see README_NAS.txt: a small nginx container on port 8088)
OUT = os.environ.get("OUT", "/volume1/status/synology-updates.json")
PKG_DIR = os.environ.get("PKG_DIR", "/var/packages")
PLEX_URL = os.environ.get("PLEX_URL", "https://plex.tv/api/downloads/5.json")


def webapi(api, method, version):
    exe = shutil.which("synowebapi") or "/usr/syno/bin/synowebapi"
    r = subprocess.run([exe, "--exec", "api=" + api, "method=" + method, "version=" + str(version)],
                       capture_output=True, text=True, timeout=180)
    out = r.stdout
    return json.loads(out[out.index("{"):])


def nums(v):
    return tuple(int(x) for x in re.findall(r"\d+", str(v)))


def installed_version(pkg):
    try:
        with open(os.path.join(PKG_DIR, pkg, "INFO"), encoding="utf-8", errors="replace") as f:
            for line in f:
                m = re.match(r'^version="?([^"\n]+)"?', line)
                if m:
                    return m.group(1).strip()
    except OSError:
        pass
    return None


def trouver_docker():
    chemin = shutil.which("docker")
    if chemin:
        return chemin
    for c in ("/usr/local/bin/docker", "/usr/bin/docker", "/var/packages/ContainerManager/target/usr/bin/docker"):
        if os.path.exists(c):
            return c
    return "docker"


def immich():
    docker = trouver_docker()
    r = subprocess.run([docker, "ps", "--format", "{{.Names}}\t{{.Image}}"], capture_output=True, text=True, timeout=60)
    if r.returncode != 0:
        raise RuntimeError((r.stderr or r.stdout).strip()[:200] or "docker ps failed")
    nom = image = None
    for ligne in r.stdout.splitlines():
        n, _, img = ligne.partition("\t")
        base = img.split("@")[0].rsplit(":", 1)[0]
        if base.endswith("immich-server"):
            nom, image = n, img
            break
    if not nom:
        raise RuntimeError("no immich-server container")
    m = re.search(r":v?(\d+\.\d+\.\d+)$", image.split("@")[0])
    if not m:
        raise RuntimeError("version not readable in the image " + image)
    installee = m.group(1)
    derniere = None
    try:
        # The "releases/latest" page redirects to the latest version: no request limit
        req = urllib.request.Request("https://github.com/immich-app/immich/releases/latest", method="HEAD",
                                     headers={"User-Agent": "synology-updates"})
        with urllib.request.urlopen(req, timeout=20) as rep:
            m2 = re.search(r"/releases/tag/v?(\d+\.\d+\.\d+)", rep.geturl())
            if m2:
                derniere = m2.group(1)
    except Exception:
        pass
    if not derniere:
        # Fallback: the GitHub API (60 requests per hour without a key)
        req = urllib.request.Request("https://api.github.com/repos/immich-app/immich/releases/latest",
                                     headers={"User-Agent": "synology-updates", "Accept": "application/vnd.github+json"})
        with urllib.request.urlopen(req, timeout=20) as rep:
            derniere = json.load(rep)["tag_name"].lstrip("v")
    dossier = None
    try:
        ins = subprocess.run([docker, "inspect", nom], capture_output=True, text=True, timeout=60)
        dossier = json.loads(ins.stdout)[0]["Config"]["Labels"].get("com.docker.compose.project.working_dir")
    except Exception:
        pass
    maj = nums(derniere) > nums(installee)
    return {"ok": True, "container": nom, "installed": installee, "latest": derniere, "update": maj,
            "major": maj and nums(derniere)[0] > nums(installee)[0], "compose_dir": dossier}


def plex():
    # Plex is not in the Synology catalog: compared with the public list of plex.tv
    installee = installed_version("PlexMediaServer")
    if not installee:
        raise RuntimeError("no PlexMediaServer package")
    n = nums(installee)[:4]
    if len(n) < 4:
        raise RuntimeError("version not readable: " + installee)
    req = urllib.request.Request(PLEX_URL, headers={"User-Agent": "synology-updates"})
    with urllib.request.urlopen(req, timeout=20) as rep:
        d = json.load(rep)
    versions = {k: v.get("version") for k, v in (d.get("nas") or {}).items() if "synology" in k.lower() and v.get("version")}
    retenues = {k: v for k, v in versions.items() if "DSM 7" in k} or versions
    if not retenues:
        raise RuntimeError("no Synology version in the answer of plex.tv")
    derniere = max(retenues.values(), key=lambda v: nums(v)[:4])
    m = nums(derniere)[:4]
    return {"ok": True, "installed": ".".join(str(x) for x in n), "latest": ".".join(str(x) for x in m), "update": m > n}


def main():
    # 1) DSM
    dsm = webapi("SYNO.Core.Upgrade.Server", "check", 1)
    dsm_data = dsm.get("data", {})
    dsm_dispo = bool(dsm_data.get("available"))

    # 2) Packages: ask for a check, then read the catalog of the store
    try:
        webapi("SYNO.Core.Package.Server", "check", 1)
        time.sleep(float(os.environ.get("ATTENTE", "8")))
    except Exception:
        pass
    catalogue = webapi("SYNO.Core.Package.Server", "list", 2)["data"]["packages"]
    derniere = {}
    for p in catalogue:
        if p.get("beta"):
            continue
        derniere[p.get("id")] = p

    maj = []
    installes = 0
    for pkg in sorted(os.listdir(PKG_DIR)):
        v = installed_version(pkg)
        if not v:
            continue
        installes += 1
        p = derniere.get(pkg)
        if p and nums(p.get("version")) > nums(v):
            maj.append({"name": pkg, "version": v, "latest": p.get("version")})

    res = {"ok": True, "dsm": {"available": dsm_dispo}, "total": installes,
           "count": len(maj), "updates": maj}
    try:
        res["immich"] = immich()
    except Exception as e:
        res["immich"] = {"ok": False, "error": str(e)[:200]}
    try:
        res["plex"] = plex()
    except Exception as e:
        res["plex"] = {"ok": False, "error": str(e)[:200]}
    return res


try:
    data = main()
except Exception as e:
    data = {"ok": False, "error": str(e)[:300]}

data["checked"] = datetime.datetime.now().isoformat(timespec="seconds")
os.makedirs(os.path.dirname(OUT), exist_ok=True)
tmp = OUT + ".tmp"
with open(tmp, "w") as f:
    f.write(json.dumps(data))
os.chmod(tmp, 0o644)
os.replace(tmp, OUT)
