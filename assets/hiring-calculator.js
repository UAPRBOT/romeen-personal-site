/* Hiring cost calculator and the Ask Romeen opener.
   Defaults are editable examples. They are not benchmarks. */
(function () {
  var PRESETS = {
    rn: { roles: 24, days: 60, saved: 12, daily: 800, cph: 4500, cut: 10 },
    auto: { roles: 18, days: 45, saved: 10, daily: 650, cph: 3500, cut: 10 },
    sales: { roles: 6, days: 90, saved: 15, daily: 1200, cph: 12000, cut: 8 }
  };

  var money = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  });
  var numFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

  function openAsk() {
    if (window.AskRomeenAI && typeof window.AskRomeenAI.open === "function") {
      window.AskRomeenAI.open();
      return;
    }
    var host = document.getElementById("ask-romeen-ai-root");
    var launcher = host && host.shadowRoot && host.shadowRoot.querySelector(".launcher");
    if (launcher) launcher.click();
  }

  document.addEventListener("click", function (ev) {
    var btn = ev.target && ev.target.closest && ev.target.closest("[data-open-ask]");
    if (!btn) return;
    openAsk();
  });

  var root = document.querySelector("[data-hiring-calculator]");
  if (!root) return;

  var fields = {
    roles: root.querySelector("#calc-roles"),
    days: root.querySelector("#calc-days"),
    daily: root.querySelector("#calc-daily"),
    cph: root.querySelector("#calc-cph")
  };
  var savedInputs = [].slice.call(root.querySelectorAll('[data-sync="saved"]'));
  var cutInputs = [].slice.call(root.querySelectorAll('[data-sync="cut"]'));
  var out = {
    days: root.querySelector('[data-out="days"]'),
    vacancy: root.querySelector('[data-out="vacancy"]'),
    direct: root.querySelector('[data-out="direct"]'),
    total: root.querySelector('[data-out="total"]')
  };
  var status = root.querySelector("[data-calc-status]");

  function read(el) {
    if (!el) return { ok: false, n: 0 };
    var text = String(el.value).trim();
    if (text === "") return { ok: false, n: 0 };
    var n = Number(text);
    if (!isFinite(n)) return { ok: false, n: 0 };
    return { ok: true, n: n };
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function mark(el, invalid) {
    if (!el) return;
    if (invalid) el.setAttribute("aria-invalid", "true");
    else el.removeAttribute("aria-invalid");
  }

  function formatDays(n) {
    var rounded = Math.round(n * 10) / 10;
    var unit = rounded === 1 ? "day" : "days";
    return numFmt.format(rounded) + " " + unit;
  }

  function setPair(nodes, value) {
    var text = String(value);
    nodes.forEach(function (node) { node.value = text; });
  }

  function render() {
    var roles = read(fields.roles);
    var days = read(fields.days);
    var daily = read(fields.daily);
    var cph = read(fields.cph);
    var saved = read(savedInputs[0]);
    var cut = read(cutInputs[0]);
    var notes = [];

    mark(fields.roles, !roles.ok);
    mark(fields.days, !days.ok);
    mark(fields.daily, !daily.ok);
    mark(fields.cph, !cph.ok);
    savedInputs.forEach(function (node) { mark(node, !saved.ok); });
    cutInputs.forEach(function (node) { mark(node, !cut.ok); });

    if (!roles.ok || !days.ok || !daily.ok || !cph.ok || !saved.ok || !cut.ok) {
      notes.push("An empty or invalid input counts as zero until you enter a number.");
    }

    var rolesN = clamp(roles.ok ? roles.n : 0, 0, 10000);
    var daysN = clamp(days.ok ? days.n : 0, 0, 2000);
    var dailyN = clamp(daily.ok ? daily.n : 0, 0, 1000000);
    var cphN = clamp(cph.ok ? cph.n : 0, 0, 10000000);
    var cutN = clamp(cut.ok ? cut.n : 0, 0, 100);
    var savedN = clamp(saved.ok ? saved.n : 0, 0, 2000);
    var capped = false;

    if (roles.ok && roles.n !== rolesN) { fields.roles.value = String(rolesN); capped = true; }
    if (days.ok && days.n !== daysN) { fields.days.value = String(daysN); capped = true; }
    if (daily.ok && daily.n !== dailyN) { fields.daily.value = String(dailyN); capped = true; }
    if (cph.ok && cph.n !== cphN) { fields.cph.value = String(cphN); capped = true; }
    if (cut.ok && cut.n !== cutN) { setPair(cutInputs, cutN); capped = true; }

    if (days.ok && saved.ok && savedN > daysN) {
      savedN = daysN;
      setPair(savedInputs, savedN);
      notes.push("Days saved is capped at the current days to fill.");
    } else if (saved.ok && saved.n !== savedN) {
      setPair(savedInputs, savedN);
      capped = true;
    }

    savedInputs.forEach(function (node) {
      if (node.type === "range") node.max = String(days.ok ? daysN : 2000);
    });

    if (capped) notes.push("A value was capped so the model stays in range.");

    var vacancyDays = rolesN * savedN;
    var vacancyCost = vacancyDays * dailyN;
    var direct = rolesN * cphN * (cutN / 100);
    var total = vacancyCost + direct;

    if (out.days) out.days.textContent = formatDays(vacancyDays);
    if (out.vacancy) out.vacancy.textContent = money.format(Math.round(vacancyCost));
    if (out.direct) out.direct.textContent = money.format(Math.round(direct));
    if (out.total) out.total.textContent = money.format(Math.round(total));
    if (status) status.textContent = notes.join(" ");
  }

  function applyPreset(key) {
    var preset = PRESETS[key];
    if (!preset) return;
    fields.roles.value = String(preset.roles);
    fields.days.value = String(preset.days);
    fields.daily.value = String(preset.daily);
    fields.cph.value = String(preset.cph);
    savedInputs.forEach(function (node) {
      if (node.type === "range") node.max = String(preset.days);
    });
    setPair(savedInputs, preset.saved);
    setPair(cutInputs, preset.cut);
    render();
  }

  root.addEventListener("input", function (ev) {
    var target = ev.target;
    if (!target) return;
    if (target.name === "preset") {
      if (target.value !== "custom") applyPreset(target.value);
      else render();
      return;
    }
    if (target.hasAttribute("data-sync")) {
      var key = target.getAttribute("data-sync");
      [].forEach.call(root.querySelectorAll('[data-sync="' + key + '"]'), function (node) {
        if (node !== target) node.value = target.value;
      });
    }
    var custom = root.querySelector('input[name="preset"][value="custom"]');
    if (custom) custom.checked = true;
    render();
  });

  root.addEventListener("wheel", function (ev) {
    var target = ev.target;
    if (target && target.matches && target.matches('input[type="number"]') && document.activeElement === target) {
      ev.preventDefault();
    }
  }, { passive: false });

  render();
})();
