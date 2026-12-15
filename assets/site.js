/* Small progressive enhancements. All content is in the HTML without this file. */
(function () {
  var root = document.documentElement;
  var mq = function (q) { return window.matchMedia ? window.matchMedia(q).matches : false; };
  var reduce = mq('(prefers-reduced-motion: reduce)');

  // Touch friendly menu on phones and small tablets
  var btn = document.querySelector('.menu-btn');
  var nav = document.getElementById('site-nav');
  if (btn && nav) {
    root.classList.add('menu-ready');
    btn.hidden = false;
    var small = function () { return window.innerWidth <= 899; };
    var setOpen = function (open) {
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.querySelector('.menu-btn__label').textContent = open ? 'Close' : 'Menu';
      if (small()) { nav.hidden = !open; } else { nav.hidden = false; }
      root.classList.toggle('menu-open', open && small());
    };
    setOpen(false);
    btn.addEventListener('click', function () { setOpen(btn.getAttribute('aria-expanded') !== 'true'); });
    nav.addEventListener('click', function (ev) { if (ev.target.closest('a') && small()) setOpen(false); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { setOpen(false); btn.focus(); } });
    document.addEventListener('click', function (ev) { if (small() && btn.getAttribute('aria-expanded') === 'true' && !ev.target.closest('.top')) setOpen(false); });
    window.addEventListener('resize', function () { setOpen(false); });
  }

  // Active menu item
  var links = [].slice.call(document.querySelectorAll('.nav a[data-nav]'));
  var secs = links.map(function (a) { return document.getElementById(a.getAttribute('data-nav')); }).filter(Boolean);
  if (secs.length && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (x) {
        if (x.isIntersecting) links.forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-nav') === x.target.id); });
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    secs.forEach(function (s) { io.observe(s); });
  }

  // Progress bar works everywhere except reduced motion
  var progress = document.querySelector('.progress');
  if (progress && !reduce && !(window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()'))) {
    var pt = false;
    var pup = function () { pt = false; var max = document.documentElement.scrollHeight - window.innerHeight; progress.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, window.scrollY / max) : 0) + ')'; };
    window.addEventListener('scroll', function () { if (!pt) { pt = true; requestAnimationFrame(pup); } }, { passive: true });
    pup();
  }

  if (reduce) return;
  // No parallax or heavy motion on touch screens or small screens
  if (mq('(pointer: coarse)') || window.innerWidth <= 899) return;

  var hasScrollTimeline = window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()');
  if (!hasScrollTimeline) {
    root.classList.add('motion-fallback');
    var rvs = [].slice.call(document.querySelectorAll('.rv'));
    if ('IntersectionObserver' in window) {
      var rio = new IntersectionObserver(function (entries) {
        entries.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); rio.unobserve(x.target); } });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
      rvs.forEach(function (el) { rio.observe(el); });
    } else {
      rvs.forEach(function (el) { el.classList.add('in'); });
    }
    var heroName = document.querySelector('.hero__name');
    var heroYear = document.querySelector('.hero__year');
    var heroGrid = document.querySelector('.hero__grid');
    var heroPhoto = document.querySelector('.hero__photo');
    var fill = document.querySelector('.tl__fill');
    var tl = document.querySelector('.tl');
    var ticking = false;
    var update = function () {
      ticking = false;
      var y = window.scrollY || window.pageYOffset;
      var vh = window.innerHeight;
      var p = Math.min(1, y / (vh * 0.9));
      if (heroName) { heroName.style.transform = 'translateY(' + (-6 * p) + 'vh) scale(' + (1 - 0.06 * p) + ')'; heroName.style.transformOrigin = '0 100%'; }
      if (heroYear) heroYear.style.transform = 'translateY(' + (-22 * Math.min(1, y / vh)) + 'vh)';
      if (heroGrid) heroGrid.style.transform = 'translateY(' + (12 * Math.min(1, y / vh)) + 'vh)';
      if (heroPhoto) { var q = Math.min(1, y / vh); heroPhoto.style.transform = 'translateY(' + (-7 * q) + 'vh) scale(' + (1 - 0.03 * q) + ')'; }
      if (fill && tl) {
        var r = tl.getBoundingClientRect();
        var f = (vh * 0.75 - r.top) / r.height;
        fill.style.setProperty('--fill', Math.max(0, Math.min(1, f)).toFixed(3));
      }
    };
    var onScroll = function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  }
})();
