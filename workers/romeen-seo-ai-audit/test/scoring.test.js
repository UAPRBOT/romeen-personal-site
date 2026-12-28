import test from "node:test";
import assert from "node:assert/strict";
import {
  CHECK_DEFS,
  SEARCH_AI_BOTS,
  TRAINING_BOTS,
  analyzeEntities,
  buildReportFromSignals,
  extractStructuredData,
  parseHtmlDocument,
  parseRobotsTxt,
  parseSitemapXml,
  resolveCanonical,
  scoreChecks,
  scorePlatforms,
  scoringWeights,
  sumCheckScores
} from "../audit-engine.js";

function baseHtml(overrides = {}) {
  return {
    title: "Acme Leadership Advisory for operators",
    metaDescription: "Acme helps operators build durable companies with clear offers and public pages.",
    viewport: "width=device-width, initial-scale=1",
    robotsMeta: "",
    noindex: false,
    canonical: { href: "https://acme.example/", absolute: "https://acme.example/", hostMatches: true, isRelative: false },
    markdownAlternate: true,
    favicon: "/favicon.ico",
    htmlLang: "en",
    ogTitle: "Acme",
    ogDescription: "Acme helps operators",
    ogImage: "https://acme.example/og.png",
    twitterCard: "summary_large_image",
    h1Count: 1,
    h1First: "Acme Leadership Advisory",
    h2Count: 3,
    h3Count: 2,
    hasTime: true,
    imgTotal: 1,
    imgWithAlt: 1,
    wordCount: 220,
    isJsShell: false,
    loginWall: false,
    pageSoft404: false,
    visibleFaq: true,
    structuredData: {
      blockCount: 1,
      validBlocks: 1,
      types: ["WebSite", "Organization", "FAQPage"],
      hasMicrodata: false,
      nodes: []
    },
    entities: {
      subject: "organization",
      hasOrganization: true,
      hasPrimaryPerson: false,
      founderOnlyPerson: true,
      primaryName: "Acme",
      sameAs: ["https://www.linkedin.com/company/acme"],
      knowsAbout: [],
      jobTitle: "",
      dateModified: "2026-12-01",
      hasFaq: true,
      hasQa: false
    },
    ...overrides
  };
}

function perfectSignals(overrides = {}) {
  const crawlers = {
    Googlebot: "allowed",
    "OAI-SearchBot": "allowed",
    GPTBot: "allowed",
    PerplexityBot: "allowed",
    ClaudeBot: "allowed",
    "Claude-SearchBot": "allowed",
    "Google-Extended": "allowed"
  };
  return {
    domain: "acme.example",
    auditedUrl: "https://acme.example/",
    httpStatus: 200,
    elapsedMs: 40,
    htmlBytes: 12000,
    httpsWorking: true,
    html: baseHtml(),
    robots: {
      exists: true,
      missing: false,
      soft404: false,
      sitemaps: ["https://acme.example/sitemap.xml"],
      crawlers,
      blockedAiBots: [],
      blockedSearchBots: [],
      blockedTrainingBots: [],
      googleBlocked: false,
      allowedByDefault: false
    },
    sitemap: { exists: true, soft404: false, urlCount: 8, isIndex: false, lastmodCount: 8 },
    llms: { exists: true, soft404: false, wordCount: 180 },
    llmsFull: { exists: true, soft404: false, wordCount: 640 },
    markdownMirror: true,
    httpUpgradesToHttps: true,
    altRedirectStatus: "ok",
    true404: true,
    soft404: false,
    ...overrides
  };
}

test("18 check weights add to 100 Google and 100 AI", () => {
  const weights = scoringWeights();
  assert.equal(CHECK_DEFS.length, 18);
  assert.equal(weights.google, 100);
  assert.equal(weights.ai, 100);
});

test("perfect fixture scores 100 and 100 with no hidden cap", () => {
  const report = buildReportFromSignals(perfectSignals());
  assert.equal(report.snapshot.length, 18);
  assert.equal(report.googleSeoScore, 100);
  assert.equal(report.aiSearchScore, 100);
  const totals = sumCheckScores(report.snapshot);
  assert.equal(totals.google, report.googleSeoScore);
  assert.equal(totals.ai, report.aiSearchScore);
  for (const check of report.snapshot) {
    assert.equal(check.googlePoints + (check.googleMax - check.googlePoints), check.googleMax);
    assert.ok(check.googlePoints <= check.googleMax);
    assert.ok(check.aiPoints <= check.aiMax);
  }
});

