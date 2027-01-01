PACKET ANALYSIS PAGE  (optional, ADVANCED module)
================================================

Why
---
The other pages show what the firewall LOGS. This page answers a different question: "what is THIS
device talking to, right now?". You type one IP, it captures that device's traffic on the firewall for
30 or 60 seconds, then 9 FIXED rules read the capture and give a verdict (OK / WARN / CRIT). No AI
decides anything: the rules do.

What it shows for one device:
  - the domains it contacts (plain DNS queries + the SNI of TLS/QUIC connections)
  - the top outgoing destinations, with the domain, the reverse DNS name and the OWNER (ASN)
  - 9 rules, each one clickable to see the details:
      R1 Snort match (IP)            Snort alerts about this IP in the last 24 h (read from Loki)
      R2 Watch list                  domains/IPs you want to see in red (watchlist.txt)
      R3 New domain (7d)             domains never seen for this device before
      R4 Port outside allow list     ports other than 80/443/53/123/8006
      R5 Encrypted DNS (DoH/DoT)     the device hides its DNS names
      R6 Large outgoing volume       more than 5 MB sent to one destination
      R7 DNS outside the firewall    the device asks another DNS server (e.g. 8.8.8.8): it bypasses
                                     your DNS filtering (pfBlockerNG...)
      R8 Regular rhythm (beaconing)  new connections to one destination at a very regular interval,
                                     typical of software that "phones home" (C2/malware) - check it
      R9 Threat list                 destinations found in public lists of known malicious IPs/domains
  - a "Download the .cap" button (only this device's packets) to open it in Wireshark

What it CANNOT see (honest limits)
----------------------------------
  - The CONTENT of encrypted traffic (HTTPS/TLS): you see the destination, the volume and the time,
    not what is exchanged.
  - With DoH the DNS names are hidden, but the SNI stays visible. More and more browsers turn on ECH
    (Encrypted Client Hello), which also hides the SNI: domain visibility will shrink over time.
  - A 30-60 s capture is a SNAPSHOT. R8 (beaconing) and R3 (new domain) get better with longer
    captures and after a few days of history.

How it works
------------
  page analyse.html (or analyse-neon.html, analyse-aurora.html, analyse-light.html)
     -> Nginx relay /analyse-data/  (dashboard-web container)
     -> analyse_service.py          (small HTTP service, port 8099, on a Linux host: the "analysis host")
     -> capture_and_analyze.sh      (SSH to the firewall + sudo tcpdump for N seconds, copies the pcap back)
     -> analyse_pcap.py             (tshark + the 9 rules -> JSON)
     -> back to the page

SECURITY - read this before installing
--------------------------------------
This module gives the analysis host an SSH access to your FIREWALL, with the right to run tcpdump as
root. Keep it as narrow as possible:
  - use a dedicated, non-root firewall account, with SSH KEY login only (no password);
  - the sudo rule allows ONLY /usr/sbin/tcpdump, nothing else;
  - only the analysis host may reach the firewall on port 22 (one firewall rule, source = that host);
  - the analysis host is a sensitive machine: keep it updated, do not expose port 8099 to the Internet
    (only Nginx needs to reach it), and keep the dashboard itself off the Internet (use a VPN such as
    WireGuard to reach it from outside);
  - the page can capture ANY IP of your networks: it is a tool for YOUR OWN network and devices only.
If you are not comfortable with this, do not install the module: the rest of the dashboard works without it.

What you need
-------------
  - a pfSense firewall (tested on pfSense Plus; other firewalls need small changes in the script)
  - a Linux "analysis host" that Nginx can reach, with python3 (tested: Debian 12 LXC container on
    Proxmox, the one that runs n8n). Port 8099 must be free.
  - optional: tools/geolite installed on that same host (for the OWNER/ASN column) and Loki with the
    Snort alerts (tools/loki/README_DNSBL_SNORT.txt) for R1. Without them, those parts just say INFO.

Example addresses below (fictional, change them):
  192.168.100.1   pfSense firewall           192.168.100.14  analysis host (n8n host)
  192.168.100.15  Loki

Install step by step
--------------------
A) ON THE FIREWALL (pfSense web interface)

1) System > User Manager: create a user (example: analyser), NOT admin. Put it in a group that can log in
   by SSH (on pfSense: the "admins" group, or give the user the "User - System: Shell account access"
   privilege).
2) System > Advanced > Admin Access: Secure Shell enabled, "Public Key Only".
3) System > Package Manager: install the "sudo" package.
   Then System > sudo: add an entry  User: analyser  ->  Run As: root  ->  No Password: ticked
   ->  Command List: /usr/sbin/tcpdump
4) Firewall > Rules, on the interface of the analysis host: allow
   source 192.168.100.14  ->  destination 192.168.100.1  port 22 (TCP). Nothing else.

B) ON THE ANALYSIS HOST (as root)

