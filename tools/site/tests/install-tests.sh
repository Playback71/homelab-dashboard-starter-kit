#!/bin/bash
# install-tests.sh : v2026.12.24-1 (starter kit) : the author's installer-tests.sh (v2026.12.23-25), in English :
#   installs Playwright and its Chromium browser for the page tests (once, about 150 MB)
# Full history: VERSIONS.txt
# On your desktop Linux PC (Debian, Ubuntu, Linux Mint...). Asks for your password once (sudo), for the browser libraries.
set -e
D="$(cd "$(dirname "$0")" && pwd)"
command -v python3 >/dev/null || { echo "python3 is missing: sudo apt install python3"; exit 1; }
python3 -c "import venv, ensurepip" 2>/dev/null || sudo apt install -y python3-venv
[ -d "$D/venv" ] || python3 -m venv "$D/venv"
"$D/venv/bin/pip" install -q --upgrade pip playwright
sudo "$D/venv/bin/playwright" install-deps chromium || echo "(libraries: Playwright does not know your system, going on: a desktop already has them)"
"$D/venv/bin/playwright" install chromium
echo
echo "Installed. To test the dashboard: bash $D/test-pages.sh"
