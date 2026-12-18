// app.js : v2026.12.17-5 : only the clock is kept (the rest wrote random numbers into elements that do not exist on
//   the page, showed the time in the French format and logged "Mode HTTPS actif" even over http) ;
//   v2026.11.17-1 : English version (MY HOMELAB starter kit)
// Header clock of the home page (index.html), the same as js/clock.js on the other pages: 24-hour time, every second.
(function () {
    function tick() {
        var el = document.getElementById('clock');
        if (el) el.innerText = new Date().toTimeString().split(' ')[0];
    }
    tick();
    setInterval(tick, 1000);
})();
