import { validateUrl, runAudit, cleanDashes, scoringWeights } from "./audit-engine.js";

const ALLOWED_ORIGINS = new Set([
  "https://romeenkhakzad.com",
  "https://www.romeenkhakzad.com",
  "https://uaprbot.github.io"
]);

const LOCAL_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 30;
const rateBuckets = new Map();

function isAllowedOrigin(origin) {
  if (!origin) return false;
  return ALLOWED_ORIGINS.has(origin) || LOCAL_ORIGIN_RE.test(origin);
}

function buildCorsHeaders(origin) {
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "geolocation=(), microphone=(), camera=()",
    "X-Robots-Tag": "noindex"
  };
  if (isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(payload, status, origin, extra) {
  return new Response(JSON.stringify(payload, null, 2), {
    status,
    headers: { ...buildCorsHeaders(origin), ...(extra || {}) }
  });
}

function checkRateLimit(request) {
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    (request.headers.get("X-Forwarded-For") || "").split(",")[0].trim() ||
    "local";
  const now = Date.now();
  if (rateBuckets.size > 5000) rateBuckets.clear();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return { allowed: true };
  }
  if (bucket.count >= RATE_MAX_REQUESTS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  bucket.count += 1;
  return { allowed: true };
}

export default {
  async fetch(request) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: buildCorsHeaders(origin) });
    }

    if (url.pathname === "/api/health") {
      const weights = scoringWeights();
      return jsonResponse({ ok: true, service: "romeen-seo-ai-audit", version: "2.0", checks: weights.checks }, 200, origin);
    }

    if (url.pathname !== "/api/audit") {
      return jsonResponse({ error: "Not found. Use GET or POST /api/audit." }, 404, origin);
    }

    const rate = checkRateLimit(request);
    if (!rate.allowed) {
      return jsonResponse(
        { error: "Too many audit requests. Please wait " + rate.retryAfterSec + " seconds and try again." },
        429,
        origin,
        { "Retry-After": String(rate.retryAfterSec) }
      );
    }

    let rawTarget = "";
    if (request.method === "GET") {
      rawTarget = url.searchParams.get("url") || "";
    } else if (request.method === "POST") {
      try {
        const body = await request.json();
        rawTarget = body && typeof body.url === "string" ? body.url : "";
      } catch {
        return jsonResponse({ error: "Invalid JSON request body." }, 400, origin);
      }
    } else {
      return jsonResponse({ error: "Method not allowed. Use GET or POST." }, 405, origin, { Allow: "GET, POST, OPTIONS" });
    }

    const validated = validateUrl(rawTarget);
    if (validated.error) {
      return jsonResponse({ error: validated.error }, 400, origin);
    }

    try {
      const report = await runAudit(validated.url);
      if (report.error) {
        return jsonResponse(cleanDashes(report), report.blockedByFirewall ? 422 : 502, origin);
      }
      return jsonResponse(cleanDashes(report), 200, origin);
    } catch {
      return jsonResponse({ error: "The audit failed unexpectedly. Please try again." }, 500, origin);
    }
  }
};
