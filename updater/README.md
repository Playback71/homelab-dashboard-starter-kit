# kit-updater — update your starter kit, keep your changes

`kit_updater.py` updates an installed starter kit (the dashboard pages and the n8n
workflows) to the latest version on GitHub, **whatever version you installed**, and keeps
your own changes: your addresses, your keys, the lines you edited.

Every update is made in 5 steps:

1. **Your choice**: a list with a check box for every file and every n8n workflow that would
   change. You uncheck what you want to keep as it is (for example a page you rewrote your
   own way), and you can look at the exact changes of a line before deciding.
2. **Backup**: a dated copy of every file and workflow it is about to change.
3. **Update**: for each checked file it finds the kit version you started from, then keeps your
   changes and adds the kit's changes (a "3-way merge", the same idea git uses).
4. **Check**: the updated pages must answer, and the updated n8n workflows must still be active.
5. **Automatic restore**: if anything fails, it puts everything back as it was and tells you why.

If you and the kit changed the **same lines** of a file, or the same part of an n8n node (the
same lines of its code, or the same parameter), that's a conflict: that file, or that whole
workflow, is left exactly as it is, and it is listed so you can look at it. The rest can still
be updated. The settings of the nodes (On Error, Retry On Fail...) and of the workflows (Save
successful executions...) are updated too, except a setting you changed yourself: yours is
kept and listed.
A file you unchecked stays unchecked the next time (until the kit changes it again).

## Before you update: the Android app

The Android app is not updated by this tool, and **you usually don't need to update it**:
it only opens your dashboard, so the new pages show up in it as soon as the dashboard is
updated (clear the app cache).

The app is now at **version 1.3** (ready-made APK on the **Releases** page): 1.1 asks for
your dashboard address on first launch, 1.2 makes the file buttons work (for example
**Import** on the Supervision page), and 1.3 lets the end of the address choose the start
page and the style. From **version 1.2**, every APK is signed with the same key, so a new
version installs over the old one and keeps your address. If you have 1.0 or 1.1, uninstall
it once first (Android refuses an app signed with a different key), then install the APK and
type your dashboard address once. If your app works, you can keep it.

## Setup (once)

Needs Python 3.8 or newer, `git`, and internet access to GitHub, on the machine that holds
your dashboard files (where the web server reads them).

1. Copy the `updater` folder anywhere on that machine.
2. Copy `kit-updater.example.json` to `kit-updater.json` and fill it in:
   - `dashboard_dir`: the folder your web server serves (where `index.html` is);
   - `dashboard_url`: the address of your dashboard, used to check the pages after the
     update (leave it empty to skip the check);
   - `n8n_url` and `n8n_api_key`: your n8n address and an API key. Create the key yourself
     in n8n (Settings → n8n API → Create an API key) and paste it **only in this file**.
     Leave the key empty to update the dashboard only.
3. Keep `kit-updater.json` private: it holds your n8n API key (it is in `.gitignore`).

## Use

```
python3 kit_updater.py check            # shows what would change, touches nothing
python3 kit_updater.py update           # check boxes, then backup, update, check; restores by itself if anything fails
python3 kit_updater.py update --all     # same without the check boxes: everything that can be updated
python3 kit_updater.py backups          # lists the backups
python3 kit_updater.py restore          # puts the latest backup back
python3 kit_updater.py restore NAME     # puts a given backup back
```

In the check-box list: type numbers to check or uncheck (`2 5` or `3-7`), `a` = all,
`n` = none, `d 4` = show the changes of line 4, Enter = update the checked ones,
`q` = quit without changing anything.

Before an update, download the latest `updater` folder from GitHub too (the tool itself gets
fixes). Always start with `check`. After an update, clear your browser cache (Ctrl+F5) and the
Android app cache to see the new pages.

## What it touches, and what it doesn't

- **Dashboard pages, scripts, styles**: updated with your changes kept.
- **n8n credentials**: created only when the kit moves a key from a node header to a credential
  (v2026.12.24): the credential gets the key you already typed in that node, and the node is linked to
  it. A credential that already exists with the same name is reused. The key is sent to your n8n only,
  and never written to a file (the state file keeps only the credential ids).
- **Never touched**: `documents/`, `images/`, `nginx-example/`, and the data files your own
  scripts write (`echeances.json`, `sante-truenas.json`, `apps-updates.json`).
- **A file you removed** stays removed. A file that is too different from every kit version
  is treated as yours and left alone.
- **n8n**: workflows are matched by name. Each node is updated the same way (your secrets
  and edits kept). New nodes are added with their connections; check the settings at the
  top of their code. A workflow you never imported is listed, not created: import it
  yourself from the `n8n/` folder if you want it.
- **Nginx, TrueNAS, pfSense and the other machines** are never touched.

The tool keeps a small `.kit-updater-state.json` in your dashboard folder, so the next update
knows exactly which kit version each file is based on.

---
Built by **Playback71** for the MY HOMELAB project, with the help of Claude (Anthropic).
December 2026.
