(function () {
  "use strict";

  const PROD_API_URL = "https://romeen-seo-ai-audit.romkhakzad.workers.dev/api/audit";
  const LOCAL_API_URL = "/api/audit";
  const GAUGE_CIRCUMFERENCE = 2 * Math.PI * 50;

  const FALLBACK_SAMPLE = {
    domain: "romeenkhakzad.com",
    auditedUrl: "https://romeenkhakzad.com/",
    reviewedDate: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    googleSeoScore: 96,
    aiSearchScore: 100,
    googleVerdict: { label: "Strong", tone: "working", secondary: "Well Positioned" },
    aiVerdict: { label: "Strong", tone: "working", secondary: "Well Positioned" },
    googleSummary: "Google receives clean server rendered HTML with strong metadata, crawl files, and clear structure.",
    aiSummary: "AI assistants can read plain HTML directly, follow crawl permissions, and understand who the site represents.",
    metrics: {
      httpStatus: 200,
      elapsedMs: 95,
      htmlBytes: 38200,
      wordCount: 1331,
      isJsShell: false
    },
    snapshot: [
      {
        id: "https",
        category: "technical",
        title: "HTTPS and mobile setup",
        status: "working",
        badge: "WORKING",
        detail: "Returns HTTP 200 in 95 ms over HTTPS with a mobile viewport and a favicon in place."
      },
      {
        id: "raw-html",
        category: "seo",
        title: "Raw HTML content for bots",
        status: "working",
        badge: "WORKING",
        detail: "Serves 37.4 KB of readable HTML with about 1331 visible words, 1 H1 heading, and 19 subheadings."
      },
      {
        id: "robots",
        category: "ai",
        title: "robots.txt and AI crawlers",
        status: "working",
        badge: "WORKING",
        detail: "Valid robots.txt allows Googlebot, OAI-SearchBot, Claude-SearchBot, and PerplexityBot with a Sitemap directive. GPTBot, ClaudeBot, and Google-Extended are training crawlers."
      },
      {
        id: "sitemap",
        category: "seo",
        title: "sitemap.xml discovery",
        status: "working",
        badge: "WORKING",
        detail: "Valid XML sitemap detected with 23 listed entries for fast indexing."
      },
      {
        id: "llms",
        category: "ai",
        title: "Optional llms.txt",
        status: "working",
        badge: "WORKING",
        detail: "Optional llms.txt found (866 words). This is a small AI bonus and is not a Google ranking requirement."
      },
      {
        id: "schema",
        category: "metadata",
        title: "Structured data (JSON-LD)",
        status: "working",
        badge: "WORKING",
        detail: "Found 1 valid JSON-LD block covering WebSite, Person, Organization, Occupation, CollegeOrUniversity."
      },
      {
        id: "redirects",
        category: "technical",
        title: "Domain redirects and 404s",
        status: "working",
        badge: "WORKING",
        detail: "HTTPS is enforced cleanly and unknown URLs return a true HTTP 404."
      },
      {
        id: "metadata",
        category: "metadata",
        title: "Metadata and entity clarity",
        status: "working",
        badge: "WORKING",
        detail: "Title present (54 chars). Meta description present. Canonical tag set. Open Graph tags: 3 of 3 set, language set to en."
      }
    ],
    workingWell: [
      {
        title: "Secure and mobile ready.",
        detail: "HTTPS works on romeenkhakzad.com with a mobile friendly viewport and fast 95 ms response."
      },
      {
        title: "Readable raw HTML content.",
        detail: "Search engines and AI crawlers receive 1331 words of real HTML without needing to execute JavaScript."
      },
      {
        title: "Clean crawl infrastructure.",
        detail: "Both robots.txt and sitemap.xml (23 entries) are live and guide search bots properly."
      },
      {
        title: "Structured data in place.",
        detail: "Valid JSON-LD markup (WebSite, Person, Organization) clarifies who the site represents."
      }
    ],
    holdingBack: [
      {
        title: "No critical technical blockers detected",
        detail: "Core crawl files, raw HTML delivery, structured data, and metadata are all in strong shape on the homepage."
      }
    ],
    priorityFixes: [
      {
        title: "Keep sitemap and structured data current",
        impact: "MEDIUM IMPACT",
        detail: "Whenever you publish new articles or landing pages, update sitemap.xml and JSON-LD so Google and AI tools pick them up right away."
      },
      {
        title: "Expand schema across deep landing pages",
        impact: "MEDIUM IMPACT",
        detail: "Add page specific FAQPage, Article, or SoftwareApplication JSON-LD on high value subpages to strengthen rich results and AI citations."
      }
    ],
    summaryNote:
      "The good news: romeenkhakzad.com has a strong technical foundation for both Google search and AI assistants. Keep your sitemap and structured data updated as you publish new work to stay ahead."
  };

  let currentReport = null;
  let activeFilter = "all";

  const el = {
    form: document.getElementById("auditForm"),
    urlInput: document.getElementById("urlInput"),
    clearUrlBtn: document.getElementById("clearUrlBtn"),
    urlPrompt: document.getElementById("urlPrompt"),
    runAuditBtn: document.getElementById("runAuditBtn"),
    statusNotice: document.getElementById("statusNotice"),
    errorBanner: document.getElementById("errorBanner"),
    loadingSection: document.getElementById("loadingSection"),
    loadingTitle: document.getElementById("loadingTitle"),
    preRunPreview: document.getElementById("preRunPreview"),
    resultsRoot: document.getElementById("resultsRoot"),
    auditedUrlLink: document.getElementById("auditedUrlLink"),
    siteTypeVal: document.getElementById("siteTypeVal"),
    reviewedDateVal: document.getElementById("reviewedDateVal"),
    httpStatusVal: document.getElementById("httpStatusVal"),
    elapsedMsVal: document.getElementById("elapsedMsVal"),
    wordCountVal: document.getElementById("wordCountVal"),
    googleVerdictCard: document.getElementById("googleVerdictCard"),
    googleVerdictPill: document.getElementById("googleVerdictPill"),
    googleSecondaryPill: document.getElementById("googleSecondaryPill"),
    googleSummaryText: document.getElementById("googleSummaryText"),
    googleGaugeArc: document.getElementById("googleGaugeArc"),
    googleScoreNum: document.getElementById("googleScoreNum"),
    aiVerdictCard: document.getElementById("aiVerdictCard"),
    aiVerdictPill: document.getElementById("aiVerdictPill"),
    aiSecondaryPill: document.getElementById("aiSecondaryPill"),
    aiSummaryText: document.getElementById("aiSummaryText"),
    aiGaugeArc: document.getElementById("aiGaugeArc"),
    aiScoreNum: document.getElementById("aiScoreNum"),
    scoringMethodNote: document.getElementById("scoringMethodNote"),
    platformSection: document.getElementById("platformSection"),
    platformDisclaimer: document.getElementById("platformDisclaimer"),
    platformHighlight: document.getElementById("platformHighlight"),
    platformGrid: document.getElementById("platformGrid"),
    snapshotNote: document.getElementById("snapshotNote"),
    snapshotGrid: document.getElementById("snapshotGrid"),
    workingWellGrid: document.getElementById("workingWellGrid"),
    holdingBackList: document.getElementById("holdingBackList"),
    priorityFixesList: document.getElementById("priorityFixesList"),
    fixesHeading: document.getElementById("fixesHeading"),
    summaryNoteText: document.getElementById("summaryNoteText"),
    headerPdfBtn: document.getElementById("headerPdfBtn"),
    resultsPdfBtn: document.getElementById("resultsPdfBtn"),
    footerPdfBtn: document.getElementById("footerPdfBtn")
  };

  function getApiEndpoint() {
    const params = new URLSearchParams(window.location.search);
    const override = params.get("api");
    if (override) return override;
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return LOCAL_API_URL;
    }
    return PROD_API_URL;
  }

  function clearChildren(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function showError(message) {
    el.errorBanner.textContent = message;
    el.errorBanner.classList.remove("is-hidden");
  }

  function hideError() {
    el.errorBanner.textContent = "";
    el.errorBanner.classList.add("is-hidden");
  }

  function showNotice(message) {
    el.statusNotice.textContent = message;
    el.statusNotice.classList.remove("is-hidden");
  }

  function hideNotice() {
    el.statusNotice.textContent = "";
    el.statusNotice.classList.add("is-hidden");
  }

  function normalizeDomainInput(value) {
    return String(value || "")
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/\/+$/, "")
      .toLowerCase();
  }

  function sampleChips() {
    return Array.prototype.slice.call(document.querySelectorAll(".sample-chip"));
  }

  function syncClearButton() {
    if (!el.clearUrlBtn) return;
    const hasText = Boolean(String(el.urlInput.value || "").trim());
    el.clearUrlBtn.classList.toggle("is-hidden", !hasText);
  }

  function showUrlPrompt() {
    if (!el.urlPrompt) return;
    el.urlPrompt.classList.remove("is-hidden");
  }

  function hideUrlPrompt() {
    if (!el.urlPrompt) return;
    el.urlPrompt.classList.add("is-hidden");
  }

  function setSelectedSample(domain) {
    const target = normalizeDomainInput(domain);
    sampleChips().forEach((chip) => {
      const sample = normalizeDomainInput(chip.getAttribute("data-sample-url"));
      const selected = Boolean(target) && sample === target;
      chip.classList.toggle("is-selected", selected);
      chip.setAttribute("aria-pressed", selected ? "true" : "false");
    });
  }

  function clearSelectedSamples() {
    setSelectedSample("");
  }

  function syncInputChrome() {
    syncClearButton();
    if (String(el.urlInput.value || "").trim()) {
      hideUrlPrompt();
    }
  }

  function setPreRunPreviewVisible(visible) {
    if (!el.preRunPreview) return;
    el.preRunPreview.classList.toggle("is-hidden", !visible);
  }

  function setLoading(isLoading, domainLabel) {
    el.runAuditBtn.disabled = isLoading;
    const btnLabel = el.runAuditBtn.querySelector(".btn-label");
    if (btnLabel) btnLabel.textContent = isLoading ? "Auditing..." : "Run Audit";
    if (isLoading) {
      el.loadingTitle.textContent = "Running live technical audit for " + domainLabel + "...";
      el.loadingSection.classList.remove("is-hidden");
      setPreRunPreviewVisible(false);
    } else {
      el.loadingSection.classList.add("is-hidden");
    }
  }

  function badgeClassForTone(tone) {
    if (tone === "working") return "badge badge-working";
    if (tone === "warn") return "badge badge-warn";
    return "badge badge-missing";
  }

  function updateGauge(arcEl, numEl, score, tone) {
    const clamped = Math.max(0, Math.min(100, Number(score) || 0));
    const offset = GAUGE_CIRCUMFERENCE * (1 - clamped / 100);
    arcEl.classList.remove("tone-working", "tone-warn", "tone-missing");
    arcEl.classList.add("tone-" + (tone || "working"));
    arcEl.setAttribute("stroke-dasharray", GAUGE_CIRCUMFERENCE.toFixed(2));
    arcEl.setAttribute("stroke-dashoffset", offset.toFixed(2));
    numEl.textContent = String(clamped);
  }

  function renderSnapshot(items) {
    clearChildren(el.snapshotGrid);
    const filtered = activeFilter === "all" ? items : items.filter((item) => item.category === activeFilter);
    for (const item of filtered) {
      const card = document.createElement("article");
      card.className = "snapshot-card";

      const top = document.createElement("div");
      top.className = "snapshot-top";

      const title = document.createElement("h3");
      title.className = "snapshot-title";
      title.textContent = item.title;

      const badge = document.createElement("span");
      badge.className = badgeClassForTone(item.status);
      badge.textContent = item.badge;

      top.appendChild(title);
      top.appendChild(badge);

      const detail = document.createElement("p");
      detail.className = "snapshot-detail";
      detail.textContent = item.detail;

      card.appendChild(top);
      card.appendChild(detail);
      if (item.why) {
        const whyEl = document.createElement("p");
        whyEl.className = "card-points";
        whyEl.textContent = "Why it matters: " + item.why;
        card.appendChild(whyEl);
      }
      const googlePoints = typeof item.googlePoints === "number"
        ? item.googlePoints
        : (item.points && item.points.google && typeof item.points.google.earned === "number" ? item.points.google.earned : null);
      const aiPoints = typeof item.aiPoints === "number"
        ? item.aiPoints
        : (item.points && item.points.ai && typeof item.points.ai.earned === "number" ? item.points.ai.earned : null);
      const googleMax = typeof item.googleMax === "number"
        ? item.googleMax
        : (item.points && item.points.google ? item.points.google.possible : 0);
      const aiMax = typeof item.aiMax === "number"
        ? item.aiMax
        : (item.points && item.points.ai ? item.points.ai.possible : 0);
      if (typeof googlePoints === "number" && typeof aiPoints === "number") {
        const points = document.createElement("p");
        points.className = "snapshot-points";
        points.textContent =
          "Google " + googlePoints + "/" + (googleMax || 0) +
          "  ·  AI " + aiPoints + "/" + (aiMax || 0);
        card.appendChild(points);
      }
      el.snapshotGrid.appendChild(card);
    }
  }

  function renderWorkingWell(items) {
    clearChildren(el.workingWellGrid);
    for (const item of items) {
      const card = document.createElement("article");
      card.className = "working-card";

      const check = document.createElement("span");
      check.className = "check-circle";
      check.setAttribute("aria-hidden", "true");
      check.textContent = "✓";

      const p = document.createElement("p");
      const strong = document.createElement("strong");
      strong.textContent = item.title + " ";
      p.appendChild(strong);
      p.appendChild(document.createTextNode(item.detail));

      card.appendChild(check);
      card.appendChild(p);
      el.workingWellGrid.appendChild(card);
    }
  }

  function renderHoldingBack(items) {
    clearChildren(el.holdingBackList);
    items.forEach((item, idx) => {
      const card = document.createElement("article");
      card.className = "issue-card";

      const num = document.createElement("span");
      num.className = "issue-num";
      num.textContent = String(idx + 1);

      const body = document.createElement("div");
      body.className = "card-body";

      const heading = document.createElement("h3");
      heading.className = "card-heading";
      heading.textContent = item.title;

      const desc = document.createElement("p");
      desc.className = "card-desc";
      desc.textContent = item.detail;

      body.appendChild(heading);
      body.appendChild(desc);
      card.appendChild(num);
      card.appendChild(body);
      el.holdingBackList.appendChild(card);
    });
  }

  function priorityFixesHeading(n) {
    const count = Number(n) || 0;
    if (count === 0) return "Priority Fixes";
    if (count === 1) return "Top Priority Fix";
    return "Top " + count + " Priority Fixes";
  }

  function platformReadinessText(item) {
    if (!item) return "";
    if (item.summary) return item.summary;
    if (item.note) return item.note;
    if (Array.isArray(item.signals) && item.signals.length) {
      return item.signals.map((signal) => signal.detail || signal.label).filter(Boolean).slice(0, 3).join(". ");
    }
    return "";
  }

  function platformCrawlerText(item) {
    if (!item) return "";
    if (Array.isArray(item.crawlers) && item.crawlers.length) return item.crawlers.join(", ");
    if (Array.isArray(item.signals) && item.signals.length) {
      return item.signals
        .map((signal) => {
          const match = /^Crawler access \((.+)\)$/.exec(String(signal.label || ""));
          return match ? match[1] : "";
        })
        .filter(Boolean)
        .slice(0, 2)
        .join(", ");
    }
    return "";
  }

  function renderPlatforms(report) {
    const readiness = report && report.platformReadiness;
    if (!el.platformSection || !readiness || !Array.isArray(readiness.platforms) || readiness.platforms.length === 0) {
      if (el.platformSection) el.platformSection.classList.add("is-hidden");
      return;
    }
    el.platformSection.classList.remove("is-hidden");
    if (el.platformDisclaimer) {
      el.platformDisclaimer.textContent = readiness.note || readiness.disclaimer ||
        "These scores measure technical readiness for each platform's crawlers and signals, not live search rankings.";
    }
    clearChildren(el.platformHighlight);
    const platforms = readiness.platforms;
    const sorted = platforms.slice().sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
    const topItem = sorted[0];
    const bottomItem = sorted[sorted.length - 1];
    const tied = Boolean(readiness.allEqual || readiness.tied || (topItem && bottomItem && topItem.score === bottomItem.score));
    const bestNames = Array.isArray(readiness.bestPrepared) && readiness.bestPrepared.length
      ? readiness.bestPrepared.join(", ")
      : (readiness.bestPrepared && readiness.bestPrepared.name) || (topItem && topItem.name) || "";
    const gapNames = Array.isArray(readiness.biggestGap) && readiness.biggestGap.length
      ? readiness.biggestGap.join(", ")
      : (readiness.biggestGap && readiness.biggestGap.name) || (bottomItem && bottomItem.name) || "";

    const bestCard = document.createElement("article");
    bestCard.className = "platform-callout";
    const gapCard = document.createElement("article");
    gapCard.className = "platform-callout";
    if (tied) {
      const bestTitle = document.createElement("strong");
      bestTitle.textContent = "Best prepared";
      const bestText = document.createElement("p");
      bestText.textContent = "All four platforms scored " + topItem.score + "/100 on this run.";
      bestCard.appendChild(bestTitle);
      bestCard.appendChild(bestText);
      const gapTitle = document.createElement("strong");
      gapTitle.textContent = "Biggest gap";
      const gapText = document.createElement("p");
      gapText.textContent = "No single platform lagged behind the others on crawler access or page signals.";
      gapCard.appendChild(gapTitle);
      gapCard.appendChild(gapText);
    } else {
      const bestTitle = document.createElement("strong");
      bestTitle.textContent = "Best prepared: " + bestNames;
      const bestText = document.createElement("p");
      bestText.textContent = bestNames + " scored " + topItem.score + "/100. " + platformReadinessText(topItem);
      bestCard.appendChild(bestTitle);
      bestCard.appendChild(bestText);
      const gapTitle = document.createElement("strong");
      gapTitle.textContent = "Biggest gap: " + gapNames;
      const gapText = document.createElement("p");
      gapText.textContent = gapNames + " scored " + bottomItem.score + "/100. " + platformReadinessText(bottomItem);
      gapCard.appendChild(gapTitle);
      gapCard.appendChild(gapText);
    }
    el.platformHighlight.appendChild(bestCard);
    el.platformHighlight.appendChild(gapCard);

    clearChildren(el.platformGrid);
    for (const item of platforms) {
      const card = document.createElement("article");
      card.className = "platform-card";
      const kicker = document.createElement("p");
      kicker.className = "platform-kicker";
      kicker.textContent = platformCrawlerText(item);
      const title = document.createElement("h3");
      title.textContent = item.name;
      const score = document.createElement("p");
      score.className = "platform-score";
      score.textContent = String(item.score) + " / 100";
      const note = document.createElement("p");
      note.textContent = platformReadinessText(item);
      card.appendChild(kicker);
      card.appendChild(title);
      card.appendChild(score);
      card.appendChild(note);
      el.platformGrid.appendChild(card);
    }
  }

  function renderPriorityFixes(items) {
    const fixes = (items || []).slice().sort((a, b) => (Number(b.pointsLost) || 0) - (Number(a.pointsLost) || 0));
    if (el.fixesHeading) {
      el.fixesHeading.textContent = priorityFixesHeading(fixes.length);
    }
    clearChildren(el.priorityFixesList);
    fixes.forEach((item, idx) => {
      const card = document.createElement("article");
      card.className = "fix-card";

      const num = document.createElement("span");
      num.className = "fix-num";
      num.textContent = String(idx + 1);

      const body = document.createElement("div");
      body.className = "card-body";

      const topRow = document.createElement("div");
      topRow.className = "card-top-row";

      const heading = document.createElement("h3");
      heading.className = "card-heading";
      heading.textContent = item.title;

      const pill = document.createElement("span");
      const isHigh = String(item.impact || "").toUpperCase().includes("HIGH");
      pill.className = isHigh ? "badge badge-missing" : "badge badge-warn";
      pill.textContent = typeof item.pointsLost === "number"
        ? item.pointsLost + " PTS LOST"
        : (item.impact || "MEDIUM IMPACT");

      topRow.appendChild(heading);
      topRow.appendChild(pill);

      const desc = document.createElement("p");
      desc.className = "card-desc";
      desc.textContent = item.detail;

      body.appendChild(topRow);
      body.appendChild(desc);
      card.appendChild(num);
      card.appendChild(body);
      el.priorityFixesList.appendChild(card);
    });
  }

  function renderReport(report) {
    currentReport = report;
    setPreRunPreviewVisible(false);
    el.resultsRoot.classList.remove("is-hidden");
    el.headerPdfBtn.disabled = false;
    el.headerPdfBtn.classList.remove("is-hidden");

    el.auditedUrlLink.textContent = report.auditedUrl || report.domain;
    el.auditedUrlLink.href = report.auditedUrl || ("https://" + report.domain);
    if (el.siteTypeVal) el.siteTypeVal.textContent = report.siteType === "company" ? "Company / Product" : "Personal / Career";
    el.reviewedDateVal.textContent = report.reviewedDate || "";
    el.httpStatusVal.textContent = report.metrics && report.metrics.httpStatus ? String(report.metrics.httpStatus) : "200";
    el.elapsedMsVal.textContent = report.metrics && report.metrics.elapsedMs ? report.metrics.elapsedMs + " ms" : "N/A";
    el.wordCountVal.textContent = report.metrics && typeof report.metrics.wordCount === "number" ? String(report.metrics.wordCount) : "0";

    const gTone = (report.googleVerdict && report.googleVerdict.tone) || "working";
    const aTone = (report.aiVerdict && report.aiVerdict.tone) || "working";

    el.googleVerdictCard.classList.remove("tone-working", "tone-warn", "tone-missing");
    el.googleVerdictCard.classList.add("tone-" + gTone);
    el.googleVerdictPill.className = badgeClassForTone(gTone);
    el.googleVerdictPill.textContent = (report.googleVerdict && report.googleVerdict.label) || "Reviewed";
    el.googleSecondaryPill.textContent = (report.googleVerdict && report.googleVerdict.secondary) || "";
    el.googleSummaryText.textContent = report.googleSummary || "";
    updateGauge(el.googleGaugeArc, el.googleScoreNum, report.googleSeoScore, gTone);

    el.aiVerdictCard.classList.remove("tone-working", "tone-warn", "tone-missing");
    el.aiVerdictCard.classList.add("tone-" + aTone);
    el.aiVerdictPill.className = badgeClassForTone(aTone);
    el.aiVerdictPill.textContent = (report.aiVerdict && report.aiVerdict.label) || "Reviewed";
    el.aiSecondaryPill.textContent = (report.aiVerdict && report.aiVerdict.secondary) || "";
    el.aiSummaryText.textContent = report.aiSummary || "";
    updateGauge(el.aiGaugeArc, el.aiScoreNum, report.aiSearchScore, aTone);

    if (el.scoringMethodNote) {
      el.scoringMethodNote.textContent =
        "Google earned " + report.googleSeoScore + " out of 100. AI earned " + report.aiSearchScore + " out of 100.";
      el.scoringMethodNote.classList.remove("is-hidden");
    }
    if (el.snapshotNote) {
      el.snapshotNote.textContent = (report.snapshot && report.snapshot.length >= 18)
        ? "Each card shows the exact Google points and AI points earned on this run."
        : "Live technical checks across crawl files, HTML delivery, structured data, and routing.";
    }

    renderPlatforms(report);
    renderSnapshot(report.snapshot || []);
    renderWorkingWell(report.workingWell || []);
    renderHoldingBack(report.holdingBack || []);
    renderPriorityFixes(report.priorityFixes || []);
    el.summaryNoteText.textContent = report.summaryNote || "";
  }

  async function runAuditForInput(rawUrl) {
    const cleaned = String(rawUrl || "").trim();
    if (!cleaned) {
      hideError();
      showUrlPrompt();
      el.urlInput.focus();
      return;
    }

    hideError();
    hideNotice();
    hideUrlPrompt();
    setSelectedSample(cleaned);
    setLoading(true, cleaned.replace(/^https?:\/\//i, ""));

    const endpoint = getApiEndpoint();
    try {
      const response = await fetch(endpoint + "?url=" + encodeURIComponent(cleaned), {
        method: "GET",
        headers: { Accept: "application/json" }
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data || data.error) {
        throw new Error((data && data.error) || "The audit service returned an error (" + response.status + ").");
      }
      renderReport(data);
    } catch (err) {
      const isNetworkFailure =
        err instanceof TypeError ||
        /Failed to fetch|NetworkError|Load failed/i.test(String(err && err.message ? err.message : ""));
      if (isNetworkFailure) {
        showNotice("Showing sample report for romeenkhakzad.com while the live audit worker is offline.");
        renderReport(FALLBACK_SAMPLE);
      } else {
        showError(String(err && err.message ? err.message : err));
        if (!currentReport) setPreRunPreviewVisible(true);
      }
    } finally {
      setLoading(false, cleaned);
    }
  }

  /* =========================================================================
     2 Page Vector Executive PDF Generator (jsPDF)
     Modeled on the 2 page executive audit layout in Deep Forest Emerald,
     Warm Alabaster, and Warm Terracotta.
     ========================================================================= */
  function tonePalette(tone) {
    if (tone === "working") {
      return { bg: [231, 245, 238], ink: [15, 91, 62], border: [184, 222, 201], accent: [15, 91, 62] };
    }
    if (tone === "warn") {
      return { bg: [253, 243, 223], ink: [146, 84, 8], border: [239, 210, 152], accent: [199, 119, 16] };
    }
    return { bg: [253, 236, 235], ink: [163, 40, 40], border: [241, 190, 188], accent: [163, 40, 40] };
  }

  function sanitizePdfText(str) {
    return String(str || "")
      .replace(/[\u2014\u2013]/g, " ")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\s+/g, " ")
      .trim();
  }

  function drawSectionHeader(doc, title, x, y) {
    doc.setFillColor(200, 90, 50);
    doc.roundedRect(x, y - 11, 3.5, 13, 1.5, 1.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(15, 61, 46);
    doc.text(sanitizePdfText(title), x + 10, y);
  }

  function drawPill(doc, label, x, y, palette) {
    const text = sanitizePdfText(label).toUpperCase();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    const textW = doc.getTextWidth(text);
    const pillW = textW + 14;
    const pillH = 15;
    doc.setFillColor(palette.bg[0], palette.bg[1], palette.bg[2]);
    doc.setDrawColor(palette.border[0], palette.border[1], palette.border[2]);
    doc.setLineWidth(0.6);
    doc.roundedRect(x, y, pillW, pillH, 7.5, 7.5, "FD");
    doc.setTextColor(palette.ink[0], palette.ink[1], palette.ink[2]);
    doc.text(text, x + 7, y + 10.2);
    return pillW;
  }

  function drawFooter(doc, pageNum, domain) {
    const pageW = 612;
    const margin = 40;
    doc.setDrawColor(229, 223, 213);
    doc.setLineWidth(0.8);
    doc.line(margin, 754, pageW - margin, 754);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(108, 122, 115);
    const leftText =
      pageNum === 1
        ? sanitizePdfText(domain + " Search & AI Audit  |  romeenkhakzad.com")
        : "Built by Romeen Khakzad  |  romeenkhakzad.com";
    doc.text(leftText, margin, 769);
    doc.text("Page " + pageNum, pageW - margin, 769, { align: "right" });
  }

  function downloadPdfReport() {
    if (!currentReport) return;
    if (!window.jspdf || !window.jspdf.jsPDF) {
      showError("PDF generator did not load. Please refresh the page and try again.");
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter" });
    const pageW = 612;
    const margin = 40;
    const contentW = pageW - margin * 2;
    const r = currentReport;

    // ===================== PAGE 1 =====================
    // Header Banner
    doc.setFillColor(15, 61, 46);
    doc.rect(0, 0, pageW, 118, "F");
    doc.setFillColor(200, 90, 50);
    doc.rect(0, 118, pageW, 3.5, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(235, 191, 169);
    doc.text("WEBSITE SEARCH REVIEW", margin, 29);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(19.5);
    doc.setTextColor(255, 255, 255);
    doc.text(sanitizePdfText(r.domain + ": Google SEO & AI Search Audit"), margin, 53);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(220, 234, 227);
    const introLines = doc.splitTextToSize(
      sanitizePdfText(
        "A clear look at how Google and AI assistants read " + r.domain + ", with practical wins to unlock more visibility."
      ),
      contentW
    );
    doc.text(introLines.slice(0, 2), margin, 71);

    doc.setFontSize(8.8);
    doc.setTextColor(196, 217, 207);
    const metaLine = sanitizePdfText(
      "Site: " + (r.auditedUrl || r.domain) + "   |   Reviewed: " + (r.reviewedDate || "") + "   |   Tool: romeenkhakzad.com"
    );
    doc.text(metaLine, margin, 102);

    // Overall Verdict
    drawSectionHeader(doc, "Overall Verdict", margin, 146);

    const colGap = 14;
    const halfW = (contentW - colGap) / 2;
    const verdictY = 156;
    const verdictH = 104;

    const verdicts = [
      {
        kicker: "TRADITIONAL SEARCH",
        title: "Google SEO",
        score: r.googleSeoScore,
        verdict: r.googleVerdict || { label: "Reviewed", tone: "working", secondary: "" },
        summary: r.googleSummary || ""
      },
      {
        kicker: "CHATGPT, CLAUDE, PERPLEXITY",
        title: "AI / LLM Search",
        score: r.aiSearchScore,
        verdict: r.aiVerdict || { label: "Reviewed", tone: "working", secondary: "" },
        summary: r.aiSummary || ""
      }
    ];

    verdicts.forEach((v, idx) => {
      const vx = margin + idx * (halfW + colGap);
      const pal = tonePalette(v.verdict.tone);

      doc.setFillColor(250, 249, 246);
      doc.setDrawColor(229, 223, 213);
      doc.setLineWidth(0.9);
      doc.roundedRect(vx, verdictY, halfW, verdictH, 8, 8, "FD");

      // Left accent stripe
      doc.setFillColor(pal.accent[0], pal.accent[1], pal.accent[2]);
      doc.roundedRect(vx, verdictY, 4.5, verdictH, 2, 2, "F");

      // Score box on top right
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(pal.border[0], pal.border[1], pal.border[2]);
      doc.roundedRect(vx + halfW - 64, verdictY + 11, 52, 34, 6, 6, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.setTextColor(15, 61, 46);
      doc.text(String(v.score), vx + halfW - 38, verdictY + 28, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(108, 122, 115);
      doc.text("OUT OF 100", vx + halfW - 38, verdictY + 39, { align: "center" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(108, 122, 115);
      doc.text(v.kicker, vx + 14, verdictY + 18);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(13.5);
      doc.setTextColor(15, 61, 46);
      doc.text(v.title, vx + 14, verdictY + 34);

      const pillW = drawPill(doc, v.verdict.label, vx + 14, verdictY + 42, pal);
      if (v.verdict.secondary) {
        drawPill(doc, v.verdict.secondary, vx + 14 + pillW + 6, verdictY + 42, {
          bg: [240, 236, 227],
          ink: [72, 86, 79],
          border: [229, 223, 213]
        });
      }

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.7);
      doc.setTextColor(72, 86, 79);
      const sumLines = doc.splitTextToSize(sanitizePdfText(v.summary), halfW - 26);
      doc.text(sumLines.slice(0, 3), vx + 14, verdictY + 70);
    });

    // Quick Technical Snapshot (8 cards)
    drawSectionHeader(doc, "Quick Technical Snapshot", margin, 286);

    const snapYStart = 296;
    const snapCardH = 71;
    const snapRowGap = 9;
    const snapItems = (r.snapshot || []).slice(0, 8);

    snapItems.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const sx = margin + col * (halfW + colGap);
      const sy = snapYStart + row * (snapCardH + snapRowGap);
      const pal = tonePalette(item.status);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(229, 223, 213);
      doc.setLineWidth(0.8);
      doc.roundedRect(sx, sy, halfW, snapCardH, 7, 7, "FD");

      // Status pill top right
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.2);
      const badgeText = sanitizePdfText(item.badge).toUpperCase();
      const pillW = doc.getTextWidth(badgeText) + 14;
      drawPill(doc, badgeText, sx + halfW - pillW - 10, sy + 9, pal);

      // Card title
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.6);
      doc.setTextColor(23, 33, 28);
      const titleMaxW = halfW - pillW - 24;
      const titleLines = doc.splitTextToSize(sanitizePdfText(item.title), titleMaxW);
      doc.text(titleLines[0] || "", sx + 11, sy + 19.5);

      // Detail text
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.3);
      doc.setTextColor(72, 86, 79);
      const detailLines = doc.splitTextToSize(sanitizePdfText(item.detail), halfW - 22);
      doc.text(detailLines.slice(0, 3), sx + 11, sy + 35);
    });

    // What Is Working Well
    const wellHeaderY = 635;
    drawSectionHeader(doc, "What Is Working Well", margin, wellHeaderY);

    const wellItems = (r.workingWell || []).slice(0, 4);
    const wellYStart = wellHeaderY + 10;
    const wellCardH = 44;
    const wellRowGap = 8;

    wellItems.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const wx = margin + col * (halfW + colGap);
      const wy = wellYStart + row * (wellCardH + wellRowGap);

      doc.setFillColor(233, 243, 238);
      doc.setDrawColor(195, 223, 209);
      doc.setLineWidth(0.8);
      doc.roundedRect(wx, wy, halfW, wellCardH, 7, 7, "FD");

      // Emerald checkmark badge
      doc.setFillColor(15, 91, 62);
      doc.circle(wx + 16, wy + 16, 7, "F");
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(1.3);
      doc.line(wx + 13, wy + 16.2, wx + 15.2, wy + 18.4);
      doc.line(wx + 15.2, wy + 18.4, wx + 19.3, wy + 13.7);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.6);
      doc.setTextColor(15, 61, 46);
      doc.text(sanitizePdfText(item.title), wx + 29, wy + 15.5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.1);
      doc.setTextColor(44, 62, 54);
      const wLines = doc.splitTextToSize(sanitizePdfText(item.detail), halfW - 39);
      doc.text(wLines.slice(0, 2), wx + 29, wy + 27);
    });

    drawFooter(doc, 1, r.domain);

    // ===================== PAGE 2 =====================
    doc.addPage("letter", "portrait");

    // Compact Top Bar
    doc.setFillColor(15, 61, 46);
    doc.rect(0, 0, pageW, 46, "F");
    doc.setFillColor(200, 90, 50);
    doc.rect(0, 46, pageW, 3, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(255, 255, 255);
    doc.text(sanitizePdfText(r.domain + ": Google SEO & AI Search Audit"), margin, 28);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(208, 226, 217);
    doc.text("Findings & Roadmap", pageW - margin, 28, { align: "right" });

    // What Is Holding the Site Back
    let cursorY = 76;
    drawSectionHeader(doc, "What Is Holding the Site Back", margin, cursorY);
    cursorY += 12;

    const issues = (r.holdingBack || []).slice(0, 5);
    issues.forEach((item, idx) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.6);
      const lines = doc.splitTextToSize(sanitizePdfText(item.detail), contentW - 58).slice(0, 2);
      const cardH = Math.max(44, 28 + lines.length * 11.5);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(229, 223, 213);
      doc.setLineWidth(0.8);
      doc.roundedRect(margin, cursorY, contentW, cardH, 7, 7, "FD");

      // Numbered terracotta square
      doc.setFillColor(251, 236, 230);
      doc.setDrawColor(240, 198, 182);
      doc.roundedRect(margin + 11, cursorY + 11, 22, 22, 5, 5, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(166, 70, 35);
      doc.text(String(idx + 1), margin + 22, cursorY + 25.5, { align: "center" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.8);
      doc.setTextColor(23, 33, 28);
      doc.text(sanitizePdfText(item.title), margin + 44, cursorY + 19);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.6);
      doc.setTextColor(72, 86, 79);
      doc.text(lines, margin + 44, cursorY + 33);

      cursorY += cardH + 8;
    });

    const fixes = (r.priorityFixes || []).slice().sort((a, b) => (Number(b.pointsLost) || 0) - (Number(a.pointsLost) || 0)).slice(0, 5);
    cursorY += 14;
    drawSectionHeader(doc, priorityFixesHeading(fixes.length), margin, cursorY);
    cursorY += 12;
    let pdfPage = 2;
    fixes.forEach((item, idx) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.6);
      const detailText = item.detail || "";
      const changeText = item.change && !detailText.includes(item.change) ? "What to change: " + item.change : "";
      const fixText = [detailText, changeText].filter(Boolean).join(" ");
      const lines = doc.splitTextToSize(sanitizePdfText(fixText), contentW - 62);
      const cardH = Math.max(48, 31 + lines.length * 11.5);
      if (cursorY + cardH > 740) {
        drawFooter(doc, pdfPage, r.domain);
        doc.addPage("letter", "portrait");
        pdfPage += 1;
        cursorY = 48;
      }

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(229, 223, 213);
      doc.setLineWidth(0.8);
      doc.roundedRect(margin, cursorY, contentW, cardH, 7, 7, "FD");

      // Forest emerald circle badge
      doc.setFillColor(15, 61, 46);
      doc.circle(margin + 23, cursorY + 23, 11.5, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(255, 255, 255);
      doc.text(String(idx + 1), margin + 23, cursorY + 26.5, { align: "center" });

      // Impact pill top right
      const isHigh = String(item.impact || "").toUpperCase().includes("HIGH");
      const impactPal = isHigh ? tonePalette("missing") : tonePalette("warn");
      const impactLabel = sanitizePdfText(item.impact || "MEDIUM IMPACT").toUpperCase();
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      const impW = doc.getTextWidth(impactLabel) + 14;
      drawPill(doc, impactLabel, margin + contentW - impW - 12, cursorY + 10, impactPal);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.8);
      doc.setTextColor(23, 33, 28);
      doc.text(sanitizePdfText(item.title), margin + 45, cursorY + 21);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.6);
      doc.setTextColor(72, 86, 79);
      doc.text(lines, margin + 45, cursorY + 35);

      cursorY += cardH + 8;
    });

    // Summary Callout Box
    const summaryText = sanitizePdfText(r.summaryNote || "");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.2);
    const summaryLines = doc.splitTextToSize(summaryText, contentW - 34).slice(0, 4);
    const summaryH = Math.max(50, 24 + summaryLines.length * 13);
    if (cursorY + 10 + summaryH > 740) {
      drawFooter(doc, pdfPage, r.domain);
      doc.addPage("letter", "portrait");
      pdfPage += 1;
      cursorY = 48;
    }
    const summaryY = cursorY + 10;

    doc.setFillColor(233, 243, 238);
    doc.setDrawColor(195, 223, 209);
    doc.setLineWidth(0.9);
    doc.roundedRect(margin, summaryY, contentW, summaryH, 8, 8, "FD");
    doc.setFillColor(15, 61, 46);
    doc.roundedRect(margin, summaryY, 4.5, summaryH, 2, 2, "F");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.2);
    doc.setTextColor(23, 33, 28);
    doc.text(summaryLines, margin + 18, summaryY + 20);

    drawFooter(doc, pdfPage, r.domain);

    const safeDomain = String(r.domain || "website")
      .toLowerCase()
      .replace(/[^a-z0-9.-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    doc.save(safeDomain + "-seo-ai-audit.pdf");
  }

  // Event listeners
  el.form.addEventListener("submit", (event) => {
    event.preventDefault();
    runAuditForInput(el.urlInput.value);
  });

  el.urlInput.addEventListener("input", () => {
    syncInputChrome();
    clearSelectedSamples();
  });

  if (el.clearUrlBtn) {
    el.clearUrlBtn.addEventListener("click", () => {
      el.urlInput.value = "";
      syncClearButton();
      clearSelectedSamples();
      hideUrlPrompt();
      hideError();
      el.urlInput.focus();
    });
  }

  sampleChips().forEach((chip) => {
    chip.addEventListener("click", () => {
      const sampleUrl = chip.getAttribute("data-sample-url");
      if (!sampleUrl) return;
      el.urlInput.value = sampleUrl;
      syncClearButton();
      hideUrlPrompt();
      setSelectedSample(sampleUrl);
      runAuditForInput(sampleUrl);
    });
  });

  document.querySelectorAll(".filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      const filter = pill.getAttribute("data-filter") || "all";
      activeFilter = filter;
      document.querySelectorAll(".filter-pill").forEach((btn) => {
        const isCurrent = btn === pill;
        btn.classList.toggle("is-active", isCurrent);
        btn.setAttribute("aria-selected", isCurrent ? "true" : "false");
      });
      if (currentReport) {
        renderSnapshot(currentReport.snapshot || []);
      }
    });
  });

  [el.headerPdfBtn, el.resultsPdfBtn, el.footerPdfBtn].forEach((btn) => {
    if (btn) btn.addEventListener("click", downloadPdfReport);
  });

  const initialParams = new URLSearchParams(window.location.search);
  const initialUrl = String(initialParams.get("url") || "").trim();
  if (initialUrl) {
    setPreRunPreviewVisible(false);
    el.urlInput.value = initialUrl.replace(/^https?:\/\//i, "");
    syncClearButton();
    setSelectedSample(el.urlInput.value);
    runAuditForInput(el.urlInput.value);
  } else {
    el.urlInput.value = "";
    syncClearButton();
    clearSelectedSamples();
    hideUrlPrompt();
  }
})();
