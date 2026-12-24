#!/bin/bash
# test-pages.sh : v2026.12.24-1 (starter kit) : runs test_pages.py with the Python of the tests (venv folder)
# Full history: VERSIONS.txt
D="$(cd "$(dirname "$0")" && pwd)"
[ -x "$D/venv/bin/python" ] || { echo "The tests are not installed yet: bash $D/install-tests.sh"; exit 2; }
exec "$D/venv/bin/python" "$D/test_pages.py" "$@"
