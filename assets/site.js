/* Romeen Khakzad site: progressive enhancements and motion layer (v7, Dec 2026).
   All content is in the HTML. Without this file, or with reduced motion, everything shows with no motion. */
(function () {
  var root = document.documentElement;
  var mq = function (q) { return window.matchMedia ? window.matchMedia(q).matches : false; };
  var reduce = mq('(prefers-reduced-motion: reduce)');

  // ---------- Touch friendly menu on phones and small tablets ----------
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
    var lastW = window.innerWidth;
    window.addEventListener('resize', function () { if (window.innerWidth !== lastW) { lastW = window.innerWidth; setOpen(false); } });
  }

  // ---------- Active menu item ----------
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

  if (reduce || !window.requestAnimationFrame || !document.querySelector || !('classList' in root)) return;

  // =====================================================================
  // Motion layer. Every step is guarded: if anything throws, motion is
  // switched off and all content is shown.
  // =====================================================================
  var fine = mq('(pointer: fine)') && mq('(hover: hover)') && window.innerWidth >= 900;
  var vw = window.innerWidth, vh = window.innerHeight;
  var frameFns = [];
  var failSafe = function (err) {
    root.classList.remove('mo', 'mo-fine', 'mo-split');
    [].forEach.call(document.querySelectorAll('.mo-hide'), function (el) { el.classList.remove('mo-hide'); });
    if (window.console && console.warn) console.warn('motion off', err);
  };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var headerH = function () { var t = document.querySelector('.top'); return t ? t.offsetHeight : 64; };
  var headerHoldUntil = 0;
  var anchorOffset = function () { return headerH() + 20; };
  var scrollToAnchor = function (t) {
    if (!t) return;
    var header = document.querySelector('.top');
    headerHoldUntil = Date.now() + 1800;
    if (header) header.classList.remove('mo-tuck');
    var offset = anchorOffset();
    var lenis = window.__moLenis;
    if (lenis && typeof lenis.scrollTo === 'function') {
      var cssPad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
      var cssMargin = parseFloat(getComputedStyle(t).scrollMarginTop) || 0;
      lenis.scrollTo(t, { offset: -(offset - cssPad - cssMargin), duration: 1.3 });
      return;
    }
    var y = (window.scrollY || window.pageYOffset || 0) + t.getBoundingClientRect().top - offset;
    window.scrollTo({ top: Math.max(0, Math.round(y)), behavior: 'smooth' });
  };

  try {
    root.classList.add('mo');
    if (fine) root.classList.add('mo-fine');

    // ---------- helpers ----------
    var textNodes = function (el) {
      var out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
      while (w.nextNode()) { if (w.currentNode.nodeValue.trim()) out.push(w.currentNode); }
      return out;
    };
    // Wrap each word in a masked span. Spaces stay as plain text so reading is unchanged.
    var splitWords = function (el) {
      var n = 0;
      textNodes(el).forEach(function (t) {
        var frag = document.createDocumentFragment();
        t.nodeValue.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          var m = document.createElement('span'); m.className = 'mo-w';
          var i = document.createElement('span'); i.className = 'mo-wi'; i.style.setProperty('--i', n++);
          i.textContent = part; m.appendChild(i); frag.appendChild(m);
        });
        t.parentNode.replaceChild(frag, t);
      });
      el.classList.add('mo-words');
      return n;
    };
    var splitChars = function (el, start) {
      var n = start || 0;
      textNodes(el).forEach(function (t) {
        var frag = document.createDocumentFragment();
        Array.from(t.nodeValue).forEach(function (c) {
          var s = document.createElement('span'); s.className = 'mo-c'; s.style.setProperty('--i', n++);
          s.textContent = c; frag.appendChild(s);
        });
        t.parentNode.replaceChild(frag, t);
      });
      return n;
    };

    // Text decode for short mono labels. Ends on the exact original text.
    var GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/_<>';
    var decode = function (el, opts) {
      if (el.__mo_dec) return; el.__mo_dec = true;
      opts = opts || {};
      var nodes = textNodes(el);
      var orig = nodes.map(function (t) { return t.nodeValue; });
      var digitsOnly = opts.digits;
      var dur = opts.dur || 700, t0 = performance.now();
      var step = function (now) {
        var p = clamp((now - t0) / dur, 0, 1);
        nodes.forEach(function (t, k) {
          var s = orig[k], out = '', reveal = Math.floor(p * s.length * 1.15);
          for (var i = 0; i < s.length; i++) {
            var c = s[i];
            if (i < reveal || c === ' ' || c === '.' || c === ',' || (digitsOnly && !/\d/.test(c))) out += c;
            else out += digitsOnly ? String(Math.floor(Math.random() * 10)) : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
          }
          t.nodeValue = out;
        });
        if (p < 1) requestAnimationFrame(step);
        else nodes.forEach(function (t, k) { t.nodeValue = orig[k]; });
      };
      requestAnimationFrame(step);
    };

    // Count up numbers that already exist in the copy. Ends on the exact original text.
    var countUp = function (el) {
      if (el.__mo_cnt) return; el.__mo_cnt = true;
      var nodes = textNodes(el), orig = nodes.map(function (t) { return t.nodeValue; });
      var dur = 1400, t0 = performance.now();
      var ease = function (x) { return 1 - Math.pow(1 - x, 4); };
      var step = function (now) {
        var p = clamp((now - t0) / dur, 0, 1), e = ease(p);
        nodes.forEach(function (t, k) {
          t.nodeValue = orig[k].replace(/\d+(?:\.\d+)?/g, function (num) {
            var dec = (num.split('.')[1] || '').length;
            return (parseFloat(num) * e).toFixed(dec);
          });
        });
        if (p < 1) requestAnimationFrame(step);
        else nodes.forEach(function (t, k) { t.nodeValue = orig[k]; });
      };
      requestAnimationFrame(step);
    };

    // ---------- page load line ----------
    var bar = document.createElement('div'); bar.className = 'mo-loadbar'; bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    setTimeout(function () { if (bar.parentNode) bar.parentNode.removeChild(bar); }, 2200);

    // ---------- hero intro ----------
    var hero = document.querySelector('.hero');
    var heroName = document.querySelector('.hero__name');
    if (heroName) {
      heroName.setAttribute('aria-label', [].map.call(heroName.querySelectorAll('.hero__l1, .hero__l2'), function (l) { return l.textContent.trim(); }).join(' '));
      var c = 0;
      [].forEach.call(heroName.querySelectorAll('.hero__l1, .hero__l2'), function (line) {
        var inner = document.createElement('span'); inner.className = 'mo-line';
        while (line.firstChild) inner.appendChild(line.firstChild);
        line.appendChild(inner);
        c = splitChars(inner, c);
        inner.setAttribute('aria-hidden', 'true');
      });
    }
    var heroLine = document.querySelector('.hero__line');
    if (heroLine) splitWords(heroLine);
    var eyebrow = document.querySelector('.hero__eyebrow');
    if (eyebrow) {
      var caret = document.createElement('span'); caret.className = 'mo-caret'; caret.setAttribute('aria-hidden', 'true');
      eyebrow.appendChild(caret);
      setTimeout(function () { decode(eyebrow, { dur: 900 }); }, 250);
    }
    var heroTitle = document.querySelector('.hero__title');
    if (heroTitle) {
      var pulse = document.createElement('span'); pulse.className = 'mo-pulse'; pulse.setAttribute('aria-hidden', 'true');
      heroTitle.insertBefore(pulse, heroTitle.firstChild);
    }
    root.classList.add('mo-split');
    // release the line clip once letters have landed so no glyph is ever cropped
    setTimeout(function () { root.classList.add('mo-landed'); }, 2000);

    // ---------- hero particle field (canvas) ----------
    if (hero && window.HTMLCanvasElement) {
      var cv = document.createElement('canvas'); cv.className = 'mo-field'; cv.setAttribute('aria-hidden', 'true');
      hero.insertBefore(cv, hero.firstChild);
      var ctx = cv.getContext('2d');
      if (ctx) {
        var dpr = Math.min(window.devicePixelRatio || 1, 1.5), W = 0, H = 0, pts = [], mouse = { x: -9999, y: -9999 };
        var heroVisible = true, last = 0, minDt = fine ? 0 : 1000 / 30;
        var size = function () {
          var r = hero.getBoundingClientRect(); W = r.width; H = r.height;
          cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          var n = Math.round(clamp(W * H / (fine ? 17000 : 14000), 18, fine ? 90 : 34));
          pts = [];
          for (var i = 0; i < n; i++) pts.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .22, vy: (Math.random() - .5) * .22, g: Math.random() < .3 });
        };
        size();
        var LINK = fine ? 130 : 105;
        var cssv = function (k, d) { var v = getComputedStyle(root).getPropertyValue(k).trim(); return v || d; };
        var C_LINE = cssv('--mo-field-line', '242,193,78'), C_HOT = cssv('--mo-field-hot', '232,96,44'), C_DOT = cssv('--mo-field-dot', '255,255,255');
        var draw = function (now) {
          if (!heroVisible || document.hidden) { requestAnimationFrame(draw); return; }
          if (minDt && now - last < minDt) { requestAnimationFrame(draw); return; }
          last = now;
          ctx.clearRect(0, 0, W, H);
          for (var i = 0; i < pts.length; i++) {
            var p = pts[i];
            p.x += p.vx; p.y += p.vy;
            if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10;
            if (p.y < -10) p.y = H + 10; if (p.y > H + 10) p.y = -10;
            for (var j = i + 1; j < pts.length; j++) {
              var q = pts[j], dx = p.x - q.x, dy = p.y - q.y, d2 = dx * dx + dy * dy;
              if (d2 < LINK * LINK) {
                var a = (1 - Math.sqrt(d2) / LINK) * .16;
                ctx.strokeStyle = 'rgba(' + C_LINE + ',' + a.toFixed(3) + ')';
                ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
              }
            }
            var mx = p.x - mouse.x, my = p.y - mouse.y, md = mx * mx + my * my;
            if (md < 170 * 170) {
              var ma = (1 - Math.sqrt(md) / 170) * .42;
              ctx.strokeStyle = 'rgba(' + C_HOT + ',' + ma.toFixed(3) + ')';
              ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
            }
            ctx.fillStyle = p.g ? 'rgba(' + C_HOT + ',.75)' : 'rgba(' + C_DOT + ',.35)';
            ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
          }
          requestAnimationFrame(draw);
        };
        requestAnimationFrame(draw);
        if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { heroVisible = e[0].isIntersecting; }).observe(hero);
        if (fine) {
          hero.addEventListener('pointermove', function (ev) { var r = hero.getBoundingClientRect(); mouse.x = ev.clientX - r.left; mouse.y = ev.clientY - r.top; });
          hero.addEventListener('pointerleave', function () { mouse.x = mouse.y = -9999; });
        }
        var rs; window.addEventListener('resize', function () { clearTimeout(rs); rs = setTimeout(size, 200); });
        window.addEventListener('imm:layout', size);
      }
    }

    // ---------- hero photo: frame and offset block float apart with the cursor ----------
    var heroPhoto = document.querySelector('.hero .hero__photo');
    if (heroPhoto && fine && hero) {
      hero.addEventListener('pointermove', function (ev) {
        var nx = ev.clientX / vw - .5, ny = ev.clientY / vh - .5;
        heroPhoto.style.setProperty('--mx', (nx * 14).toFixed(2) + 'px');
        heroPhoto.style.setProperty('--my', (ny * 14).toFixed(2) + 'px');
      });
      hero.addEventListener('pointerleave', function () { heroPhoto.style.setProperty('--mx', '0px'); heroPhoto.style.setProperty('--my', '0px'); });
    }

    // ---------- reveal on scroll ----------
    var pending = [];
    var addReveal = function (el, kind) {
      if (!el || el.__mo_r) return; el.__mo_r = true;
      if (kind === 'words') { splitWords(el); el.classList.add('mo-hide'); }
      else el.classList.add('mo-r', 'mo-hide');
      pending.push({ el: el, kind: kind });
    };
    var main = document.getElementById('main') || document.body;
    // headings: word by word mask
    [].forEach.call(main.querySelectorAll('.h2, .h1, .contact__h, .story__sec h2'), function (h) {
      if (h.closest('.hero')) return; addReveal(h, 'words');
    });
    // blocks
    [].forEach.call(main.querySelectorAll('.rv, .ch, .mc, .mgroup, .glance__i, .lead__card, .facts > div, .stats li, .story__facts > div, .roles li, .chips, .pn a, .lead, .post p, .post__h'), function (el) {
      if (el.closest('.hero') || el.__mo_r || el.classList.contains('mo-words')) return;
      if (el.matches('.h2, .h1, .contact__h')) return;
      if (el.querySelector('.ch, .mc, .tl__row, .stats li, .facts > div') && !el.matches('.ch, .mc')) return; // containers: animate children
      addReveal(el, 'block');
    });
    // kickers: hairline draws, label decodes
    [].forEach.call(main.querySelectorAll('.kicker'), function (k) { k.classList.add('mo-kick'); pending.push({ el: k, kind: 'kick' }); });

    var revealed = function (item) {
      var el = item.el;
      el.classList.add('is-in'); el.classList.remove('mo-hide');
      if (item.kind === 'kick') decode(el, { dur: 650 });
      if (el.matches('.ch')) { var top = el.querySelector('.ch__top'); if (top) decode(top, { dur: 700 }); }
      if (el.matches('.tl__row')) { [].forEach.call(el.querySelectorAll('.tl__y'), function (y) { decode(y, { digits: true, dur: 800 }); }); }
      if (el.matches('.facts > div')) { var dt = el.querySelector('dt'); if (dt) decode(dt, { dur: 600 }); var dd = el.querySelector('dd'); if (dd && /\d/.test(dd.textContent)) countUp(dd); }
      if (el.matches('.stats li')) { var v = el.querySelector('.stats__v'); if (v) countUp(v); }
      if (el.matches('.glance__i')) { var gv = el.querySelector('.glance__v'); if (gv) countUp(gv); }
      if (el.matches('.mc')) { var tg = el.querySelector('.tag'); if (tg) decode(tg, { dur: 600 }); }
    };
    var checkReveals = function () {
      if (!pending.length) return;
      var batch = 0, keep = [];
      for (var i = 0; i < pending.length; i++) {
        var it = pending[i], r = it.el.getBoundingClientRect();
        if (r.top < vh * 0.9 || r.bottom < 0) {
          it.el.style.setProperty('--d', (Math.min(batch, 6) * 0.075).toFixed(3) + 's');
          if (it.kind !== 'kick') batch++;
          revealed(it);
        } else keep.push(it);
      }
      pending = keep;
    };
    frameFns.push(checkReveals);

    // ---------- bio: words light up as you read down ----------
    var bio = document.querySelector('.bio__text');
    var bioWords = [];
    if (bio) {
      [].forEach.call(bio.querySelectorAll('p'), function (p) { splitWords(p); });
      bioWords = [].slice.call(bio.querySelectorAll('.mo-wi'));
      bio.classList.add('mo-lit');
    }
    var litN = -1;
    frameFns.push(function () {
      if (!bioWords.length) return;
      var r = bio.getBoundingClientRect();
      var p = clamp((vh * 0.88 - r.top) / (r.height + vh * 0.3), 0, 1);
      var n = Math.round(p * bioWords.length * 1.08);
      if (litN > 0 && n < litN) n = litN; // once read, words stay lit
      if (n === litN) return;
      var a = Math.min(n, litN < 0 ? 0 : litN), b = Math.max(n, litN < 0 ? 0 : litN);
      if (litN < 0) { a = 0; b = bioWords.length; }
      for (var i = a; i < b && i < bioWords.length; i++) bioWords[i].classList.toggle('on', i < n);
      litN = n;
    });

    // ---------- timeline: glowing line draws, spark rides the tip, markers light up ----------
    var tl = document.querySelector('.tl');
    var fill = tl && tl.querySelector('.tl__fill');
    if (tl && fill) {
      var track = tl.querySelector('.tl__track');
      var spark = document.createElement('span'); spark.className = 'mo-spark'; spark.setAttribute('aria-hidden', 'true');
      track.appendChild(spark);
      var dots = [].slice.call(tl.querySelectorAll('.tl__row'));
      root.classList.add('mo-tl');
      frameFns.push(function () {
        var r = track.getBoundingClientRect();
        var f = clamp((vh * 0.62 - r.top) / r.height, 0, 1);
        fill.style.transform = 'scaleY(' + f.toFixed(4) + ')';
        spark.style.transform = 'translate3d(-50%,' + (f * r.height).toFixed(1) + 'px,0)';
        spark.style.opacity = f > 0.002 && f < 0.998 ? '1' : '0';
        var tip = r.top + f * r.height;
        for (var i = 0; i < dots.length; i++) {
          var d = dots[i].querySelector('.tl__dot');
          if (d) d.classList.toggle('lit', d.getBoundingClientRect().top + 14 <= tip + 1);
        }
      });
    }

    // ---------- hero scroll depth ----------
    var l1 = document.querySelector('.hero__l1'), l2 = document.querySelector('.hero__l2');
    frameFns.push(function () {
      if (!hero) return;
      var y = window.scrollY || window.pageYOffset;
      var p = clamp(y / (vh * 0.9), 0, 1);
      if (p === frameFns.__lp) return; frameFns.__lp = p;
      if (l1) l1.style.translate = (-3.5 * p).toFixed(3) + 'vw ' + (-2 * p).toFixed(3) + 'vh';
      if (l2) l2.style.translate = '0 ' + (-5 * p).toFixed(3) + 'vh';
      if (heroPhoto) heroPhoto.style.setProperty('--sy', (3 * p).toFixed(3) + 'vh');
    });

    // ---------- media thumbnails settle from a slight zoom ----------
    var thumbs = [].slice.call(document.querySelectorAll('.mc__thumb img, .story__photo img, .team__frame img'));
    thumbs.forEach(function (im) { im.classList.add('mo-zoom'); });
    frameFns.push(function () {
      for (var i = 0; i < thumbs.length; i++) {
        var r = thumbs[i].getBoundingClientRect();
        if (r.bottom < -50 || r.top > vh + 50) continue;
        var p = clamp((vh - r.top) / (vh * 0.8), 0, 1);
        thumbs[i].style.transform = 'scale(' + (1.1 - 0.1 * p).toFixed(4) + ')';
      }
    });

    // ---------- header tucks away on the way down, returns on the way up ----------
    var top = document.querySelector('.top'), lastY = window.scrollY || 0;
    frameFns.push(function () {
      if (!top) return;
      var y = window.scrollY || 0;
      if (Date.now() < headerHoldUntil || root.classList.contains('menu-open') || y < 240 || y < lastY - 2) top.classList.remove('mo-tuck');
      else if (y > lastY + 4) top.classList.add('mo-tuck');
      lastY = y;
    });

    // ---------- progress bar ----------
    var progress = document.querySelector('.progress');
    if (progress) {
      progress.classList.add('mo-js');
      frameFns.push(function () { var max = document.documentElement.scrollHeight - vh; progress.style.transform = 'scaleX(' + (max > 0 ? clamp((window.scrollY || 0) / max, 0, 1) : 0).toFixed(4) + ')'; });
    }

    // ---------- ticker speeds up with scroll velocity ----------
    var tick = document.querySelector('.ticker__track');
    var tickAnim = null, vel = 0, prevY = window.scrollY || 0;
    if (tick && tick.getAnimations) {
      frameFns.push(function () {
        if (!tickAnim) tickAnim = tick.getAnimations()[0] || null;
        if (!tickAnim) return;
        var y = window.scrollY || 0; vel = clamp(Math.abs(y - prevY), 0, 80); prevY = y;
        tickAnim.playbackRate = 1 + vel / 12;
      });
    }

    // ---------- one frame loop, driven by scroll ----------
    var ticking = false;
    var frame = function () {
      ticking = false;
      for (var i = 0; i < frameFns.length; i++) { try { frameFns[i](); } catch (err) { failSafe(err); return; } }
    };
    var request = function () { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', function () { vw = window.innerWidth; vh = window.innerHeight; request(); });
    window.addEventListener('load', request);
    frame();
    // the ticker needs to settle back after a scroll stops
    setInterval(function () { if (tickAnim && tickAnim.playbackRate !== 1) { prevY = window.scrollY || 0; request(); } }, 250);

    // ---------- smooth scroll (desktop mouse and trackpad only) ----------
    if (fine && window.Lenis) {
      try {
        var lenis = new window.Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 1 });
        window.__moLenis = lenis;
        var lr = function (t) { lenis.raf(t); requestAnimationFrame(lr); };
        requestAnimationFrame(lr);
        lenis.on('scroll', request);
      } catch (err) { /* native scrolling stays */ }
    }

    // ---------- in-page anchors land below the sticky header ----------
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest && ev.target.closest('a[href*="#"]');
      if (!a || a.classList.contains('skip') || ev.defaultPrevented) return;
      if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      var u = new URL(a.href, location.href);
      if (u.origin !== location.origin || u.pathname !== location.pathname || !u.hash) return;
      var t = document.getElementById(decodeURIComponent(u.hash.slice(1)));
      if (!t) return;
      ev.preventDefault();
      scrollToAnchor(t);
      if (history.pushState) history.pushState(null, '', u.hash);
    });
    window.addEventListener('load', function () {
      if (!location.hash) return;
      var t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (t) scrollToAnchor(t);
    });

    // ---------- desktop pointer extras ----------
    if (fine) {
      // magnetic links
      [].forEach.call(document.querySelectorAll('.nav a.ext, .contact__h a, .contact__btn, .hero__scroll, .more'), function (el) {
        el.classList.add('mo-mag');
        el.addEventListener('pointermove', function (ev) {
          var r = el.getBoundingClientRect();
          var dx = ev.clientX - (r.left + r.width / 2), dy = ev.clientY - (r.top + r.height / 2);
          var k = el.matches('.contact__h a') ? 0.12 : 0.3;
          el.style.transform = 'translate3d(' + (dx * k).toFixed(1) + 'px,' + (dy * k * 1.2).toFixed(1) + 'px,0)';
        });
        el.addEventListener('pointerleave', function () { el.style.transform = ''; });
      });

      // cards tilt toward the cursor with a soft spotlight
      [].forEach.call(document.querySelectorAll('.ch__link, .mc a, .mgroup, .pn a'), function (el) {
        el.classList.add('mo-tilt');
        var glow = document.createElement('span'); glow.className = 'mo-glow'; glow.setAttribute('aria-hidden', 'true');
        el.appendChild(glow);
        var tilt = el.matches('.ch__link');
        el.addEventListener('pointermove', function (ev) {
          var r = el.getBoundingClientRect();
          var x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
          glow.style.transform = 'translate3d(' + (x * r.width - 160).toFixed(0) + 'px,' + (y * r.height - 160).toFixed(0) + 'px,0)';
          if (tilt) el.style.transform = 'perspective(900px) rotateX(' + ((.5 - y) * 5).toFixed(2) + 'deg) rotateY(' + ((x - .5) * 6).toFixed(2) + 'deg) translateZ(0)';
        });
        el.addEventListener('pointerleave', function () { el.style.transform = ''; });
      });
    }

    // ---------- page transition between pages on this site ----------
    var wipe = document.createElement('div'); wipe.className = 'mo-wipe'; wipe.setAttribute('aria-hidden', 'true');
    wipe.innerHTML = '<span class="mo-wipe__line"></span>';
    document.body.appendChild(wipe);
    document.addEventListener('click', function (ev) {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      var a = ev.target.closest && ev.target.closest('a[href]');
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      var u = new URL(a.href, location.href);
      if (u.origin !== location.origin) return;
      if (u.pathname === location.pathname) return; // same page anchors
      if (!/(\.html|\/)$/.test(u.pathname)) return;
      ev.preventDefault();
      root.classList.add('mo-leaving');
      setTimeout(function () { location.href = u.href; }, 420);
      setTimeout(function () { root.classList.remove('mo-leaving'); }, 2500);
    });
    window.addEventListener('pageshow', function () { root.classList.remove('mo-leaving'); });
  } catch (err) {
    failSafe(err);
  }
})();
