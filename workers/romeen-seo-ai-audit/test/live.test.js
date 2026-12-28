import test from "node:test";
import assert from "node:assert/strict";
import { runAudit, sumCheckScores } from "../audit-engine.js";

function assertTransparentMath(report) {
  assert.equal(report.snapshot.length, 18);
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

test("live audit of romeenkhakzad.com keeps transparent 18 check math", { timeout: 30000 }, async () => {
  const report = await runAudit(new URL("https://romeenkhakzad.com/"));
  assert.equal(report.error, undefined);
  assertTransparentMath(report);
  assert.ok(report.metrics.jsonLdTypes.includes("Person") || report.metrics.jsonLdTypes.includes("WebSite"));
  assert.equal(report.metrics.entitySubject, "person");
  assert.ok(report.platformReadiness.bestPrepared);
  assert.ok(report.platformReadiness.biggestGap);
});

test("live audit of example.com handles missing robots.txt as allowed by default", { timeout: 30000 }, async () => {
  const report = await runAudit(new URL("https://example.com/"));
  assert.equal(report.error, undefined);
  assertTransparentMath(report);
  assert.equal(report.metrics.robotsExists, false);
  assert.equal(report.metrics.robotsAllowedByDefault, true);
  assert.equal(report.metrics.robotsCrawlers.Googlebot, "allowed");
  assert.equal(report.metrics.robotsCrawlers["OAI-SearchBot"], "allowed");
  assert.equal(report.metrics.robotsCrawlers["Claude-SearchBot"], "allowed");
  const googleRobots = report.snapshot.find((item) => item.id === "robots-google");
  const aiRobots = report.snapshot.find((item) => item.id === "robots-ai");
  assert.equal(googleRobots.googlePoints, googleRobots.googleMax);
  assert.equal(aiRobots.aiPoints, aiRobots.aiMax);
});

test("live audit of ownedandfound.com does not suggest fixes for signals already found", { timeout: 30000 }, async () => {
  const report = await runAudit(new URL("https://ownedandfound.com/"));
  assert.equal(report.error, undefined);
  assertTransparentMath(report);
  assert.equal(report.metrics.robotsCrawlers["Claude-SearchBot"], "allowed");
  const freshness = report.snapshot.find((item) => item.id === "freshness");
  const llms = report.snapshot.find((item) => item.id === "llms");
  assert.match(freshness.detail, /dateModified/);
  assert.match(freshness.detail, /sitemap lastmod/);
  assert.equal(freshness.pointsLost, 0);
  assert.equal(llms.aiPoints, 2);
  assert.equal(llms.pointsLost, 0);
  const fixText = report.priorityFixes.map((item) => item.title + " " + item.detail).join(" ");
  assert.doesNotMatch(fixText, /Add freshness signals/);
  assert.doesNotMatch(fixText, /Publish llms\.txt and Markdown mirrors/);
  assert.equal(report.googleSeoScore, 100);
  assert.equal(report.aiSearchScore, 100);
});
