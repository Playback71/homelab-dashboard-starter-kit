"""make_style.py : v2026.12.27-1 : analyse (Packet Analysis page) added to PAGES and to the hand-made Neon pages ; v2026.12.22-2 : blocage (Blocking page) added to PAGES and to the hand-made Neon pages ; v2026.12.22-1 : neon style added ; the neon pages are made by hand (HAND_MADE): never replaced, only journal-neon.html is built ; v2026.12.03-6 : menaces (threat map) added to PAGES ; v2026.11.28-14 : builds the pages of a style (aurora or light) from the classic pages.
English version (MY HOMELAB starter kit).

Usage (on the machine that holds the site folder):
  python3 scripts/make_style.py <site folder> aurora vYYYY.MM.DD-N
  python3 scripts/make_style.py <site folder> light  vYYYY.MM.DD-N
  python3 scripts/make_style.py <site folder> neon   vYYYY.MM.DD-N
  python3 scripts/make_style.py <site folder> all    vYYYY.MM.DD-N
Example:
  python3 ~/dashboard/site/scripts/make_style.py ~/dashboard/site all v2026.11.28-1

Run it again after every change to a classic page: the style pages are rebuilt from them, so you
only ever edit the classic page. Each style needs css/<style>.css, js/<style>.js and js/fit-page-<style>.js.
Pages that are not in the site folder are skipped. Pages listed in HAND_MADE for a style are kept as they are
(the Neon pages are made by hand, except journal-neon.html: the journal restyles the morning report itself).
Written by Claude (Anthropic) for the MY HOMELAB project - November 2026"""
import re, sys, os

PAGES = ["index", "journal", "reseau", "supervision", "proxmox", "pfsense", "menaces", "blocage", "analyse", "documentation", "galerie"]
STYLES = {"aurora": "Aurora", "light": "Light", "neon": "Neon"}
HAND_MADE = {"neon": ["index", "reseau", "supervision", "proxmox", "pfsense", "menaces", "blocage", "analyse", "documentation", "galerie"]}   # never replaced by this script


def make(d, style, VER):
    present = [p for p in PAGES if os.path.isfile(os.path.join(d, p + ".html"))]
    for name in present:
        if name in HAND_MADE.get(style, []):
            print("kept", "%s-%s.html" % (name, style), "(made by hand)")
            continue
        s = open(os.path.join(d, name + ".html"), encoding="utf-8").read()

        m = re.search(r"<!-- %s\.html : (v\d{4}\.\d\d\.\d\d-\d+)" % name, s)
        origin = m.group(1) if m else "no version"

        # 1. Style class on <html> (the style only applies to these pages)
        s, n = re.subn(r"<html\b([^>]*)>", lambda mm: "<html%s class=\"%s\">" % (mm.group(1), style), s, count=1)
        assert n == 1, name

        # 2. Links to the classic pages -> pages of the same style
        s = re.sub(r'href="(/?)(%s)\.html"' % "|".join(present), r'href="\1\2-%s.html"' % style, s)

        # 3. Style sheet and script at the end of <head> (after all the page's own styles)
        add = ('<link rel="stylesheet" href="./css/%s.css?v=%s">\n'
               '<script src="./js/%s.js?v=%s"></script>\n</head>') % (style, VER, style, VER)
        s, n = re.subn(r"</head>", add, s, count=1)
        assert n == 1, name

        # 4. Fit-to-screen of the style (10 % larger)
        s = re.sub(r'src="(\./)?js/fit-page\.js[^"]*"', 'src="./js/fit-page-%s.js?v=%s"' % (style, VER), s)

        # 5. Style buttons of the classic pages: not needed here (the links are in the menu)
        s = re.sub(r'<script src="(\./)?js/style-switch\.js[^"]*"></script>\n?', '', s)

        # 6. Version line
        line = ("<!-- %s-%s.html : %s : %s version of %s.html (%s), built automatically by scripts/make_style.py: "
                "same content, style css/%s.css and js/%s.js -->\n") % (name, style, VER, STYLES[style], name, origin, style, style)
        s, n = re.subn(r"(<!DOCTYPE html>\s*\n)", lambda mm: mm.group(1) + line, s, count=1, flags=re.I)
        assert n == 1, name

        open(os.path.join(d, "%s-%s.html" % (name, style)), "w", encoding="utf-8").write(s)
        print("ok", "%s-%s.html" % (name, style), "<-", name + ".html", origin)


if __name__ == "__main__":
    if len(sys.argv) != 4 or (sys.argv[2] not in STYLES and sys.argv[2] != "all"):
        print(__doc__)
        sys.exit(1)
    folder, choice, version = os.path.expanduser(sys.argv[1]), sys.argv[2], sys.argv[3]
    for st in (STYLES if choice == "all" else [choice]):
        make(folder, st, version)
