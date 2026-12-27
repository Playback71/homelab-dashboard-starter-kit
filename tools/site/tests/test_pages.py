#!/usr/bin/env python3
# test_pages.py : v2026.12.27-1 (starter kit) : the Packet Analysis page now exists in the 4 styles (analyse.html, -neon, -aurora, -light), nothing else changes ; v2026.12.26-1 : "analyse" added to PAGES (the optional Packet Analysis page, Neon only) ; v2026.12.24-1 : the author's tester.py (v2026.12.23-26), in English : opens every page of the
#   dashboard in its 4 styles and checks that it starts without an error
# Full history: VERSIONS.txt
# Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
#
# Reads the dashboard folder (a local folder, or the network share mounted on your PC, read only) and opens it in an
# invisible browser (Playwright's Chromium). Nothing touches your real network: the relays (pfSense, n8n, Loki, Home
# Assistant...) get an empty "unavailable" answer. It only checks:
#   1. no JavaScript error when the page starts;
#   2. no file of the dashboard missing (a .js, .css or image the page asks for that does not exist);
#   3. the page shows something (at least 200 characters of text).
# Use:  SITE=/path/to/dashboard bash test-pages.sh            (every page)
#       SITE=/path/to/dashboard bash test-pages.sh blocage    (only the pages whose name contains "blocage")
# Set SITE once below to skip typing it. Run it AFTER copying new files and BEFORE snapshot.sh save.
import os, sys, mimetypes
from urllib.parse import unquote
from playwright.sync_api import sync_playwright

SITE = os.environ.get('SITE', '/path/to/dashboard')   # your dashboard folder, or the share mounted on your PC
PAGES = ['index', 'journal', 'reseau', 'supervision', 'proxmox', 'pfsense', 'menaces', 'blocage', 'analyse', 'documentation', 'galerie']
STYLES = [('', 'classic'), ('-neon', 'neon'), ('-aurora', 'aurora'), ('-light', 'light')]
ATTENTE = int(os.environ.get('ATTENTE', '3000'))   # milliseconds to wait after the page loaded
EXT_SITE = ('.js', '.css', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico', '.woff', '.woff2', '.ttf', '.html')

def main():
    if not os.path.isdir(SITE):
        print('Dashboard folder not found: ' + SITE)
        print('Set SITE (SITE=/path/to/dashboard bash test-pages.sh), or open the network share in your file manager first.')
        return 2
    filtre = sys.argv[1] if len(sys.argv) > 1 else ''
    problemes = 0
    with sync_playwright() as pw:
        nav = pw.chromium.launch()
        for p in PAGES:
            if filtre and filtre not in p:
                continue
            ligne = p.ljust(14)
            details = []
            for suf, nom in STYLES:
                f = p + suf + '.html'
                if not os.path.isfile(os.path.join(SITE, f)):
                    ligne += (nom + ' absent').ljust(20)
                    continue
                err, manque = [], []
                ctx = nav.new_context(viewport={'width': 1920, 'height': 1080})
                pg = ctx.new_page()
                pg.on('pageerror', lambda e, err=err: err.append(str(e).split('\n')[0][:160]))

                def route(r, req=None, manque=manque):
                    url = r.request.url
                    if not url.startswith('http://site.test/'):
                        if url.startswith('http://') or url.startswith('ws'):
                            return r.fulfill(status=503, body='{}', content_type='application/json')
                        return r.continue_()          # fonts and libraries on the internet (cdnjs): normal
                    chemin = unquote(url[len('http://site.test/'):].split('?')[0].split('#')[0])
                    fich = os.path.join(SITE, chemin or 'index.html')
                    if os.path.isfile(fich):
                        typ = mimetypes.guess_type(fich)[0] or 'application/octet-stream'
                        with open(fich, 'rb') as fh:
                            return r.fulfill(status=200, body=fh.read(), content_type=typ)
                    if chemin.lower().endswith(EXT_SITE):
                        manque.append(chemin)
                    return r.fulfill(status=503, body='{}', content_type='application/json')   # relay: unavailable
                pg.route('**/*', route)
                try:
                    pg.goto('http://site.test/' + f, wait_until='load', timeout=30000)
                    pg.wait_for_timeout(ATTENTE)
                    texte = len(pg.evaluate("document.body ? document.body.innerText.trim() : ''"))
                except Exception as e:
                    err.append('loading: ' + str(e).split('\n')[0][:120]); texte = 0
                ctx.close()
                if not err and not manque and texte >= 200:
                    ligne += (nom + ' OK').ljust(20)
                else:
                    problemes += 1
                    ligne += (nom + ' ERROR').ljust(20)
                    for x in err: details.append('   ' + f + ': JavaScript error: ' + x)
                    for x in sorted(set(manque)): details.append('   ' + f + ': missing file: ' + x)
                    if texte < 200 and not err: details.append('   ' + f + ': the page is almost empty')
            print(ligne.rstrip())
            for d in details: print(d)
        nav.close()
    print()
    if problemes:
        print(str(problemes) + ' problem' + ('s' if problemes > 1 else '') + ': do NOT take a snapshot (snapshot.sh save).')
        print('Send these lines to your AI assistant, or put the files back as before (on the dashboard machine):')
        print('   bash snapshot.sh undo-copy')
        return 1
    print('Everything is OK: you can take the snapshot (bash snapshot.sh save vYYYY.MM.DD-N).')
    return 0

if __name__ == '__main__':
    sys.exit(main())
