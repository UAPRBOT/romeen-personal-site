const MAX_BODY_BYTES = 500 * 1024;
const FETCH_TIMEOUT_MS = 7000;
const SHORT_TIMEOUT_MS = 5000;
const USER_AGENT = "Mozilla/5.0 (compatible; RomeenSearchAudit/1.1; +https://romeenkhakzad.com/audit/)";

export const SEARCH_AI_BOTS = ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot"];
export const TRAINING_BOTS = ["GPTBot", "ClaudeBot", "Google-Extended"];
export const AI_BOTS = ["OAI-SearchBot", "GPTBot", "PerplexityBot", "ClaudeBot", "Claude-SearchBot", "Google-Extended"];
export const ALL_BOTS = ["Googlebot", ...AI_BOTS];

export const CHECK_DEFS = [
  { id: "https", title: "HTTPS delivery", category: "technical", googleMax: 6, aiMax: 4 },
  { id: "raw-html", title: "Raw HTML content for bots", category: "seo", googleMax: 12, aiMax: 14 },
  { id: "title-meta", title: "Title and meta description", category: "metadata", googleMax: 8, aiMax: 6 },
  { id: "headings", title: "H1 and heading structure", category: "seo", googleMax: 6, aiMax: 5 },
  { id: "viewport", title: "Mobile viewport", category: "technical", googleMax: 4, aiMax: 2 },
  { id: "canonical", title: "Canonical URL", category: "seo", googleMax: 6, aiMax: 3 },
  { id: "open-graph", title: "Open Graph and social metadata", category: "metadata", googleMax: 4, aiMax: 4 },
  { id: "robots-google", title: "Googlebot crawl access", category: "seo", googleMax: 6, aiMax: 2 },
  { id: "robots-ai", title: "AI search crawler access in robots.txt", category: "ai", googleMax: 2, aiMax: 16 },
  { id: "sitemap", title: "XML sitemap discovery", category: "seo", googleMax: 8, aiMax: 4 },
  { id: "llms", title: "Optional llms.txt", category: "ai", googleMax: 0, aiMax: 2 },
  { id: "jsonld", title: "Structured data JSON-LD", category: "metadata", googleMax: 9, aiMax: 10 },
  { id: "entity", title: "Entity details and sameAs", category: "metadata", googleMax: 5, aiMax: 10 },
  { id: "faq", title: "FAQ and Q&A structure", category: "metadata", googleMax: 4, aiMax: 6 },
  { id: "freshness", title: "Freshness signals", category: "seo", googleMax: 4, aiMax: 4 },
  { id: "redirects-404", title: "Redirects and true 404s", category: "technical", googleMax: 6, aiMax: 3 },
  { id: "access-wall", title: "Login wall and soft 404 detection", category: "technical", googleMax: 6, aiMax: 3 },
  { id: "indexability", title: "Indexability and language", category: "seo", googleMax: 4, aiMax: 2 }
];

// Freed llms.txt points: Google 1 moved to JSON-LD. AI 8 moved as robots-ai +4, JSON-LD +2, entity +2.
const SEARCH_BOT_POINTS = {
  "OAI-SearchBot": 6,
  "Claude-SearchBot": 5,
  PerplexityBot: 5
};

export function scoringWeights() {
  const google = CHECK_DEFS.reduce((sum, item) => sum + item.googleMax, 0);
  const ai = CHECK_DEFS.reduce((sum, item) => sum + item.aiMax, 0);
  return { google, ai, checks: CHECK_DEFS.length };
}

function clampInt(value, min, max) {
  const n = Number.isFinite(value) ? Math.trunc(value) : 0;
  return Math.max(min, Math.min(max, n));
}

export function isPrivateIpv4(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const parts = m.slice(1).map(Number);
  if (parts.some((n) => n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

export function isBlockedHostname(hostname) {
  const h = (hostname || "").toLowerCase().replace(/\.$/, "");
  if (!h) return true;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".home.arpa")) {
    return true;
  }
  if (h === "metadata" || h === "metadata.google.internal") return true;
  if (h.startsWith("[") || h.includes(":")) return true;
  if (isPrivateIpv4(h)) return true;
  if (!h.includes(".")) return true;
  return false;
}

export function normalizeAndValidateUrl(rawInput) {
  const trimmed = String(rawInput || "").trim();
  if (!trimmed) return { error: "Please enter a website URL to audit." };
  if (trimmed.length > 500) return { error: "URL is too long. Please enter a standard website address." };
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : "https://" + trimmed;
  let parsed;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { error: "That does not look like a valid website URL." };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { error: "Only http and https websites can be audited." };
  }
  if (parsed.username || parsed.password) {
    return { error: "URLs with embedded credentials are not allowed." };
  }
  if (parsed.port && parsed.port !== "80" && parsed.port !== "443") {
    return { error: "Custom ports are not supported for public website audits." };
  }
  if (isBlockedHostname(parsed.hostname)) {
    return { error: "Private, local, and internal network addresses cannot be audited." };
  }
  parsed.hash = "";
  return { url: parsed };
}

async function readLimitedText(response, maxBytes) {
  if (!response.body || typeof response.body.getReader !== "function") {
    const text = await response.text();
    return { text: text.slice(0, maxBytes), bytes: text.length, truncated: text.length > maxBytes };
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  let truncated = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      if (total + value.byteLength > maxBytes) {
        const remaining = maxBytes - total;
        if (remaining > 0) {
          chunks.push(value.slice(0, remaining));
          total += remaining;
        }
        truncated = true;
        try {
          await reader.cancel();
        } catch {
          // ignore cancel errors
        }
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { text: new TextDecoder("utf-8", { fatal: false }).decode(merged), bytes: total, truncated };
}

export async function safeFetch(urlString, options = {}) {
  const timeoutMs = options.timeoutMs || FETCH_TIMEOUT_MS;
  const maxBytes = options.maxBytes || MAX_BODY_BYTES;
  const redirect = options.redirect || "follow";
  const readBody = options.readBody !== false;
  const fetchImpl = options.fetchImpl || fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();

  try {
    const res = await fetchImpl(urlString, {
      method: "GET",
      redirect,
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: options.accept || "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5",
        "Accept-Language": "en-US,en;q=0.9"
      }
    });
    const elapsedMs = Date.now() - started;
    const finalUrl = res.url || urlString;
    try {
      const finalParsed = new URL(finalUrl);
      if (isBlockedHostname(finalParsed.hostname)) {
        return {
          ok: false,
          status: 0,
          finalUrl,
          redirected: false,
          contentType: "",
          location: "",
          text: "",
          bytes: 0,
          elapsedMs,
          error: "Redirected to a blocked private host."
        };
      }
    } catch {
      // ignore
    }

    let text = "";
    let bytes = 0;
    let truncated = false;
    if (readBody) {
      const body = await readLimitedText(res, maxBytes);
      text = body.text;
      bytes = body.bytes;
      truncated = body.truncated;
    }

    return {
      ok: res.ok,
      status: res.status,
      finalUrl,
      redirected: res.redirected,
      contentType: (res.headers.get("content-type") || "").toLowerCase(),
      location: res.headers.get("location") || "",
      cfMitigated: (res.headers.get("cf-mitigated") || "").toLowerCase(),
      text,
      bytes,
      truncated,
      elapsedMs,
      error: null
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      finalUrl: urlString,
      redirected: false,
      contentType: "",
      location: "",
      text: "",
      bytes: 0,
      elapsedMs: Date.now() - started,
      error: err && err.name === "AbortError" ? "Request timed out" : String(err && err.message ? err.message : err)
    };
  } finally {
    clearTimeout(timer);
  }
}

export function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : " ";
    })
    .replace(/\s+/g, " ")
    .trim();
}

