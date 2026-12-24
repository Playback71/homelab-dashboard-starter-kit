#!/usr/bin/env python3
# synology-sante.py : v2026.12.24-1 (starter kit) : the author's script (v2026.11.11-5), comments and messages in English
# Health of the pools, volumes and disks, and of the Hyper Backup and Active Backup for Business tasks of a Synology
# (DSM 7), for the morning report (n8n node check_synology_sante, lines "Sauvegardes" and "Disques") and the health
# cards of the dashboard. Writes synology-sante.json (format in INSTALL_EN.txt, step 7).
# Run as root every 30 minutes (Control Panel, Task Scheduler). See README_NAS.txt.
# The JSON field names are in French on purpose: the n8n nodes and the pages read them.
# Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
import json, subprocess, datetime, os

# Folder served over HTTP to n8n (see README_NAS.txt), like synology-updates.json
SORTIE = os.environ.get('SORTIE', '/volume1/status/synology-sante.json')
SYNOWEBAPI = '/usr/syno/bin/synowebapi'
erreurs = []

def api(**kw):
    cmd = [SYNOWEBAPI, '--exec'] + ['%s=%s' % (k, v) for k, v in kw.items()]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    txt = r.stdout.strip()
    debut = txt.find('{')
    if debut < 0:
        raise RuntimeError((r.stderr or txt or 'empty answer').strip()[:200])
    js = json.loads(txt[debut:])
    if not js.get('success', False):
        raise RuntimeError(kw.get('api', '') + ' failed: ' + json.dumps(js.get('error'))[:150])
    return js.get('data') or {}

def ok_normal(v):
    return str(v or '').lower() in ('normal', 'ok', 'healthy', 'passed')

# ---- Storage: pools, volumes, disks ----
stockage, disques = [], []
try:
    d = api(api='SYNO.Storage.CGI.Storage', method='load_info', version='1')
    for p in (d.get('storagePools') or []) + (d.get('volumes') or []):
        stockage.append({'nom': p.get('id') or p.get('vol_path') or p.get('display_name'),
                         'etat': p.get('status'), 'normal': ok_normal(p.get('status'))})
    for k in d.get('disks') or []:
        disques.append({
            'disque': k.get('name') or k.get('id'),
            'modele': k.get('model'),
            'etat': k.get('status'),
            'smart': k.get('smart_status'),
            'temperature_c': k.get('temp'),
            'normal': ok_normal(k.get('status')) and (k.get('smart_status') in (None, '') or ok_normal(k.get('smart_status'))),
            'secteurs_defectueux': k.get('bad_sector_count', k.get('badSectorCount')),
        })
except Exception as e:
    erreurs.append('storage: ' + str(e))

# ---- Hyper Backup ----
taches = []
try:
    d = api(api='SYNO.Backup.Task', method='list', version='1',
            additional='["last_bkp_time","last_bkp_result","next_bkp_time","is_modified","last_bkp_end_time"]')
    for t in d.get('task_list') or d.get('tasks') or []:
        tache = {'nom': t.get('name'), 'id': t.get('task_id'), 'etat': t.get('state') or t.get('status'),
                 'resultat': t.get('last_bkp_result'),
                 'derniere_execution': t.get('last_bkp_end_time') or t.get('last_bkp_time'),
                 'prochaine': t.get('next_bkp_time')}
        try:
            s = api(api='SYNO.Backup.Task', method='status', version='1', task_id=str(t.get('task_id')),
                    additional='["last_bkp_time","last_bkp_result","last_bkp_end_time"]')
            tache['resultat'] = s.get('last_bkp_result') or tache['resultat']
            tache['derniere_execution'] = s.get('last_bkp_end_time') or s.get('last_bkp_time') or tache['derniere_execution']
            tache['etat'] = s.get('state') or s.get('status') or tache['etat']
        except Exception:
            pass
        # "2026/11/05 22:00" -> "2026-11-05T22:00:00"
        de = tache.get('derniere_execution')
        if isinstance(de, str) and len(de) >= 16:
            tache['derniere_execution'] = de[:10].replace('/', '-') + 'T' + de[11:16] + ':00'
        elif isinstance(de, (int, float)) and de > 0:
            tache['derniere_execution'] = datetime.datetime.fromtimestamp(de).strftime('%Y-%m-%dT%H:%M:%S')
        tache['source'] = 'Hyper Backup'
        taches.append(tache)