test("priority fixes sort by points lost", () => {
  const signals = perfectSignals({
    html: baseHtml({
      title: "",
      metaDescription: "",
      isJsShell: true,
      wordCount: 8,
      structuredData: { blockCount: 0, validBlocks: 0, types: [], hasMicrodata: false, nodes: [] },
      entities: {
        subject: "unknown",
        hasOrganization: false,
        hasPrimaryPerson: false,
        founderOnlyPerson: false,
        primaryName: "",
        sameAs: [],
        knowsAbout: [],
        jobTitle: "",
        dateModified: "",
        hasFaq: false,
        hasQa: false
      }
    }),
    llms: { exists: false, wordCount: 0 },
    llmsFull: { exists: false, wordCount: 0 }
  });
  const report = buildReportFromSignals(signals);
  const lost = report.priorityFixes.map((item) => item.pointsLost);
  const sorted = lost.slice().sort((a, b) => b - a);
  assert.deepEqual(lost, sorted);
  assert.ok(report.googleSeoScore < 100);
  assert.equal(sumCheckScores(report.snapshot).google, report.googleSeoScore);
});

test("missing robots.txt counts as allowed by default", () => {
  const robots = parseRobotsTxt("", "text/plain", 404, "/");
  assert.equal(robots.exists, false);
  assert.equal(robots.allowedByDefault, true);
  assert.equal(robots.crawlers.Googlebot, "allowed");
  assert.equal(robots.crawlers["OAI-SearchBot"], "allowed");
  assert.equal(robots.crawlers.GPTBot, "allowed");
  assert.equal(robots.crawlers.PerplexityBot, "allowed");
  assert.equal(robots.crawlers.ClaudeBot, "allowed");
  assert.equal(robots.crawlers["Claude-SearchBot"], "allowed");
  assert.equal(robots.crawlers["Google-Extended"], "allowed");
  const checks = scoreChecks(perfectSignals({ robots }));
  const google = checks.find((item) => item.id === "robots-google");
  const ai = checks.find((item) => item.id === "robots-ai");
  assert.equal(google.googlePoints, google.googleMax);
  assert.equal(ai.aiPoints, ai.aiMax);
});

test("bot-specific robots.txt overrides beat the wildcard group", () => {
  const txt = [
    "User-agent: *",
    "Allow: /",
    "",
    "User-agent: GPTBot",
    "Disallow: /",
    "",
    "User-agent: ClaudeBot",
    "Disallow: /",
    "",
    "User-agent: Google-Extended",
    "Disallow: /"
  ].join("\n");
  const robots = parseRobotsTxt(txt, "text/plain", 200, "/");
  assert.equal(robots.crawlers.Googlebot, "allowed");
  assert.equal(robots.crawlers["OAI-SearchBot"], "allowed");
  assert.equal(robots.crawlers.PerplexityBot, "allowed");
  assert.equal(robots.crawlers.GPTBot, "blocked");
  assert.equal(robots.crawlers.ClaudeBot, "blocked");
  assert.equal(robots.crawlers["Google-Extended"], "blocked");
  assert.equal(robots.crawlers["Claude-SearchBot"], "allowed");
});

test("nested @graph JSON-LD is parsed, including sameAs, knowsAbout, jobTitle, and FAQPage", () => {
  const html = `<!doctype html><html lang="en"><head>
    <title>Jane Doe Advisory</title>
    <meta name="description" content="Jane Doe advises operators on durable growth and public communication.">
    <link rel="canonical" href="/about">
    <script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebSite", name: "Jane Doe" },
        {
          "@type": "Person",
          name: "Jane Doe",
          jobTitle: "Advisor",
          sameAs: ["https://www.linkedin.com/in/janedoe"],
          knowsAbout: ["operations", "pricing"],
          dateModified: "2026-11-02"
        },
        { "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: "Who is Jane Doe?" }] }
      ]
    })}</script>
  </head><body><h1>Jane Doe</h1><h2>FAQ</h2><p>Jane Doe advises operators on durable growth and public communication with enough words to be readable by crawlers on this page today.</p></body></html>`;
  const structured = extractStructuredData(html);
  assert.ok(structured.types.includes("Person"));
  assert.ok(structured.types.includes("FAQPage"));
  const entities = analyzeEntities(structured);
  assert.equal(entities.subject, "person");
  assert.equal(entities.jobTitle, "Advisor");
  assert.ok(entities.sameAs.length >= 1);
  assert.ok(entities.knowsAbout.length >= 1);
  assert.equal(entities.hasFaq, true);
  const parsed = parseHtmlDocument(html, "https://janedoe.example/about");
  assert.equal(parsed.canonical.isRelative, true);
  assert.equal(parsed.canonical.absolute, "https://janedoe.example/about");
});

