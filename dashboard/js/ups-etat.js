// ups-etat.js : v2026.12.22-1 : "UPS" card of the NOC Monitoring section (index.html and index-neon.html)
// Source: /electricite/ (Nginx relay to the n8n workflow "Électricité"), which reads the UPS in UniFi on each call.
// Fixed rules: on mains power = MAINS in green; on battery = BATTERY in red (power outage);
// battery at 30 % or less during an outage = "Low battery" (plan to shut the servers down); UPS unreadable = "--" in yellow.
// Refreshed every minute.
// Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
(function () {
    const SOURCE = '/electricite/';
    const LOW_BATTERY = 30;   // %: during an outage, below this level, plan to shut the servers down
    const COLOUR = { ok: '#00ff88', warn: '#ffc107', crit: '#ff4d4d' };
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    function show(level, value, lines) {
        const v = document.getElementById('ups-val');
        const d = document.getElementById('ups-detail');
        if (!v || !d) return;
        v.textContent = value;
        v.style.color = COLOUR[level];
        v.style.textShadow = '0 0 15px ' + COLOUR[level];
        d.innerHTML = lines.join('<br>');
    }

    async function load() {
        try {
            const r = await fetch(SOURCE, { cache: 'no-store' });
            if (!r.ok) throw new Error('HTTP ' + r.status);
            let j = await r.json();
            if (Array.isArray(j)) j = j[0];
            const m = (j && j.maintenant) || {};
            if (m.erreur || m.w === null || m.w === undefined) throw new Error(m.erreur || 'UPS unreadable');
            const charge = typeof m.batterie === 'number' ? m.batterie + ' %' : '--';
            if (m.sur_batterie) {
                const low = typeof m.batterie === 'number' && m.batterie <= LOW_BATTERY;
                show('crit', 'BATTERY', [low ? 'Low battery: ' + esc(charge) : 'Power outage · ' + esc(charge)]);
            } else {
                show('ok', 'MAINS', [m.w + ' W · battery ' + esc(charge)]);
            }
        } catch (e) {
            show('warn', '--', ['UPS unavailable (' + esc(e.message) + ')']);
        }
    }
    load();
    setInterval(load, 60000);
})();
