/* Homepage glance stories and the Applied AI audit teaser.
   Facts stay in the HTML. The teaser makes no network request on page load. */
(function () {
  var glance = document.getElementById("glance");
  if (glance) {
    var items = [].slice.call(glance.querySelectorAll(".glance__i"));
    var closeOthers = function (keep) {
      items.forEach(function (item) {
        if (item === keep) return;
        item.classList.remove("is-open");
        var btn = item.querySelector(".glance__btn");
        if (btn) btn.setAttribute("aria-expanded", "false");
      });
    };
    var openItem = function (item) {
      if (!item) return;
      closeOthers(item);
      item.classList.add("is-open");
      var btn = item.querySelector(".glance__btn");
      if (btn) btn.setAttribute("aria-expanded", "true");
    };
    items.forEach(function (item) {
      var btn = item.querySelector(".glance__btn");
      if (!btn) return;
      btn.addEventListener("click", function () {
        if (item.classList.contains("is-pinned")) {
          item.classList.remove("is-open", "is-pinned");
          btn.setAttribute("aria-expanded", "false");
          return;
        }
        openItem(item);
        item.classList.add("is-pinned");
      });
      btn.addEventListener("focus", function () { openItem(item); });
      item.addEventListener("mouseenter", function () { openItem(item); });
      item.addEventListener("mouseleave", function () {
        if (item.classList.contains("is-pinned")) return;
        item.classList.remove("is-open");
        btn.setAttribute("aria-expanded", "false");
      });
    });
  }

  var seal = document.querySelector("[data-of-seal]");
  if (seal) {
    var sealBtn = seal.querySelector(".of-seal__btn");
    var panel = seal.querySelector(".of-seal__panel");
    var setSeal = function (open) {
      if (!sealBtn || !panel) return;
      sealBtn.setAttribute("aria-expanded", open ? "true" : "false");
      panel.hidden = !open;
      if (open) panel.focus();
    };
    if (panel) panel.setAttribute("tabindex", "-1");
    if (sealBtn) {
      sealBtn.addEventListener("click", function () {
        setSeal(sealBtn.getAttribute("aria-expanded") !== "true");
      });
    }
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && sealBtn && sealBtn.getAttribute("aria-expanded") === "true") {
        setSeal(false);
        sealBtn.focus();
      }
    });
    document.addEventListener("click", function (ev) {
      if (!seal.contains(ev.target) && sealBtn && sealBtn.getAttribute("aria-expanded") === "true") {
        setSeal(false);
      }
    });
  }

  var teaser = document.querySelector("[data-audit-teaser]");
  if (!teaser) return;
  var input = teaser.querySelector("#dash-audit-url");
  var go = teaser.querySelector("[data-audit-go]");
  var launch = function () {
    var raw = input ? String(input.value || "").trim() : "";
    if (!raw) {
      if (input) input.focus();
      return;
    }
    window.location.href = "/audit/?url=" + encodeURIComponent(raw);
  };
  if (go) go.addEventListener("click", launch);
  if (input) {
    input.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") {
        ev.preventDefault();
        launch();
      }
    });
  }
})();
