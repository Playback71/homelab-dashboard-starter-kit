SNAPSHOTS AND PAGE TESTS FOR YOUR DASHBOARD  (v2026.12.24-1)
============================================================
Full history: dashboard/documents/VERSIONS.txt

Two safety nets the author uses every time a page changes (see WORKING_WITH_AI.md, "safety nets"):

  snapshot.sh   a local git history of your dashboard folder: every install becomes a snapshot you can undo
                in one command. Nothing goes to GitHub: the history stays on your machine.
  tests/        opens every page in its 4 styles in an invisible browser and checks it starts without an
                error, BEFORE you take the snapshot. Your network is never touched.

The order of an install (3 commands):
  1) copy the new files into your dashboard folder
  2) on your PC:                      bash tests/test-pages.sh          -> must say "Everything is OK"
                                      (a problem: bash snapshot.sh undo-copy puts the files back)
  3) on the dashboard machine:        bash snapshot.sh save vYYYY.MM.DD-N
     then check:                      bash snapshot.sh status           -> "none" changed


SNAPSHOTS (once, about 2 minutes, on the machine that holds the dashboard folder)
------------------------------------------------------------------------------
1) git must be there (TrueNAS SCALE and most Linux have it: git --version).
2) Copy snapshot.sh next to your dashboard, for example in its scripts folder, and set the two folders at the top:
     SITE = the folder your web server serves (where index.html is)
     REPO = where the history goes, OUTSIDE that folder (so the web server never publishes it)
3) As the user that owns the dashboard files (not root):
     bash snapshot.sh init
   On TrueNAS, in the Shell of the web interface, without sudo.

Then:
  bash snapshot.sh save v2026.12.24-1     after copying files: rebuilds the style pages (make_style.py all) + snapshot
  bash snapshot.sh status                 what changed since the last snapshot, and the last 5 snapshots
  bash snapshot.sh undo                   puts the dashboard back as before the last snapshot (itself a snapshot)
  bash snapshot.sh undo-copy              files copied but a test failed: back to the last snapshot (new files moved aside)
Not kept in the history, on purpose: backups (*.bak*), and the data files your scripts write every 30 minutes
(apps-updates.json, sante-truenas.json). Add your own in REPO/info/exclude.


PAGE TESTS (once, about 5 minutes, on your desktop Linux PC)
------------------------------------------------------------
1) Copy the tests folder anywhere on your PC, for example ~/dashboard-tests.
2) bash ~/dashboard-tests/install-tests.sh        (Playwright + Chromium, about 150 MB, asks for sudo once)
3) Your dashboard folder must be readable from the PC: the network share opened in the file manager (for
   example smb://NAS/dashboard), then its local path (on Linux Mint/Ubuntu: /run/user/1000/gvfs/smb-share:...).
   Set SITE at the top of test_pages.py, or give it each time:
     SITE=/path/to/dashboard bash ~/dashboard-tests/test-pages.sh
   Only some pages: add a word, for example: bash ~/dashboard-tests/test-pages.sh blocage
4) Every page must say OK. A line "ERROR" lists the JavaScript error or the missing file.

Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
