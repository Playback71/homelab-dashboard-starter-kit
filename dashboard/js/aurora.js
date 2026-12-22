// aurora.js : v2026.12.22-1 : "Neon style" link under "Light style" ; v2026.11.29-3 : links to the other styles also on phones and tablets (short labels in the top bar, between the logo and the clock); narrow phones (480 px or less): logo icon only, so the clock stays on the top line ; v2026.11.28-14 : English version (MY HOMELAB starter kit). Small additions of the Aurora style (*-aurora.html pages only)
// - date under the clock, "MY HOMELAB · date" line above the page title
// - "Classic style", "Light style" and "Neon style" links that open the same page in the other style
// - compensates the zoom of fit-page-aurora.js so the side menu never hides the content
// - reflection that follows the mouse on cards and panels
// Nothing in this script touches the data or the status colours written by the other scripts.
// Written by Claude (Anthropic) for the MY HOMELAB project - November 2026
(function () {
    var root = document.documentElement;
    root.classList.add('aurora');

    function dateDuJour() {
        try {
            return new Date().toLocaleDateString('en-CA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        } catch (e) { return ''; }
    }

    function page() {
        var nom = (location.pathname.split('/').pop() || 'index.html');
        return nom === '' ? 'index-aurora.html' : nom;
    }

    function demarrer() {
        // Date under the clock
        var time = document.querySelector('header .time');
        if (time && !time.querySelector('.a-date')) {
            var d = document.createElement('span');
            d.className = 'a-date';
            d.textContent = dateDuJour();
            time.appendChild(d);
            setInterval(function () { d.textContent = dateDuJour(); }, 60000);
        }

        // Links to the same page in the other styles (bottom of the side menu)
        var header = document.querySelector('header');
        if (header && !header.querySelector('.a-pied')) {
            var pied = document.createElement('div');
            pied.className = 'a-pied';
            var lien = document.createElement('a');
            lien.className = 'a-style';
            lien.href = '/' + page().replace('-aurora.html', '.html');
            lien.innerHTML = '<i class="fa-solid fa-palette"></i> <span class="a-long">Classic style</span><span class="a-court">Classic</span>';
            pied.appendChild(lien);
            var light = document.createElement('a');
            light.className = 'a-style';
            light.href = '/' + page().replace('-aurora.html', '-light.html');
            light.innerHTML = '<i class="fa-solid fa-sun"></i> <span class="a-long">Light style</span><span class="a-court">Light</span>';
            pied.appendChild(light);
            var neon = document.createElement('a');
            neon.className = 'a-style';
            neon.href = '/' + page().replace('-aurora.html', '-neon.html');
            neon.innerHTML = '<i class="fa-solid fa-bolt"></i> <span class="a-long">Neon style</span><span class="a-court">Neon</span>';
            pied.appendChild(neon);
            header.appendChild(pied);
        }

        // Small line above the page title
        var hero = document.querySelector('.hero');
        if (hero && !hero.querySelector('.a-sur')) {
            var sur = document.createElement('p');
            sur.className = 'a-sur';
            sur.textContent = 'MY HOMELAB · ' + dateDuJour();
            hero.insertBefore(sur, hero.firstChild);
        }

        // Reflection that follows the mouse (computer only)
        if (window.matchMedia && window.matchMedia('(hover: hover)').matches) {
            document.addEventListener('pointermove', function (e) {
                var el = e.target && e.target.closest && e.target.closest('.card, .server-status, .network-device, .panel');
                if (!el) return;
                if (!el.classList.contains('a-reflet')) el.classList.add('a-reflet');
                var r = el.getBoundingClientRect();
                var z = parseFloat(root.style.zoom) || 1;
                el.style.setProperty('--mx', ((e.clientX / z) - r.left / 1) + 'px');
                el.style.setProperty('--my', ((e.clientY / z) - r.top / 1) + 'px');
            }, { passive: true });
        }
    }

    // fit-page-aurora.js lowers the page zoom so it fits the screen; the side menu keeps
    // its size: the content margin is adjusted so it never slides under the menu.
    var dernierZoom = null;
    function suivreZoom() {
        var z = parseFloat(root.style.zoom) || 1;
        if (z !== dernierZoom) {
            dernierZoom = z;
            root.style.setProperty('--az', String(z));
        }
    }
    try {
        new MutationObserver(suivreZoom).observe(root, { attributes: true, attributeFilter: ['style'] });
    } catch (e) {
        setInterval(suivreZoom, 500);
    }
    suivreZoom();

    // Pages without fit-to-screen (Journal, Network): 10 % larger on a computer.
    // The other pages do it with js/fit-page-aurora.js. The phone does it in css/aurora.css.
    var ECHELLE = 1.10;
    function agrandir() {
        if (document.querySelector('script[src*="fit-page"]')) return;
        root.style.zoom = window.innerWidth > 900 ? String(ECHELLE) : '';
    }
    agrandir();
    window.addEventListener('resize', agrandir);

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
    else demarrer();
})();
