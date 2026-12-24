#!/usr/bin/env python3
# truenas-sante.py : v2026.12.24-1 (starter kit) : the author's script (v2026.11.07-1), comments and messages in English,
#   output file in SORTIE
# Health of the disks and of the data protection tasks of TrueNAS SCALE, for the morning report (n8n node
# check_truenas_sante, lines "Sauvegardes" and "Disques") and the health cards of the dashboard (js/sante.js).
# Writes sante-truenas.json (every field is in the example file dashboard/sante-truenas.json).
# Run as root every 30 minutes (System, Advanced, Cron Jobs), like apps-updates.py. See README_NAS.txt.
# The JSON field names are in French on purpose: the n8n nodes and the pages read them.
# Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
import json, subprocess, datetime, os

# The file must be reachable over HTTP by n8n: the simplest is the folder of your dashboard web server.
SORTIE = os.environ.get('SORTIE', '/mnt/POOL/dashboard/sante-truenas.json')
erreurs = []

def midclt(methode, *args):
    r = subprocess.run(['midclt', 'call', methode] + [json.dumps(a) for a in args],
                       capture_output=True, text=True, timeout=120)
    if r.returncode != 0:
        raise RuntimeError((r.stderr or r.stdout).strip()[:200])
    return json.loads(r.stdout)

def date_locale(v):
    """Turns {'$date': ms}, a number (s or ms) or a string into 'YYYY-MM-DDTHH:MM:SS' (local time)."""
    try:
        if isinstance(v, dict):
            v = v.get('$date', v.get('date'))
        if isinstance(v, (int, float)):
            if v > 1e11:
                v = v / 1000
            return datetime.datetime.fromtimestamp(v).strftime('%Y-%m-%dT%H:%M:%S')
        if isinstance(v, str) and v:
            return v[:19]
    except Exception:
        pass
    return None

# ---- ZFS pools ----
pools = []
try:
    for p in midclt('pool.query'):
        scan = p.get('scan') or {}
        pools.append({
            'nom': p.get('name'),
            'etat': p.get('status'),
            'sain': p.get('healthy'),
            'scrub_etat': scan.get('state'),
            'scrub_fin': date_locale(scan.get('end_time')),
            'scrub_erreurs': scan.get('errors'),
        })
except Exception as e:
    erreurs.append('pools: ' + str(e))
try:
    b = midclt('boot.get_state')
    pools.append({'nom': b.get('name', 'boot-pool'), 'etat': b.get('status'), 'sain': b.get('healthy'),
                  'scrub_etat': (b.get('scan') or {}).get('state'),
                  'scrub_fin': date_locale((b.get('scan') or {}).get('end_time')),
                  'scrub_erreurs': (b.get('scan') or {}).get('errors')})
except Exception as e:
    erreurs.append('boot-pool: ' + str(e))

# ---- Disks (SMART) ----
def attribut(js, ident):
    for a in ((js.get('ata_smart_attributes') or {}).get('table') or []):
        if a.get('id') == ident:
            return (a.get('raw') or {}).get('value')
    return None

disques = []
try:
    noms = [d.get('name') for d in midclt('disk.query') if d.get('name')]
except Exception as e:
    erreurs.append('disk list: ' + str(e))
    noms = []
for nom in sorted(noms):
    d = {'disque': nom}
    try:
        r = subprocess.run(['smartctl', '-j', '-H', '-A', '-i', '/dev/' + nom],
                           capture_output=True, text=True, timeout=60)
        js = json.loads(r.stdout or '{}')
        d['modele'] = js.get('model_name')
        d['smart_ok'] = (js.get('smart_status') or {}).get('passed')
        d['temperature_c'] = (js.get('temperature') or {}).get('current')
        nv = js.get('nvme_smart_health_information_log')
        if nv:
            d['usure_pct'] = nv.get('percentage_used')
            d['erreurs_media'] = nv.get('media_errors')
        else:
            d['secteurs_realloues'] = attribut(js, 5)
            d['secteurs_en_attente'] = attribut(js, 197)
            d['secteurs_illisibles'] = attribut(js, 198)
    except Exception as e:
        d['erreur'] = str(e)[:150]
    disques.append(d)

# ---- Data protection tasks ----
taches = []
def ajouter(type_, nom, active, etat, quand, erreur):
    taches.append({'type': type_, 'nom': nom, 'active': active, 'etat': etat,
                   'derniere_execution': date_locale(quand), 'erreur': (str(erreur)[:200] if erreur else None)})

# 'Instantané' (snapshot) stays in French: the morning report recognizes snapshot tasks by this word
for methode, type_ in (('pool.snapshottask.query', 'Instantané'), ('replication.query', 'Réplication')):
    try:
        for t in midclt(methode):
            st = t.get('state') or {}
            ajouter(type_, t.get('dataset') or t.get('name') or str(t.get('id')), t.get('enabled'),
                    st.get('state'), st.get('datetime'), st.get('error'))
    except Exception as e:
        erreurs.append(type_ + ': ' + str(e))

for methode, type_ in (('cloudsync.query', 'Cloud Sync'), ('rsynctask.query', 'Rsync'), ('cloud_backup.query', 'Cloud Backup')):
    try:
        for t in midclt(methode):
            job = t.get('job') or {}
            ajouter(type_, t.get('description') or t.get('path') or str(t.get('id')), t.get('enabled'),
                    job.get('state'), job.get('time_finished') or job.get('time_started'), job.get('error'))
    except Exception as e:
        if 'not found' not in str(e).lower() and 'does not exist' not in str(e).lower():
            erreurs.append(type_ + ': ' + str(e))

res = {
    'ok': True,
    'checked': datetime.datetime.now().strftime('%Y-%m-%dT%H:%M:%S'),
    'pools': pools,
    'disques': disques,
    'taches': taches,
    'erreurs': erreurs,
}
tmp = SORTIE + '.tmp'
with open(tmp, 'w') as f:
    json.dump(res, f, ensure_ascii=False, indent=1)
os.chmod(tmp, 0o644)
os.replace(tmp, SORTIE)
print('OK:', len(pools), 'pool(s),', len(disques), 'disk(s),', len(taches), 'task(s),', len(erreurs), 'error(s)')
