/* Homepage layout: How I Lead picker/accordion and compact Career Experience rows.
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
    var rows = [].slice.call(xp.querySelectorAll('.xp__row'));
    var setRow = function (row, open) {
      row.classList.toggle('is-open', open);
      var btn = row.querySelector('.xp__toggle');
      var label = btn.querySelector('.sr-only');
      var org = row.querySelector('.xp__org');
      var name = org ? org.textContent.trim() : 'role';
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (label) label.textContent = (open ? 'Hide ' : 'Show ') + name + ' details';
    };
    rows.forEach(function (row) {
      var btn = row.querySelector('.xp__toggle');
      var bar = row.querySelector('.xp__bar');
      setRow(row, row.classList.contains('is-open'));
      btn.addEventListener('click', function () {
        setRow(row, !row.classList.contains('is-open'));
      });
      bar.addEventListener('click', function (ev) {
        if (ev.target.closest('a, button')) return;
        setRow(row, !row.classList.contains('is-open'));
      });
    });
  }

  root.classList.add('home-layout-ready');
})();
