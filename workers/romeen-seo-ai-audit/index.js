import { normalizeAndValidateUrl, runAudit } from "./audit-engine.js";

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
    Vary: "Origin",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  };
  if (isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(payload, status, origin) {
  return new Response(JSON.stringify(payload, null, 2), {
    status,
    headers: buildCorsHeaders(origin)
  });
}

function checkRateLimit(request) {
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    (request.headers.get("X-Forwarded-For") || "").split(",")[0].trim() ||
    "local";
  const now = Date.now();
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
      return jsonResponse({ ok: true, service: "romeen-seo-ai-audit", checks: 18 }, 200, origin);
    }

    if (url.pathname !== "/api/audit") {
      return jsonResponse({ error: "Not found. Use GET or POST /api/audit." }, 404, origin);
    }

    const rate = checkRateLimit(request);
    if (!rate.allowed) {
      return jsonResponse(
        { error: "Too many audit requests. Please wait " + rate.retryAfterSec + " seconds and try again." },
        429,
        origin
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
      return jsonResponse({ error: "Method not allowed. Use GET or POST." }, 405, origin);
    }

    const validated = normalizeAndValidateUrl(rawTarget);
    if (validated.error) {
      return jsonResponse({ error: validated.error }, 400, origin);
    }

    try {
      const report = await runAudit(validated.url);
      if (report.error) {
        const payload = { error: report.error };
        if (report.blockedByFirewall) {
          payload.blockedByFirewall = true;
          payload.targetStatus = report.targetStatus;
        }
        return jsonResponse(payload, report.blockedByFirewall ? 422 : 502, origin);
      }
      return jsonResponse(report, 200, origin);
    } catch (err) {
      return jsonResponse(
        { error: "Audit failed unexpectedly. " + String(err && err.message ? err.message : err) },
        500,
        origin
      );
    }
  }
};
