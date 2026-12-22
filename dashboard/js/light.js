// light.js : v2026.12.22-1 : "Neon style" link after "Aurora style" ; v2026.11.29-3 : links to the other styles also on phones and tablets (short labels in the top bar, between the logo and the clock); narrow phones (480 px or less): logo icon only, so the clock stays on the top line ; v2026.11.28-14 : English version (MY HOMELAB starter kit). Additions of the Light style (*-light.html pages only)
// 1. Colour adapter: the pages and scripts write colours meant for a black background
//    (neon green, cyan, yellow, white text). On white, any text colour that is too pale is replaced by
//    a darker version of the same hue (neon green -> dark green, red -> dark red, white -> almost black),
//    dark backgrounds become white (or a very pale tint if they are coloured), pale lines and texts of
//    SVG charts are darkened, neon status dots get a deeper colour. A colour rewritten later by a script is adapted again.
//    Also applied inside the morning report (iframe of the journal).
// 2. Date under the clock, "date · Live" line above the title, "Classic style", "Aurora style" and "Neon style" links.
// 3. 10 % larger (like Aurora) and content margin adjusted to the zoom (the menu never hides the content).
// Written by Claude (Anthropic) for the MY HOMELAB project - November 2026
(function () {
    var root = document.documentElement;
    root.classList.add('light');

    // ---------- Colours ----------
    function lireCouleur(s) {
        var m = s && s.match(/rgba?\(([^)]+)\)/);
        if (!m) return null;
        var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
        return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    }
    function lum(c) {
        function f(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
        return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    }
    function hsl(c) {
        var r = c.r / 255, g = c.g / 255, b = c.b / 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0, l = (max + min) / 2;
        if (max !== min) {
            var d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
            else if (max === g) h = (b - r) / d + 2;
            else h = (r - g) / d + 4;
            h *= 60;
        }
        return { h: h, s: s, l: l };
    }
    function css(h, s, l, a) {
        return 'hsla(' + Math.round(h) + ',' + Math.round(s * 100) + '%,' + Math.round(l * 100) + '%,' + (a == null ? 1 : a) + ')';
    }
    // Darker version of a pale colour (text, line)
    function foncer(c) {
        var x = hsl(c);
        if (x.s < 0.15) return css(222, 0.47, 0.11, c.a);                       // white, pale grey -> almost black
        if (x.h >= 180 && x.h <= 200 && x.s > 0.6) return css(221, 0.83, 0.45, c.a); // cyan of the theme -> blue
        var l = (x.h > 38 && x.h < 70) ? 0.33 : 0.38;                            // yellows a bit darker
        return css(x.h, Math.min(x.s, 0.85), l, c.a);
    }

    // Background visible behind an element (the first parent with an opaque enough background)
    function fondDerriere(el, win) {
        for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
            var c = lireCouleur(win.getComputedStyle(e).backgroundColor);
            if (c && c.a >= 0.5) return c;
        }
        return { r: 255, g: 255, b: 255, a: 1 };
    }

    var IGNORER = { SCRIPT: 1, STYLE: 1, IMG: 1, CANVAS: 1, VIDEO: 1, IFRAME: 1, BR: 1, HEAD: 1, META: 1, LINK: 1, TITLE: 1, NOSCRIPT: 1 };
    var MARQUE = '__light';

    function forcer(el, prop, val) {
        el[MARQUE] = el[MARQUE] || {};
        el[MARQUE][prop] = val;
        el.style.setProperty(prop, val, 'important');
    }
    // Removes what the adapter set, to read again the colour wanted by the page
    function retirer(el) {
        var m = el[MARQUE];
        if (!m) return;
        for (var p in m) {
            if (el.style.getPropertyValue(p) === m[p] || el.style.getPropertyPriority(p) === 'important') el.style.removeProperty(p);
        }
        el[MARQUE] = null;
    }

    function aTexte(el) {
        for (var n = el.firstChild; n; n = n.nextSibling) {
            if (n.nodeType === 3 && n.nodeValue.trim()) return true;
        }
        return false;
    }

    function adapterElement(el, win) {
        if (IGNORER[el.tagName] || el.closest('header .logo i')) return;
        retirer(el);
        var cs = win.getComputedStyle(el);
        var estSvg = el instanceof win.SVGElement;

        if (estSvg) {
            var tag = el.tagName.toLowerCase();
            if (tag === 'text' || tag === 'tspan') {
                var f = lireCouleur(cs.fill);
                if (f && f.a > 0.05 && lum(f) > 0.35) forcer(el, 'fill', foncer(f));
            } else if (tag !== 'svg' && tag !== 'g') {
                // Neon bars and curves (temperature, histories): deeper tone, cyan -> blue
                ['fill', 'stroke'].forEach(function (pr) {
                    var c0 = lireCouleur(cs[pr]);
                    if (!c0 || c0.a < 0.3) return;
                    var h0 = hsl(c0);
                    if (h0.s > 0.5 && lum(c0) > 0.35) {
                        if (h0.h >= 175 && h0.h <= 200) forcer(el, pr, css(217, 0.8, 0.56, c0.a));
                        else forcer(el, pr, css(h0.h, 0.88, (h0.h > 38 && h0.h < 70) ? 0.5 : 0.45, c0.a));
                    }
                });
                // Grey or white lines and fills (grids, axes): darkened; the colours of the curves stay
                var st = lireCouleur(cs.stroke);
                if (st && st.a > 0.02 && hsl(st).s < 0.15 && lum(st) > 0.5) forcer(el, 'stroke', foncer(st));
                var fi = lireCouleur(cs.fill);
                if (fi && fi.a > 0.02 && fi.a < 0.5 && hsl(fi).s < 0.15 && lum(fi) > 0.5) forcer(el, 'fill', css(222, 0.47, 0.11, fi.a));
            }
            return;
        }

        // Dark background -> white (neutral) or very pale tint (coloured). Fixed windows (overlay) keep their background.
        var bg = lireCouleur(cs.backgroundColor);
        var xb = bg ? hsl(bg) : null;
        // "Dark" = little light (bright blue or red buttons keep their colour)
        if (bg && bg.a >= 0.25 && cs.position !== 'fixed' && lum(bg) < 0.2 && xb.l < 0.3) {
            var x = xb;
            if (x.s < 0.45 || x.l < 0.08) forcer(el, 'background-color', bg.a >= 0.6 ? '#ffffff' : 'rgba(15,23,42,0.035)');
            else forcer(el, 'background-color', css(x.h, Math.min(x.s, 0.9), 0.95, 1));
            // Pale border of a box that became white
            var bc = lireCouleur(cs.borderTopColor);
            if (bc && parseFloat(cs.borderTopWidth) > 0 && lum(bc) > 0.5 && hsl(bc).s < 0.15) forcer(el, 'border-color', '#e4e8ef');
        }

        // Status dots (small circles of 18 px or less): neon green, yellow or cyan -> deeper, no neon glow
        if (bg && bg.a >= 0.5 && xb.s > 0.45 && parseFloat(cs.borderTopLeftRadius) > 0) {
            var rect = el.getBoundingClientRect();
            var zz = parseFloat(root.style.zoom) || 1;
            var w = rect.width / zz, h = rect.height / zz;
            if (w > 0 && w <= 18 && h > 0 && h <= 18) {
                var ton = (xb.h > 38 && xb.h < 70) ? 0.45 : 0.40;
                var lp = lum(bg) > 0.3 ? ton : xb.l;
                forcer(el, 'background-color', css(xb.h, Math.min(xb.s, 0.75), lp, 1));
                forcer(el, 'box-shadow', '0 0 0 3px ' + css(xb.h, Math.min(xb.s, 0.75), lp, 0.18));
            }
        }

        // Neon cyan borders of the original theme -> light grey
        if (parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderLeftWidth) > 0) {
            var b2 = lireCouleur(cs.borderTopColor);
            var b3 = lireCouleur(cs.borderLeftColor);
            [b2, b3].forEach(function (b, i) {
                if (!b) return;
                var hb = hsl(b);
                var prop = i === 0 ? 'border-color' : 'border-left-color';
                if (hb.h >= 180 && hb.h <= 200 && hb.s > 0.6 && b.a < 0.6) forcer(el, prop, '#e4e8ef');
                else if (hb.s < 0.15 && lum(b) > 0.55 && b.a < 0.5) forcer(el, prop, '#e4e8ef');
            });
        }

        // Text too pale on a light background -> darker version
        if (aTexte(el) || el.tagName === 'I' || el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') {
            var c = lireCouleur(cs.color);
            if (c && c.a > 0.05 && lum(c) > 0.3 && lum(fondDerriere(el, win)) > 0.45) forcer(el, 'color', foncer(c));
        }
    }

    function adapterArbre(racine, win) {
        if (!racine || racine.nodeType !== 1) return;
        adapterElement(racine, win);
        var tous = racine.getElementsByTagName('*');
        for (var i = 0; i < tous.length; i++) adapterElement(tous[i], win);
    }

    // Watches a document: everything a script adds or recolours is adapted
    function surveiller(doc) {
        var win = doc.defaultView;
        if (!win || !doc.body || doc.__lightWatched) return;
        doc.__lightWatched = true;
        var aFaire = new Set();
        var minuterie = null;
        var obs = new win.MutationObserver(function (liste) {
            liste.forEach(function (m) {
                if (m.type === 'childList') {
                    m.addedNodes.forEach(function (n) { if (n.nodeType === 1) aFaire.add(n); else if (n.parentElement) aFaire.add(n.parentElement); });
                } else if (m.target.nodeType === 1) {
                    aFaire.add(m.target);
                } else if (m.target.parentElement) {
                    aFaire.add(m.target.parentElement);
                }
            });
            if (!minuterie) minuterie = setTimeout(traiter, 30);
        });
        function traiter() {
            minuterie = null;
            var liste = Array.from(aFaire);
            aFaire.clear();
            liste.forEach(function (el) { if (el.isConnected) adapterArbre(el, win); });
            obs.takeRecords();   // forget the changes made by the adapter itself
        }
        adapterArbre(doc.body, win);
        if (doc !== document) adapterElement(doc.documentElement, win);
        obs.takeRecords();
        obs.observe(doc.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'class', 'fill', 'stroke'] });
    }

    // Morning report (iframe of the same site, no scripts): adapted at each load
    function suivreIframes() {
        function brancher(f) {
            if (f.__light) return;
            f.__light = true;
            function go() {
                try {
                    var d = f.contentDocument;
                    if (!d || !d.body) return;
                    // Report: very pale grey background, its boxes become white (like the WAN blocks card)
                    d.documentElement.style.setProperty('background', '#f8fafc', 'important');
                    d.body.style.setProperty('background', '#f8fafc', 'important');
                    d.__lightWatched = false;
                    surveiller(d);
                } catch (e) { /* iframe d'un autre site : non modifiable */ }
            }
            f.addEventListener('load', go);
            go();
        }
        document.querySelectorAll('iframe').forEach(brancher);
        new MutationObserver(function () { document.querySelectorAll('iframe').forEach(brancher); })
            .observe(document.body, { childList: true, subtree: true });
    }

    // ---------- Page additions ----------
    function dateDuJour() {
        try { return new Date().toLocaleDateString('en-CA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
        catch (e) { return ''; }
    }
    function page() { return location.pathname.split('/').pop() || 'index-light.html'; }

    function ajouts() {
        var time = document.querySelector('header .time');
        if (time && !time.querySelector('.c-date')) {
            var d = document.createElement('span');
            d.className = 'c-date';
            d.textContent = dateDuJour();
            time.appendChild(d);
            setInterval(function () { d.textContent = dateDuJour(); }, 60000);
        }
        var header = document.querySelector('header');
        if (header && !header.querySelector('.c-pied')) {
            var pied = document.createElement('div');
            pied.className = 'c-pied';
            var base = page().replace('-light.html', '');
            pied.innerHTML =
                '<a class="c-style" href="/' + base + '.html"><i class="fa-solid fa-palette"></i> <span class="c-long">Classic style</span><span class="c-court">Classic</span></a>' +
                '<a class="c-style" href="/' + base + '-aurora.html"><i class="fa-solid fa-wand-magic-sparkles"></i> <span class="c-long">Aurora style</span><span class="c-court">Aurora</span></a>' +
                '<a class="c-style" href="/' + base + '-neon.html"><i class="fa-solid fa-bolt"></i> <span class="c-long">Neon style</span><span class="c-court">Neon</span></a>';
            header.appendChild(pied);
        }
        var hero = document.querySelector('.hero');
        if (hero && !hero.querySelector('.c-sur')) {
            var sur = document.createElement('p');
            sur.className = 'c-sur';
            sur.innerHTML = '<span>MY HOMELAB</span><span>·</span><span class="c-jour"></span><span>·</span><span class="c-live">Live</span>';
            sur.querySelector('.c-jour').textContent = dateDuJour();
            hero.insertBefore(sur, hero.firstChild);
        }
    }

    // ---------- Zoom: 10 % larger, menu never over the content ----------
    var ECHELLE = 1.10;
    var dernierZoom = null;
    function suivreZoom() {
        var z = parseFloat(root.style.zoom) || 1;
        if (z !== dernierZoom) { dernierZoom = z; root.style.setProperty('--az', String(z)); }
    }
    try { new MutationObserver(suivreZoom).observe(root, { attributes: true, attributeFilter: ['style'] }); }
    catch (e) { setInterval(suivreZoom, 500); }
    suivreZoom();
    // Pages without fit-to-screen (Journal, Network): 110 % zoom on a computer
    function agrandir() {
        if (document.querySelector('script[src*="fit-page"]')) return;
        root.style.zoom = window.innerWidth > 900 ? String(ECHELLE) : '';
    }
    agrandir();
    window.addEventListener('resize', agrandir);

    function demarrer() {
        ajouts();
        surveiller(document);
        suivreIframes();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
    else demarrer();
})();
