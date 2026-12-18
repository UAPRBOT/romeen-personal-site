/* Copy the host bio. No inline handlers. */
(function () {
  var buttons = document.querySelectorAll("[data-copy-bio]");
  if (!buttons.length) return;

  function show(btn, label, idle, text, state) {
    if (label) label.textContent = text;
    btn.classList.toggle("is-copied", state === "ok");
    btn.classList.toggle("is-error", state === "err");
    window.clearTimeout(btn._copyTimer);
    btn._copyTimer = window.setTimeout(function () {
      if (label) label.textContent = idle;
      btn.classList.remove("is-copied", "is-error");
    }, 2200);
  }

  function fallback(text, btn, label, idle) {
    var area = document.createElement("textarea");
    area.value = text;
    area.className = "copy-sink";
    area.setAttribute("readonly", "");
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
    document.body.removeChild(area);
    show(btn, label, idle, ok ? "Copied" : "Copy failed", ok ? "ok" : "err");
  }

  [].forEach.call(buttons, function (btn) {
    var label = btn.querySelector("[data-copy-label]");
    var idle = label ? label.textContent : "Copy Bio";
    btn.addEventListener("click", function () {
      var id = btn.getAttribute("data-copy-bio");
      var node = id && document.getElementById(id);
      var text = node ? String(node.innerText || node.textContent || "").trim() : "";
      if (!text) {
        show(btn, label, idle, "Copy failed", "err");
        return;
      }
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(function () {
          show(btn, label, idle, "Copied", "ok");
        }, function () {
          fallback(text, btn, label, idle);
        });
        return;
      }
      fallback(text, btn, label, idle);
    });
  });
})();
