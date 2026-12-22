// neon.js : v2026.12.22-1 : script of the Neon pages (*-neon.html), the default look of the starter kit
// - "neon" class on the page, diagonal light beams in the background
// - top bar: page icon, MY HOMELAB | page name, subtitle, status on the right (instead of the large title)
// - date under the clock, "MY HOMELAB · date" line above the page title
// - Aurora, Classic and Light links at the bottom of the side menu (same page in another style)
// - keeps the side menu clear of the content when fit-page-neon.js changes the zoom
// - light reflection that follows the mouse on cards and panels
// Nothing in this script touches the data or the status colours written by the other scripts.
// Written by Claude (Anthropic) for the MY HOMELAB project - December 2026
(function () {
    var root = document.documentElement;
    root.classList.add('neon');

    function today() {
        try {
            return new Date().toLocaleDateString('en-CA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        } catch (e) { return ''; }
    }

    function page() {
        var name = (location.pathname.split('/').pop() || 'index.html');
        return name === '' ? 'index-neon.html' : name;
    }

    function start() {
        // Date under the clock
        var time = document.querySelector('header .time');
        if (time && !time.querySelector('.a-date')) {
            var d = document.createElement('span');
            d.className = 'a-date';
            d.textContent = today();
            time.appendChild(d);
            setInterval(function () { d.textContent = today(); }, 60000);
        }

        // Same page in the other styles (bottom of the side menu)
        var header = document.querySelector('header');
        if (header && !header.querySelector('.a-pied')) {
            var foot = document.createElement('div');
            foot.className = 'a-pied';
            [['-aurora.html', 'fa-palette', 'Aurora style', 'Aurora'], ['.html', 'fa-display', 'Classic style', 'Classic'], ['-light.html', 'fa-sun', 'Light style', 'Light']].forEach(function (s) {
                var a = document.createElement('a');
                a.className = 'a-classique';
                a.href = '/' + page().replace('-neon.html', s[0]);
                a.innerHTML = '<i class="fa-solid ' + s[1] + '"></i> <span class="a-long">' + s[2] + '</span><span class="a-court">' + s[3] + '</span>';
                foot.appendChild(a);
            });
            header.appendChild(foot);
        }

        // Diagonal light beams in the background
        if (!document.querySelector('.n-traits')) {
            var tr = document.createElement('div');
            tr.className = 'n-traits';
            tr.setAttribute('aria-hidden', 'true');
            [['900px', '-120px', '150px', '-24deg', 'linear-gradient(90deg,transparent,#2aa8ff,#7fdcff,transparent)', 1],
             ['700px', '150px', '40px', '-30deg', 'linear-gradient(90deg,transparent,#1f6bff,transparent)', .6],
             ['1100px', '900px', '820px', '-28deg', 'linear-gradient(90deg,transparent,#b05cff,#e3a0ff,transparent)', 1],
             ['800px', '1250px', '300px', '-58deg', 'linear-gradient(90deg,transparent,#8a4dff,transparent)', .7],
             ['600px', '-80px', '960px', '-12deg', 'linear-gradient(90deg,transparent,#2a7dff,transparent)', .6]].forEach(function (t) {
                var i = document.createElement('i');
                i.style.cssText = 'width:' + t[0] + ';left:' + t[1] + ';top:' + t[2] + ';transform:rotate(' + t[3] + ');background:' + t[4] + ';opacity:' + t[5];
                tr.appendChild(i);
            });
            var bg = document.querySelector('.background');
            if (bg && bg.parentNode) bg.parentNode.insertBefore(tr, bg.nextSibling); else document.body.insertBefore(tr, document.body.firstChild);
        }

        // Top bar: page icon, MY HOMELAB | page name
        var heroN = document.querySelector('.hero');
        if (heroN && !heroN.querySelector('.n-barre')) {
            var active = document.querySelector('nav a.active');
            var icon = active ? active.querySelector('i') : null;
            var pageName = active ? active.textContent.replace(/\s+/g, ' ').trim() : '';
            var bar = document.createElement('div');
            bar.className = 'n-barre';
            var home = document.createElement('span');
            home.className = 'n-maison';
            var ic = document.createElement('i');
            ic.className = icon ? icon.className : 'fa-solid fa-house';
            home.appendChild(ic);
            var title = document.createElement('b');
            title.className = 'n-titre';
            title.textContent = 'MY HOMELAB';
            var sep = document.createElement('span');
            sep.className = 'n-sep';
            var name = document.createElement('span');
            name.className = 'n-nom';
            name.textContent = pageName;
            bar.append(home, title, sep, name);
            heroN.insertBefore(bar, heroN.firstChild);
            heroN.classList.add('n-hero');
        }

        // Small line above the page title
        var hero = document.querySelector('.hero');
        if (hero && !hero.querySelector('.a-sur')) {
            var above = document.createElement('p');
            above.className = 'a-sur';
            above.textContent = 'MY HOMELAB · ' + today();
            hero.insertBefore(above, hero.firstChild);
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

    // fit-page-neon.js lowers the page zoom so the page fits the screen; the side menu keeps its size:
    // the content margin follows the zoom so the content never slides under the menu.
    var lastZoom = null;
    function followZoom() {
        var z = parseFloat(root.style.zoom) || 1;
        if (z !== lastZoom) {
            lastZoom = z;
            root.style.setProperty('--az', String(z));
        }
    }
    try {
        new MutationObserver(followZoom).observe(root, { attributes: true, attributeFilter: ['style'] });
    } catch (e) {
        setInterval(followZoom, 500);
    }
    followZoom();

    // Pages without fit-page (and not marked as made to fit the screen): 10 % larger on a computer.
    var SCALE = 1.10;
    function enlarge() {
        if (document.querySelector('script[src*="fit-page"]')) return;
        root.style.zoom = window.innerWidth > 900 ? String(SCALE) : '';
    }
    enlarge();
    window.addEventListener('resize', enlarge);

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