test("company founder mentions are not treated as a personal profile subject", () => {
  const html = `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Northwind Traders",
    sameAs: ["https://www.linkedin.com/company/northwind"],
    founder: {
      "@type": "Person",
      name: "Alex Founder",
      jobTitle: "Founder"
    }
  })}</script>`;
  const entities = analyzeEntities(extractStructuredData(html));
  assert.equal(entities.subject, "organization");
  assert.equal(entities.hasPrimaryPerson, false);
  assert.equal(entities.founderOnlyPerson, true);
  assert.equal(entities.jobTitle, "Founder");
});

test("relative canonical URLs resolve against the audited page", () => {
  const resolved = resolveCanonical("/services", "https://www.example.com/about");
  assert.equal(resolved.isRelative, true);
  assert.equal(resolved.absolute, "https://www.example.com/services");
  assert.equal(resolved.hostMatches, true);
});

test("login walls and homepage soft 404s lose the access wall points", () => {
  const loginHtml = parseHtmlDocument(
    `<html><head><title>Sign in</title></head><body><h1>Sign in</h1><form><input type="password" name="password"></form><p>Sign in to continue</p></body></html>`,
    "https://gated.example/"
  );
  assert.equal(loginHtml.loginWall, true);
  const loginChecks = scoreChecks(perfectSignals({ html: { ...baseHtml(), loginWall: true } }));
  const wall = loginChecks.find((item) => item.id === "access-wall");
  assert.equal(wall.googlePoints, 0);
  assert.equal(wall.aiPoints, 0);

  const soft = parseHtmlDocument(
    `<html><head><title>Page not found</title></head><body><h1>Page not found</h1><p>The page you requested is missing from this site.</p></body></html>`,
    "https://missing.example/"
  );
  assert.equal(soft.pageSoft404, true);
});

test("sitemap index files are accepted", () => {
  const parsed = parseSitemapXml(
    `<?xml version="1.0"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://acme.example/sitemap-pages.xml</loc><lastmod>2026-12-01</lastmod></sitemap></sitemapindex>`,
    "application/xml",
    200
  );
  assert.equal(parsed.exists, true);
  assert.equal(parsed.isIndex, true);
  assert.equal(parsed.lastmodCount, 1);
});

test("tied platform scores are marked as tied", () => {
  const platforms = scorePlatforms(perfectSignals());
  assert.equal(platforms.tied, true);
  assert.equal(platforms.bestPrepared.score, platforms.biggestGap.score);
});

test("platform scores use each crawler's robots.txt rule", () => {
  const robots = parseRobotsTxt("User-agent: PerplexityBot\nDisallow: /\n", "text/plain", 200, "/");
  const platforms = scorePlatforms(perfectSignals({ robots }));
  const byId = Object.fromEntries(platforms.platforms.map((item) => [item.id, item]));
  assert.ok(byId.perplexity.score < byId.chatgpt.score);
  assert.equal(platforms.biggestGap.id, "perplexity");
  assert.ok(platforms.bestPrepared.score >= platforms.biggestGap.score);
  assert.match(platforms.disclaimer, /not live search rankings/i);
  for (const item of platforms.platforms) {
    assert.ok(item.score >= 0 && item.score <= 100);
  }
});

test("Claude-SearchBot is included in robots.txt checks and the Claude score", () => {
  const robots = parseRobotsTxt("User-agent: Claude-SearchBot\nDisallow: /\n", "text/plain", 200, "/");
  assert.equal(robots.crawlers["Claude-SearchBot"], "blocked");
  assert.equal(robots.crawlers.ClaudeBot, "allowed");
  assert.deepEqual(robots.blockedSearchBots, ["Claude-SearchBot"]);
  const checks = scoreChecks(perfectSignals({ robots }));
  const ai = checks.find((item) => item.id === "robots-ai");
  assert.ok(ai.aiPoints < ai.aiMax);
  assert.match(ai.detail, /Claude-SearchBot/);
  const platforms = scorePlatforms(perfectSignals({ robots }));
  const claude = platforms.platforms.find((item) => item.id === "claude");
  assert.deepEqual(claude.crawlers, ["Claude-SearchBot"]);
  assert.ok(claude.score < 100);
  assert.match(claude.note, /Claude-SearchBot/);
});

