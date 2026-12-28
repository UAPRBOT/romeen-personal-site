/* Homepage Motion springs for How I Lead, Career Experience, and Applied AI.
   Ask Romeen launcher gets one tiny self-hosted Lottie signal.
   Content stays visible if this file, Motion, or Lottie fails to load. */
(function () {
  var root = document.documentElement;
  var reduceMq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var fineMq = window.matchMedia ? window.matchMedia("(hover: hover) and (pointer: fine)") : null;
  var desktopMq = window.matchMedia ? window.matchMedia("(min-width: 900px)") : null;

  var reduced = function () { return !!(reduceMq && reduceMq.matches); };
  var fine = function () { return !!(fineMq && fineMq.matches); };
  var desktop = function () { return desktopMq ? desktopMq.matches : window.innerWidth >= 900; };

  var SPRING_IN = { type: "spring", stiffness: 280, damping: 34, mass: 0.86 };
  var SPRING_UI = { type: "spring", stiffness: 460, damping: 38, mass: 0.7 };
  var lottieAnim = null;
  var stopFns = [];

  var clearTransforms = function (nodes) {
    nodes.forEach(function (el) {
      if (!el || !el.style) return;
      el.style.transform = "";
      el.style.willChange = "";
    });
  };

  var tracked = function () {
    return [].slice.call(document.querySelectorAll(
      ".lead__tab, .lead__panel, .lead__item, .xp__card, #dashboards .dash__card > a, #dashboards .dash__ask"
    ));
  };

  var rest = function (el) {
    if (!window.Motion || !el) return;
    window.Motion.animate(el, { y: 0, scale: 1 }, SPRING_UI);
  };

  var reveal = function (el, delay) {
    if (!window.Motion || !el || el.__rkSprung) return;
    var host = el.closest(".dash__card, .lead__item, .xp__card") || el;
    if (host.classList.contains("mo-hide") || el.classList.contains("mo-hide")) {
      el.__rkWait = (el.__rkWait || 0) + 1;
      if (el.__rkWait > 50) return;
      window.setTimeout(function () { reveal(el, delay); }, 40);
      return;
    }
    el.__rkSprung = true;
    window.Motion.animate(
      el,
      { y: [8, 0], scale: [0.992, 1] },
      { type: "spring", stiffness: 280, damping: 34, mass: 0.86, delay: delay || 0 }
    );
  };

  var bindHover = function (el, lift) {
    if (!window.Motion || !window.Motion.hover || !el) return;
    var stop = window.Motion.hover(el, function () {
      if (reduced() || !fine()) return;
      window.Motion.animate(el, { y: lift }, SPRING_UI);
      return function () { rest(el); };
    });
    if (typeof stop === "function") stopFns.push(stop);
  };

  var bindPress = function (el) {
    if (!window.Motion || !window.Motion.press || !el) return;
    var stop = window.Motion.press(el, function () {
      if (reduced()) return;
      window.Motion.animate(el, { scale: 0.985 }, SPRING_UI);
      return function () { rest(el); };
    });
    if (typeof stop === "function") stopFns.push(stop);
  };

  var watchInView = function (nodes, pick) {
    if (!window.Motion || !window.Motion.inView) {
      nodes.forEach(function (el, i) { reveal(pick ? pick(el) : el, Math.min(i, 5) * 0.045); });
      return;
    }
    nodes.forEach(function (el, i) {
      var target = pick ? pick(el) : el;
      if (!target) return;
      var stop = window.Motion.inView(el, function () {
        reveal(target, Math.min(i, 5) * 0.045);
      }, { amount: 0.28, margin: "0px 0px -8% 0px" });
      if (typeof stop === "function") stopFns.push(stop);
    });
  };

  var bindLead = function () {
    var lead = document.querySelector("[data-lead]");
    if (!lead) return;
    var items = [].slice.call(lead.querySelectorAll(".lead__item"));
    var tabs = items.map(function (item) { return item.querySelector(".lead__tab"); }).filter(Boolean);
    var panels = items.map(function (item) { return item.querySelector(".lead__panel"); }).filter(Boolean);

    watchInView(desktop() ? tabs : items, function (el) { return el; });
    tabs.forEach(function (tab) {
      bindHover(tab, -1);
      bindPress(tab);
      tab.addEventListener("click", function () {
        if (reduced() || !window.Motion) return;
        window.setTimeout(function () {
          var active = lead.querySelector(".lead__item.is-active .lead__panel") || lead.querySelector(".lead__panel");
          if (!active) return;
          window.Motion.animate(active, { y: [6, 0] }, SPRING_IN);
        }, 0);
      });
    });
    panels.forEach(function (panel) { panel.__rkSprung = true; });
  };

  var bindCareer = function () {
    var cards = [].slice.call(document.querySelectorAll("#timeline .xp__card"));
    watchInView(cards);
    cards.forEach(function (card) {
      bindHover(card, -2);
    });
  };

  var bindDash = function () {
    var cards = [].slice.call(document.querySelectorAll("#dashboards .dash__card"));
    watchInView(cards, function (card) {
      return card.querySelector("a, .dash__ask") || card;
    });
    cards.forEach(function (card) {
      var target = card.querySelector("a, .dash__ask");
      if (!target) return;
      bindHover(target, -3);
      bindPress(target);
    });
  };

  var disableSprings = function () {
    stopFns.forEach(function (stop) { try { stop(); } catch (err) {} });
    stopFns = [];
    root.classList.remove("rk-spring");
    clearTransforms(tracked());
  };

  var enableSprings = function () {
    if (reduced() || !window.Motion || typeof window.Motion.animate !== "function") {
      disableSprings();
      return;
    }
    try {
      root.classList.add("rk-spring");
      bindLead();
      bindCareer();
      bindDash();
    } catch (err) {
      disableSprings();
      if (window.console && console.warn) console.warn("homepage springs off", err);
    }
  };

  var launcherParts = function () {
    var host = document.getElementById("ask-romeen-ai-root");
    if (!host || !host.shadowRoot) return null;
    var launcher = host.shadowRoot.querySelector(".launcher");
    if (!launcher) return null;
    return { host: host, shadow: host.shadowRoot, launcher: launcher };
  };

  var ensureLottieHost = function (parts) {
    var existing = parts.launcher.querySelector(".launcher-lottie");
    if (existing) return existing;
    var slot = document.createElement("span");
    slot.className = "launcher-lottie";
    slot.setAttribute("aria-hidden", "true");
    var fallback = document.createElement("span");
    fallback.className = "launcher-lottie__fallback";
    slot.appendChild(fallback);
    var dot = parts.launcher.querySelector(".launcher-dot");
    if (dot) parts.launcher.replaceChild(slot, dot);
    else parts.launcher.insertBefore(slot, parts.launcher.firstChild);
    return slot;
  };

  var showStaticSignal = function (slot) {
    if (!slot) return;
    slot.classList.add("is-static");
    slot.classList.remove("is-live");
    if (lottieAnim) {
      try { lottieAnim.goToAndStop(0, true); } catch (err) {}
      try { lottieAnim.pause(); } catch (err2) {}
    }
  };

  var mountLottie = function () {
    var parts = launcherParts();
    if (!parts) return false;
    var slot = ensureLottieHost(parts);
    if (reduced() || !window.lottie || typeof window.lottie.loadAnimation !== "function") {
      showStaticSignal(slot);
      return true;
    }
    if (lottieAnim) {
      slot.classList.add("is-live");
      slot.classList.remove("is-static");
      try { lottieAnim.play(); } catch (err) {}
      return true;
    }
    try {
      lottieAnim = window.lottie.loadAnimation({
        container: slot,
        renderer: "svg",
        loop: true,
        autoplay: true,
        path: "assets/lottie/ask-romeen-signal.json?v=20261228a",
        rendererSettings: {
          progressiveLoad: false,
          hideOnTransparent: true,
          preserveAspectRatio: "xMidYMid meet"
        }
      });
      lottieAnim.addEventListener("DOMLoaded", function () {
        slot.classList.add("is-live");
        slot.classList.remove("is-static");
        var svg = slot.querySelector("svg");
        if (svg) {
          svg.setAttribute("focusable", "false");
          svg.setAttribute("aria-hidden", "true");
        }
        var fallback = slot.querySelector(".launcher-lottie__fallback");
        if (fallback) fallback.hidden = true;
      });
      lottieAnim.addEventListener("data_failed", function () {
        showStaticSignal(slot);
      });
    } catch (err) {
      showStaticSignal(slot);
    }
    return true;
  };

  var waitForLauncher = function (attempt) {
    if (mountLottie()) return;
    if (attempt > 40) return;
    window.setTimeout(function () { waitForLauncher(attempt + 1); }, 50);
  };

  var onReduceChange = function () {
    if (reduced()) {
      disableSprings();
      var parts = launcherParts();
      if (parts) showStaticSignal(ensureLottieHost(parts));
    } else {
      enableSprings();
      mountLottie();
    }
  };

  enableSprings();
  waitForLauncher(0);

  if (reduceMq) {
    if (reduceMq.addEventListener) reduceMq.addEventListener("change", onReduceChange);
    else if (reduceMq.addListener) reduceMq.addListener(onReduceChange);
  }
})();
