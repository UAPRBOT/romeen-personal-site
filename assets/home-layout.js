/* Homepage layout: How I Lead picker/accordion and Career Experience rail.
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
    xp.classList.add('is-ready');
    var stops = [].slice.call(xp.querySelectorAll('[data-xp-stop]'));
    var panels = [].slice.call(xp.querySelectorAll('.xp__panel'));
    var prevBtn = xp.querySelector('.xp__nav--prev');
    var nextBtn = xp.querySelector('.xp__nav--next');
    var startOdo = xp.querySelector('[data-odo="start"]');
    var finishOdo = xp.querySelector('[data-odo="finish"]');
    var indexEl = xp.querySelector('[data-xp-index]');
    var eraEl = xp.querySelector('[data-xp-era]');
    var liveEl = xp.querySelector('[data-xp-live]');
    var stage = xp.querySelector('.xp__stage');
    var track = xp.querySelector('.xp__track');
    var flowToggle = xp.querySelector('.xp__flow-toggle');
    var section = document.getElementById('timeline');
    var reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var activeXp = 0;
    var touchX = 0;
    var touchY = 0;
    var hoverTimer = 0;
    var flowTimer = 0;
    var wheelLock = 0;
    var scrubbing = false;
    var inView = false;
    var userPaused = false;
    var hoverPaused = false;
    var focusPaused = false;
    var reduced = function () { return !!(reduceMq && reduceMq.matches); };

    var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };

    var setDigits = function (root, year) {
      if (!root || !year || year.length !== 4) return;
      var cols = root.querySelectorAll('.odo__col');
      for (var i = 0; i < cols.length && i < 4; i++) {
        cols[i].setAttribute('data-digit', year.charAt(i));
      }
    };

    var setNavState = function () {
      if (prevBtn) prevBtn.setAttribute('aria-disabled', activeXp === 0 ? 'true' : 'false');
      if (nextBtn) nextBtn.setAttribute('aria-disabled', activeXp === stops.length - 1 ? 'true' : 'false');
    };

    var activateXp = function (index, focusStop) {
      if (index < 0) index = 0;
      if (index >= stops.length) index = stops.length - 1;
      xp.setAttribute('data-dir', index < activeXp ? 'back' : 'fwd');
      activeXp = index;
      var stop = stops[index];
      var panel = panels[index];
      var start = stop.getAttribute('data-start') || '';
      var finish = stop.getAttribute('data-finish') || '';
      xp.setAttribute('data-index', String(index));
      xp.setAttribute('data-end', finish === 'Present' ? 'present' : 'year');
      setDigits(startOdo, start);
      if (finish !== 'Present') setDigits(finishOdo, finish);
      stops.forEach(function (item, i) {
        var on = i === index;
        item.classList.toggle('is-active', on);
        item.setAttribute('aria-selected', on ? 'true' : 'false');
        item.tabIndex = on ? 0 : -1;
      });
      panels.forEach(function (item, i) {
        var on = i === index;
        item.classList.toggle('is-active', on);
        item.setAttribute('aria-hidden', on ? 'false' : 'true');
      });
      if (indexEl) indexEl.textContent = pad2(index + 1);
      if (eraEl) eraEl.textContent = panel.getAttribute('data-years') || '';
      if (liveEl) {
        var org = panel.querySelector('.xp__org');
        var role = panel.querySelector('.xp__role');
        liveEl.textContent = (org ? org.textContent.trim() : '') + ', ' + (role ? role.textContent.trim() : '') + ', ' + (panel.getAttribute('data-years') || '');
      }
      setNavState();
      if (!isDesktop() && stop.scrollIntoView) {
        stop.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduceMq && reduceMq.matches ? 'auto' : 'smooth' });
      }
      if (focusStop && stop) stop.focus();
      restartFlow();
    };

    var stopFlow = function () {
      if (flowTimer) {
        window.clearTimeout(flowTimer);
        flowTimer = 0;
      }
      xp.classList.remove('is-flowing');
      xp.classList.remove('is-flow-paused');
    };

    var canFlow = function () {
      return inView && !reduced() && !userPaused && !hoverPaused && !focusPaused && !scrubbing;
    };

    var restartFlow = function () {
      stopFlow();
      if (!canFlow()) return;
      xp.classList.add('is-flowing');
      flowTimer = window.setTimeout(function () {
        flowTimer = 0;
        if (!canFlow()) return;
        var next = activeXp + 1;
        if (next >= stops.length) next = 0;
        activateXp(next, false);
      }, 5500);
    };

    var syncToggle = function () {
      if (!flowToggle) return;
      flowToggle.setAttribute('aria-pressed', userPaused ? 'true' : 'false');
      flowToggle.textContent = userPaused ? 'Auto' : 'Pause';
    };

    var pauseForHover = function () {
      hoverPaused = true;
      if (xp.classList.contains('is-flowing')) xp.classList.add('is-flow-paused');
      if (flowTimer) {
        window.clearTimeout(flowTimer);
        flowTimer = 0;
      }
    };

    var resumeFromHover = function () {
      hoverPaused = false;
      restartFlow();
    };

    stops.forEach(function (stop, i) {
      stop.addEventListener('click', function () { activateXp(i, false); });
      stop.addEventListener('mouseenter', function () {
        if (!isDesktop()) return;
        if (hoverTimer) window.clearTimeout(hoverTimer);
        hoverTimer = window.setTimeout(function () {
          hoverTimer = 0;
          activateXp(i, false);
        }, 75);
      });
      stop.addEventListener('mouseleave', function () {
        if (hoverTimer) {
          window.clearTimeout(hoverTimer);
          hoverTimer = 0;
        }
      });
      stop.addEventListener('keydown', function (ev) {
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') {
          ev.preventDefault();
          activateXp(activeXp + 1, true);
        } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
          ev.preventDefault();
          activateXp(activeXp - 1, true);
        } else if (ev.key === 'Home') {
          ev.preventDefault();
          activateXp(0, true);
        } else if (ev.key === 'End') {
          ev.preventDefault();
          activateXp(stops.length - 1, true);
        }
      });
    });

    if (prevBtn) prevBtn.addEventListener('click', function () {
      if (activeXp > 0) activateXp(activeXp - 1, false);
    });
    if (nextBtn) nextBtn.addEventListener('click', function () {
      if (activeXp < stops.length - 1) activateXp(activeXp + 1, false);
    });

    xp.addEventListener('keydown', function (ev) {
      if (ev.target.closest('.xp__stop, .xp__nav')) return;
      if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        activateXp(activeXp + 1, false);
      } else if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        activateXp(activeXp - 1, false);
      } else if (ev.key === 'Home') {
        ev.preventDefault();
        activateXp(0, false);
      } else if (ev.key === 'End') {
        ev.preventDefault();
        activateXp(stops.length - 1, false);
      }
    });

    if (stage) {
      stage.addEventListener('touchstart', function (ev) {
        if (!ev.changedTouches || !ev.changedTouches[0]) return;
        touchX = ev.changedTouches[0].clientX;
        touchY = ev.changedTouches[0].clientY;
        pauseForHover();
      }, { passive: true });
      stage.addEventListener('touchend', function (ev) {
        if (!ev.changedTouches || !ev.changedTouches[0]) return;
        var dx = ev.changedTouches[0].clientX - touchX;
        var dy = ev.changedTouches[0].clientY - touchY;
        if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy)) {
          resumeFromHover();
          return;
        }
        if (dx < 0) activateXp(activeXp + 1, false);
        else activateXp(activeXp - 1, false);
        resumeFromHover();
      }, { passive: true });
      stage.addEventListener('wheel', function (ev) {
        if (Math.abs(ev.deltaX) <= Math.abs(ev.deltaY) || Math.abs(ev.deltaX) < 28) return;
        ev.preventDefault();
        var now = Date.now();
        if (now < wheelLock) return;
        wheelLock = now + 520;
        if (ev.deltaX > 0) activateXp(Math.min(stops.length - 1, activeXp + 1), false);
        else activateXp(Math.max(0, activeXp - 1), false);
      }, { passive: false });
    }

    if (track) {
      var scrubTo = function (clientX) {
        var rect = track.getBoundingClientRect();
        if (!rect.width) return;
        var ratio = (clientX - rect.left) / rect.width;
        if (ratio < 0) ratio = 0;
        if (ratio > 0.999) ratio = 0.999;
        activateXp(Math.floor(ratio * stops.length), false);
      };
      track.addEventListener('pointerdown', function (ev) {
        if (!isDesktop()) return;
        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
        scrubbing = true;
        pauseForHover();
        if (track.setPointerCapture) track.setPointerCapture(ev.pointerId);
        scrubTo(ev.clientX);
      });
      track.addEventListener('pointermove', function (ev) {
        if (!scrubbing) return;
        scrubTo(ev.clientX);
      });
      var endScrub = function () {
        if (!scrubbing) return;
        scrubbing = false;
        resumeFromHover();
      };
      track.addEventListener('pointerup', endScrub);
      track.addEventListener('pointercancel', endScrub);
    }

    xp.addEventListener('mouseenter', pauseForHover);
    xp.addEventListener('mouseleave', resumeFromHover);
    xp.addEventListener('focusin', function (ev) {
      var keyboard = false;
      try { keyboard = !!(ev.target && ev.target.matches && ev.target.matches(':focus-visible')); } catch (e) { keyboard = true; }
      if (!keyboard) return;
      focusPaused = true;
      pauseForHover();
    });
    xp.addEventListener('focusout', function (ev) {
      if (xp.contains(ev.relatedTarget)) return;
      focusPaused = false;
      resumeFromHover();
    });

    if (flowToggle) {
      flowToggle.addEventListener('click', function () {
        userPaused = !userPaused;
        syncToggle();
        if (userPaused) stopFlow();
        else restartFlow();
      });
    }

    if (section && window.IntersectionObserver) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          inView = entry.isIntersecting && entry.intersectionRatio >= 0.35;
          if (inView) restartFlow();
          else stopFlow();
        });
      }, { threshold: [0, 0.35, 0.6] });
      io.observe(section);
    }

    if (reduceMq) {
      var onReduce = function () {
        if (reduced()) stopFlow();
        else restartFlow();
      };
      if (reduceMq.addEventListener) reduceMq.addEventListener('change', onReduce);
      else if (reduceMq.addListener) reduceMq.addListener(onReduce);
    }

    syncToggle();
    activateXp(0, false);
  }

  root.classList.add('home-layout-ready');
})();
