/* Homepage layout: How I Lead picker/accordion and Career Experience story rail.
   All copy stays in the HTML. Without this file, every principle and role remains visible. */
(function () {
  var root = document.documentElement;
  var desktopMq = window.matchMedia ? window.matchMedia('(min-width: 900px)') : null;
  var isDesktop = function () { return desktopMq ? desktopMq.matches : window.innerWidth >= 900; };

  var lead = document.querySelector('[data-lead]');
  if (lead) {
    var items = [].slice.call(lead.querySelectorAll('.lead__item'));
    var tabs = items.map(function (item) { return item.querySelector('.lead__tab'); });
    var active = 0;

    var setLeadMode = function () {
      var desktop = isDesktop();
      lead.classList.add('is-ready');
      lead.classList.toggle('is-tabs', desktop);
      lead.classList.toggle('is-accordion', !desktop);
      if (desktop) {
        lead.setAttribute('role', 'tablist');
        lead.setAttribute('aria-label', 'Leadership principles');
        lead.setAttribute('aria-orientation', 'vertical');
        items.forEach(function (item, i) {
          var tab = tabs[i];
          var panel = item.querySelector('.lead__panel');
          tab.setAttribute('role', 'tab');
          tab.setAttribute('aria-selected', i === active ? 'true' : 'false');
          tab.removeAttribute('aria-expanded');
          tab.tabIndex = i === active ? 0 : -1;
          panel.removeAttribute('hidden');
          panel.setAttribute('role', 'tabpanel');
          panel.setAttribute('aria-hidden', i === active ? 'false' : 'true');
          item.classList.toggle('is-active', i === active);
        });
      } else {
        lead.removeAttribute('role');
        lead.removeAttribute('aria-label');
        lead.removeAttribute('aria-orientation');
        items.forEach(function (item) {
          var tab = item.querySelector('.lead__tab');
          var panel = item.querySelector('.lead__panel');
          tab.removeAttribute('role');
          tab.removeAttribute('aria-selected');
          tab.tabIndex = 0;
          var open = item.classList.contains('is-active');
          tab.setAttribute('aria-expanded', open ? 'true' : 'false');
          panel.setAttribute('role', 'region');
          panel.removeAttribute('aria-hidden');
          panel.removeAttribute('hidden');
        });
      }
    };

    var activateLead = function (index, focusTab) {
      if (index < 0) index = items.length - 1;
      if (index >= items.length) index = 0;
      active = index;
      items.forEach(function (item, i) {
        item.classList.toggle('is-active', i === index);
      });
      setLeadMode();
      if (focusTab && tabs[index]) tabs[index].focus();
    };

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () {
        if (isDesktop()) {
          activateLead(i, false);
          return;
        }
        var open = items[i].classList.contains('is-active');
        if (open && items.filter(function (item) { return item.classList.contains('is-active'); }).length === 1) {
          items[i].classList.remove('is-active');
          setLeadMode();
          return;
        }
        items.forEach(function (item, j) { item.classList.toggle('is-active', j === i); });
        active = i;
        setLeadMode();
      });
      tab.addEventListener('keydown', function (ev) {
        if (!isDesktop()) return;
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') {
          ev.preventDefault();
          activateLead(active + 1, true);
        } else if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') {
          ev.preventDefault();
          activateLead(active - 1, true);
        } else if (ev.key === 'Home') {
          ev.preventDefault();
          activateLead(0, true);
        } else if (ev.key === 'End') {
          ev.preventDefault();
          activateLead(items.length - 1, true);
        }
      });
    });

    setLeadMode();
    if (desktopMq) {
      var onLeadMq = function () { setLeadMode(); };
      if (desktopMq.addEventListener) desktopMq.addEventListener('change', onLeadMq);
      else if (desktopMq.addListener) desktopMq.addListener(onLeadMq);
    }
  }

  var xp = document.querySelector('[data-xp]');
  if (xp) {
    var cards = [].slice.call(xp.querySelectorAll('[data-xp-card]'));
    var jumps = [].slice.call(xp.querySelectorAll('[data-xp-jump]'));
    var story = xp.querySelector('.xp__story');
    var indexEl = xp.querySelector('[data-xp-index]');
    var eraEl = xp.querySelector('[data-xp-era]');
    var eraEndEl = xp.querySelector('[data-xp-era-end]');
    var odoCols = [].slice.call(xp.querySelectorAll('[data-odo-col]'));
    var liveEl = xp.querySelector('[data-xp-live]');
    var reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var activeXp = 0;
    var ticking = false;
    var pinnedJump = -1;
    var odoPos = [2, 0, 2, 6];
    var startYears = cards.map(function (card) {
      var years = card.getAttribute('data-years') || '';
      return parseInt(years.slice(0, 4), 10) || 0;
    });
    var reduced = function () { return !!(reduceMq && reduceMq.matches); };
    var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var clamp = function (n, min, max) { return Math.max(min, Math.min(max, n)); };

    var headerOffset = function () {
      var top = document.querySelector('.top');
      return (top ? top.getBoundingClientRect().height : 72) + 16;
    };

    var setActive = function (index) {
      if (index < 0) index = 0;
      if (index >= cards.length) index = cards.length - 1;
      var changed = index !== activeXp || xp.getAttribute('data-index') !== String(index);
      if (!changed && cards[index] && cards[index].classList.contains('is-active')) return;
      activeXp = index;
      var card = cards[index];
      xp.setAttribute('data-index', String(index));
      cards.forEach(function (item, i) {
        item.classList.toggle('is-active', i === index);
        item.classList.toggle('is-past', i < index);
        item.classList.toggle('is-ahead', i > index);
      });
      jumps.forEach(function (item, i) {
        var on = i === index;
        item.classList.toggle('is-active', on);
        if (on) item.setAttribute('aria-current', 'true');
        else item.removeAttribute('aria-current');
      });
      if (indexEl) indexEl.textContent = pad2(index + 1);
      if (eraEl && card) {
        var nextEra = card.getAttribute('data-years') || '';
        if (eraEl.textContent !== nextEra) eraEl.textContent = nextEra;
      }
      if (eraEndEl && card) {
        var years = card.getAttribute('data-years') || '';
        var endLabel = years.indexOf('Present') !== -1 ? 'Present' : years.slice(-4);
        if (eraEndEl.textContent !== endLabel) eraEndEl.textContent = endLabel;
      }
      if (liveEl && card) {
        var org = card.querySelector('.xp__org');
        var role = card.querySelector('.xp__role');
        liveEl.textContent = (org ? org.textContent.trim() : '') + ', ' + (role ? role.textContent.trim() : '') + ', ' + (card.getAttribute('data-years') || '');
      }
    };

    var updateProgress = function () {
      if (!story) return;
      var rect = story.getBoundingClientRect();
      var vh = window.innerHeight || 1;
      var start = vh * 0.34;
      var travel = Math.max(1, rect.height - vh * 0.28);
      var progress = clamp((start - rect.top) / travel, 0, 1);
      xp.style.setProperty('--xp-progress', progress.toFixed(4));
    };

    var followDigit = function (prev, digit) {
      var current = ((prev % 10) + 10) % 10;
      var delta = digit - current;
      if (delta > 5) delta -= 10;
      if (delta < -5) delta += 10;
      var next = prev + delta;
      if (next < 0) next += 10;
      if (next >= 20) next -= 10;
      return next;
    };

    var placeDigit = function (value, place) {
      if (reduced() || place === 1) {
        var ones = value % 10;
        return ones < 0 ? ones + 10 : ones;
      }
      var digit = Math.floor(value / place) % 10;
      var lower = value % place;
      if (lower > place - 1) digit += lower - (place - 1);
      return digit;
    };

    var setOdometer = function (yearValue) {
      if (!odoCols.length) return;
      var places = [1000, 100, 10, 1];
      for (var i = 0; i < 4; i++) {
        var digit = placeDigit(yearValue, places[i]);
        if (digit < 0) digit += 10;
        odoPos[i] = reduced() ? digit : followDigit(odoPos[i], digit);
        odoCols[i].style.setProperty('--odo-pos', odoPos[i].toFixed(3));
      }
    };

    var scrollYear = function () {
      if (!cards.length) return startYears[0] || 2026;
      if (pinnedJump >= 0) return startYears[pinnedJump] || startYears[0];
      var vh = window.innerHeight || 1;
      var trigger = Math.max(headerOffset() + 18, Math.round(vh * 0.26));
      if (cards[0].getBoundingClientRect().top >= trigger) return startYears[0];
      var last = cards.length - 1;
      if (cards[last].getBoundingClientRect().top <= trigger) return startYears[last];
      for (var i = 0; i < last; i++) {
        var topA = cards[i].getBoundingClientRect().top;
        var topB = cards[i + 1].getBoundingClientRect().top;
        if (trigger >= topA && trigger < topB) {
          var span = Math.max(1, topB - topA);
          var t = clamp((trigger - topA) / span, 0, 1);
          return startYears[i] + (startYears[i + 1] - startYears[i]) * t;
        }
      }
      return startYears[activeXp] || startYears[0];
    };

    var updateYearRoll = function () {
      var yearValue = reduced() ? (startYears[activeXp] || startYears[0]) : scrollYear();
      setOdometer(yearValue);
    };

    var pickActive = function () {
      if (pinnedJump >= 0) {
        setActive(pinnedJump);
        return;
      }
      var vh = window.innerHeight || 1;
      var trigger = Math.max(headerOffset() + 18, Math.round(vh * 0.26));
      var best = 0;
      var bestDist = Infinity;
      var seen = false;
      for (var i = 0; i < cards.length; i++) {
        var rect = cards[i].getBoundingClientRect();
        if (rect.bottom < headerOffset() || rect.top > vh - 48) continue;
        seen = true;
        var dist = Math.abs(rect.top - trigger);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      }
      if (!seen && story) {
        var storyRect = story.getBoundingClientRect();
        setActive(storyRect.bottom < headerOffset() ? cards.length - 1 : 0);
        return;
      }
      if (cards.length) {
        var lastRect = cards[cards.length - 1].getBoundingClientRect();
        if (lastRect.top < vh * 0.46 && lastRect.bottom > headerOffset()) best = cards.length - 1;
      }
      setActive(best);
    };

    var onScrollFrame = function () {
      ticking = false;
      updateProgress();
      pickActive();
      updateYearRoll();
    };

    var requestTick = function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(onScrollFrame);
    };

    var scrollToCard = function (card) {
      if (!card) return;
      var lenis = window.__moLenis;
      if (lenis && typeof lenis.scrollTo === 'function' && !reduced()) {
        try {
          lenis.scrollTo(card, { offset: -headerOffset(), duration: 1.15 });
          return;
        } catch (err) { /* native scrolling stays */ }
      }
      var top = (window.scrollY || window.pageYOffset || 0) + card.getBoundingClientRect().top - headerOffset();
      window.scrollTo({ top: Math.max(0, Math.round(top)), behavior: reduced() ? 'auto' : 'smooth' });
    };

    jumps.forEach(function (jump, i) {
      jump.addEventListener('click', function (ev) {
        var card = cards[i];
        if (!card) return;
        ev.preventDefault();
        pinnedJump = i;
        setActive(i);
        updateYearRoll();
        scrollToCard(card);
        if (history.pushState) history.pushState(null, '', '#' + card.id);
      });
    });

    if (window.IntersectionObserver) {
      var reveal = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) entry.target.classList.add('is-in');
        });
      }, { rootMargin: '0px 0px -12% 0px', threshold: 0.18 });
      cards.forEach(function (card) { reveal.observe(card); });
    } else {
      cards.forEach(function (card) { card.classList.add('is-in'); });
    }

    if (reduced()) cards.forEach(function (card) { card.classList.add('is-in'); });
    setOdometer(startYears[0] || 2026);

    var releasePin = function () { pinnedJump = -1; };
    window.addEventListener('wheel', releasePin, { passive: true });
    window.addEventListener('touchstart', releasePin, { passive: true });
    window.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp' || ev.key === 'PageDown' || ev.key === 'PageUp' || ev.key === 'Home' || ev.key === 'End' || ev.key === ' ') releasePin();
    });
    window.addEventListener('scroll', requestTick, { passive: true });
    window.addEventListener('resize', requestTick);
    if (window.__moLenis && window.__moLenis.on) {
      try { window.__moLenis.on('scroll', requestTick); } catch (e) {}
    } else {
      window.setTimeout(function () {
        if (window.__moLenis && window.__moLenis.on) {
          try { window.__moLenis.on('scroll', requestTick); } catch (e) {}
        }
      }, 0);
    }

    if (reduceMq) {
      var onReduce = function () {
        if (reduced()) cards.forEach(function (card) { card.classList.add('is-in'); });
        requestTick();
      };
      if (reduceMq.addEventListener) reduceMq.addEventListener('change', onReduce);
      else if (reduceMq.addListener) reduceMq.addListener(onReduce);
    }

    cards.forEach(function (card, i) {
      if (location.hash === '#' + card.id) setActive(i);
    });
    requestTick();
  }

  root.classList.add('home-layout-ready');
})();