function getTagAttr(tagHtml, attrName) {
  const re = new RegExp("\\b" + attrName + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'=<>]+))", "i");
  const m = re.exec(tagHtml);
  if (!m) return "";
  return decodeHtmlEntities(m[1] ?? m[2] ?? m[3] ?? "");
}

function findMetaContent(html, keyAttr, keyValue) {
  const metaRe = /<meta\b[^>]*>/gi;
  let match;
  while ((match = metaRe.exec(html)) !== null) {
    const tag = match[0];
    const attrVal = getTagAttr(tag, keyAttr).toLowerCase();
    if (attrVal === keyValue.toLowerCase()) {
      const content = getTagAttr(tag, "content");
      if (content) return content;
    }
  }
  return "";
}

function findLinkHref(html, relMatch) {
  const linkRe = /<link\b[^>]*>/gi;
  let match;
  while ((match = linkRe.exec(html)) !== null) {
    const tag = match[0];
    const rel = getTagAttr(tag, "rel").toLowerCase();
    if (!rel) continue;
    const tokens = rel.split(/\s+/);
    if (relMatch.some((r) => tokens.includes(r) || rel === r)) {
      const href = getTagAttr(tag, "href");
      if (href) return href;
    }
  }
  return "";
}

function looksLikeHtmlDocument(text, contentType) {
  const sample = String(text || "").trim().slice(0, 600).toLowerCase();
  if ((contentType || "").includes("text/html")) return true;
  if (sample.startsWith("<!doctype html") || sample.startsWith("<html") || sample.includes("<head>") || sample.includes('<div id="root"')) {
    return true;
  }
  return false;
}

function typeList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter((item) => typeof item === "string" && item.trim()).map((item) => item.trim());
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

function asArray(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function collectStrings(value) {
  const out = [];
  for (const item of asArray(value)) {
    if (typeof item === "string" && item.trim()) out.push(item.trim());
    else if (item && typeof item === "object") {
      if (typeof item.url === "string") out.push(item.url);
      else if (typeof item.name === "string") out.push(item.name);
      else if (typeof item["@id"] === "string") out.push(item["@id"]);
    }
  }
  return out;
}

export function extractStructuredData(html) {
  const types = new Set();
  const nodes = [];
  let blockCount = 0;
  let validBlocks = 0;
  const scriptRe = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

  function walk(node, parentTypes) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, parentTypes);
      return;
    }
    const currentTypes = typeList(node["@type"]);
    for (const t of currentTypes) types.add(t);
    nodes.push({ node, types: currentTypes, parentTypes: parentTypes || [] });
    if (Array.isArray(node["@graph"])) walk(node["@graph"], currentTypes);
    for (const key of Object.keys(node)) {
      if (key === "@context" || key === "@type" || key === "@graph") continue;
      if (typeof node[key] === "object") walk(node[key], currentTypes.concat(parentTypes || []));
    }
  }

  let m;
  while ((m = scriptRe.exec(html)) !== null) {
    blockCount += 1;
    const raw = (m[1] || "").trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      validBlocks += 1;
      walk(parsed, []);
    } catch {
      // ignore malformed JSON-LD block
    }
  }

  const hasMicrodata = /\bitemscope\b/i.test(html) && /\bitemtype\s*=/i.test(html);
  return {
    blockCount,
    validBlocks,
    types: Array.from(types),
    hasMicrodata,
    nodes
  };
}

function isNestedFounderPerson(entry) {
  const parent = (entry.parentTypes || []).map((t) => t.toLowerCase());
  const types = (entry.types || []).map((t) => t.toLowerCase());
  if (!types.includes("person")) return false;
  return parent.some((t) => t === "organization" || t === "corporation" || t === "localbusiness" || t === "newsmediaorganization");
}

export function analyzeEntities(structured) {
  const orgTypes = new Set(["organization", "corporation", "localbusiness", "professionalservice", "newsmediaorganization", "onlinebusiness"]);
  const personNodes = [];
  const orgNodes = [];
  let sameAs = [];
  let knowsAbout = [];
  let jobTitle = "";
  let dateModified = "";
  let hasFaq = false;
  let hasQa = false;

  for (const entry of structured.nodes || []) {
    const types = (entry.types || []).map((t) => t.toLowerCase());
    if (types.includes("faqpage")) hasFaq = true;
    if (types.includes("qapage") || types.includes("question")) hasQa = true;
    if (entry.node && typeof entry.node.dateModified === "string" && entry.node.dateModified.trim()) {
      dateModified = entry.node.dateModified.trim();
    }
    sameAs = sameAs.concat(collectStrings(entry.node && entry.node.sameAs));
    knowsAbout = knowsAbout.concat(collectStrings(entry.node && entry.node.knowsAbout));
    if (!jobTitle && entry.node && typeof entry.node.jobTitle === "string") jobTitle = entry.node.jobTitle.trim();
    if (types.some((t) => orgTypes.has(t))) orgNodes.push(entry);
    if (types.includes("person") && !isNestedFounderPerson(entry)) personNodes.push(entry);
  }

  const hasOrganization = orgNodes.length > 0;
  const hasPrimaryPerson = personNodes.some((entry) => {
    const parent = (entry.parentTypes || []).map((t) => t.toLowerCase());
    return parent.length === 0 || parent.includes("website") || parent.includes("webpage") || parent.includes("profilepage");
  }) || (personNodes.length > 0 && !hasOrganization);

  let subject = "unknown";
  if (hasPrimaryPerson && !hasOrganization) subject = "person";
  else if (hasOrganization && !hasPrimaryPerson) subject = "organization";
  else if (hasPrimaryPerson && hasOrganization) subject = "person";
  else if (structured.types.map((t) => t.toLowerCase()).includes("website")) subject = "website";

  const primary = subject === "person" ? personNodes[0] : orgNodes[0] || personNodes[0] || null;
  const primaryName = primary && primary.node && typeof primary.node.name === "string" ? primary.node.name.trim() : "";

  return {
    subject,
    hasOrganization,
    hasPrimaryPerson,
    founderOnlyPerson: (structured.nodes || []).some(isNestedFounderPerson) && !hasPrimaryPerson,
    primaryName,
    sameAs: Array.from(new Set(sameAs)),
    knowsAbout: Array.from(new Set(knowsAbout)),
    jobTitle,
    dateModified,
    hasFaq,
    hasQa
  };
}

