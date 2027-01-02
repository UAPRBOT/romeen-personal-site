import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  AI_BOTS,
  WEIGHTS,
  scoringWeights,
  isPrivateIpv4,
  isBlockedHostname,
  validateUrl,
  parseRobots,
  parseHtml,
  cleanDashes,
  resolvesToPrivateAddress,
  countFirstPersonWords
} from "../audit-engine.js";

test("scoring weights cover 24 checks and total 100 for Google and 100 for AI", () => {
  const w = scoringWeights();
  assert.equal(w.checks, 24);
  assert.equal(w.google, 100);
  assert.equal(w.ai, 100);
  for (const id of ["ai-firewall", "content-signals", "agent-tools", "search-action", "entity-id", "jobposting"]) {
    assert.ok(WEIGHTS[id], "Missing weight for " + id);
  }
});

test("AI_BOTS includes all 10 current AI crawlers", () => {
  assert.equal(AI_BOTS.length, 10);
  for (const bot of ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "ChatGPT-User", "Claude-User", "Perplexity-User", "GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended"]) {
    assert.ok(AI_BOTS.includes(bot), "Missing bot " + bot);
  }
});

test("SSRF and URL validation block private, local, and non-HTTP targets", () => {
  assert.equal(isPrivateIpv4("127.0.0.1"), true);
  assert.equal(isPrivateIpv4("169.254.169.254"), true);
  assert.equal(isPrivateIpv4("10.0.0.1"), true);
  assert.equal(isPrivateIpv4("8.8.8.8"), false);
  assert.equal(isBlockedHostname("localhost"), true);
  assert.equal(isBlockedHostname("metadata.google.internal"), true);
  assert.equal(isBlockedHostname("romeenkhakzad.com"), false);
  assert.ok(validateUrl("http://127.0.0.1/").error);
  assert.ok(validateUrl("ftp://example.com").error);
  assert.ok(validateUrl("https://romeenkhakzad.com").url);
});

test("parseRobots parses Content-Signal and AI crawler directives", () => {
  const txt = [
    "User-agent: OAI-SearchBot",
    "Allow: /",
    "Content-Signal: search=yes, ai-input=yes",
    "User-agent: GPTBot",
    "Disallow: /",
    "Sitemap: https://example.com/sitemap.xml"
  ].join("\n");
  const parsed = parseRobots(txt, "text/plain", 200);
  assert.equal(parsed.crawlers["OAI-SearchBot"], "allowed");
  assert.equal(parsed.crawlers["GPTBot"], "blocked");
  assert.ok(parsed.contentSignals.some((s) => s.includes("search=yes")));
  assert.ok(parsed.sitemaps.includes("https://example.com/sitemap.xml"));
});

test("parseHtml detects SearchAction, JSON-LD, and knowledge links", () => {
  const html = `<!doctype html><html lang="en"><head>
    <title>Romeen Khakzad | Enterprise Sales Leader</title>
    <meta name="description" content="VP of Sales in Atlanta focused on enterprise B2B SaaS and applied AI.">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="canonical" href="https://romeenkhakzad.com/">
    <script type="application/ld+json">
      {"@context":"https://schema.org","@graph":[
        {"@type":"WebSite","url":"https://romeenkhakzad.com/","potentialAction":{"@type":"SearchAction","target":"https://romeenkhakzad.com/?q={search_term_string}","query-input":"required name=search_term_string"}},
        {"@type":"Person","name":"Romeen Khakzad","sameAs":["https://www.linkedin.com/in/romeen-khakzad-73614349"]}
      ]}
    </script>
  </head><body><h1>Romeen Khakzad</h1><p>Enterprise sales leadership in Atlanta.</p></body></html>`;
  const res = parseHtml(html, "https://romeenkhakzad.com/", { xRobotsTag: "" });
  assert.equal(res.jsonLd.hasSearchAction, true);
  assert.equal(res.htmlLang, "en");
  assert.ok(res.viewport.includes("width=device-width"));
});

test("cleanDashes replaces em/en dashes cleanly", () => {
  assert.equal(cleanDashes("Fast — reliable"), "Fast, reliable");
});

test("worker keeps the previous 30 req/min limit and CORS origins", () => {
  const src = readFileSync(new URL("../index.js", import.meta.url), "utf8");
  assert.match(src, /RATE_MAX_REQUESTS = 30/);
  assert.match(src, /https:\/\/romeenkhakzad\.com/);
  assert.match(src, /https:\/\/www\.romeenkhakzad\.com/);
  assert.match(src, /https:\/\/uaprbot\.github\.io/);
});

