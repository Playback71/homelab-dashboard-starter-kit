#!/bin/sh
# wireshark-open-setup.sh - v1 (starter kit)
# Run ONCE on your Linux PC, with YOUR normal user (NOT root).
# Installs a "wiresharkopen://<ip>" link handler: when you click "Open in Wireshark"
# on the Packet Analysis page, it downloads that device's capture and opens it in Wireshark.
#
# Usage: sh wireshark-open-setup.sh
# Needs: wireshark and curl on the PC.

set -e
SITE="http://192.168.100.10:8085"        # address of YOUR dashboard (change it)
BIN="$HOME/.local/bin"
APP="$HOME/.local/share/applications"
mkdir -p "$BIN" "$APP"

# 1) The script that receives the link, downloads the pcap and opens Wireshark
cat > "$BIN/wireshark-open" <<EOF
#!/bin/sh
# Receives a link like wiresharkopen://192.168.100.40
URL="\$1"
IP=\$(printf '%s' "\$URL" | sed -E 's#^[a-zA-Z]+:/*##; s#[/?].*\$##')
echo "\$IP" | grep -Eq '^(25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])(\.(25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])){3}\$' || exit 1
TMP="/tmp/cap_\${IP}_\$(date +%Y-%m-%d_%H-%M-%S).pcap"
curl -fsS -o "\$TMP" "$SITE/analyse-data/?ip=\${IP}&dl=1" || exit 1
exec wireshark "\$TMP"
EOF
chmod +x "$BIN/wireshark-open"

# 2) The .desktop entry that registers the "wiresharkopen://" scheme
cat > "$APP/wireshark-open.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Open capture in Wireshark
Exec=$BIN/wireshark-open %u
Terminal=false
NoDisplay=true
MimeType=x-scheme-handler/wiresharkopen;
EOF

# 3) Register the handler
update-desktop-database "$APP" 2>/dev/null || true
xdg-mime default wireshark-open.desktop x-scheme-handler/wiresharkopen 2>/dev/null || true

echo "OK - 'wiresharkopen://' handler installed for $USER."
echo "Test: xdg-open 'wiresharkopen://192.168.100.40'"
