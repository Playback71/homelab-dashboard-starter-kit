#!/bin/bash
# snapshot.sh : v2026.12.24-1 (starter kit) : the author's installer.sh (v2026.12.23-24), in English : a local git history
#   of your dashboard folder (nothing goes to GitHub) : "save" rebuilds the style pages and takes a snapshot after you
#   copied new files, "undo" goes back one snapshot, "undo-copy" puts back the last snapshot when a test failed
# Full history: VERSIONS.txt
#
# Set the two folders below once, then use it on the machine that holds the dashboard folder,
# as the user that owns the dashboard files (not root):
#   bash snapshot.sh init                  once: creates the history and the first snapshot
#   bash snapshot.sh save vYYYY.MM.DD-N     after copying new files: make_style.py all + snapshot
#   bash snapshot.sh status                 files changed since the last snapshot, and the last 5 snapshots
#   bash snapshot.sh undo                   puts the dashboard back as it was before the last snapshot
#   bash snapshot.sh undo-copy              a copy not installed yet (a test failed): back to the last snapshot
#                                           (NEW files are not deleted: they are moved aside)
# Written by Claude (Anthropic) for the MY HOMELAB project - December 2026

SITE="${SITE:-/mnt/POOL/dashboard}"           # the folder your web server serves (where index.html is)
REPO="${REPO:-/mnt/POOL/dashboard-git}"       # the history, OUTSIDE the served folder (so it is never published)
STYLE="$SITE/scripts/make_style.py"
G="git --git-dir=$REPO"

stop() { echo; echo "STOPPED: $1"; echo "No snapshot was taken."; exit 1; }

command -v git >/dev/null || stop "git is not installed on this machine."
[ -d "$SITE" ] || stop "the dashboard folder $SITE does not exist: set SITE at the top of this script."
if [ -d "$REPO" ] && [ "$(stat -c %U "$REPO")" != "$(id -un)" ]; then
    stop "the history $REPO belongs to $(stat -c %U "$REPO"): run this script as that user (without sudo)."
fi

case "$1" in

  init)
    [ -d "$REPO" ] && stop "$REPO already exists: the history is already there (bash snapshot.sh status)."
    git init -q --bare "$REPO" || stop "git init failed."
    $G config core.bare false
    $G config core.worktree "$SITE"
    $G config user.name "dashboard"
    $G config user.email "dashboard@localhost"
    # Files never kept in the history: backups, data written by your own scripts
    printf '%s\n' '*.bak*' '*~' '.DS_Store' 'apps-updates.json' 'sante-truenas.json' '.kit-updater-state.json' >> "$REPO/info/exclude"
    $G add -A && $G commit -q -m "First snapshot" || stop "the first snapshot failed."
    echo "History created in $REPO. First snapshot: $($G log --oneline -1)"
    echo "Files kept: $($G ls-files | wc -l). Not kept (on purpose): see $REPO/info/exclude"
    ;;

  status)
    [ -d "$REPO" ] || stop "no history yet: bash snapshot.sh init"
    echo "=== Files changed since the last snapshot ==="
    CH=$($G status --short)
    if [ -z "$CH" ]; then echo "  none"; else echo "$CH"; fi
    echo
    echo "=== Last 5 snapshots ==="
    $G log --oneline -5
    ;;

  undo)
    [ -d "$REPO" ] || stop "no history yet: bash snapshot.sh init"
    [ -z "$($G status --short)" ] || stop "files changed since the last snapshot. Look first: bash snapshot.sh status"
    echo "=== Undo the last snapshot ==="
    echo "Last snapshot: $($G log --oneline -1)"
    echo "Files that will be put back as before:"
    $G show --stat --format="" HEAD
    read -r -p "Put the dashboard back as before this snapshot? (y/n) " R
    [ "$R" = "y" ] || { echo "Cancelled, nothing changed."; exit 0; }
    $G revert --no-edit HEAD || stop "git could not undo (see the message above)."
    echo
    echo "Done. New snapshot: $($G log --oneline -1)"
    echo "Ctrl+F5 in the browser, and clear the cache of the app."
    ;;

  undo-copy)
    [ -d "$REPO" ] || stop "no history yet: bash snapshot.sh init"
    CH=$($G status --short)
    [ -n "$CH" ] || { echo "Nothing to undo: no file changed since the last snapshot."; exit 0; }
    echo "=== Undo the copy (back to the last snapshot: $($G log --oneline -1)) ==="
    echo "$CH" | sed -e 's/^ M /  put back as before   /' -e 's/^?? /  moved aside          /' -e 's/^ D /  put back (deleted)   /'
    read -r -p "Continue? (y/n) " R
    [ "$R" = "y" ] || { echo "Stopped, nothing changed."; exit 0; }
    NEW=$($G ls-files --others --exclude-standard)
    if [ -n "$NEW" ]; then
        ASIDE="$(dirname "$SITE")/dashboard-undone-$(date +%Y%m%d-%H%M%S)"
        echo "$NEW" | while IFS= read -r F; do
            mkdir -p "$ASIDE/$(dirname "$F")" && mv "$SITE/$F" "$ASIDE/$F"
        done
        echo "  new files moved aside to $ASIDE (you can delete that folder later)"
    fi
    $G checkout -- . || stop "git could not put the files back (see the message above)."
    echo
    echo "Done: the dashboard is as in the last snapshot. Ctrl+F5 in the browser."
    ;;

  save)
    V="$2"
    [[ "$V" =~ ^v[0-9]{4}\.[0-9]{2}\.[0-9]{2}-[0-9]+$ ]] || stop "give the version, for example: bash snapshot.sh save v2026.12.24-1"
    [ -d "$REPO" ] || stop "no history yet: bash snapshot.sh init"
    echo "=== Install $V ==="
    echo "[1/3] Files copied since the last snapshot:"
    CH=$($G status --short)
    [ -n "$CH" ] || stop "no file changed. Did you copy the files into $SITE?"
    echo "$CH" | sed -e 's/^ M /  changed   /' -e 's/^?? /  NEW       /' -e 's/^ D /  DELETED   /'
    read -r -p "Continue? (y/n) " R
    [ "$R" = "y" ] || { echo "Stopped, no snapshot. The copied files stay in place."; exit 0; }
    echo "[2/3] make_style.py all $V"
    if [ -f "$STYLE" ]; then
        python3 "$STYLE" "$SITE" all "$V" || stop "make_style.py failed (see the message above). Fix it, then run the same command again."
    else
        echo "  (no $STYLE: style pages not rebuilt)"
    fi
    echo "[3/3] Snapshot"
    $G add -A && $G commit -q -m "Dashboard $V" || stop "git could not take the snapshot."
    echo "  $($G log --oneline -1)"
    echo
    echo "Done. Ctrl+F5 in the browser, and clear the cache of the app."
    echo "To go back: bash snapshot.sh undo"
    ;;

  *)
    echo "Usage:"
    echo "  bash snapshot.sh init                 (once)"
    echo "  bash snapshot.sh save vYYYY.MM.DD-N   (after copying the files)"
    echo "  bash snapshot.sh status"
    echo "  bash snapshot.sh undo"
    echo "  bash snapshot.sh undo-copy"
    exit 1
    ;;
esac