export function resolveCanonical(canonical, pageUrl) {
  const raw = String(canonical || "").trim();
  if (!raw) return { href: "", absolute: "", hostMatches: false, isRelative: false };
  try {
    const resolved = new URL(raw, pageUrl);
    const page = new URL(pageUrl);
    const hostMatches = resolved.hostname.replace(/^www\./i, "").toLowerCase() === page.hostname.replace(/^www\./i, "").toLowerCase();
    return {
      href: raw,
      absolute: resolved.toString(),
      hostMatches,
      isRelative: !/^https?:\/\//i.test(raw)
    };
  } catch {
    return { href: raw, absolute: "", hostMatches: false, isRelative: !/^https?:\/\//i.test(raw) };
  }
}

export function parseHtmlDocument(html, pageUrl) {
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]) : "";
  const metaDescription = findMetaContent(html, "name", "description");
  const viewport = findMetaContent(html, "name", "viewport");
  const robotsMeta = (findMetaContent(html, "name", "robots") || findMetaContent(html, "name", "googlebot")).toLowerCase();
  const canonicalRaw = findLinkHref(html, ["canonical"]);
  const canonical = resolveCanonical(canonicalRaw, pageUrl);
  const markdownHref = findLinkHref(html, ["alternate"]);
  const markdownAlternate = /<link\b[^>]*rel=["'][^"']*alternate[^"']*["'][^>]*type=["']text\/markdown["'][^>]*>/i.test(html) ||
    /<link\b[^>]*type=["']text\/markdown["'][^>]*rel=["'][^"']*alternate[^"']*["'][^>]*>/i.test(html);
  const favicon = findLinkHref(html, ["icon", "shortcut icon", "apple-touch-icon"]);
  const htmlTagMatch = /<html\b[^>]*>/i.exec(html);
  const htmlLang = htmlTagMatch ? getTagAttr(htmlTagMatch[0], "lang") : "";
  const ogTitle = findMetaContent(html, "property", "og:title");
  const ogDescription = findMetaContent(html, "property", "og:description");
  const ogImage = findMetaContent(html, "property", "og:image");
  const twitterCard = findMetaContent(html, "name", "twitter:card") || findMetaContent(html, "property", "twitter:card");
  const h1Matches = Array.from(html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi));
  const h1Texts = h1Matches.map((m) => decodeHtmlEntities(m[1].replace(/<[^>]+>/g, " "))).filter(Boolean);
  const h2Count = (html.match(/<h2\b[^>]*>/gi) || []).length;
  const h3Count = (html.match(/<h3\b[^>]*>/gi) || []).length;
  const timeTags = html.match(/<time\b[^>]*>/gi) || [];
  const hasTime = timeTags.some((tag) => Boolean(getTagAttr(tag, "datetime") || true));
  const imgTags = html.match(/<img\b[^>]*>/gi) || [];
  let imgWithAlt = 0;
  for (const tag of imgTags) {
    if (getTagAttr(tag, "alt").trim()) imgWithAlt += 1;
  }

  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  const rawBody = bodyMatch ? bodyMatch[1] : html;
  const hasNoscriptJsWarning = /enable\s+javascript|javascript\s+is\s+required|turn\s+on\s+javascript/i.test(rawBody);
  const hasEmptyAppMount = /<div\b[^>]*id=["'](?:root|app|__next|mount)["'][^>]*>\s*<\/div>/i.test(rawBody);
  const visibleText = decodeHtmlEntities(
    rawBody
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  );
  const words = visibleText ? visibleText.split(/\s+/).filter((w) => w.length > 1) : [];
  const wordCount = words.length;
  const isJsShell =
    (hasEmptyAppMount && wordCount < 45) ||
    (hasNoscriptJsWarning && wordCount < 35) ||
    (wordCount < 25 && !h1Texts.length && html.length < 15000);

  const passwordField = /<input\b[^>]*type=["']password["'][^>]*>/i.test(html);
  const loginCopy = /\b(sign in|log in|login required|members only|create an account to continue)\b/i.test(visibleText);
  const loginWall = Boolean(passwordField && (loginCopy || wordCount < 80));
  const pageSoft404 = /\b(page not found|404 not found|this page (does not|doesn't) exist)\b/i.test((title + " " + (h1Texts[0] || "")).toLowerCase());
  const visibleFaq = /\b(frequently asked questions|faq)\b/i.test(visibleText) && (h2Count + h3Count) >= 2;

  const structuredData = extractStructuredData(html);
  const entities = analyzeEntities(structuredData);

  return {
    title,
    metaDescription,
    viewport,
    robotsMeta,
    noindex: /\bnoindex\b/.test(robotsMeta),
    canonical,
    markdownAlternate: Boolean(markdownAlternate || (markdownHref && /\.md($|\?)/i.test(markdownHref))),
    favicon,
    htmlLang,
    ogTitle,
    ogDescription,
    ogImage,
    twitterCard,
    h1Count: h1Matches.length,
    h1First: h1Texts[0] || "",
    h2Count,
    h3Count,
    hasTime,
    imgTotal: imgTags.length,
    imgWithAlt,
    wordCount,
    isJsShell,
    loginWall,
    pageSoft404,
    visibleFaq,
    structuredData,
    entities
  };
}

function robotsPathMatch(rulePath, urlPath) {
  if (rulePath === "") return false;
  let pattern = rulePath;
  const anchoredEnd = pattern.endsWith("$");
  if (anchoredEnd) pattern = pattern.slice(0, -1);
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  const re = new RegExp("^" + escaped + (anchoredEnd ? "$" : ""));
  return re.test(urlPath);
}

export function parseRobotsTxt(text, contentType, status, urlPath = "/") {
  const defaultCrawlers = {};
  for (const bot of ALL_BOTS) defaultCrawlers[bot] = "allowed";

  if (status !== 200 || !text || looksLikeHtmlDocument(text, contentType)) {
    return {
      exists: false,
      missing: status !== 200,
      soft404: status === 200 && looksLikeHtmlDocument(text, contentType),
      sitemaps: [],
      crawlers: defaultCrawlers,
      blockedAiBots: [],
      blockedSearchBots: [],
      blockedTrainingBots: [],
      googleBlocked: false,
      allowedByDefault: status !== 200
    };
  }

  const lines = text.split(/\r?\n/);
  const sitemaps = [];
  const groups = [];
  let current = null;

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const directive = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (directive === "sitemap" && value) {
      sitemaps.push(value);
      continue;
    }
    if (directive === "user-agent") {
      if (!current || current.rules.length > 0) {
        current = { agents: [value.toLowerCase()], rules: [] };
        groups.push(current);
      } else {
        current.agents.push(value.toLowerCase());
      }
      continue;
    }
    if ((directive === "disallow" || directive === "allow") && current) {
      current.rules.push({ type: directive, path: value });
    }
  }

  function evaluateBot(botName) {
    const target = botName.toLowerCase();
    const specific = groups.filter((g) => g.agents.includes(target));
    const wildcard = groups.filter((g) => g.agents.includes("*"));
    const applicable = specific.length > 0 ? specific : wildcard;
    if (applicable.length === 0) return "allowed";

    let best = { type: "allow", length: -1 };
    for (const g of applicable) {
      for (const r of g.rules) {
        if (r.type === "disallow" && r.path === "") continue;
        if (!robotsPathMatch(r.path || "/", urlPath) && r.path !== "") continue;
        const length = (r.path || "").length;
        if (length > best.length || (length === best.length && r.type === "allow")) {
          best = { type: r.type, length };
        }
      }
    }
    return best.type === "disallow" ? "blocked" : "allowed";
  }

  const crawlers = {};
  for (const bot of ALL_BOTS) crawlers[bot] = evaluateBot(bot);
  const blockedAiBots = AI_BOTS.filter((bot) => crawlers[bot] === "blocked");
  const blockedSearchBots = SEARCH_AI_BOTS.filter((bot) => crawlers[bot] === "blocked");
  const blockedTrainingBots = TRAINING_BOTS.filter((bot) => crawlers[bot] === "blocked");
  return {
    exists: true,
    missing: false,
    soft404: false,
    sitemaps,
    crawlers,
    blockedAiBots,
    blockedSearchBots,
    blockedTrainingBots,
    googleBlocked: crawlers.Googlebot === "blocked",
    allowedByDefault: false
  };
}

function trainingCrawlerNote(blockedTrainingBots) {
  if (!blockedTrainingBots || blockedTrainingBots.length === 0) {
    return " GPTBot, ClaudeBot, and Google-Extended are training crawlers. Blocking them does not reduce the AI search score.";
  }
  return " Training crawlers blocked: " + blockedTrainingBots.join(", ") + ". GPTBot, ClaudeBot, and Google-Extended are training crawlers, so those blocks do not reduce the AI search score.";
}

export function parseSitemapXml(text, contentType, status) {
  if (status !== 200 || !text || looksLikeHtmlDocument(text, contentType)) {
    return {
      exists: false,
      soft404: status === 200 && looksLikeHtmlDocument(text, contentType),
      urlCount: 0,
      isIndex: false,
      lastmodCount: 0
    };
  }
  const hasUrlset = /<urlset\b/i.test(text);
  const hasIndex = /<sitemapindex\b/i.test(text);
  if (!hasUrlset && !hasIndex) {
    return { exists: false, soft404: false, urlCount: 0, isIndex: false, lastmodCount: 0 };
  }
  const locs = text.match(/<loc\b[^>]*>[\s\S]*?<\/loc>/gi) || [];
  const lastmods = text.match(/<lastmod\b[^>]*>[\s\S]*?<\/lastmod>/gi) || [];
  return {
    exists: true,
    soft404: false,
    urlCount: locs.length,
    isIndex: hasIndex,
    lastmodCount: lastmods.length
  };
}

export function parsePlainTextFile(text, contentType, status, minChars) {
  if (status !== 200 || !text || looksLikeHtmlDocument(text, contentType)) {
    return {
      exists: false,
      soft404: status === 200 && looksLikeHtmlDocument(text, contentType),
      wordCount: 0
    };
  }
  const cleaned = text.trim();
  if (cleaned.length < (minChars || 40)) {
    return { exists: false, soft404: false, wordCount: 0 };
  }
  return {
    exists: true,
    soft404: false,
    wordCount: cleaned.split(/\s+/).filter(Boolean).length
  };
}

function statusForPoints(earned, max) {
  if (max <= 0) return "working";
  if (earned >= max) return "working";
  if (earned <= 0) return "missing";
  return "warn";
}

function badgeForStatus(status) {
  if (status === "working") return "WORKING";
  if (status === "warn") return "PARTIAL";
  return "MISSING";
}

function makeCheck(def, googlePoints, aiPoints, detail) {
  const g = clampInt(googlePoints, 0, def.googleMax);
  const a = clampInt(aiPoints, 0, def.aiMax);
  const lost = (def.googleMax - g) + (def.aiMax - a);
  const status = statusForPoints(g + a, def.googleMax + def.aiMax);
  return {
    id: def.id,
    category: def.category,
    title: def.title,
    status,
    badge: badgeForStatus(status),
    detail,
    googlePoints: g,
    googleMax: def.googleMax,
    aiPoints: a,
    aiMax: def.aiMax,
    pointsLost: lost
  };
}

function defById(id) {
  return CHECK_DEFS.find((item) => item.id === id);
}

export function scoreChecks(signals) {
  const html = signals.html;
  const robots = signals.robots;
  const sitemap = signals.sitemap;
  const checks = [];

  checks.push(makeCheck(
    defById("https"),
    signals.httpsWorking ? 6 : 0,
    signals.httpsWorking ? 4 : 0,
    signals.httpsWorking
      ? "The audited URL is served over HTTPS with HTTP " + signals.httpStatus + "."
      : "The audited URL is not served cleanly over HTTPS, which weakens trust and indexing."
  ));

  let rawG = 0;
  let rawA = 0;
  let rawDetail = "";
  if (html.isJsShell) {
    rawDetail = "The page looks like a JavaScript shell with " + html.wordCount + " readable words in raw HTML. Bots that skip JavaScript see almost no copy.";
  } else if (html.wordCount >= 150) {
    rawG = 12; rawA = 14;
    rawDetail = "Raw HTML includes about " + html.wordCount + " visible words, so Google and AI crawlers can read the page without executing JavaScript.";
  } else if (html.wordCount >= 80) {
    rawG = 8; rawA = 10;
    rawDetail = "Raw HTML is readable, with about " + html.wordCount + " visible words. More plain copy would help both Google and AI summaries.";
  } else if (html.wordCount >= 40) {
    rawG = 5; rawA = 6;
    rawDetail = "Only about " + html.wordCount + " visible words appear in raw HTML, which is thin for search and AI citation.";
  } else {
    rawG = html.wordCount > 0 ? 2 : 0;
    rawA = html.wordCount > 0 ? 2 : 0;
    rawDetail = "Raw HTML has almost no readable copy (" + html.wordCount + " words).";
  }
  checks.push(makeCheck(defById("raw-html"), rawG, rawA, rawDetail));

  let titleG = 0;
  let titleA = 0;
  if (html.title.length >= 10 && html.metaDescription.length >= 40) {
    titleG = 8; titleA = 6;
  } else if (html.title && html.metaDescription) {
    titleG = 5; titleA = 4;
  } else if (html.title) {
    titleG = 3; titleA = 2;
  }
  checks.push(makeCheck(
    defById("title-meta"),
    titleG,
    titleA,
    (html.title ? "Title present (" + html.title.length + " chars). " : "Missing title tag. ") +
      (html.metaDescription ? "Meta description present (" + html.metaDescription.length + " chars)." : "Missing meta description.")
  ));

  let headG = 0;
  let headA = 0;
  if (html.h1Count === 1 && html.h1First.length >= 3 && html.h2Count + html.h3Count >= 1) {
    headG = 6; headA = 5;
  } else if (html.h1Count >= 1 && html.h1First.length >= 3) {
    headG = 4; headA = 3;
  } else if (html.h2Count + html.h3Count >= 1) {
    headG = 2; headA = 2;
  }
  checks.push(makeCheck(
    defById("headings"),
    headG,
    headA,
    html.h1Count
      ? html.h1Count + " H1 heading" + (html.h1Count === 1 ? "" : "s") + " and " + (html.h2Count + html.h3Count) + " subheadings found."
      : "No H1 heading found in raw HTML."
  ));

  checks.push(makeCheck(
    defById("viewport"),
    html.viewport ? 4 : 0,
    html.viewport ? 2 : 0,
    html.viewport ? "A mobile viewport tag is present." : "No mobile viewport tag was found."
  ));

  let canG = 0;
  let canA = 0;
  let canDetail = "No canonical tag found.";
  if (html.canonical.absolute && html.canonical.hostMatches) {
    canG = 6; canA = 3;
    canDetail = (html.canonical.isRelative ? "Relative canonical resolved to " : "Canonical URL set to ") + html.canonical.absolute + ".";
  } else if (html.canonical.href) {
    canG = 3; canA = 1;
    canDetail = "Canonical tag is present but does not clearly match this host: " + html.canonical.href + ".";
  }
  checks.push(makeCheck(defById("canonical"), canG, canA, canDetail));

  const ogCount = [html.ogTitle, html.ogDescription, html.ogImage].filter(Boolean).length;
  let ogG = 0;
  let ogA = 0;
  if (ogCount === 3) { ogG = 4; ogA = 4; }
  else if (ogCount === 2) { ogG = 3; ogA = 3; }
  else if (ogCount === 1) { ogG = 1; ogA = 1; }
  checks.push(makeCheck(
    defById("open-graph"),
    ogG,
    ogA,
    "Open Graph tags: " + ogCount + " of 3 set" + (html.twitterCard ? ", Twitter card present." : ".")
  ));

  let gRobG = 0;
  let gRobA = 0;
  let gRobDetail = "";
  if (robots.soft404) {
    gRobDetail = "robots.txt returned HTML instead of plain text, so Googlebot rules could not be read.";
  } else if (!robots.exists) {
    gRobG = 6; gRobA = 2;
    gRobDetail = "No robots.txt file was found. Missing robots.txt is treated as allowed by default for Googlebot.";
  } else if (!robots.googleBlocked) {
    gRobG = 6; gRobA = 2;
    gRobDetail = "robots.txt allows Googlebot to crawl the audited path.";
  } else {
    gRobDetail = "robots.txt blocks Googlebot from the audited path.";
  }
  checks.push(makeCheck(defById("robots-google"), gRobG, gRobA, gRobDetail));

  let aiG = 0;
  let aiA = 0;
  let aiDetail = "";
  if (robots.soft404) {
    aiDetail = "robots.txt returned HTML instead of plain text, so AI crawler rules could not be read.";
  } else if (!robots.exists) {
    aiG = 2; aiA = 16;
    aiDetail = "No robots.txt file was found. Missing robots.txt is treated as allowed by default for OAI-SearchBot, Claude-SearchBot, and PerplexityBot." + trainingCrawlerNote([]);
  } else {
    const allowedSearch = SEARCH_AI_BOTS.filter((bot) => robots.crawlers[bot] !== "blocked");
    aiA = allowedSearch.reduce((sum, bot) => sum + SEARCH_BOT_POINTS[bot], 0);
    aiG = allowedSearch.length === SEARCH_AI_BOTS.length ? 2 : allowedSearch.length >= 2 ? 1 : 0;
    const blockedSearch = robots.blockedSearchBots || SEARCH_AI_BOTS.filter((bot) => robots.crawlers[bot] === "blocked");
    const blockedTraining = robots.blockedTrainingBots || TRAINING_BOTS.filter((bot) => robots.crawlers[bot] === "blocked");
    aiDetail = blockedSearch.length
      ? "robots.txt blocks " + blockedSearch.join(", ") + ". Bot-specific groups override the wildcard group." + trainingCrawlerNote(blockedTraining)
      : "robots.txt allows OAI-SearchBot, Claude-SearchBot, and PerplexityBot." + trainingCrawlerNote(blockedTraining);
  }
  checks.push(makeCheck(defById("robots-ai"), aiG, aiA, aiDetail));

  let siteG = 0;
  let siteA = 0;
  let siteDetail = "No XML sitemap found at /sitemap.xml, /sitemap_index.xml, or in robots.txt.";
  if (sitemap.exists) {
    siteG = 8; siteA = 4;
    siteDetail = "Valid XML " + (sitemap.isIndex ? "sitemap index" : "sitemap") + " detected with " + sitemap.urlCount + " listed " + (sitemap.urlCount === 1 ? "entry" : "entries") + ".";
  } else if (sitemap.soft404) {
    siteDetail = "The sitemap URL returned HTML instead of XML.";
  }
  checks.push(makeCheck(defById("sitemap"), siteG, siteA, siteDetail));

  let llmsA = 0;
  const llmsBits = [];
  if (signals.llms.exists) {
    llmsA = 2;
    llmsBits.push("llms.txt (" + signals.llms.wordCount + " words)");
  }
  if (signals.llmsFull.exists) llmsBits.push("llms-full.txt");
  if (html.markdownAlternate || signals.markdownMirror) llmsBits.push("a Markdown mirror");
  const llmsDetail = signals.llms.exists
    ? "Optional llms.txt found" + (llmsBits.length > 1 ? ", plus " + llmsBits.slice(1).join(", ") : "") + ". This file is a small optional AI bonus and is not a Google ranking requirement."
    : "Optional llms.txt was not found. Publishing /llms.txt can add a small AI bonus. Google does not require llms.txt.";
  checks.push(makeCheck(
    defById("llms"),
    0,
    llmsA,
    llmsDetail
  ));

  let jsonG = 0;
  let jsonA = 0;
  let jsonDetail = "No JSON-LD or Microdata found on the audited page.";
  if (html.structuredData.validBlocks > 0) {
    jsonG = 9; jsonA = 10;
    jsonDetail = "Found " + html.structuredData.validBlocks + " valid JSON-LD " + (html.structuredData.validBlocks === 1 ? "block" : "blocks") +
      (html.structuredData.types.length ? " covering " + html.structuredData.types.slice(0, 8).join(", ") : "") +
      ". Nested @graph nodes are included.";
  } else if (html.structuredData.hasMicrodata) {
    jsonG = 5; jsonA = 5;
    jsonDetail = "Microdata was found, though JSON-LD would make entity signals clearer.";
  }
  checks.push(makeCheck(defById("jsonld"), jsonG, jsonA, jsonDetail));

  const ent = html.entities;
  let entG = 0;
  let entA = 0;
  const entBits = [];
  if (ent.subject === "person") {
    if (ent.primaryName) { entG += 2; entA += 4; entBits.push("Person name"); }
    if (ent.jobTitle || html.metaDescription) { entG += 1; entA += 2; entBits.push(ent.jobTitle ? "jobTitle" : "entity description"); }
    if (ent.sameAs.length) { entG += 1; entA += 3; entBits.push("sameAs"); }
    if (ent.knowsAbout.length) { entG += 1; entA += 1; entBits.push("knowsAbout"); }
  } else if (ent.subject === "organization" || ent.hasOrganization) {
    if (ent.primaryName || ent.hasOrganization) { entG += 2; entA += 4; entBits.push("Organization identity"); }
    if (ent.sameAs.length) { entG += 2; entA += 4; entBits.push("sameAs"); }
    if (html.metaDescription || html.title) { entG += 1; entA += 2; entBits.push("page description"); }
  } else {
    if (html.title) { entG += 2; entA += 4; entBits.push("page title as a fallback identity"); }
    if (ent.sameAs.length) { entG += 2; entA += 4; entBits.push("sameAs"); }
    if (html.metaDescription) { entG += 1; entA += 2; entBits.push("meta description"); }
  }
  entG = Math.min(5, entG);
  entA = Math.min(10, entA);
  let entDetail = entBits.length
    ? "Entity signals found: " + entBits.join(", ") + "."
    : "No clear Person or Organization entity details were found.";
  if (ent.founderOnlyPerson) {
    entDetail += " A founder Person nested under Organization is treated as company leadership, not as a personal profile subject.";
  }
  checks.push(makeCheck(defById("entity"), entG, entA, entDetail));

  let faqG = 0;
  let faqA = 0;
  let faqDetail = "No FAQPage schema or visible Q&A structure was found.";
  if (ent.hasFaq || ent.hasQa) {
    faqG = 4; faqA = 6;
    faqDetail = "FAQ or Q&A structured data is present on the audited page.";
  } else if (html.visibleFaq) {
    faqG = 2; faqA = 3;
    faqDetail = "Visible FAQ style headings were found, though FAQPage JSON-LD would be clearer for AI answers.";
  }
  checks.push(makeCheck(defById("faq"), faqG, faqA, faqDetail));

  let freshG = 0;
  let freshA = 0;
  const freshBits = [];
  if (ent.dateModified) { freshG += 2; freshA += 2; freshBits.push("dateModified"); }
  if (sitemap.lastmodCount > 0) { freshG += 2; freshA += 2; freshBits.push("sitemap lastmod"); }
  if (html.hasTime) freshBits.push("a time element");
  if (!ent.dateModified && !sitemap.lastmodCount && html.hasTime) {
    freshG = 1;
    freshA = 1;
  }
  checks.push(makeCheck(
    defById("freshness"),
    freshG,
    freshA,
    freshBits.length
      ? "Freshness signals found: " + freshBits.join(", ") + ". Time elements are optional when dateModified and sitemap lastmod are already present."
      : "No dateModified, time element, or sitemap lastmod was found."
  ));

  let redG = 0;
  let redA = 0;
  if (signals.httpUpgradesToHttps) { redG += 2; redA += 1; }
  if (signals.altRedirectStatus === "ok") { redG += 2; redA += 1; }
  if (signals.true404) { redG += 2; redA += 1; }
  checks.push(makeCheck(
    defById("redirects-404"),
    redG,
    redA,
    (signals.httpUpgradesToHttps ? "HTTP upgrades to HTTPS. " : "HTTP did not cleanly upgrade to HTTPS. ") +
      (signals.altRedirectStatus === "ok" ? "Alternate host handling looks consistent. " : "Alternate host handling needs review. ") +
      (signals.true404 ? "Unknown URLs return a true 404." : signals.soft404 ? "Unknown URLs return HTTP 200, a soft 404." : "Unknown URL check did not return a true 404.")
  ));

  let wallG = 6;
  let wallA = 3;
  let wallDetail = "The audited page is publicly readable, with no login wall or homepage soft 404 detected.";
  if (html.loginWall) {
    wallG = 0; wallA = 0;
    wallDetail = "The audited page looks gated by a login wall, so crawlers may not see the main content.";
  } else if (html.pageSoft404) {
    wallG = 0; wallA = 0;
    wallDetail = "The audited page looks like a soft 404: the URL loads, but the title or heading says the page was not found.";
  }
  checks.push(makeCheck(defById("access-wall"), wallG, wallA, wallDetail));

  let idxG = 0;
  let idxA = 0;
  if (!html.noindex) { idxG += 2; idxA += 1; }
  if (html.htmlLang) { idxG += 2; idxA += 1; }
  checks.push(makeCheck(
    defById("indexability"),
    idxG,
    idxA,
    (html.noindex ? "A noindex robots directive is present. " : "No noindex directive was found. ") +
      (html.htmlLang ? "Language is set to " + html.htmlLang + "." : "No html lang attribute was found.")
  ));

  return checks;
}

export function sumCheckScores(checks) {
  const google = checks.reduce((sum, item) => sum + item.googlePoints, 0);
  const ai = checks.reduce((sum, item) => sum + item.aiPoints, 0);
  const googleMax = checks.reduce((sum, item) => sum + item.googleMax, 0);
  const aiMax = checks.reduce((sum, item) => sum + item.aiMax, 0);
  return { google, ai, googleMax, aiMax };
}

function contentReadiness(signals) {
  const html = signals.html;
  let score = 0;
  if (!html.isJsShell && html.wordCount >= 80) score += 16;
  else if (!html.isJsShell && html.wordCount >= 40) score += 8;
  if (html.title && html.metaDescription) score += 8;
  if (html.h1First) score += 6;
  if (html.structuredData.validBlocks > 0) score += 12;
  if (html.entities.primaryName || html.entities.sameAs.length) score += 10;
  if (html.entities.hasFaq || html.visibleFaq) score += 8;
  if (signals.llms.exists) score += 2;
  if (signals.sitemap.exists) score += 4;
  if (html.entities.dateModified || html.hasTime || signals.sitemap.lastmodCount > 0) score += 4;
  if (html.loginWall || html.pageSoft404) score = Math.min(score, 20);
  return score;
}

export function scorePlatforms(signals) {
  const content = contentReadiness(signals);
  const crawlers = signals.robots.crawlers || {};
  const allowed = (bot) => crawlers[bot] !== "blocked";

  const platforms = [
    {
      id: "chatgpt",
      name: "ChatGPT",
      crawlers: ["OAI-SearchBot"],
      score: content + (allowed("OAI-SearchBot") ? 30 : 0),
      note: allowed("OAI-SearchBot")
        ? "OAI-SearchBot can crawl the audited path, which is the crawler ChatGPT search uses. GPTBot is a training crawler and does not change this search score."
        : "OAI-SearchBot is blocked, so ChatGPT search has a crawl gap even if other bots are allowed. GPTBot is a training crawler."
    },
    {
      id: "perplexity",
      name: "Perplexity",
      crawlers: ["PerplexityBot"],
      score: content + (allowed("PerplexityBot") ? 30 : 0),
      note: allowed("PerplexityBot")
        ? "PerplexityBot can crawl the audited path."
        : "PerplexityBot is blocked in robots.txt."
    },
    {
      id: "claude",
      name: "Claude",
      crawlers: ["Claude-SearchBot"],
      score: content + (allowed("Claude-SearchBot") ? 30 : 0),
      note: allowed("Claude-SearchBot")
        ? "Claude-SearchBot can crawl the audited path, which is the crawler Claude search uses. ClaudeBot is a training crawler and does not change this search score."
        : "Claude-SearchBot is blocked, so Claude search has a crawl gap. ClaudeBot is a training crawler."
    },
    {
      id: "google-ai-overviews",
      name: "Google AI Overviews",
      crawlers: ["Googlebot"],
      score: content + (allowed("Googlebot") ? 30 : 0),
      note: allowed("Googlebot")
        ? "Googlebot can crawl the audited path. Google-Extended is a training crawler and does not change this search score."
        : "Googlebot is blocked, which limits Google AI Overviews readiness. Google-Extended is a training crawler."
    }
  ].map((item) => ({
    ...item,
    score: clampInt(item.score, 0, 100),
    max: 100
  }));

  const ranked = platforms.slice().sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const tied = ranked[0].score === ranked[ranked.length - 1].score;
  return {
    platforms,
    bestPrepared: ranked[0],
    biggestGap: ranked[ranked.length - 1],
    tied,
    contentReadiness: content,
    disclaimer: "These scores measure technical readiness for each platform's crawlers and on-page signals. They are not live search rankings or citation counts."
  };
}

function getVerdict(score) {
  if (score >= 78) return { label: "Strong", tone: "working", secondary: "Well Positioned" };
  if (score >= 50) return { label: "Needs Work", tone: "warn", secondary: "Room to Grow" };
  return { label: "Weak", tone: "missing", secondary: "Needs Attention" };
}

function formatAuditDate() {
  return new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function detectBotFirewall(res) {
  if (!res || res.status === 0) return null;
  const status = res.status;
  const body = String(res.text || "").slice(0, 20000);
  const challengeMarkers = [
    /<title>\s*just a moment/i,
    /attention required!\s*\|\s*cloudflare/i,
    /cf-browser-verification|cf_chl_opt|challenge-platform|cf-challenge/i,
    /checking your browser before accessing/i,
    /verify you are (a )?human|are you a robot|unusual traffic from your/i
  ];
  const markerHit = challengeMarkers.some((re) => re.test(body));
  if (res.cfMitigated === "challenge") return "challenge";
  if (markerHit && (status === 200 || status === 403 || status === 429 || status === 503)) return "challenge";
  if (status === 403 || status === 503) return "blocked";
  return null;
}

function joinMissing(items) {
  if (items.length === 1) return items[0];
  if (items.length === 2) return items[0] + " and " + items[1];
  return items.slice(0, -1).join(", ") + ", and " + items[items.length - 1];
}

function fixCopy(check, signals) {
  const html = signals.html || {};
  const robots = signals.robots || {};
  const sitemap = signals.sitemap || {};
  const ent = html.entities || {};

  if (check.id === "title-meta") {
    const missing = [];
    if (!html.title) missing.push("a title tag");
    else if (html.title.length < 10) missing.push("a longer title");
    if (!html.metaDescription) missing.push("a meta description");
    else if (html.metaDescription.length < 40) missing.push("a longer meta description");
    return [
      "Add " + joinMissing(missing.length ? missing : ["a clear title and meta description"]),
      "Fill in only the missing title or description fields so the page states who it is for."
    ];
  }

  if (check.id === "headings") {
    const missing = [];
    if (!html.h1Count) missing.push("one H1 heading");
    else if (html.h1Count > 1) missing.push("a single H1 heading");
    if ((html.h2Count || 0) + (html.h3Count || 0) < 1) missing.push("supporting subheadings");
    return [
      "Add " + joinMissing(missing.length ? missing : ["clear headings"]),
      "Name only the heading levels that are missing so crawlers can outline the page."
    ];
  }

  if (check.id === "open-graph") {
    const missing = [];
    if (!html.ogTitle) missing.push("og:title");
    if (!html.ogDescription) missing.push("og:description");
    if (!html.ogImage) missing.push("og:image");
    return [
      "Add " + joinMissing(missing.length ? missing : ["Open Graph tags"]),
      "Add only the Open Graph tags that are missing so shared links show the right card."
    ];
  }

  if (check.id === "robots-ai") {
    const blocked = robots.blockedSearchBots || SEARCH_AI_BOTS.filter((bot) => robots.crawlers && robots.crawlers[bot] === "blocked");
    return [
      blocked.length ? "Allow " + joinMissing(blocked) : "Allow AI search crawlers",
      "Allow the blocked AI search crawlers on public pages you want cited. GPTBot, ClaudeBot, and Google-Extended are training crawlers and do not change the AI search score."
    ];
  }

  if (check.id === "llms") {
    return [
      "Optionally publish llms.txt",
      "llms.txt is an optional AI bonus worth 2 points. Google does not require it. Add /llms.txt only if you want that small extra signal."
    ];
  }

  if (check.id === "entity") {
    const missing = [];
    if (ent.subject === "person") {
      if (!ent.primaryName) missing.push("Person name");
      if (!ent.jobTitle && !html.metaDescription) missing.push("jobTitle");
      if (!ent.sameAs || !ent.sameAs.length) missing.push("sameAs profile links");
      if (!ent.knowsAbout || !ent.knowsAbout.length) missing.push("knowsAbout");
    } else if (ent.subject === "organization" || ent.hasOrganization) {
      if (!ent.primaryName && !ent.hasOrganization) missing.push("Organization identity");
      if (!ent.sameAs || !ent.sameAs.length) missing.push("sameAs profile links");
      if (!html.metaDescription && !html.title) missing.push("a page description");
    } else {
      if (!html.title) missing.push("a page title");
      if (!ent.sameAs || !ent.sameAs.length) missing.push("sameAs profile links");
      if (!html.metaDescription) missing.push("a meta description");
    }
    return [
      "Add " + joinMissing(missing.length ? missing : ["missing entity details"]),
      "Add only the entity fields that this page is missing."
    ];
  }

  if (check.id === "faq") {
    if (html.visibleFaq) {
      return [
        "Add FAQPage JSON-LD",
        "Visible FAQ headings are already present. Add FAQPage JSON-LD if you want the structured version."
      ];
    }
    return [
      "Add FAQ or Q&A structure",
      "Publish FAQPage JSON-LD or a clear question and answer section for common visitor questions."
    ];
  }

  if (check.id === "freshness") {
    const missing = [];
    if (!ent.dateModified) missing.push("dateModified in JSON-LD");
    if (!(sitemap.lastmodCount > 0)) missing.push("sitemap lastmod values");
    if (!missing.length && !html.hasTime) missing.push("time elements");
    return [
      "Add " + joinMissing(missing.length ? missing : ["freshness dates"]),
      "Add only the freshness dates that are missing. Time elements are optional when dateModified and sitemap lastmod are already present."
    ];
  }

  if (check.id === "redirects-404") {
    const missing = [];
    if (!signals.httpUpgradesToHttps) missing.push("an HTTP to HTTPS redirect");
    if (signals.altRedirectStatus !== "ok") missing.push("consistent www and root host handling");
    if (!signals.true404) missing.push("a true 404 for unknown URLs");
    return [
      "Fix " + joinMissing(missing.length ? missing : ["redirects and 404s"]),
      "Fix only the redirect or 404 checks that failed on this run."
    ];
  }

  if (check.id === "indexability") {
    const missing = [];
    if (html.noindex) missing.push("removal of the noindex tag");
    if (!html.htmlLang) missing.push("the html lang attribute");
    return [
      "Add " + joinMissing(missing.length ? missing : ["indexability signals"]),
      "Change only the indexability signals that are missing or blocking this page."
    ];
  }

  const map = {
    https: ["Serve the site over HTTPS", "Redirect every public URL to HTTPS so browsers, Google, and AI crawlers reach one trusted version."],
    "raw-html": ["Put the main copy in raw HTML", "Server render or prerender the page so crawlers receive the title, headings, and body text without running JavaScript."],
    viewport: ["Add a mobile viewport tag", "Include a viewport meta tag so mobile browsers and Google's mobile rendering use the right layout."],
    canonical: ["Set a canonical URL", "Add a canonical tag, absolute or relative, that resolves to the preferred HTTPS URL for this page."],
    "robots-google": ["Allow Googlebot in robots.txt", "Make sure robots.txt does not block Googlebot from public pages you want indexed."],
    sitemap: ["Publish an XML sitemap", "Add sitemap.xml or sitemap_index.xml and list it in robots.txt so new pages are discovered quickly."],
    jsonld: ["Add JSON-LD structured data", "Publish valid JSON-LD, including nested @graph nodes, for the site, organization, or person."],
    "access-wall": ["Keep public pages ungated", "Make sure the audited page is not a login wall or a soft 404 that hides the real content from crawlers."]
  };
  return map[check.id] || [check.title, check.detail];
}

export function buildReportFromSignals(signals) {
  const checks = scoreChecks(signals);
  const totals = sumCheckScores(checks);
  const platforms = scorePlatforms(signals);
  const googleScore = totals.google;
  const aiScore = totals.ai;
  const html = signals.html;
  const displayDomain = signals.domain;

  const workingWell = checks
    .filter((item) => item.status === "working")
    .slice(0, 4)
    .map((item) => ({ title: item.title + ".", detail: item.detail }));
  if (workingWell.length === 0) {
    workingWell.push({
      title: "Live public web presence.",
      detail: displayDomain + " responded to the audit request, which is the starting point for search and AI readiness."
    });
  }

  const lost = checks.filter((item) => item.pointsLost > 0).sort((a, b) => b.pointsLost - a.pointsLost || a.title.localeCompare(b.title));
  const holdingBack = lost.slice(0, 5).map((item) => ({ title: item.title, detail: item.detail }));
  if (holdingBack.length === 0) {
    holdingBack.push({
      title: "No scored gaps detected",
      detail: "All 18 checks earned full Google and AI points on this run."
    });
  }

  const priorityFixes = lost.slice(0, 5).map((item) => {
    const copy = fixCopy(item, signals);
    return {
      title: copy[0],
      impact: item.pointsLost >= 10 ? "HIGH IMPACT" : "MEDIUM IMPACT",
      detail: copy[1],
      googlePointsLost: item.googleMax - item.googlePoints,
      aiPointsLost: item.aiMax - item.aiPoints,
      pointsLost: item.pointsLost
    };
  });
  if (priorityFixes.length === 0) {
    priorityFixes.push({
      title: "Keep crawl files and structured data current",
      impact: "MEDIUM IMPACT",
      detail: "When you publish new pages, update the sitemap and JSON-LD so Google and AI tools see the latest version.",
      googlePointsLost: 0,
      aiPointsLost: 0,
      pointsLost: 0
    });
  }

  const googleSummary = html.isJsShell
    ? "Google receives a JavaScript shell first, with little plain HTML to index."
    : googleScore >= 78
    ? "Google receives readable HTML with crawl files, metadata, and structure that add up cleanly on the 18 check score."
    : googleScore >= 50
    ? "Google can read the page, though missing crawl signals or metadata are leaving points on the table."
    : "Key technical gaps make it hard for Google to crawl, understand, and index this site reliably.";

  const aiSummary = html.isJsShell
    ? "Most AI crawlers do not run JavaScript, so they see a blank page shell and cannot summarize the site."
    : aiScore >= 78
    ? "AI assistants can read plain HTML, follow crawler rules, and find structured context about the site."
    : aiScore >= 50
    ? "AI bots can read some of the page, though crawler access or structured data still leave points unused."
    : "AI crawlers lack clean HTML, entity context, or crawl access needed to cite this site accurately.";

  const summaryNote =
    googleScore >= 78 && aiScore >= 78
      ? displayDomain + " has a strong technical foundation. Google scored " + googleScore + "/100 and AI scored " + aiScore + "/100 from the 18 checks. Best prepared platform: " + platforms.bestPrepared.name + "."
      : displayDomain + " scored " + googleScore + "/100 for Google and " + aiScore + "/100 for AI. The largest platform gap is " + platforms.biggestGap.name + " at " + platforms.biggestGap.score + "/100.";

  return {
    domain: displayDomain,
    auditedUrl: signals.auditedUrl,
    reviewedDate: formatAuditDate(),
    googleSeoScore: googleScore,
    aiSearchScore: aiScore,
    googleVerdict: getVerdict(googleScore),
    aiVerdict: getVerdict(aiScore),
    googleSummary,
    aiSummary,
    scoring: {
      checkCount: 18,
      googleMax: 100,
      aiMax: 100,
      googleEarned: googleScore,
      aiEarned: aiScore,
      method: "Each of the 18 checks awards exact Google points and AI points. The Google score is the sum of Google points. The AI score is the sum of AI points. There are no hidden caps."
    },
    platformReadiness: platforms,
    metrics: {
      httpStatus: signals.httpStatus,
      elapsedMs: signals.elapsedMs,
      htmlBytes: signals.htmlBytes,
      wordCount: html.wordCount,
      isJsShell: html.isJsShell,
      title: html.title,
      metaDescription: html.metaDescription,
      canonical: html.canonical.absolute || html.canonical.href,
      h1First: html.h1First,
      h1Count: html.h1Count,
      h2Count: html.h2Count,
      h3Count: html.h3Count,
      viewport: Boolean(html.viewport),
      htmlLang: html.htmlLang,
      ogCount: [html.ogTitle, html.ogDescription, html.ogImage].filter(Boolean).length,
      robotsExists: signals.robots.exists,
      robotsAllowedByDefault: Boolean(signals.robots.allowedByDefault),
      robotsCrawlers: signals.robots.crawlers,
      blockedSearchBots: signals.robots.blockedSearchBots || [],
      blockedTrainingBots: signals.robots.blockedTrainingBots || [],
      sitemapExists: signals.sitemap.exists,
      sitemapUrlCount: signals.sitemap.urlCount,
      llmsExists: signals.llms.exists,
      llmsFullExists: signals.llmsFull.exists,
      jsonLdTypes: html.structuredData.types,
      jsonLdBlocks: html.structuredData.validBlocks,
      entitySubject: html.entities.subject,
      loginWall: html.loginWall,
      pageSoft404: html.pageSoft404
    },
    snapshot: checks,
    workingWell,
    holdingBack,
    priorityFixes,
    summaryNote
  };
}

export async function collectSignals(targetUrl, fetchImpl) {
  const fetchOpts = fetchImpl ? { fetchImpl } : {};
  const inputHost = targetUrl.hostname;
  const httpsTarget = "https://" + inputHost + (targetUrl.pathname || "/") + (targetUrl.search || "");

  let mainRes = await safeFetch(httpsTarget, { timeoutMs: FETCH_TIMEOUT_MS, maxBytes: MAX_BODY_BYTES, ...fetchOpts });
  let httpsWorking = mainRes.status >= 200 && mainRes.status < 400;
  if (!httpsWorking && targetUrl.protocol === "http:") {
    mainRes = await safeFetch(targetUrl.toString(), { timeoutMs: FETCH_TIMEOUT_MS, maxBytes: MAX_BODY_BYTES, ...fetchOpts });
  }
  if (mainRes.status === 0) {
    return { error: "Could not reach " + inputHost + ". " + (mainRes.error || "The site did not respond in time.") };
  }
  const firewall = detectBotFirewall(mainRes);
  if (firewall) {
    return {
      error: inputHost + " uses a bot firewall or security check (HTTP " + mainRes.status + ") that blocked this automated audit, so the page content could not be read.",
      blockedByFirewall: true,
      targetStatus: mainRes.status
    };
  }

  let finalParsed;
  try {
    finalParsed = new URL(mainRes.finalUrl || httpsTarget);
  } catch {
    finalParsed = targetUrl;
  }

  const origin = finalParsed.origin;
  const displayDomain = finalParsed.hostname.replace(/^www\./i, "");
  const isWww = finalParsed.hostname.toLowerCase().startsWith("www.");
  const alternateHost = isWww ? finalParsed.hostname.slice(4) : "www." + finalParsed.hostname;
  const auditedPath = finalParsed.pathname || "/";

  const [httpUpgradeRes, altHostRes, robotsRes, llmsRes, llmsFullRes, notFoundRes] = await Promise.all([
    safeFetch("http://" + finalParsed.hostname + "/", { timeoutMs: SHORT_TIMEOUT_MS, redirect: "manual", readBody: false, ...fetchOpts }),
    safeFetch("https://" + alternateHost + "/", { timeoutMs: SHORT_TIMEOUT_MS, redirect: "manual", readBody: false, ...fetchOpts }),
    safeFetch(origin + "/robots.txt", { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: 120 * 1024, accept: "text/plain,*/*;q=0.5", ...fetchOpts }),
    safeFetch(origin + "/llms.txt", { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: 120 * 1024, accept: "text/plain,text/markdown,*/*;q=0.5", ...fetchOpts }),
    safeFetch(origin + "/llms-full.txt", { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: 180 * 1024, accept: "text/plain,text/markdown,*/*;q=0.5", ...fetchOpts }),
    safeFetch(origin + "/__seo-audit-404-check-8472", { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: 32 * 1024, ...fetchOpts })
  ]);

  const robots = parseRobotsTxt(robotsRes.text, robotsRes.contentType, robotsRes.status, auditedPath);
  const sitemapCandidates = [];
  if (robots.sitemaps.length > 0) sitemapCandidates.push(robots.sitemaps[0]);
  sitemapCandidates.push(origin + "/sitemap.xml", origin + "/sitemap_index.xml");

  let sitemapRes = { status: 0, text: "", contentType: "" };
  let sitemap = parseSitemapXml("", "", 0);
  for (const candidate of sitemapCandidates) {
    try {
      const parsedCandidate = new URL(candidate, origin);
      if (isBlockedHostname(parsedCandidate.hostname)) continue;
      sitemapRes = await safeFetch(parsedCandidate.toString(), {
        timeoutMs: SHORT_TIMEOUT_MS,
        maxBytes: 250 * 1024,
        accept: "application/xml,text/xml,*/*;q=0.5",
        ...fetchOpts
      });
      sitemap = parseSitemapXml(sitemapRes.text, sitemapRes.contentType, sitemapRes.status);
      if (sitemap.exists) break;
    } catch {
      // try next candidate
    }
  }

  const html = parseHtmlDocument(mainRes.text || "", finalParsed.toString());
  let markdownMirror = false;
  if (html.markdownAlternate) {
    markdownMirror = true;
  }

  const httpUpgradesToHttps =
    httpUpgradeRes.status >= 300 &&
    httpUpgradeRes.status < 400 &&
    /^https:\/\//i.test(httpUpgradeRes.location || "");

  let altRedirectStatus = "ok";
  if (altHostRes.status >= 300 && altHostRes.status < 400 && altHostRes.location) {
    try {
      const locUrl = new URL(altHostRes.location, "https://" + alternateHost + "/");
      const locRoot = locUrl.hostname.replace(/^www\./i, "").toLowerCase();
      altRedirectStatus = locRoot === displayDomain.toLowerCase() ? "ok" : "broken";
    } catch {
      altRedirectStatus = "warn";
    }
  } else if (altHostRes.status === 200) {
    altRedirectStatus = "ok";
  } else if (altHostRes.status === 0) {
    altRedirectStatus = "warn";
  }

  return {
    domain: displayDomain,
    auditedUrl: finalParsed.toString(),
    httpStatus: mainRes.status,
    elapsedMs: mainRes.elapsedMs,
    htmlBytes: mainRes.bytes,
    httpsWorking: httpsWorking && finalParsed.protocol === "https:",
    html,
    robots,
    sitemap,
    llms: parsePlainTextFile(llmsRes.text, llmsRes.contentType, llmsRes.status, 40),
    llmsFull: parsePlainTextFile(llmsFullRes.text, llmsFullRes.contentType, llmsFullRes.status, 40),
    markdownMirror,
    httpUpgradesToHttps,
    altRedirectStatus,
    true404: notFoundRes.status === 404 || notFoundRes.status === 410,
    soft404: notFoundRes.status === 200
  };
}

export async function runAudit(targetUrl, fetchImpl) {
  const signals = await collectSignals(targetUrl, fetchImpl);
  if (signals.error) return signals;
  return buildReportFromSignals(signals);
}
