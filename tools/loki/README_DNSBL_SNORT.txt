PFBLOCKERNG DNSBL AND SNORT IN LOKI (for the Blocking page)
===========================================================
Version: v2026.12.23-2
Full history: dashboard/documents/VERSIONS.txt

The device card of the Blocking page has three sections, one per source:
  1. pfSense firewall    : refusals between your devices (filterlog lines, already in Loki for the pfSense page)
  2. pfBlockerNG         : domain names blocked by DNSBL for this device (ads, tracking, or an app that keeps retrying)
  3. Snort               : Snort alerts where this device is the source or the destination
Sections 2 and 3 stay empty (and hidden) until their lines reach Loki. Nothing breaks without them.
The workflow n8n/Blocage.json (node "Collecter blocage") reads them every 5 minutes.

Everything below is read-only for your network: it only sends copies of log lines to Alloy.
It never touches a firewall rule, a gateway or the VPN.


PART A - SNORT ALERTS (about 2 minutes)
---------------------------------------
Snort writes its alerts to the pfSense system log with the "auth" facility. pfSense only forwards that
facility to your syslog server if you ask for it.

1. Snort: Services > Snort > Interfaces > edit each interface > "Send Alerts to System Log" ticked
   (Log Facility LOG_AUTH, the default). Save.
2. pfSense: Status > System Logs > Settings > Remote Logging Options:
   your Alloy server is already in "Remote log servers" (the same one used for the firewall logs).
   In "Remote Syslog Contents", tick "General Authentication Events" (keep the boxes already ticked). Save.
3. Check in Grafana (Explore, Loki):
       {job="syslog", app="snort"}
   A line looks like:
       [1:2047866:3] ET INFO Observed Google DNS over HTTPS Domain ... [Priority: 3] {TCP} 10.0.10.90:59552 -> 8.8.8.8:443
   If nothing comes, open a test page that triggers a known rule, or wait: many rules have a threshold and
   alert only once per period for the same device.

Note: with a Pass List that holds your local networks (the default automatic one), Snort never blocks a
device of the house. It can block an address on the internet for a while (Services > Snort > Blocked).


PART B - PFBLOCKERNG DNSBL (about 10 minutes)
---------------------------------------------
pfBlockerNG writes its DNSBL hits to /var/log/pfblockerng/dnsbl.log on pfSense. That file is not sent by
the normal pfSense remote syslog, so the syslog-ng package sends it to Alloy on its own port (28105 UDP).

B1. pfSense: System > Package Manager > Available Packages: install "syslog-ng".

B2. Services > Syslog-ng > General:
      Enable           : ticked
      Interface        : Loopback (syslog-ng only sends, it does not need to listen on your networks)
    Save.

B3. Services > Syslog-ng > Advanced: add three objects (Add, fill, Save after each one).
    Replace ALLOY-IP with the address of your Alloy server.

      Object Name : s_dnsbl
      Object Type : Source
      Parameters  : { file("/var/log/pfblockerng/dnsbl.log" follow-freq(1) flags(no-parse) program-override("dnsbl")); };

      Object Name : d_alloy_dnsbl
      Object Type : Destination
      Parameters  : { network("ALLOY-IP" port(28105) transport("udp")); };

      Object Name : l_dnsbl
      Object Type : Log
      Parameters  : { source(s_dnsbl); destination(d_alloy_dnsbl); };

    The Save button of the Advanced tab applies the configuration and (re)starts syslog-ng.
    Check that it runs: Status > Services, "syslog-ng" must be running.

B4. Alloy: add this block to your config.alloy (it uses the loki.write "default" and loki.relabel "syslog"
    blocks you already have for the pfSense logs; rename them here if yours have other names).
    Set "location" to your own time zone: pfBlockerNG writes the time without a year and without a zone.

      // pfBlockerNG DNSBL (pfSense, syslog-ng package): each line of /var/log/pfblockerng/dnsbl.log, UDP, BSD syslog
      // Example line: DNSBL-Full,Dec 23 08:18:58,ads.example.com,10.0.10.32,...,DNSBL_ADs_Basic,...,StevenBlack_ADs,-
      loki.source.syslog "dnsbl" {
        listener {
          address                = "0.0.0.0:28105"
          protocol               = "udp"
          syslog_format          = "rfc3164"
          use_incoming_timestamp = false
          labels                 = { job = "dnsbl" }
        }
        relabel_rules = loki.relabel.syslog.rules
        forward_to    = [loki.process.dnsbl.receiver]
      }

      // Time taken from the line (2nd field, no year: the current year is used), so the old lines read again
      // when syslog-ng starts do not all land in the last hour (Loki refuses lines older than 7 days: normal).
      loki.process "dnsbl" {
        forward_to = [loki.write.default.receiver]
        stage.regex {
          expression = `DNSBL[^,]*,(?P<quand>[A-Z][a-z]{2} +\d{1,2} \d{2}:\d{2}:\d{2}),`
        }
        stage.timestamp {
          source   = "quand"
          format   = "Jan _2 15:04:05"
          location = "America/New_York"
        }
      }

B5. If Alloy runs in Docker, open the port in docker-compose.yml, in the ports of the alloy service:
        - "28105:28105/udp"
    then, in the folder of docker-compose.yml:
        docker compose up -d alloy
        docker compose logs --tail 20 alloy
    The log must show a syslog listener on [::]:28105 (or 0.0.0.0:28105).

B6. Check in Grafana (Explore, Loki):
        {job="dnsbl"}
    Good to know: pfBlockerNG writes a "DNSBL-Full" line only when a device actually connects to the DNSBL
    VIP address (the blocked page), not for every DNS question. Open a blocked ad domain in a browser of a
    device of the house to make a first line appear.


WHAT THE PAGE SHOWS
-------------------
- pfBlockerNG section: each blocked domain, how many times in 24 h and in the last hour, the list (feed)
  and group. A domain asked 100 times or more in 24 h is marked "an app retries nonstop": often an
  antivirus, a VPN or a game that cannot reach its server. The detail gives the steps to whitelist it
  (Firewall > pfBlockerNG > DNSBL > DNSBL Whitelist). Do not create a firewall Pass rule for it: the block
  happens at the DNS step.
- Snort section: each rule (gid:sid), the message, the priority, the other address and port, and a
  ready-to-paste "suppress" line to silence that rule for this device only (Services > Snort > Suppress).
  A priority 1 alert opens the section by itself.
- "Find what blocks" (3-minute recording) also lists the pfBlockerNG domains and the Snort alerts seen
  during the recording.

----------------------------------------------------------------------
Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
