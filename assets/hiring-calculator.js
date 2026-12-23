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
  var numFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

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
    currentVacancy: root.querySelector('[data-out="current-vacancy"]'),
    currentSpend: root.querySelector('[data-out="current-spend"]'),
    days: root.querySelector('[data-out="days"]'),
    vacancy: root.querySelector('[data-out="vacancy"]'),
    direct: root.querySelector('[data-out="direct"]'),
    total: root.querySelector('[data-out="total"]'),
    work: root.querySelector("[data-calc-work]")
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

  function toWhole(n) {
    return Math.round(n);
  }

  function roundMoney(n) {
    return Math.round(n);
  }

  function mark(el, invalid) {
    if (!el) return;
    if (invalid) el.setAttribute("aria-invalid", "true");
    else el.removeAttribute("aria-invalid");
  }

  function formatDays(n) {
    var unit = n === 1 ? "day" : "days";
    return numFmt.format(n) + " " + unit;
  }

  function formatMoney(n) {
    return money.format(n);
  }

  function setPair(nodes, value) {
    var text = String(value);
    nodes.forEach(function (node) { node.value = text; });
  }

  function normalize(parsed, min, max) {
    var raw = parsed.ok ? parsed.n : 0;
    var clamped = clamp(raw, min, max);
    return {
      value: toWhole(clamped),
      capped: parsed.ok && raw !== clamped,
      rounded: parsed.ok && clamped !== toWhole(clamped)
    };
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

    var rolesN = normalize(roles, 0, 10000);
    var daysN = normalize(days, 0, 2000);
    var dailyN = normalize(daily, 0, 1000000);
    var cphN = normalize(cph, 0, 10000000);
    var cutN = normalize(cut, 0, 100);
    var savedN = normalize(saved, 0, 2000);
    var capped = rolesN.capped || daysN.capped || dailyN.capped || cphN.capped || cutN.capped;
    var rounded = rolesN.rounded || daysN.rounded || dailyN.rounded || cphN.rounded || cutN.rounded || savedN.rounded;

    if (roles.ok && Number(fields.roles.value) !== rolesN.value) {
      fields.roles.value = String(rolesN.value);
    }
    if (days.ok && Number(fields.days.value) !== daysN.value) {
      fields.days.value = String(daysN.value);
    }
    if (daily.ok && Number(fields.daily.value) !== dailyN.value) {
      fields.daily.value = String(dailyN.value);
    }
    if (cph.ok && Number(fields.cph.value) !== cphN.value) {
      fields.cph.value = String(cphN.value);
    }
    if (cut.ok && Number(cutInputs[0].value) !== cutN.value) {
      setPair(cutInputs, cutN.value);
    }

    var savedValue = savedN.value;
    if (days.ok && saved.ok && savedValue > daysN.value) {
      savedValue = daysN.value;
      setPair(savedInputs, savedValue);
      notes.push("Days saved is capped at the current days to fill.");
    } else if (saved.ok && Number(savedInputs[0].value) !== savedValue) {
      setPair(savedInputs, savedValue);
      if (savedN.capped) capped = true;
    } else if (saved.ok && savedN.capped) {
      setPair(savedInputs, savedValue);
      capped = true;
    }

    savedInputs.forEach(function (node) {
      if (node.type === "range") node.max = String(days.ok ? daysN.value : 2000);
    });

    if (capped) notes.push("A value was capped so the model stays in range.");
    if (rounded) notes.push("A fractional input was rounded to the nearest whole number.");

    var currentVacancyDays = rolesN.value * daysN.value;
    var currentVacancyCost = roundMoney(currentVacancyDays * dailyN.value);
    var currentHiringSpend = roundMoney(rolesN.value * cphN.value);
    var vacancyDays = rolesN.value * savedValue;
    var vacancyCost = roundMoney(vacancyDays * dailyN.value);
    var direct = roundMoney(rolesN.value * cphN.value * (cutN.value / 100));
    var total = vacancyCost + direct;

    if (out.currentVacancy) out.currentVacancy.textContent = formatMoney(currentVacancyCost);
    if (out.currentSpend) out.currentSpend.textContent = formatMoney(currentHiringSpend);
    if (out.days) out.days.textContent = formatDays(vacancyDays);
    if (out.vacancy) out.vacancy.textContent = formatMoney(vacancyCost);
    if (out.direct) out.direct.textContent = formatMoney(direct);
    if (out.total) out.total.textContent = formatMoney(total);
    if (out.work) {
      out.work.textContent =
        numFmt.format(rolesN.value) + " roles x " + numFmt.format(daysN.value) +
        " days x " + formatMoney(dailyN.value) + " = " + formatMoney(currentVacancyCost) +
        " current vacancy cost. " + numFmt.format(rolesN.value) + " x " +
        formatMoney(cphN.value) + " = " + formatMoney(currentHiringSpend) +
        " current hiring spend. Saving " + numFmt.format(savedValue) +
        " days per hire recovers " + formatDays(vacancyDays) + " and " +
        formatMoney(vacancyCost) + ". A " + numFmt.format(cutN.value) +
        "% cost per hire cut saves " + formatMoney(direct) +
        ". Combined modeled savings: " + formatMoney(total) + ".";
    }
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
