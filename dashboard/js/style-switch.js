// style-switch.js : v2026.11.28-14 : English version (MY HOMELAB starter kit). Classic pages only: "Aurora" and "Light" buttons
// in the top bar, between the menu and the clock, that open the same page in the other style
// (index.html -> index-aurora.html or index-light.html).
// The Aurora and Light pages do not load this script (removed by make_style.py): they have their links in the menu.
// Written by Claude (Anthropic) for the MY HOMELAB project - November 2026
(function () {
    function demarrer() {
        if (document.getElementById('style-switch')) return;
        var nom = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '');
        if (/-(aurora|light)$/.test(nom)) return;
        var header = document.querySelector('header');
        if (!header) return;

        var css = document.createElement('style');
        css.textContent =
            '#style-switch{display:flex;gap:6px;align-items:center;flex:0 0 auto;font-family:Roboto,sans-serif;}' +
            '#style-switch span{color:#cfe9f0;font-size:13px;padding-right:2px;white-space:nowrap;}' +
            '#style-switch a{color:#fff;text-decoration:none;font-size:13px;padding:6px 10px;border-radius:10px;white-space:nowrap;' +
            'background:rgba(255,255,255,.07);border:1px solid rgba(0,238,255,.25);display:inline-flex;gap:6px;align-items:center;transition:.3s;}' +
            '#style-switch a:hover{background:rgba(0,238,255,.15);border-color:#00eaff;color:#00eaff;box-shadow:0 0 12px rgba(0,238,255,.4);}' +
            '@media (max-width:900px){#style-switch{order:1;margin-left:auto;gap:4px;}header .time{order:2;}#style-switch span{display:none;}' +
            '#style-switch a{font-size:12px;padding:4px 8px;}#style-switch a i{display:none;}}';
        document.head.appendChild(css);

        var boite = document.createElement('div');
        boite.id = 'style-switch';
        boite.innerHTML =
            '<span><i class="fa-solid fa-palette"></i> Style</span>' +
            '<a href="/' + nom + '-aurora.html"><i class="fa-solid fa-wand-magic-sparkles"></i> Aurora</a>' +
            '<a href="/' + nom + '-light.html"><i class="fa-solid fa-sun"></i> Light</a>';

        // Between the menu and the clock
        var heure = header.querySelector('.time');
        if (heure) header.insertBefore(boite, heure);
        else header.appendChild(boite);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
    else demarrer();
})();
