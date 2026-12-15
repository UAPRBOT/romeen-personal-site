/* Cutout portrait hero (private preview): reveal timing after the RK intro, and gentle parallax. */
(function () {
  'use strict';
  var root = document.documentElement;
  var fig = document.querySelector('.hero .hero__photo .pt-pic');
  if (!fig) return;
  var frame = fig.parentNode;
  // accent layer sits behind the cutout
  if (!frame.querySelector('.pt-accent')) {
    var acc = document.createElement('span'); acc.className = 'pt-accent'; acc.setAttribute('aria-hidden', 'true');
    frame.insertBefore(acc, frame.firstChild);
  }
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { root.classList.add('pt-done'); return; }

  var started = false;
  var go = function () {
    if (started) return; started = true;
    root.classList.add('pt-go');
    setTimeout(function () { root.classList.add('pt-done'); }, 1500);
  };
  var waitIntro = function () {
    if (!root.classList.contains('imm-intro')) { setTimeout(go, 120); return; }
    var mo = new MutationObserver(function () {
      if (!root.classList.contains('imm-intro') || root.classList.contains('imm-intro-end')) { mo.disconnect(); setTimeout(go, 60); }
    });
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    setTimeout(go, 2200); // safety
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', waitIntro); else waitIntro();

  // gentle parallax: mouse (fine pointers) and scroll, a few px, opposite to the sculpture drift
  var photo = fig.closest('.hero__photo');
  var fine = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  var mx = 0, my = 0, tx = 0, ty = 0, raf = 0;
  var apply = function () {
    raf = 0;
    mx += (tx - mx) * 0.12; my += (ty - my) * 0.12;
    var sy = Math.min(window.scrollY || 0, window.innerHeight) / window.innerHeight; // 0..1
    photo.style.setProperty('--ptx', mx.toFixed(2) + 'px');
    photo.style.setProperty('--pty', (my - sy * 10).toFixed(2) + 'px');
    if (Math.abs(tx - mx) > 0.05 || Math.abs(ty - my) > 0.05) req();
  };
  var req = function () { if (!raf) raf = requestAnimationFrame(apply); };
  if (fine) {
    window.addEventListener('pointermove', function (e) {
      tx = -((e.clientX / window.innerWidth) * 2 - 1) * 6;
      ty = -((e.clientY / window.innerHeight) * 2 - 1) * 4;
      req();
    }, { passive: true });
  }
  window.addEventListener('scroll', req, { passive: true });
})();