test("private-address check fails closed if either DNS lookup fails", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const href = String(url);
    if (href.includes("type=A")) return { ok: false, json: async () => ({}) };
    return { ok: true, json: async () => ({ Answer: [{ type: 28, data: "2001:db8::1" }] }) };
  };
  try {
    const result = await resolvesToPrivateAddress("example.com");
    assert.equal(result.lookupFailed, true);
    assert.equal(result.privateAddress, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("only top-level Person or ProfilePage counts as a personal schema signal", () => {
  const companyHtml = `<!doctype html><html><head>
    <script type="application/ld+json">
      {"@context":"https://schema.org","@type":"Organization","name":"Example Co","founder":{"@type":"Person","name":"Jane Founder","jobTitle":"CEO"}}
    </script>
  </head><body><h1>Example Co</h1></body></html>`;
  const personalHtml = `<!doctype html><html><head>
    <script type="application/ld+json">
      {"@context":"https://schema.org","@graph":[
        {"@type":"ProfilePage","mainEntity":{"@type":"Person","name":"Romeen Khakzad"}},
        {"@type":"Person","name":"Romeen Khakzad","jobTitle":"VP of Sales"}
      ]}
    </script>
  </head><body><h1>Romeen Khakzad</h1></body></html>`;
  const company = parseHtml(companyHtml, "https://example.com/", { xRobotsTag: "" });
  const personal = parseHtml(personalHtml, "https://romeenkhakzad.com/", { xRobotsTag: "" });
  assert.equal(company.jsonLd.hasTopLevelPerson, false);
  assert.equal(company.jsonLd.hasTopLevelProfilePage, false);
  assert.equal(personal.jsonLd.hasTopLevelPerson, true);
  assert.equal(personal.jsonLd.hasTopLevelProfilePage, true);
});

test("top-level Person still counts when referenced as the site publisher", () => {
  const html = `<!doctype html><html><head>
    <title>Career notes</title>
    <script type="application/ld+json">
      [
        {"@type":"WebSite","publisher":{"@id":"https://example.com/#person"}},
        {"@type":"Person","@id":"https://example.com/#person","name":"Jane Doe","jobTitle":"Designer","worksFor":{"@type":"Organization","name":"Studio"}}
      ]
    </script>
  </head><body><h1>Career notes</h1></body></html>`;
  const parsed = parseHtml(html, "https://example.com/", { xRobotsTag: "" });
  assert.equal(parsed.jsonLd.hasTopLevelPerson, true);
  assert.equal(parsed.jsonLd.org.present, true);
});

test("top-level founder or author Person does not count as a personal schema signal", () => {
  const founderHtml = `<!doctype html><html><head>
    <script type="application/ld+json">
      {"@graph":[
        {"@type":"Organization","name":"Acme Tools","founder":{"@id":"https://example.com/#founder"}},
        {"@type":"Person","@id":"https://example.com/#founder","name":"Jane Founder","jobTitle":"CEO"}
      ]}
    </script>
  </head><body><h1>Acme Tools</h1></body></html>`;
  const authorHtml = `<!doctype html><html><head>
    <script type="application/ld+json">
      [
        {"@type":"BlogPosting","headline":"Update","author":{"@id":"https://example.com/#author"}},
        {"@type":"Person","@id":"https://example.com/#author","name":"Jane Writer","jobTitle":"Editor"}
      ]
    </script>
  </head><body><h1>Company blog</h1></body></html>`;
  const founder = parseHtml(founderHtml, "https://example.com/", { xRobotsTag: "" });
  const author = parseHtml(authorHtml, "https://example.com/", { xRobotsTag: "" });
  assert.equal(founder.jsonLd.hasTopLevelPerson, false);
  assert.equal(author.jsonLd.hasTopLevelPerson, false);
});

test("sitemap discovery keeps a time bound and still tries the default paths", () => {
  const src = readFileSync(new URL("../audit-engine.js", import.meta.url), "utf8");
  assert.match(src, /const sitemapDeadline = Date\.now\(\) \+ 8e3/);
  assert.match(src, /for \(const candidate of robotsSitemapPaths\)/);
  assert.match(src, /if \(!sitemap\.exists\) \{\s*for \(const candidate of defaultSitemapPaths\)/);
});

test("first-person count includes curly apostrophes once", () => {
  assert.equal(countFirstPersonWords("I’m here and I’ve shipped it. I’d go, and I’ll stay."), 4);
  assert.equal(countFirstPersonWords("I'm here and I've shipped it."), 2);
});
