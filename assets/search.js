/* Client side site search. Index loads on first open. */
(function () {
  var INDEX_URL = '/search-index.json';
  var QUICK = [
    { title: 'Experience', section: 'Home', url: '/#timeline', excerpt: 'Career experience across enterprise sales and account leadership.' },
    { title: 'Leadership', section: 'Home', url: '/#lead', excerpt: 'How I lead: develop people, build trust, and own the outcome.' },
    { title: 'Insights', section: 'Insights', url: '/media/', excerpt: 'Notes on enterprise sales, hiring, and practical AI.' },
    { title: 'Speaking', section: 'Speaking', url: '/speaking/', excerpt: 'Topics, speaker bio, and conversations in Atlanta.' },
    { title: 'SEO & AI Search Audit', section: 'Projects', url: '/audit/', excerpt: 'Run a 24-check Google SEO and AI search diagnostic on any website and export a PDF report.' },
    { title: 'Contact', section: 'Contact', url: '/#contact', excerpt: 'Connect on LinkedIn or schedule a conversation.' }
  ];

  var items = null;
  var loading = null;
  var openBtn = document.querySelector('[data-search-open]');
  var hint = document.querySelector('[data-search-hint]');
  var root = null;
  var input = null;
  var list = null;
  var status = null;
  var lastFocus = null;
  var active = 0;
  var results = [];
  var mac = /Mac|iPhone|iPad/.test(navigator.platform || '') || /Mac OS/.test(navigator.userAgent || '');

  if (hint) hint.textContent = mac ? '\u2318K' : 'Ctrl K';

  function isTypingTarget(el) {
    if (!el) return false;
    var tag = (el.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
    return !!el.isContentEditable;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function tokens(q) {
    return q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  }

  function haystack(item) {
    return [item.title, item.section, item.excerpt, item.keywords || ''].join(' ').toLowerCase();
  }

  function scoreItem(item, q, toks) {
    var title = (item.title || '').toLowerCase();
    var section = (item.section || '').toLowerCase();
    var excerpt = (item.excerpt || '').toLowerCase();
    var keys = (item.keywords || '').toLowerCase();
    var hay = haystack(item);
    var i;
    for (i = 0; i < toks.length; i++) {
      if (hay.indexOf(toks[i]) === -1) return 0;
    }
    var score = 1;
    if (title === q) score += 80;
    else if (title.indexOf(q) === 0) score += 50;
    else if (title.indexOf(q) !== -1) score += 32;
    if (section.indexOf(q) !== -1) score += 10;
    if (keys.indexOf(q) !== -1) score += 8;
    if (excerpt.indexOf(q) !== -1) score += 4;
    for (i = 0; i < toks.length; i++) {
      if (title.indexOf(toks[i]) !== -1) score += 6;
    }
    return score;
  }

  function highlight(text, toks) {
    var raw = String(text || '');
    if (!toks.length) return escapeHtml(raw);
    var lower = raw.toLowerCase();
    var marks = [];
    var t, idx, start;
    for (t = 0; t < toks.length; t++) {
      start = 0;
      while ((idx = lower.indexOf(toks[t], start)) !== -1) {
        marks.push([idx, idx + toks[t].length]);
        start = idx + toks[t].length;
      }
    }
    if (!marks.length) return escapeHtml(raw);
    marks.sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; });
    var merged = [];
    marks.forEach(function (m) {
      if (!merged.length || m[0] > merged[merged.length - 1][1]) merged.push(m.slice());
      else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], m[1]);
    });
    var out = '';
    var pos = 0;
    merged.forEach(function (m) {
      out += escapeHtml(raw.slice(pos, m[0]));
      out += '<mark>' + escapeHtml(raw.slice(m[0], m[1])) + '</mark>';
      pos = m[1];
    });
    out += escapeHtml(raw.slice(pos));
    return out;
  }

  function search(q) {
    var toks = tokens(q);
    if (!toks.length) return QUICK.slice();
    var scored = [];
    (items || []).forEach(function (item) {
      var s = scoreItem(item, q.toLowerCase().trim(), toks);
      if (s) scored.push({ item: item, score: s });
    });
    scored.sort(function (a, b) { return b.score - a.score || a.item.title.localeCompare(b.item.title); });
    return scored.slice(0, 12).map(function (x) { return x.item; });
  }

  function loadIndex() {
    if (items) return Promise.resolve(items);
    if (loading) return loading;
    loading = fetch(INDEX_URL, { credentials: 'same-origin' }).then(function (res) {
      if (!res.ok) throw new Error('index');
      return res.json();
    }).then(function (data) {
      items = (data && data.items) || [];
      return items;
    }).catch(function (err) {
      loading = null;
      throw err;
    });
    return loading;
  }

  function ensureUi() {
    if (root) return;
    root = document.createElement('div');
    root.className = 'site-search';
    root.id = 'site-search';
    root.hidden = true;
    root.innerHTML =
      '<div class="site-search__backdrop" data-search-close></div>' +
      '<div class="site-search__dialog" role="dialog" aria-modal="true" aria-labelledby="site-search-title">' +
        '<h2 class="sr-only" id="site-search-title">Search</h2>' +
        '<div class="site-search__head">' +
          '<svg class="site-search__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M16 16.5 20.5 21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>' +
          '<input class="site-search__input" id="site-search-input" type="search" autocomplete="off" spellcheck="false" placeholder="Search pages and sections" aria-autocomplete="list" aria-controls="site-search-list" aria-activedescendant="">' +
          '<button class="site-search__close" type="button" data-search-close>Close</button>' +
        '</div>' +
        '<p class="site-search__status" id="site-search-status">Quick links</p>' +
        '<ul class="site-search__list" id="site-search-list" role="listbox" aria-label="Search results"></ul>' +
        '<p class="site-search__empty" id="site-search-empty" hidden>No matching pages. Try a shorter word.</p>' +
        '<p class="site-search__error" id="site-search-error" hidden>Search is unavailable. Close and try again.</p>' +
        '<div class="site-search__foot"><span><kbd>Arrow keys</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span><kbd>Esc</kbd> to close</span></div>' +
      '</div>';
    document.body.appendChild(root);
    input = root.querySelector('#site-search-input');
    list = root.querySelector('#site-search-list');
    status = root.querySelector('#site-search-status');

    root.addEventListener('click', function (ev) {
      if (ev.target.closest('[data-search-close]')) close();
    });
    input.addEventListener('input', function () { render(input.value); });
    input.addEventListener('keydown', onDialogKey);
    root.addEventListener('keydown', onTrap);
  }

  function setActive(i) {
    var links = list.querySelectorAll('.site-search__link');
    if (!links.length) {
      active = 0;
      input.setAttribute('aria-activedescendant', '');
      return;
    }
    if (i < 0) i = links.length - 1;
    if (i >= links.length) i = 0;
    active = i;
    links.forEach(function (a, n) {
      var li = a.parentNode;
      li.classList.toggle('is-active', n === active);
      a.setAttribute('aria-selected', n === active ? 'true' : 'false');
    });
    input.setAttribute('aria-activedescendant', links[active].id);
    if (links[active].scrollIntoView) links[active].scrollIntoView({ block: 'nearest' });
  }

  function render(q) {
    var empty = root.querySelector('#site-search-empty');
    var err = root.querySelector('#site-search-error');
    err.hidden = true;
    var toks = tokens(q);
    results = search(q);
    status.textContent = toks.length ? (results.length ? 'Results' : 'No results') : 'Quick links';
    list.innerHTML = '';
    empty.hidden = results.length > 0 || !toks.length;
    results.forEach(function (item, i) {
      var li = document.createElement('li');
      li.className = 'site-search__item';
      li.setAttribute('role', 'presentation');
      var a = document.createElement('a');
      a.className = 'site-search__link';
      a.id = 'site-search-opt-' + i;
      a.href = item.url;
      a.setAttribute('role', 'option');
      a.innerHTML =
        '<span class="site-search__kicker">' + highlight(item.section, toks) + '</span>' +
        '<span class="site-search__title">' + highlight(item.title, toks) + '</span>' +
        '<span class="site-search__excerpt">' + highlight(item.excerpt, toks) + '</span>';
      a.addEventListener('mouseenter', function () { setActive(i); });
      li.appendChild(a);
      list.appendChild(li);
    });
    setActive(0);
  }

  function focusables() {
    return [input, root.querySelector('.site-search__close')].concat([].slice.call(list.querySelectorAll('a')));
  }

  function onTrap(ev) {
    if (ev.key !== 'Tab' || root.hidden) return;
    var nodes = focusables();
    if (!nodes.length) return;
    var first = nodes[0];
    var last = nodes[nodes.length - 1];
    if (ev.shiftKey && document.activeElement === first) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    }
  }

  function onDialogKey(ev) {
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      setActive(active + 1);
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      setActive(active - 1);
    } else if (ev.key === 'Enter') {
      var links = list.querySelectorAll('.site-search__link');
      if (links[active]) {
        ev.preventDefault();
        window.location.href = links[active].href;
      }
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      close();
    }
  }

  function open(initialQuery) {
    ensureUi();
    lastFocus = document.activeElement;
    root.hidden = false;
    document.documentElement.classList.add('search-open');
    if (openBtn) openBtn.setAttribute('aria-expanded', 'true');
    input.value = typeof initialQuery === 'string' ? initialQuery : '';
    status.textContent = 'Loading';
    list.innerHTML = '';
    input.focus();
    loadIndex().then(function () {
      if (!root.hidden) render(input.value);
    }).catch(function () {
      status.textContent = 'Search';
      root.querySelector('#site-search-error').hidden = false;
    });
  }

  function close() {
    if (!root || root.hidden) return;
    root.hidden = true;
    document.documentElement.classList.remove('search-open');
    if (openBtn) openBtn.setAttribute('aria-expanded', 'false');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function toggle() {
    if (root && !root.hidden) close();
    else open();
  }

  if (openBtn) openBtn.addEventListener('click', function () { toggle(); });

  try {
    var params = new URLSearchParams(window.location.search || '');
    var initialQ = (params.get('q') || '').trim();
    if (initialQ) open(initialQ);
  } catch (e) {}

  document.addEventListener('keydown', function (ev) {
    var key = ev.key;
    var meta = ev.metaKey || ev.ctrlKey;
    if (meta && (key === 'k' || key === 'K')) {
      ev.preventDefault();
      toggle();
      return;
    }
    if (key === 'Escape' && root && !root.hidden) {
      ev.preventDefault();
      close();
      return;
    }
    if (key === '/' && !meta && !ev.altKey && !isTypingTarget(ev.target) && !(root && !root.hidden)) {
      ev.preventDefault();
      open();
    }
  });
})();