except Exception as e:
    erreurs.append('Hyper Backup: ' + str(e))

# ---- Active Backup for Business (file server, PC, VM...) ----
# The field names change with the version of Active Backup: the most common ones are tried.
def date_locale(v):
    """Timestamp (seconds or milliseconds) or text "YYYY/MM/DD HH:MM" -> "YYYY-MM-DDTHH:MM:SS" (local time)."""
    if isinstance(v, (int, float)) and v > 0:
        if v > 1e12:
            v = v / 1000
        return datetime.datetime.fromtimestamp(v).strftime('%Y-%m-%dT%H:%M:%S')
    if isinstance(v, str) and len(v) >= 16 and v[:4].isdigit():
        return v[:10].replace('/', '-') + 'T' + v[11:16] + ':00'
    return None

def premier(o, cles):
    for k in cles:
        if isinstance(o, dict) and o.get(k) not in (None, '', 0):
            return o.get(k)
    return None

def liste_taches_abb():
    """Tries the known calls and returns the first list of tasks found."""
    derniere_erreur = None
    for version in ('1', '2'):
        try:
            d = api(api='SYNO.ActiveBackup.Task', method='list', version=version)
        except Exception as e:
            derniere_erreur = e
            continue
        for cle in ('tasks', 'task_list', 'list', 'data'):
            if isinstance(d.get(cle), list):
                return d.get(cle)
        if isinstance(d, list):
            return d
    if derniere_erreur:
        raise derniere_erreur
    return []

def derniere_version_abb(task_id):
    """Versions (backups) of an Active Backup task: returns the one that ended last, or None."""
    d = api(api='SYNO.ActiveBackup.Version', method='list', version='1', task_id=str(task_id), limit='20')
    versions = [v for v in (d.get('versions') or []) if isinstance(v, dict) and v.get('time_end')]
    return max(versions, key=lambda v: v.get('time_end')) if versions else None

try:
    for t in liste_taches_abb():
        nom = premier(t, ['task_name', 'name', 'display_name'])
        tid = premier(t, ['task_id', 'id'])
        tache = {
            'nom': nom or ('Active Backup ' + str(tid or '?')),
            'id': tid,
            'etat': None,
            'resultat': None,
            'derniere_execution': None,
            'prochaine': date_locale(t.get('next_trigger_time')),
            'source': 'Active Backup',
        }
        # The task list does not give the last backup: it is read in the versions of the task
        try:
            v = derniere_version_abb(tid)
            if v:
                tache['derniere_execution'] = date_locale(v.get('time_end'))
                tache['resultat'] = 'version saved'
                tache['version'] = v.get('folder_name')
                tache['code_statut'] = v.get('status')   # numeric code of Active Backup (meaning not documented)
            else:
                erreurs.append('Active Backup: no version found for "' + str(nom) + '"')
        except Exception as e:
            erreurs.append('Active Backup: versions of "' + str(nom) + '" not readable: ' + str(e)[:120])
        taches.append(tache)
except Exception as e:
    erreurs.append('Active Backup: ' + str(e))

res = {
    'ok': True,
    'checked': datetime.datetime.now().strftime('%Y-%m-%dT%H:%M:%S'),
    'stockage': stockage,
    'disques': disques,
    'taches': taches,
    'erreurs': erreurs,
}
tmp = SORTIE + '.tmp'
with open(tmp, 'w') as f:
    json.dump(res, f, ensure_ascii=False, indent=1)
os.chmod(tmp, 0o644)
os.replace(tmp, SORTIE)
print('OK:', len(stockage), 'pool(s)/volume(s),', len(disques), 'disk(s),',
      sum(1 for t in taches if t.get('source') == 'Hyper Backup'), 'Hyper Backup task(s),',
      sum(1 for t in taches if t.get('source') == 'Active Backup'), 'Active Backup task(s),', len(erreurs), 'error(s)')
for m in erreurs:
    print('  ERROR:', m)
