/* Immersive preview layer for Romeen Khakzad's site (private preview, Dec 2026).
   Separate from site.js so it can be merged later. Adds:
   1. a WebGL liquid chrome hero (three.js, vendored) that reacts to the mouse and to scroll
   2. full screen page transitions (cross document View Transitions where supported, panel fallback elsewhere)
   3. a scroll pinned career timeline on wide screens
   4. the short intro cover timing
   Everything is guarded. If anything fails, the current site behaviour stays. */
(function () {
  'use strict';
  var root = document.documentElement;
  var mq = function (q) { return window.matchMedia ? window.matchMedia(q).matches : false; };
  var reduce = mq('(prefers-reduced-motion: reduce)');
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var ss = null; try { ss = window.sessionStorage; } catch (e) {}

  // ---------------------------------------------------------------- intro
  if (root.classList.contains('imm-intro')) {
    var bar = document.createElement('span'); bar.className = 'imm-intro__bar'; bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    var t0 = performance.now();
    var endIntro = function () {
      if (!root.classList.contains('imm-intro') || root.classList.contains('imm-intro-end')) return;
      var wait = Math.max(0, 850 - (performance.now() - t0));
      setTimeout(function () {
        root.classList.add('imm-intro-end');
        setTimeout(function () { root.classList.remove('imm-intro', 'imm-intro-end'); if (bar.parentNode) bar.parentNode.removeChild(bar); }, 450);
      }, wait);
    };
    var skip = function () { root.classList.add('imm-intro-end'); setTimeout(function () { root.classList.remove('imm-intro', 'imm-intro-end'); }, 650); };
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, skip, { passive: true, once: true }); });
    if (document.readyState === 'complete') endIntro(); else window.addEventListener('load', endIntro);
    setTimeout(endIntro, 950);
  }

  // ---------------------------------------------------------------- transition cover element
  var cover = document.createElement('div'); cover.className = 'imm-cover'; cover.setAttribute('aria-hidden', 'true');
  cover.innerHTML = '<span class="imm-cover__line"></span><span class="imm-cover__mark">RK</span>';
  document.body.appendChild(cover);
  var line = document.createElement('div'); line.className = 'imm-vt-line'; line.setAttribute('aria-hidden', 'true');
  document.body.appendChild(line);

  if (reduce) return;

  var vtSupported = 'startViewTransition' in document && CSS && CSS.supports && CSS.supports('view-transition-name: a') && !window.__immForceFallback;
  try { if (ss && ss.getItem('imm-fallback') === '1') vtSupported = false; } catch (e) {}
  if (/[?&]imm=fallback/.test(location.search)) vtSupported = false;
  root.classList.add(vtSupported ? 'imm-vt' : 'imm-fb');

  // remember which element was clicked so the next page can morph from it
  var morphKey = function (href) {
    try { var u = new URL(href, location.href); return u.pathname; } catch (e) { return ''; }
  };
  var setMorph = function (a) {
    var card = a.closest('.ch__link, .mc a, .tl__more, .tl__org a, .pn a, .mgroup');
    if (!card) return;
    var target = card.querySelector('.logo') || card;
    target.style.viewTransitionName = 'imm-morph';
    if (ss) { try { ss.setItem('imm-morph', morphKey(a.href)); } catch (e) {} }
  };
  var applyMorphTarget = function () {
    if (!ss) return;
    var want = ''; try { want = ss.getItem('imm-morph') || ''; ss.removeItem('imm-morph'); } catch (e) {}
    if (!want || want !== location.pathname) return;
    var h = document.querySelector('main.page .logo--story') || document.querySelector('main.page h1');
    if (h) h.style.viewTransitionName = 'imm-morph';
  };
  if (vtSupported) applyMorphTarget();

  var internal = function (a) {
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return null;
    var u; try { u = new URL(a.href, location.href); } catch (e) { return null; }
    if (u.origin !== location.origin) return null;
    if (u.pathname === location.pathname) return null;
    if (!/(\.html|\/)$/.test(u.pathname)) return null;
    return u;
  };

  // Capture phase runs before site.js sees the click, so the old wipe does not run too.
  document.addEventListener('click', function (ev) {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    var a = ev.target.closest && ev.target.closest('a[href]');
    var u = internal(a);
    if (!u) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    if (vtSupported) {
      // card morph left out: naming the card logo pulls it out of the old page snapshot and leaves a hole
      root.classList.add('imm-vt-leaving');
      location.href = u.href;
      return;
    }
    root.classList.add('imm-leaving');
    cover.classList.add('is-in');
    if (ss) { try { ss.setItem('imm-arrive', String(Date.now())); } catch (e) {} }
    setTimeout(function () { location.href = u.href; }, 540);
  }, true);

  // fallback arrival: cover is already up (set by the boot script), lift it away
  if (root.classList.contains('imm-arrive')) {
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      root.classList.add('imm-arrived');
      setTimeout(function () { root.classList.remove('imm-arrive', 'imm-arrived'); }, 1000);
    }); });
  }
  window.addEventListener('pageshow', function (e) {
    cover.classList.remove('is-in'); root.classList.remove('imm-leaving', 'imm-vt-leaving');
    if (e.persisted) root.classList.remove('imm-arrive', 'imm-arrived');
    // clear morph names so later transitions are not confused
    [].forEach.call(document.querySelectorAll('[style*="view-transition-name"]'), function (el) { el.style.viewTransitionName = ''; });
  });
  window.addEventListener('pagereveal', function () { root.classList.add('imm-vt-arriving'); setTimeout(function () { root.classList.remove('imm-vt-arriving'); }, 1000); });

  // ---------------------------------------------------------------- scroll pinned career timeline
  // Built on wide screens with a mouse, torn down cleanly below 981px, and rebuilt when the window grows again.
  var pinWanted = function () { return window.innerWidth >= 981 && mq('(pointer: fine)'); };
  var pin = null;
  var pinBuild = function () {
    var sec = document.getElementById('timeline');
    if (!sec || pin) return;
    var wrap = sec.querySelector(':scope > .wrap');
    if (!wrap) return;
    var track = document.createElement('div'); track.className = 'imm-pin__track';
    var stage = document.createElement('div'); stage.className = 'imm-pin__stage';
    sec.insertBefore(track, wrap); stage.appendChild(wrap); track.appendChild(stage);
    var rows = [].slice.call(sec.querySelectorAll('.tl__row'));
    var count = document.createElement('div'); count.className = 'imm-pin__count'; count.setAttribute('aria-hidden', 'true');
    stage.appendChild(count);
    var range = 0, shift = 0, last = -1, tick = false;
    stage.style.alignItems = 'flex-start';
    var setLen = function () {
      wrap.style.transform = '';
      var content = wrap.offsetHeight + 40;
      var vh = window.innerHeight;
      // if the timeline block is taller than the screen, it slides up while pinned so every row is seen
      shift = Math.max(0, content - (vh - 96));
      range = Math.round(vh * rows.length * 0.38);
      track.style.height = (vh + range) + 'px';
      last = -1;
    };
    var upd = function () {
      var r = track.getBoundingClientRect();
      var p = range > 0 ? clamp(-r.top / range, 0, 1) : 1;
      wrap.style.transform = 'translate3d(0,' + (-p * shift).toFixed(1) + 'px,0)';
      var idx = Math.min(rows.length - 1, Math.floor(p * rows.length * 0.9999));
      if (idx !== last) {
        rows.forEach(function (row, i) { row.classList.toggle('imm-ahead', i > idx); row.classList.toggle('imm-past', i < idx); row.classList.toggle('imm-now', i === idx); });
        count.textContent = ('0' + (idx + 1)).slice(-2) + ' / ' + ('0' + rows.length).slice(-2);
        last = idx;
      }
    };
    var req = function () { if (!tick) { tick = true; requestAnimationFrame(function () { tick = false; if (pin) upd(); }); } };
    root.classList.add('imm-pin');
    setLen();
    rows.forEach(function (r) { r.classList.remove('mo-hide'); r.classList.add('is-in'); });
    window.addEventListener('scroll', req, { passive: true });
    upd();
    pin = {
      refresh: function () { setLen(); upd(); },
      destroy: function () {
        window.removeEventListener('scroll', req);
        sec.insertBefore(wrap, track);
        if (track.parentNode) track.parentNode.removeChild(track);
        wrap.style.transform = ''; wrap.style.transformOrigin = '';
        rows.forEach(function (row) { row.classList.remove('imm-ahead', 'imm-past', 'imm-now'); });
        root.classList.remove('imm-pin');
      }
    };
  };
  var jumpTo = function (y) {
    y = Math.max(0, Math.round(y));
    var l = window.__moLenis;
    if (l && l.scrollTo) { try { if (l.resize) l.resize(); l.scrollTo(y, { immediate: true, force: true }); return; } catch (e) {} }
    window.scrollTo(0, y);
  };
  // keep the reader at the same spot when the timeline changes height above them
  var keepPlace = function (fn) {
    var sec = document.getElementById('timeline');
    var before = sec ? sec.getBoundingClientRect() : null;
    fn();
    if (!before) return;
    var after = sec.getBoundingClientRect();
    if (before.bottom <= 0) jumpTo((window.scrollY || 0) + after.height - before.height);
    else if (before.top < 0) {
      // reader is inside the timeline: keep the same fraction of the way through it
      var frac = clamp(-before.top / Math.max(1, before.height), 0, 1);
      var target = (window.scrollY || 0) + after.top + frac * after.height;
      jumpTo(target);
    }
  };
  var pinSync = function () {
    try {
      var want = pinWanted();
      if (want && !pin) keepPlace(pinBuild);
      else if (!want && pin) keepPlace(function () { pin.destroy(); pin = null; });
      else if (pin) keepPlace(function () { pin.refresh(); });
    } catch (e) { if (pin) { try { pin.destroy(); } catch (x) {} pin = null; } root.classList.remove('imm-pin'); }
    if (window.__moLenis && window.__moLenis.resize) { try { window.__moLenis.resize(); } catch (e) {} }
    window.dispatchEvent(new Event('imm:layout'));
  };
  try { if (pinWanted()) pinBuild(); } catch (e) { pin = null; root.classList.remove('imm-pin'); }
  var pinRs, pinW = window.innerWidth, pinH = window.innerHeight;
  window.addEventListener('resize', function () {
    // live height change while pinned: re-measure right away so the pin never jumps, then settle
    if (pin && window.innerWidth >= 981) pin.refresh();
    clearTimeout(pinRs);
    pinRs = setTimeout(function () {
      if (window.innerWidth === pinW && window.innerHeight === pinH && (!!pin === pinWanted())) { if (pin) pin.refresh(); return; }
      pinW = window.innerWidth; pinH = window.innerHeight; pinSync();
    }, 160);
  });
  window.addEventListener('load', function () { if (pin) pin.refresh(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (pin) pin.refresh(); });

  // ---------------------------------------------------------------- WebGL hero
  var hero = document.querySelector('.hero');
  if (!hero) return;
  // the chrome runs on every phone, tablet and computer; weak devices lower resolution through the adaptive throttle instead
  var hasGL = (function () {
    try { var c = document.createElement('canvas'); var g = c.getContext('webgl2') || c.getContext('webgl'); if (!g) return false; var l = g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); return true; } catch (e) { return false; }
  })();
  if (!hasGL || /[?&]imm=nogl/.test(location.search)) { root.classList.add('imm-fallback-hero'); return; }

  // let the intro and the hero text land before compiling shaders, so the intro never stalls
  var begin = function () {
  var self = document.querySelector('script[src*="immersive.js"]');
  var url = new URL('./three.imm.module.js', self ? self.src : location.href).href;
  import(url).then(function (THREE) { try { startGL(THREE); } catch (e) { fallbackHero(e); } }).catch(fallbackHero);
  };
  setTimeout(begin, root.classList.contains('imm-intro') ? 1400 : 350);

  function fallbackHero(e) {
    root.classList.remove('imm-webgl');
    root.classList.add('imm-fallback-hero');
    var c = hero.querySelector('.imm-gl'); if (c && c.parentNode) c.parentNode.removeChild(c);
    if (window.console && console.warn) console.warn('immersive hero off', e);
  }

  function startGL(THREE) {
    var canvas = document.createElement('canvas'); canvas.className = 'imm-gl'; canvas.setAttribute('aria-hidden', 'true');
    hero.insertBefore(canvas, hero.firstChild);
    var mobile = window.innerWidth < 900;
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    // full device pixel ratio (cap 2) so the chrome edges stay crisp; phones cap at 1.5 to save battery
    var dprCap = window.innerWidth < 600 ? 1.25 : (mobile ? 1.5 : 2);
    var dprFloor = mobile ? 0.85 : 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));

    var scene = new THREE.Scene();
    var cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var uniforms = {
      uRes: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uMouseOn: { value: 0 },
      uScroll: { value: 0 },
      uIntro: { value: 0 },
      uCenter: { value: new THREE.Vector2(0.3, 0.0) },
      uScale: { value: 1.0 },
      uSteps: { value: mobile ? 36 : 56 }
    };
    var vert = 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }';
    var frag = [
      'precision highp float;',
      'uniform vec2 uRes; uniform float uTime; uniform vec2 uMouse; uniform float uMouseOn; uniform float uScroll; uniform float uIntro; uniform vec2 uCenter; uniform float uScale;',
      'mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }',
      'float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }',
      'float sdTorus(vec3 p, vec2 t){ vec2 q = vec2(length(p.xz) - t.x, p.y); return length(q) - t.y; }',
      'float hash(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
      'float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);',
      ' return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),',
      '  mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }',
      'float map(vec3 p){',
      '  float t = uTime * 0.25;',
      '  p.xz *= rot(t * 0.6 + uMouse.x * 0.55 + uScroll * 1.4);',
      '  p.xy *= rot(0.9 + uMouse.y * 0.35 + sin(t * 0.7) * 0.15 + uScroll * 0.8);',
      '  float wob = noise(p * 1.6 + vec3(t, -t * 0.7, t * 0.4)) - 0.5;',
      '  float wob2 = 0.0;',
      '  float r = 0.78 + 0.10 * sin(uTime * 0.4);',
      '  float d1 = sdTorus(p, vec2(r, 0.27 + 0.05 * sin(t))) + wob * 0.22 + wob2 * 0.06;',
      '  vec3 q = p; q.xy *= rot(1.25); q.yz *= rot(t * 0.5);',
      '  float d2 = sdTorus(q, vec2(0.62, 0.12)) + wob2 * 0.08;',
      '  float d = smin(d1, d2, 0.22);',
      '  return d * 0.75;',
      '}',
      'vec3 calcN(vec3 p){ vec2 e = vec2(0.0015, 0.0); return normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx))); }',
      // studio environment: obsidian floor, slate walls, champagne and ivory soft boxes, titanium rim
      'vec3 env(vec3 r){',
      '  float y = r.y;',
      '  vec3 col = mix(vec3(0.035, 0.045, 0.06), vec3(0.10, 0.13, 0.17), smoothstep(-0.6, 0.5, y));',
      '  col = mix(col, vec3(0.62, 0.66, 0.71), smoothstep(0.55, 0.95, y) * 0.55);',
      '  float box1 = smoothstep(0.16, 0.0, abs(r.x * 0.8 + r.y - 0.5)) * smoothstep(-0.6, 0.6, r.z);',
      '  col += vec3(0.96, 0.95, 0.93) * box1 * 1.25;',
      '  float box2 = smoothstep(0.16, 0.02, abs(r.x - 0.62)) * smoothstep(-0.7, 0.3, -r.y + 0.4) * smoothstep(-1.0, 0.2, r.z);',
      '  col += vec3(0.773, 0.678, 0.510) * box2 * 1.1;',
      '  float box3 = smoothstep(0.22, 0.0, abs(r.x + 0.7)) * smoothstep(-0.3, 0.5, r.y);',
      '  col += vec3(0.627, 0.659, 0.710) * box3 * 0.7;',
      '  float band = smoothstep(0.04, 0.0, abs(y + 0.15 + 0.1 * sin(r.x * 3.0)));',
      '  col += vec3(0.773, 0.678, 0.510) * band * 0.35;',
      '  return col;',
      '}',
      'void main(){',
      '  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;',
      '  vec2 m = uMouse * vec2(uRes.x / uRes.y, 1.0) * 0.5;',
      // background: slow flowing champagne haze that bends toward the mouse
      '  vec2 bu = uv + uCenter * 0.0;',
      '  float fl = noise(vec3(bu * 1.7 + m * 0.25 * uMouseOn, uTime * 0.06));',
      '  float fl2 = noise(vec3(bu * 3.1 - m * 0.2 * uMouseOn, uTime * 0.05 + 4.0));',
      '  float haze = smoothstep(0.35, 0.85, fl * 0.65 + fl2 * 0.35);',
      '  vec3 bg = vec3(0.773, 0.678, 0.510) * haze * 0.055;',
      '  float vig = 1.0 - smoothstep(0.2, 1.1, length(uv - uCenter));',
      '  bg += vec3(0.106, 0.133, 0.173) * vig * 0.35;',
      '  vec3 ro = vec3(0.0, 0.0, 3.1 - uScroll * 0.9);',
      '  vec3 rd = normalize(vec3((uv - uCenter) / uScale, -1.35));',
      '  rd.xy *= rot(uScroll * 0.35);',
      '  float t = 0.0; float hit = 0.0; float glow = 0.0; float minD = 1e3; float pixW = 1.0;',
      // skip empty space: only march inside a bounding sphere around the object
      '  vec3 oc = ro; float bq = dot(oc, rd); float bb = dot(oc, oc) - 1.55 * 1.55;',
      '  float disc = bq * bq - bb; float tEnd = 0.0;',
      '  if (disc > 0.0) { float sq = sqrt(disc); t = max(-bq - sq, 0.0); tEnd = -bq + sq; }',
      '  for (int i = 0; i < STEPS; i++) {',
      '    if (disc <= 0.0 || t > tEnd) break;',
      '    vec3 p = ro + rd * t;',
      '    float d = map(p);',
      '    minD = min(minD, d); glow += 0.012 / (0.02 + d * d * 9.0);',
      '    if (d < 0.0015) { hit = 1.0; break; }',
      '    t += d;',
      '    if (t > 6.5) break;',
      '  }',
      '  vec3 col = bg;',
      '  float alpha = clamp(length(bg) * 3.0, 0.0, 0.55);',
      '  pixW = 3.1 / 1.35 / uRes.y;',
      '  float cov = hit > 0.5 ? 1.0 : 1.0 - smoothstep(0.0, pixW * 1.1, minD);',
      '  if (hit > 0.5) {',
      '    vec3 p = ro + rd * t;',
      '    vec3 n = calcN(p);',
      '    vec3 v = -rd;',
      '    vec3 r = reflect(rd, n);',
      '    float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);',
      '    vec3 e = env(r);',
      // liquid chrome tinted toward champagne in the mid tones
      '    vec3 tint = mix(vec3(0.80, 0.80, 0.80), vec3(0.90, 0.82, 0.66), 0.55 + 0.25 * sin(p.y * 2.0 + uTime * 0.3));',
      '    col = e * tint * 1.35;',
      '    col += vec3(0.773, 0.678, 0.510) * fres * 0.55;',
      '    vec3 lp = normalize(vec3(m.x * 1.5 + 0.6, 0.8 - m.y * 1.2, 1.0));',
      '    float spec = pow(max(dot(reflect(-lp, n), v), 0.0), 60.0);',
      '    col += vec3(1.0, 0.97, 0.9) * spec * (0.55 + 0.45 * uMouseOn);',
      '    col = pow(col / (1.0 + col * 0.25), vec3(0.85));',
      '    alpha = 1.0;',
      '  } else {',
      '    float g = clamp(glow * 0.05, 0.0, 0.5) * (1.0 - cov);',
      '    col += vec3(0.773, 0.678, 0.510) * g * 0.22;',
      '    alpha = max(alpha, g * 0.35);',
      '    if (cov > 0.0) {',
      '      vec3 en = normalize(vec3(rd.x, rd.y, 0.35));',
      '      vec3 er = reflect(rd, en);',
      '      vec3 ec = env(er) * vec3(0.88, 0.84, 0.74) * 1.35 + vec3(0.773, 0.678, 0.510) * 0.45;',
      '      ec = pow(ec / (1.0 + ec * 0.25), vec3(0.85));',
      '      col = mix(col, ec, cov);',
      '      alpha = mix(alpha, 1.0, cov);',
      '    }',
      '  }',
      '  alpha *= uIntro;',
      '  gl_FragColor = vec4(col * uIntro, alpha);',
      '}'
    ].join('\n').replace('STEPS', String(uniforms.uSteps.value));
    var mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: uniforms, transparent: true, depthTest: false, depthWrite: false });
    var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    scene.add(quad);

    var W = 0, H = 0;
    var quality = 1; // lowered by the adaptive throttle on slow devices
    var capFor = function () { var w = window.innerWidth; return w < 600 ? 1.25 : (w < 900 ? 1.5 : 2); };
    var layout = function () {
      var r = hero.getBoundingClientRect(); W = r.width; H = r.height;
      // pixel ratio follows the current window size: 1.25 under 600px, 1.5 under 900px, 2 on desktop
      dprCap = capFor(); dprFloor = window.innerWidth < 900 ? 0.85 : 1;
      renderer.setPixelRatio(Math.max(Math.min(dprFloor, window.devicePixelRatio || 1), Math.min(window.devicePixelRatio || 1, dprCap) * quality));
      renderer.setSize(W, H, false);
      var dpr = renderer.getPixelRatio();
      uniforms.uRes.value.set(W * dpr, H * dpr);
      var photo = hero.querySelector('.hero__photo');
      if (photo && window.innerWidth >= 900) {
        var pr = photo.getBoundingClientRect();
        var cx = (pr.left + pr.width / 2 - r.left), cy = (pr.top + pr.height / 2 - r.top);
        uniforms.uCenter.value.set((cx - W / 2) / H, -(cy - H / 2) / H);
        uniforms.uScale.value = clamp(pr.height / H * 2.05, 0.9, 1.8);
        uniforms.uCenter.value.y += pr.height / H * 0.10;
      } else if (photo) {
        var pr2 = photo.getBoundingClientRect();
        var cx2 = (pr2.left + pr2.width / 2 - r.left), cy2 = (pr2.top + pr2.height / 2 - r.top);
        uniforms.uCenter.value.set((cx2 - W / 2) / H + (window.innerWidth < 600 ? 0.30 : 0.25), -(cy2 - H / 2) / H - pr2.height / H * 0.04);
        uniforms.uScale.value = clamp(pr2.width / H * (window.innerWidth < 600 ? 1.35 : 1.1), 0.4, 0.95);
      } else {
        uniforms.uCenter.value.set(0.3, 0);
      }
    };
    layout();
    var rs; window.addEventListener('resize', function () { clearTimeout(rs); rs = setTimeout(layout, 150); });
    window.addEventListener('load', layout);
    window.addEventListener('imm:layout', layout);
    if ('ResizeObserver' in window) { var ro = new ResizeObserver(function () { clearTimeout(rs); rs = setTimeout(layout, 60); }); ro.observe(hero); }

    var fine = mq('(pointer: fine)') && mq('(hover: hover)');
    var tx = 0, ty = 0, on = 0, tOn = 0;
    if (fine) {
      window.addEventListener('pointermove', function (ev) {
        tx = (ev.clientX / window.innerWidth) * 2 - 1; ty = -((ev.clientY / window.innerHeight) * 2 - 1); tOn = 1;
      }, { passive: true });
      document.addEventListener('pointerleave', function () { tOn = 0; });
    }

    var visible = true;
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) loop(); }).observe(hero);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) loop(); });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); running = false; fallbackHero('context lost'); });

    var running = false, start = performance.now(), lastT = start, frames = 0, slow = 0;
    var introStart = root.classList.contains('imm-intro') ? 900 : 150;
    function loop() { if (!running) { running = true; requestAnimationFrame(draw); } }
    function draw(now) {
      if (!visible || document.hidden) { running = false; return; }
      requestAnimationFrame(draw);
      var dt = now - lastT; lastT = now;
      // follow the hero size on the very next frame while the window is being dragged, so the chrome never stretches
      if (Math.abs(canvas.clientWidth - W) > 1 || Math.abs(canvas.clientHeight - H) > 1) layout();
      var el = now - start;
      uniforms.uTime.value = el / 1000;
      uniforms.uIntro.value += (clamp((el - introStart) / 1200, 0, 1) - uniforms.uIntro.value) * 0.08;
      var m = uniforms.uMouse.value;
      m.x += (tx - m.x) * 0.06; m.y += (ty - m.y) * 0.06;
      on += (tOn - on) * 0.05; uniforms.uMouseOn.value = on;
      var y = window.scrollY || 0;
      uniforms.uScroll.value = clamp(y / Math.max(1, H), 0, 1.5);
      renderer.render(scene, cam);
      if (!canvas.classList.contains('is-on') && uniforms.uIntro.value > 0.01) { canvas.classList.add('is-on'); root.classList.add('imm-webgl'); }
      // adaptive quality: if frames are slow, drop pixel ratio once
      frames++;
      if (frames > 30 && dt > 34) slow++;
      if (slow > 40 && renderer.getPixelRatio() > dprFloor) { quality = Math.max(0.3, quality * 0.75); layout(); slow = 0; }
    }
    loop();
    window.__immGL = { renderer: renderer, uniforms: uniforms };
  }
})();
