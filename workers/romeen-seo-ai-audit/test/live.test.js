import test from "node:test";
import assert from "node:assert/strict";
import { runAudit, sumCheckScores } from "../audit-engine.js";

function assertTransparentMath(report) {
  assert.equal(report.snapshot.length, 24);
  const totals = sumCheckScores(report.snapshot);
  assert.equal(totals.googleMax, 100);
  assert.equal(totals.aiMax, 100);
  assert.equal(totals.google, report.googleSeoScore);
  assert.equal(totals.ai, report.aiSearchScore);
  assert.ok(report.googleSeoScore >= 0 && report.googleSeoScore <= 100);
  assert.ok(report.aiSearchScore >= 0 && report.aiSearchScore <= 100);
  assert.equal(report.platformReadiness.platforms.length, 4);
  for (const platform of report.platformReadiness.platforms) {
    assert.ok(platform.score >= 0 && platform.score <= 100);
  }
}

test("live audit of romeenkhakzad.com keeps transparent 24 check math", { timeout: 30000 }, async () => {
  const report = await runAudit(new URL("https://romeenkhakzad.com/"));
  assert.equal(report.error, undefined);
  assertTransparentMath(report);
  const schema = report.snapshot.find((item) => item.id === "schema");
  assert.equal(schema.status, "working");
  assert.match(schema.detail, /Person|ProfilePage/);
  assert.ok(report.platformReadiness.bestPrepared);
  assert.ok(report.platformReadiness.biggestGap);
  assert.equal(report.siteType, "personal");
});

test("preset company domains classify as company", { timeout: 60000 }, async () => {
  for (const host of ["stripe.com", "linear.app", "mozilla.org", "berkshirehathaway.com"]) {
    const report = await runAudit(new URL("https://" + host + "/"));
    assert.equal(report.error, undefined, host);
    assert.equal(report.siteType, "company", host);
  }
});

test("live audit of example.com handles missing robots.txt as allowed by default", { timeout: 30000 }, async () => {
  const report = await runAudit(new URL("https://example.com/"));
  assert.equal(report.error, undefined);
  assertTransparentMath(report);
  assert.equal(report.metrics.robotsStatus, 404);
  const robots = report.snapshot.find((item) => item.id === "robots");
  assert.equal(robots.status, "working");
  assert.equal(robots.badge, "ALLOWED BY DEFAULT");
  assert.equal(robots.googlePoints, robots.googleMax);
  assert.equal(robots.aiPoints, robots.aiMax);
  assert.match(robots.detail, /allowed by default/);
});

test("live audit of ownedandfound.com does not suggest fixes for signals already found", { timeout: 30000 }, async () => {
  const report = await runAudit(new URL("https://ownedandfound.com/"));
  assert.equal(report.error, undefined);
  assertTransparentMath(report);
  const robots = report.snapshot.find((item) => item.id === "robots");
  assert.equal(robots.status, "working");
  assert.match(robots.detail, /Claude-SearchBot/);
  const freshness = report.snapshot.find((item) => item.id === "freshness");
  const formats = report.snapshot.find((item) => item.id === "ai-formats");
  assert.match(freshness.detail, /dateModified/);
  assert.match(freshness.detail, /sitemap lastmod/);
  assert.equal(freshness.status, "working");
  assert.equal(freshness.googlePoints, freshness.googleMax);
  assert.equal(formats.status, "working");
  assert.equal(formats.aiPoints, formats.aiMax);
  const fixText = report.priorityFixes.map((item) => item.title + " " + item.detail).join(" ");
  assert.doesNotMatch(fixText, /Add freshness signals/);
  assert.doesNotMatch(fixText, /Publish llms\.txt and Markdown mirrors/);
  assert.doesNotMatch(fixText, /Plain text and Markdown versions for AI tools/);
});
