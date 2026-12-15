/* Immersive preview: early boot (runs in <head>, before first paint).
   Decides whether the short intro plays, and whether this page is arriving through a page transition.
   Adds classes only. If this file fails, the page shows normally. */
(function () {
  try {
    var root = document.documentElement;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    root.classList.add('imm');
    var ss = null;
    try { ss = window.sessionStorage; } catch (e) {}
    // arriving from another page on this site through the fallback transition
    var arrive = false;
    if (ss) {
      var t = parseInt(ss.getItem('imm-arrive') || '0', 10);
      if (t && Date.now() - t < 8000) arrive = true;
      try { ss.removeItem('imm-arrive'); } catch (e) {}
    }
    if (arrive) root.classList.add('imm-arrive');
    // intro: once per session, only on the first page opened, never on reduced motion
    var seen = ss ? ss.getItem('imm-intro') : '1';
    var isHome = /(^\/|index\.html)$/.test(location.pathname);
    if (!arrive && !seen && isHome) {
      root.classList.add('imm-intro');
      if (ss) { try { ss.setItem('imm-intro', '1'); } catch (e) {} }
      // safety: never keep the intro longer than 1.5s even if the main script fails
      setTimeout(function () { root.classList.add('imm-intro-end'); }, 1000);
      setTimeout(function () { root.classList.remove('imm-intro'); }, 1500);
    }
    // safety: never keep an arrival cover longer than 1.2s
    if (arrive) setTimeout(function () { root.classList.remove('imm-arrive'); }, 1200);
  } catch (e) {}
})();
