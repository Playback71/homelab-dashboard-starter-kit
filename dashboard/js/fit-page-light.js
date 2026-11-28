// fit-page-light.js : v2026.11.28-14 : English version (MY HOMELAB starter kit). Version of fit-page.js for the Light pages only (copy of fit-page-aurora.js)
// Like fit-page.js: finds the zoom that makes the page fit the window (computer, width > 900 px),
// then makes everything ECHELLE larger (10 %): bigger text, the page may scroll a little.
// The menu (header) is also 10 % larger, but never shrinks. Minimum zoom: 85 % (below that, the page scrolls).
// To turn it off temporarily: add ?fit=0 to the page address (the extra 10 % stays).
// Written by Claude (Anthropic) for the MY HOMELAB project - November 2026
(function () {
    var ECHELLE = 1.10;  // 10 % larger than the classic version
    var MIN = 0.85;      // minimum fit zoom (fit-page.js: 0.70); below that, the page scrolls
    var STEP = 0.02;
    var root = document.documentElement;
    var header = null;
    var sansFit = /[?&]fit=0/.test(location.search);

    function canScroll() {
        window.scrollTo({ top: 99999, behavior: 'instant' });
        var s = window.scrollY > 1;
        window.scrollTo({ top: 0, behavior: 'instant' });
        return s;
    }

    // z = fit zoom; the page gets z x ECHELLE, the header keeps ECHELLE
    function apply(z) {
        var zr = Math.round(z * ECHELLE * 1000) / 1000;
        root.style.zoom = zr;
        if (!header) header = document.querySelector('header');
        if (header) header.style.zoom = (zr !== ECHELLE) ? (ECHELLE / zr) : '';
    }

    function fit() {
        if (window.innerWidth <= 900) {
            root.style.zoom = '';
            if (header) header.style.zoom = '';
            return;
        }
        var y = window.scrollY;
        var z = 1;
        // The fit is measured at the classic size (100 %), then the 10 % are added
        root.style.zoom = 1;
        if (!header) header = document.querySelector('header');
        if (header) header.style.zoom = ECHELLE;
        if (!sansFit) {
            while (z > MIN && canScroll()) {
                z = Math.round((z - STEP) * 100) / 100;
                root.style.zoom = z;
                if (header) header.style.zoom = ECHELLE / z;
            }
        }
        apply(z);
        window.scrollTo({ top: y, behavior: 'instant' });
    }

    var timer;
    window.addEventListener('resize', function () {
        clearTimeout(timer);
        timer = setTimeout(fit, 200);
    });
    window.addEventListener('load', function () {
        fit();
        setTimeout(fit, 1500);
        setTimeout(fit, 4000);
    });
    setInterval(fit, 5000);
    fit();
})();