5) Packages:
     apt-get update && apt-get install -y tshark python3
   (answer "No" if asked whether non-root users may capture: not needed here)
   Optional, for the OWNER column:  apt-get install -y python3-maxminddb   (and install tools/geolite)

6) Files:
     mkdir -p /opt/analyse
     cp analyse_pcap.py analyse_service.py capture_and_analyze.sh update-threats.sh watchlist.txt /opt/analyse/
     cp analyse.service /etc/systemd/system/

7) SSH key of this host, for the firewall user:
     ssh-keygen -t ed25519 -f /root/.ssh/id_pfsense -N ""
     cat /root/.ssh/id_pfsense.pub
   Copy that line into System > User Manager > analyser > "Authorized SSH Keys" on pfSense, Save.
   Test (it must print "ok" with no password):
     ssh -i /root/.ssh/id_pfsense analyser@192.168.100.1 "echo ok"
   Note: on pfSense the shell of a normal user is csh: the script wraps its commands in sh -c '...'.

8) Edit the 3 lines at the top of /opt/analyse/capture_and_analyze.sh:
     PF_USER="analyser"         (your firewall user)
     PF_HOST="192.168.100.1"    (your firewall)
     KEY="/root/.ssh/id_pfsense"
   If your Loki is not 192.168.100.15, change --loki-url in analyse_pcap.py (or turn R1 off with --no-loki).

9) Test a capture by hand (any active device, 20 seconds):
     sh /opt/analyse/capture_and_analyze.sh 192.168.100.40 20
   You should see a JSON with "verdict" and "regles". An "erreur" field tells you what is wrong.

10) Threat lists for R9 (public feeds, no key needed):
     sh /opt/analyse/update-threats.sh
   To refresh them every day at 4:23:
     echo '23 4 * * * root sh /opt/analyse/update-threats.sh >/dev/null 2>&1' > /etc/cron.d/analyse-threats

11) Start the service:
     systemctl daemon-reload && systemctl enable --now analyse.service
     curl -s "http://127.0.0.1:8099/?ip=192.168.100.40&dur=10"      (wait about 30 s: JSON)

C) ON THE DASHBOARD (Nginx)

12) In your default.conf (edit IN PLACE), the /analyse-data/ block is already in
    dashboard/nginx-example/default.conf: put the address of YOUR analysis host. Keep
    proxy_read_timeout 180s: a capture plus its analysis takes time.
13) The same file also has a block that refuses to serve code files (.py .sh .service): keep it.
14) docker exec dashboard-web nginx -t   then   docker restart dashboard-web
15) Open http://IP-OF-THE-MACHINE:8085/analyse.html (or the page of your style), type an IP, click Capture.
    Every page has an "Analysis" link in its menu. analyse.html?ip=<IP> starts a capture directly.

Durations: 30 s and 60 s work out of the box. 2 min and 5 min need a bigger proxy_read_timeout in
Nginx (the (i) next to "Capture length" on the page explains it).

Optional: "Open in Wireshark" button
------------------------------------
On a Linux PC with Wireshark and curl, run ONCE with your normal user (not root):
     bash wireshark-open-setup.sh
(edit the SITE line at the top first). It installs a "wiresharkopen://" link handler: the button then
downloads the device's capture and opens it in Wireshark. On other devices, use "Download the .cap".

Snort noise from this module
----------------------------
Each capture opens an SSH connection from the analysis host to the firewall. Snort may see it as
"ET SCAN Potential SSH Scan" (sid 2001219 and 2003068). Suppress them ONLY for that source, so real
SSH scans from other devices stay visible. Services > Snort > Suppress, your list:
     suppress gen_id 1, sig_id 2001219, track by_src, ip 192.168.100.14
     suppress gen_id 1, sig_id 2003068, track by_src, ip 192.168.100.14
Then Snort Interfaces > restart Snort on that interface.

Files of this folder
--------------------
  analyse_pcap.py          the engine (tshark + 9 rules)
  analyse_service.py       the HTTP service (port 8099)
  capture_and_analyze.sh   capture on the firewall + analysis (3 lines to fill in at the top)
  analyse.service          systemd unit for the service
  update-threats.sh        fills threat_ips.txt / threat_domains.txt for R9
  watchlist.txt            your watch list for R2 (one domain or IP per line)
  wireshark-open-setup.sh  optional "Open in Wireshark" link handler for a Linux PC

Threat lists (for R9), free and no API key:
  - IPsum (level 3): attacking IPs aggregated from 30+ public blocklists.
  - URLhaus (via the malware-filter project): malicious domains + IPs.
  - Optional, OFF by default: NetAPI (https://netapi.com) -- honeypot attacker IPs
    (~48 h, CC BY 4.0) and a compromised-domains list (~130k names, CC BY 4.0). To
    enable either, uncomment the matching NetAPI block in update-threats.sh.
    Credit: NetAPI (CC BY 4.0).
The OWNER column uses GeoLite2 data created by MaxMind, available from https://www.maxmind.com.