test("blocking only training crawlers does not reduce the AI search score", () => {
  const txt = [
    "User-agent: *",
    "Allow: /",
    "",
    "User-agent: GPTBot",
    "Disallow: /",
    "",
    "User-agent: ClaudeBot",
    "Disallow: /",
    "",
    "User-agent: Google-Extended",
    "Disallow: /"
  ].join("\n");
  const robots = parseRobotsTxt(txt, "text/plain", 200, "/");
  assert.equal(robots.crawlers.GPTBot, "blocked");
  assert.equal(robots.crawlers.ClaudeBot, "blocked");
  assert.equal(robots.crawlers["Google-Extended"], "blocked");
  assert.equal(robots.crawlers["OAI-SearchBot"], "allowed");
  assert.equal(robots.crawlers["Claude-SearchBot"], "allowed");
  assert.equal(robots.crawlers.PerplexityBot, "allowed");
  assert.deepEqual(robots.blockedTrainingBots, TRAINING_BOTS);
  assert.deepEqual(robots.blockedSearchBots, []);
  const baseline = buildReportFromSignals(perfectSignals());
  const report = buildReportFromSignals(perfectSignals({ robots }));
  assert.equal(report.aiSearchScore, baseline.aiSearchScore);
  const ai = report.snapshot.find((item) => item.id === "robots-ai");
  assert.equal(ai.aiPoints, ai.aiMax);
  assert.match(ai.detail, /training crawlers/i);
  assert.match(ai.detail, /GPTBot/);
  assert.match(ai.detail, /ClaudeBot/);
  assert.match(ai.detail, /Google-Extended/);
  const claude = report.platformReadiness.platforms.find((item) => item.id === "claude");
  assert.equal(claude.score, 100);
  assert.equal(SEARCH_AI_BOTS.includes("Claude-SearchBot"), true);
});

test("llms.txt is an optional 2 point AI bonus and awards no Google points", () => {
  const llmsDef = CHECK_DEFS.find((item) => item.id === "llms");
  assert.equal(llmsDef.googleMax, 0);
  assert.equal(llmsDef.aiMax, 2);
  const withLlms = scoreChecks(perfectSignals());
  const withoutLlms = scoreChecks(perfectSignals({
    llms: { exists: false, wordCount: 0 },
    llmsFull: { exists: false, wordCount: 0 },
    markdownMirror: false,
    html: baseHtml({ markdownAlternate: false })
  }));
  const present = withLlms.find((item) => item.id === "llms");
  const missing = withoutLlms.find((item) => item.id === "llms");
  assert.equal(present.googlePoints, 0);
  assert.equal(present.aiPoints, 2);
  assert.equal(missing.googlePoints, 0);
  assert.equal(missing.aiPoints, 0);
  assert.match(present.detail, /optional/i);
  assert.doesNotMatch(present.detail, /Google recommends/i);
  assert.doesNotMatch(missing.detail, /Google recommends/i);
  const report = buildReportFromSignals(perfectSignals({
    llms: { exists: false, wordCount: 0 }
  }));
  const llmsFix = report.priorityFixes.find((item) => /llms\.txt/i.test(item.title + " " + item.detail));
  assert.ok(llmsFix);
  assert.match(llmsFix.title, /Optionally publish llms\.txt/);
  assert.doesNotMatch(llmsFix.detail, /Google recommends/i);
});

test("found freshness and llms.txt do not produce generic missing-signal fixes", () => {
  const signals = perfectSignals({
    html: baseHtml({ hasTime: false, markdownAlternate: false }),
    markdownMirror: false
  });
  const report = buildReportFromSignals(signals);
  const freshness = report.snapshot.find((item) => item.id === "freshness");
  const llms = report.snapshot.find((item) => item.id === "llms");
  assert.equal(freshness.googlePoints, freshness.googleMax);
  assert.equal(freshness.aiPoints, freshness.aiMax);
  assert.match(freshness.detail, /dateModified/);
  assert.match(freshness.detail, /sitemap lastmod/);
  assert.equal(llms.aiPoints, 2);
  assert.equal(report.googleSeoScore, 100);
  assert.equal(report.aiSearchScore, 100);
  const fixText = report.priorityFixes.map((item) => item.title + " " + item.detail).join(" ");
  assert.doesNotMatch(fixText, /Add freshness signals/);
  assert.doesNotMatch(fixText, /Publish llms\.txt and Markdown mirrors/);
  assert.doesNotMatch(fixText, /time elements/);
  assert.doesNotMatch(fixText, /Markdown/);
});

test("partial freshness and metadata fixes name only the missing signals", () => {
  const signals = perfectSignals({
    html: baseHtml({
      hasTime: false,
      metaDescription: "",
      ogImage: "",
      entities: {
        ...baseHtml().entities,
        dateModified: ""
      }
    }),
    sitemap: { exists: true, soft404: false, urlCount: 8, isIndex: false, lastmodCount: 0 }
  });
  const report = buildReportFromSignals(signals);
  const titles = report.priorityFixes.map((item) => item.title);
  assert.ok(titles.some((title) => /dateModified/.test(title) && /sitemap lastmod/.test(title)));
  assert.ok(titles.some((title) => /meta description/.test(title)));
  assert.ok(titles.some((title) => /og:image/.test(title)));
  assert.equal(titles.some((title) => title === "Add freshness signals"), false);
  assert.equal(titles.some((title) => /title tag/.test(title) && /meta description/.test(title) && report.snapshot.find((item) => item.id === "title-meta").detail.includes("Title present")), false);
});
