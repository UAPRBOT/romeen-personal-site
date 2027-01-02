// Search & AI Audit Engine v2.0 (24 checks)
// Runs on romeen-seo-ai-audit Cloudflare Worker for https://romeenkhakzad.com/audit/

var MAX_HTML_BYTES = 1024 * 1024;
var MAX_TEXT_BYTES = 150 * 1024;
var FETCH_TIMEOUT_MS = 8e3;
var SHORT_TIMEOUT_MS = 5e3;
var MAX_REDIRECTS = 5;
var USER_AGENT = "Mozilla/5.0 (compatible; RomeenSearchAudit/2.0; +https://romeenkhakzad.com/audit/)";
var AI_BOTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended"];
function isPrivateIpv4(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const p = m.slice(1).map(Number);
  if (p.some((n) => n < 0 || n > 255)) return true;
  const [a, b] = p;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && (b === 168 || b === 0 || b === 88)) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && p[2] === 100) return true;
  if (a === 203 && b === 0 && p[2] === 113) return true;
  if (a >= 224) return true;
  return false;
}
function isBlockedHostname(hostname) {
  const h = String(hostname || "").toLowerCase().replace(/\.$/, "");
  if (!h) return true;
  if (h.startsWith("[") || h.includes(":")) return true;
  if (/^\d+$/.test(h) || /^0x[0-9a-f]+$/i.test(h)) return true;
  const blockedSuffixes = [".localhost", ".local", ".internal", ".home.arpa", ".lan", ".intranet", ".corp", ".onion", ".test", ".invalid", ".example"];
  if (h === "localhost" || blockedSuffixes.some((s) => h.endsWith(s))) return true;
  if (h === "metadata" || h === "metadata.google.internal") return true;
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(h)) return true;
  if (!h.includes(".")) return true;
  if (!/^[a-z0-9.\-\u0080-\uffff]+$/.test(h)) return true;
  return false;
}
function validateUrl(rawInput) {
  const trimmed = String(rawInput || "").trim();
  if (!trimmed) return { error: "Please enter a website address." };
  if (trimmed.length > 500) return { error: "That address is too long. Please enter a standard website address." };
  const schemeMatch = /^([a-z][a-z0-9+.-]*):/i.exec(trimmed);
  if (schemeMatch && !/^https?:\/\//i.test(trimmed) && !/^[^@\/]+@/.test(trimmed) && !/^\d/.test(trimmed.slice(schemeMatch[0].length))) {
    return { error: "Only http and https websites can be checked." };
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : "https://" + trimmed;
  let parsed;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { error: "That does not look like a valid website address." };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { error: "Only http and https websites can be checked." };
  }
  if (parsed.username || parsed.password) return { error: "Addresses with embedded usernames or passwords are not allowed." };
  if (parsed.port && parsed.port !== "80" && parsed.port !== "443") {
    return { error: "Custom ports are not supported." };
  }
  if (isBlockedHostname(parsed.hostname)) {
    return { error: "Private, local, and internal network addresses cannot be checked. Please enter a public website." };
  }
  parsed.hash = "";
  return { url: parsed };
}
async function resolvesToPrivateAddress(hostname) {
  const lookups = ["A", "AAAA"].map(async (type) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3e3);
    try {
      const res = await fetch("https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(hostname) + "&type=" + type, {
        headers: { Accept: "application/dns-json" },
        signal: controller.signal
      });
      if (!res.ok) return { ok: false, addrs: [] };
      const data = await res.json();
      return { ok: true, addrs: (data.Answer || []).filter((a) => a.type === 1 || a.type === 28).map((a) => String(a.data)) };
    } catch {
      return { ok: false, addrs: [] };
    } finally {
      clearTimeout(timer);
    }
  });
  const results = await Promise.all(lookups);
  if (results.some((item) => !item.ok)) return { lookupFailed: true, privateAddress: false };
  const addrs = results.flatMap((item) => item.addrs);
  for (const a of addrs) {
    if (a.includes(":")) {
      const v6 = a.toLowerCase();
      if (v6 === "::1" || v6 === "::" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6)) return { lookupFailed: false, privateAddress: true };
      const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v6);
      if (mapped && isPrivateIpv4(mapped[1])) return { lookupFailed: false, privateAddress: true };
    } else if (isPrivateIpv4(a)) {
      return { lookupFailed: false, privateAddress: true };
    }
  }
  return { lookupFailed: false, privateAddress: false };
}
async function readLimitedText(response, maxBytes) {
  if (!response.body || typeof response.body.getReader !== "function") {
    const text2 = await response.text();
    return { text: text2.slice(0, maxBytes), bytes: text2.length, truncated: text2.length > maxBytes };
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
        }
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } catch {
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { text: new TextDecoder("utf-8", { fatal: false }).decode(merged), bytes: total, truncated };
}
async function singleFetch(urlString, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || FETCH_TIMEOUT_MS);
  const started = Date.now();
  try {
    const res = await fetch(urlString, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "User-Agent": options.userAgent || USER_AGENT,
        "Accept": options.accept || "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5",
        "Accept-Language": "en-US,en;q=0.9"
      }
    });
    let text2 = "";
    let bytes = 0;
    let truncated = false;
    if (options.readBody !== false) {
      const body = await readLimitedText(res, options.maxBytes || MAX_HTML_BYTES);
      text2 = body.text;
      bytes = body.bytes;
      truncated = body.truncated;
    }
    return {
      status: res.status,
      contentType: (res.headers.get("content-type") || "").toLowerCase(),
      location: res.headers.get("location") || "",
      xRobotsTag: (res.headers.get("x-robots-tag") || "").toLowerCase(),
      cfMitigated: (res.headers.get("cf-mitigated") || "").toLowerCase(),
      linkHeader: res.headers.get("link") || "",
      contentSignal: (res.headers.get("content-signal") || "").toLowerCase(),
      text: text2,
      bytes,
      truncated,
      elapsedMs: Date.now() - started,
      error: null
    };
  } catch (err) {
    return {
      status: 0,
      contentType: "",
      location: "",
      xRobotsTag: "",
      cfMitigated: "",
      linkHeader: "",
      contentSignal: "",
      text: "",
      bytes: 0,
      truncated: false,
      elapsedMs: Date.now() - started,
      error: err && err.name === "AbortError" ? "Request timed out" : String(err && err.message ? err.message : err)
    };
  } finally {
    clearTimeout(timer);
  }
}
async function safeFetch(startUrl, options = {}) {
  let current = new URL(startUrl);
  const chain = [];
  const checkedHosts = /* @__PURE__ */ new Set();
  const started = Date.now();
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (current.protocol !== "http:" && current.protocol !== "https:") {
      return { status: 0, finalUrl: current.toString(), chain, error: "Redirected to a non web address.", blocked: true, text: "", bytes: 0 };
    }
    if (current.port && current.port !== "80" && current.port !== "443" || isBlockedHostname(current.hostname)) {
      return { status: 0, finalUrl: current.toString(), chain, error: "Redirected to a private or blocked address.", blocked: true, text: "", bytes: 0 };
    }
    if (!checkedHosts.has(current.hostname)) {
      checkedHosts.add(current.hostname);
      const addressCheck = await resolvesToPrivateAddress(current.hostname);
      if (addressCheck.lookupFailed) {
        return { status: 0, finalUrl: current.toString(), chain, error: "The address could not be checked because DNS lookup failed.", blocked: true, text: "", bytes: 0 };
      }
      if (addressCheck.privateAddress) {
        return { status: 0, finalUrl: current.toString(), chain, error: "That address points to a private network.", blocked: true, text: "", bytes: 0 };
      }
    }
    const res = await singleFetch(current.toString(), options);
    const isRedirect = [301, 302, 303, 307, 308].includes(res.status) && res.location;
    if (!isRedirect) {
      return { ...res, finalUrl: current.toString(), chain, redirected: chain.length > 0, elapsedMs: Date.now() - started };
    }
    chain.push({ from: current.toString(), status: res.status, to: res.location });
    try {
      current = new URL(res.location, current);
    } catch {
      return { ...res, finalUrl: current.toString(), chain, error: "Invalid redirect location.", elapsedMs: Date.now() - started };
    }
  }
  return { status: 0, finalUrl: current.toString(), chain, error: "Too many redirects.", text: "", bytes: 0, elapsedMs: Date.now() - started };
}
function decodeHtmlEntities(str) {
  return String(str || "").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&#x([0-9a-f]+);/gi, (_, code) => {
    const n = parseInt(code, 16);
    return Number.isFinite(n) && n < 65536 ? String.fromCharCode(n) : " ";
  }).replace(/&#(\d+);/g, (_, code) => {
    const n = Number(code);
    return Number.isFinite(n) && n < 65536 ? String.fromCharCode(n) : " ";
  }).replace(/\s+/g, " ").trim();
}
function getTagAttr(tagHtml, attrName) {
  const re = new RegExp("\\b" + attrName + `\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>]+))`, "i");
  const m = re.exec(tagHtml);
  if (!m) return "";
  return decodeHtmlEntities(m[1] ?? m[2] ?? m[3] ?? "");
}
function findMetaContent(html2, keyAttr, keyValue) {
  const metaRe = /<meta\b[^>]*>/gi;
  let match;
  while ((match = metaRe.exec(html2)) !== null) {
    const tag = match[0];
    if (getTagAttr(tag, keyAttr).toLowerCase() === keyValue.toLowerCase()) {
      const content = getTagAttr(tag, "content");
      if (content) return content;
    }
  }
  return "";
}
function findLinks(html2, relMatch) {
  const out = [];
  const linkRe = /<link\b[^>]*>/gi;
  let match;
  while ((match = linkRe.exec(html2)) !== null) {
    const tag = match[0];
    const rel = getTagAttr(tag, "rel").toLowerCase();
    if (!rel) continue;
    const tokens = rel.split(/\s+/);
    if (relMatch.some((r) => tokens.includes(r))) {
      out.push({ href: getTagAttr(tag, "href"), type: getTagAttr(tag, "type").toLowerCase(), tag });
    }
  }
  return out;
}
function findLinkHref(html2, relMatch) {
  const links = findLinks(html2, relMatch).filter((l) => l.href);
  return links.length ? links[0].href : "";
}
function resolveUrl(href, base) {
  if (!href) return "";
  try {
    return new URL(href, base).toString();
  } catch {
    return "";
  }
}
function looksLikeHtmlDocument(text2, contentType) {
  const sample = String(text2 || "").trim().slice(0, 600).toLowerCase();
  if ((contentType || "").includes("text/html") || (contentType || "").includes("application/xhtml")) return true;
  return sample.startsWith("<!doctype html") || sample.startsWith("<html") || sample.includes("<head>");
}
function normalizeType(t) {
  return String(t || "").trim().replace(/^https?:\/\/schema\.org\//i, "").replace(/^schema:/i, "");
}
function extractJsonLd(html2) {
  const types = /* @__PURE__ */ new Set();
  const nodes = [];
  const parents = /* @__PURE__ */ new Map();
  let blockCount = 0;
  let validBlocks = 0;
  let invalidBlocks = 0;
  const scriptRe = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  function walk(node, depth, parent) {
    if (!node || typeof node !== "object" || depth > 12) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1, parent);
      return;
    }
    nodes.push(node);
    if (parent) parents.set(node, parent);
    const t = node["@type"];
    if (Array.isArray(t)) t.forEach((x) => typeof x === "string" && types.add(normalizeType(x)));
    else if (typeof t === "string") types.add(normalizeType(t));
    for (const key of Object.keys(node)) {
      if (key === "@context" || key === "@type") continue;
      if (typeof node[key] === "object") walk(node[key], depth + 1, node);
    }
  }
  let m;
  while ((m = scriptRe.exec(html2)) !== null) {
    blockCount += 1;
    let raw = (m[1] || "").trim();
    if (!raw) {
      invalidBlocks += 1;
      continue;
    }
    raw = raw.replace(/^<!\[CDATA\[/, "").replace(/\]\]>$/, "").replace(/^<!--/, "").replace(/-->$/, "").trim();
    try {
      walk(JSON.parse(raw), 0, null);
      validBlocks += 1;
    } catch {
      invalidBlocks += 1;
    }
  }
  function isType(n, t) {
    const v = n && n["@type"];
    if (Array.isArray(v)) return v.some((x) => normalizeType(x) === t);
    return typeof v === "string" && normalizeType(v) === t;
  }
  const isAnyType = (n, list) => list.some((t) => isType(n, t));
  const persons = nodes.filter((n) => isType(n, "Person"));
  const profilePages = nodes.filter((n) => isType(n, "ProfilePage"));
  const articles = nodes.filter((n) => isAnyType(n, ["Article", "BlogPosting", "NewsArticle", "TechArticle"]));
  const byId = /* @__PURE__ */ new Map();
  for (const n of nodes) if (typeof n["@id"] === "string" && !byId.has(n["@id"])) byId.set(n["@id"], n);
  const deref = (v) => {
    if (v && typeof v === "object" && !Array.isArray(v) && typeof v["@id"] === "string" && Object.keys(v).length <= 2 && byId.has(v["@id"])) return byId.get(v["@id"]);
    return v;
  };
  const asList2 = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]).map(deref);
  const AUTHOR_KEYS = /* @__PURE__ */ new Set(["author", "publisher", "creator", "contributor", "editor", "reviewedBy", "copyrightHolder", "funder", "sponsor", "founder", "founders", "employee", "employees", "member", "members", "alumni"]);
  function referencedOnlyAsAuthor(person) {
    let seenAsAuthor = false;
    let seenElsewhere = false;
    for (const n of nodes) {
      if (n === person) continue;
      for (const key of Object.keys(n)) {
        const vals = asList2(n[key]);
        const hit = vals.includes(person) || typeof person["@id"] === "string" && (Array.isArray(n[key]) ? n[key] : [n[key]]).some((x) => x && typeof x === "object" && x["@id"] === person["@id"]);
        if (!hit) continue;
        if (AUTHOR_KEYS.has(key)) seenAsAuthor = true;
        else seenElsewhere = true;
      }
    }
    return seenAsAuthor && !seenElsewhere;
  }
  const subjectPersons = persons.filter((p) => {
    const rich = Boolean(p.jobTitle || p.sameAs || p.worksFor || p.alumniOf || p.knowsAbout);
    const mainEntityOfProfile = profilePages.some((pp) => asList2(pp.mainEntity).includes(p) || asList2(pp.about).includes(p));
    if (mainEntityOfProfile) return true;
    if (rich) return true;
    if (articles.length && referencedOnlyAsAuthor(p)) return false;
    return !referencedOnlyAsAuthor(p);
  });
  const profileHasPerson = profilePages.some((pp) => asList2(pp.mainEntity).concat(asList2(pp.about)).some((x) => x && isType(x, "Person")));
  const isTopLevelNode = (node) => {
    const parent = parents.get(node);
    if (!parent) return true;
    return !parents.get(parent) && Array.isArray(parent["@graph"]);
  };
  const SUPPORTING_PERSON_KEYS = /* @__PURE__ */ new Set(["author", "creator", "contributor", "editor", "reviewedBy", "copyrightHolder", "funder", "sponsor", "founder", "founders", "employee", "employees", "member", "members", "alumni"]);
  function referencedOnlyAsSupportingPerson(person) {
    let seenAsSupport = false;
    let seenElsewhere = false;
    for (const n of nodes) {
      if (n === person) continue;
      for (const key of Object.keys(n)) {
        if (key.startsWith("@")) continue;
        const vals = asList2(n[key]);
        const hit = vals.includes(person) || typeof person["@id"] === "string" && (Array.isArray(n[key]) ? n[key] : [n[key]]).some((x) => x && typeof x === "object" && x["@id"] === person["@id"]);
        if (!hit) continue;
        if (SUPPORTING_PERSON_KEYS.has(key)) seenAsSupport = true;
        else seenElsewhere = true;
      }
    }
    return seenAsSupport && !seenElsewhere;
  }
  const topLevelPersons = persons.filter((p) => isTopLevelNode(p) && !referencedOnlyAsSupportingPerson(p));
  const topLevelProfilePages = profilePages.filter(isTopLevelNode);
  const personFields = /* @__PURE__ */ new Set();
  const sameAsLinks = /* @__PURE__ */ new Set();
  for (const p of subjectPersons) {
    for (const f of ["name", "jobTitle", "sameAs", "image", "url", "worksFor", "alumniOf", "description", "knowsAbout", "address", "homeLocation", "email", "award", "hasCredential", "hasOccupation"]) {
      const v = p[f];
      if (v != null && !(Array.isArray(v) && v.length === 0) && v !== "") personFields.add(f);
    }
    for (const s of asList2(p.sameAs)) {
      if (typeof s === "string" && /^https?:\/\//i.test(s.trim())) sameAsLinks.add(s.trim());
      else if (s && typeof s === "object" && typeof s.url === "string") sameAsLinks.add(s.url);
    }
  }
  const ORG_TYPES = ["Organization", "Corporation", "LocalBusiness", "OnlineBusiness", "ProfessionalService", "NGO", "EducationalOrganization", "GovernmentOrganization"];
  const orgNodes = nodes.filter((n) => isAnyType(n, ORG_TYPES));
  const appNodes = nodes.filter((n) => isAnyType(n, ["SoftwareApplication", "WebApplication", "MobileApplication"]));
  const orgInfo = { present: orgNodes.length > 0, app: appNodes.length > 0, website: nodes.some((n) => isType(n, "WebSite")), types: [], sameAs: [], knowsAbout: false, description: false, contactPoint: false, founder: false };
  for (const n of orgNodes.concat(appNodes)) {
    const t = n["@type"];
    for (const x of Array.isArray(t) ? t : [t]) if (typeof x === "string" && !orgInfo.types.includes(normalizeType(x))) orgInfo.types.push(normalizeType(x));
    for (const s of asList2(n.sameAs)) {
      const v = typeof s === "string" ? s : s && typeof s.url === "string" ? s.url : "";
      if (/^https?:\/\//i.test(v.trim()) && !orgInfo.sameAs.includes(v.trim())) orgInfo.sameAs.push(v.trim());
    }
    const has = (v) => v != null && v !== "" && !(Array.isArray(v) && v.length === 0);
    if (has(n.knowsAbout)) orgInfo.knowsAbout = true;
    if (typeof n.description === "string" && n.description.trim().length >= 40) orgInfo.description = true;
    if (has(n.contactPoint) || has(n.email) || has(n.telephone)) orgInfo.contactPoint = true;
    if (has(n.founder) || has(n.founders)) orgInfo.founder = true;
  }
  if (orgInfo.website) orgInfo.types.push("WebSite");
  const faqNodes = nodes.filter((n) => isType(n, "FAQPage"));
  let faqQuestions = 0;
  for (const f of faqNodes) faqQuestions += asList2(f.mainEntity).filter((q) => q && isType(q, "Question")).length || asList2(f.mainEntity).length;
  const qaPages = nodes.filter((n) => isType(n, "QAPage")).length;
  const websiteNodes = nodes.filter((n) => isType(n, "WebSite"));
  const actionNodes = [];
  for (const n of nodes) {
    for (const a of asList2(n.potentialAction)) actionNodes.push(a);
  }
  const searchActions = actionNodes.filter((a) => a && (isType(a, "SearchAction") || a.target && (typeof a.target === "string" || a.target.urlTemplate || a.target.url)));
  const hasSearchAction = searchActions.some((a) => isType(a, "SearchAction") || /search/i.test(JSON.stringify(a.target || "")));
  const hasAnyPotentialAction = actionNodes.length > 0;
  const jobPostings = nodes.filter((n) => isType(n, "JobPosting"));
  const knowledgeRe = /wikidata\.org|wikipedia\.org|crunchbase\.com/i;
  const allSameAs = [];
  for (const n of nodes) {
    for (const s of asList2(n.sameAs)) {
      const v = typeof s === "string" ? s : s && typeof s.url === "string" ? s.url : "";
      if (v) allSameAs.push(v.trim());
    }
  }
  const knowledgeLinks = allSameAs.filter((u) => knowledgeRe.test(u));
  const authors = [];
  for (const n of articles) {
    for (const a of asList2(n.author)) {
      if (a && typeof a === "object") authors.push(a);
    }
  }
  const authorSameAs = [];
  for (const a of authors) {
    for (const s of asList2(a.sameAs)) {
      const v = typeof s === "string" ? s : s && typeof s.url === "string" ? s.url : "";
      if (v) authorSameAs.push(v.trim());
    }
  }
  const dates = [];
  for (const n of nodes) {
    for (const k of ["dateModified", "datePublished", "dateCreated"]) {
      if (typeof n[k] === "string" && n[k].trim()) dates.push({ key: k, value: n[k].trim() });
    }
  }
  return {
    blockCount,
    validBlocks,
    invalidBlocks,
    types: Array.from(types).slice(0, 20),
    hasPerson: subjectPersons.length > 0 || profileHasPerson,
    personOnlyAsAuthor: persons.length > 0 && subjectPersons.length === 0 && !profileHasPerson,
    hasProfilePage: profilePages.length > 0,
    hasTopLevelPerson: topLevelPersons.length > 0,
    hasTopLevelProfilePage: topLevelProfilePages.length > 0,
    personFields: Array.from(personFields),
    sameAs: Array.from(sameAsLinks),
    faqPages: faqNodes.length,
    faqQuestions,
    qaPages,
    dates,
    org: orgInfo,
    hasSearchAction,
    hasAnyPotentialAction,
    jobPostingCount: jobPostings.length,
    knowledgeLinks,
    authorCount: authors.length,
    authorSameAs
  };
}
function stripToText(fragment) {
  return decodeHtmlEntities(
    String(fragment || "").replace(/<!--[\s\S]*?-->/g, " ").replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<style\b[\s\S]*?<\/style>/gi, " ").replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ").replace(/<svg\b[\s\S]*?<\/svg>/gi, " ").replace(/<template\b[\s\S]*?<\/template>/gi, " ").replace(/<[^>]+>/g, " ")
  );
}
var ROLE_WORDS = /\b(engineer|developer|nurse|manager|designer|analyst|director|specialist|consultant|founder|lead|teacher|accountant|attorney|lawyer|scientist|coordinator|officer|executive|architect|writer|marketer|recruiter|sales|product|data|software|registered|rn|student|graduate|professional|strategist|advisor|administrator|technician|therapist|pharmacist|physician|assistant|associate|vp|president|owner|creator|researcher|educator|coach|operations|finance|marketing|human resources|hr|customer success|support|intern|candidate|portfolio|entrepreneur|photographer|chef|pilot|mechanic|electrician|planner|producer|editor|clinician|counselor|psychologist|economist|buyer|merchandiser|underwriter|auditor|bookkeeper|paralegal|realtor|broker|trainer|instructor|professor|principal)\b/i;
function parseHtml(html2, finalUrl, headers) {
  const clean2 = html2.replace(/<!--[\s\S]*?-->/g, " ");
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(clean2);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]) : "";
  const metaDescription = findMetaContent(clean2, "name", "description");
  const viewport = findMetaContent(clean2, "name", "viewport");
  const robotsMeta = (findMetaContent(clean2, "name", "robots") + " " + findMetaContent(clean2, "name", "googlebot")).toLowerCase();
  const canonicalLinks = findLinks(clean2, ["canonical"]).filter((l) => l.href);
  const canonicalRaw = canonicalLinks.length ? canonicalLinks[0].href : "";
  const canonical = resolveUrl(canonicalRaw, finalUrl);
  const favicon = findLinkHref(clean2, ["icon", "shortcut", "apple-touch-icon"]);
  const htmlTagMatch = /<html\b[^>]*>/i.exec(clean2);
  const htmlLang = htmlTagMatch ? getTagAttr(htmlTagMatch[0], "lang") : "";
  const og = {
    title: findMetaContent(clean2, "property", "og:title"),
    description: findMetaContent(clean2, "property", "og:description"),
    image: findMetaContent(clean2, "property", "og:image") || findMetaContent(clean2, "property", "og:image:url"),
    url: findMetaContent(clean2, "property", "og:url")
  };
  const twitterCard = findMetaContent(clean2, "name", "twitter:card") || findMetaContent(clean2, "property", "twitter:card");
  const h1Matches = Array.from(clean2.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi));
  const h1Texts = h1Matches.map((m) => stripToText(m[1])).filter(Boolean);
  const subHeads = Array.from(clean2.matchAll(/<h([2-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi)).map((m) => stripToText(m[2])).filter(Boolean);
  const h2Count = (clean2.match(/<h2\b[^>]*>/gi) || []).length;
  const h3Count = (clean2.match(/<h3\b[^>]*>/gi) || []).length;
  const questionHeadings = subHeads.filter((t) => /\?\s*$/.test(t) || /^(what|how|why|who|when|where|which|can|do|does|is|are|should)\b/i.test(t) && /\?/.test(t));
  const faqMarkup = /itemtype\s*=\s*["']https?:\/\/schema\.org\/(FAQPage|Question)/i.test(clean2) || /<(details)\b/i.test(clean2) && (clean2.match(/<details\b/gi) || []).length >= 2;
  const imgTags = clean2.match(/<img\b[^>]*>/gi) || [];
  let imgWithAlt = 0;
  for (const tag of imgTags) if (/\balt\s*=/i.test(tag)) imgWithAlt += 1;
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(clean2);
  const rawBody = bodyMatch ? bodyMatch[1] : clean2;
  const visibleText = stripToText(rawBody);
  const wordCount = visibleText ? visibleText.split(/\s+/).filter((w) => w.length > 1).length : 0;
  const hasEmptyAppMount = /<(div|main|app-root)\b[^>]*id=["'](?:root|app|__next|___gatsby|mount)["'][^>]*>\s*<\/(?:div|main|app-root)>/i.test(rawBody) || /<app-root\b[^>]*>\s*<\/app-root>/i.test(rawBody);
  const hasNoscriptJsWarning = /enable\s+javascript|javascript\s+is\s+required|turn\s+on\s+javascript|requires\s+javascript/i.test(stripToText((rawBody.match(/<noscript\b[\s\S]*?<\/noscript>/gi) || []).join(" ")) + " " + (rawBody.match(/<noscript\b[\s\S]*?<\/noscript>/gi) || []).join(" "));
  const scriptCount = (clean2.match(/<script\b/gi) || []).length;
  const isJsShell = hasEmptyAppMount && wordCount < 45 || hasNoscriptJsWarning && wordCount < 35 || wordCount < 25 && !h1Texts.length && scriptCount > 0 && clean2.length < 15e3 && hasEmptyAppMount;
  const hasPasswordField = /<input\b[^>]*type\s*=\s*["']?password/i.test(rawBody);
  let finalPath = "/";
  try {
    finalPath = new URL(finalUrl).pathname + new URL(finalUrl).search;
  } catch {
  }
  const loginUrl = /\/(log-?in|sign-?in|signin|login|auth|account\/login|users\/sign_in|session\/new)(\/|\?|$)/i.test(finalPath);
  const loginText = /\b(sign in to continue|log in to continue|please (sign|log) in|you must be logged in|login required|sign in to view)\b/i.test(visibleText);
  const loginTitle = /\b(sign in|log in|login|sign-in)\b/i.test(title) && wordCount < 200;
  const loginWall = Boolean(
    hasPasswordField && wordCount < 150 || loginUrl && (hasPasswordField || loginTitle || wordCount < 150) || loginText && wordCount < 150
  );
  const anchors = Array.from(clean2.matchAll(/<a\b[^>]*>/gi)).map((m) => m[0]);
  const hrefs = anchors.map((a) => getTagAttr(a, "href")).filter(Boolean);
  const mailto = hrefs.some((h) => /^mailto:/i.test(h));
  const tel = hrefs.some((h) => /^tel:/i.test(h));
  const contactLink = hrefs.some((h) => {
    if (/^(mailto:|tel:|javascript:)/i.test(h)) return false;
    const path = h.split(/[?#]/)[0];
    return /(^|[\/_\-])(contact|contact-me|contactme|hire|hire-me|resume|cv)([\/_\-.]|$)/i.test(path);
  });
  const forms = Array.from(rawBody.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/gi)).map((m) => m[0]);
  const contactForm = forms.some((f) => !/<input\b[^>]*type\s*=\s*["']?password/i.test(f) && !/role\s*=\s*["']search/i.test(f) && !/<input\b[^>]*type\s*=\s*["']?search/i.test(f) && (/<textarea\b/i.test(f) || /type\s*=\s*["']?email/i.test(f) || /name\s*=\s*["']?(email|message)/i.test(f)));
  const emailText = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(visibleText);
  const linkedinLink = hrefs.some((h) => /^(https?:)?\/\/([a-z]+\.)?linkedin\.com\//i.test(h));
  const githubLink = hrefs.some((h) => /^(https?:)?\/\/(www\.)?github\.com\//i.test(h));
  const resumePdf = hrefs.some((h) => /\.pdf($|[?#])/i.test(h));
  const experienceWords = /\b(experience|work history|employment|projects|portfolio|case stud(y|ies)|publications)\b/i.test(visibleText);
  const skillsWords = /\b(skills|certifications?|licen[cs]es?|tools|technologies|expertise)\b/i.test(visibleText);
  const noindex = /\bnoindex\b|\bnone\b/.test(robotsMeta) || /\bnoindex\b/.test(headers.xRobotsTag || "");
  const mdAlternate = findLinks(clean2, ["alternate"]).filter((l) => l.type.includes("markdown") || /\.md($|[?#])/i.test(l.href));
  const mdLinks = hrefs.filter((h) => /\.md($|[?#])/i.test(h));
  const llmsLinked = hrefs.some((h) => /llms(-full)?\.txt($|[?#])/i.test(h)) || /href\s*=\s*["'][^"']*llms(-full)?\.txt/i.test(clean2);
  const agentToolMarkup = /\btoolname\s*=|\btooldescription\s*=|navigator\.modelContext|modelContext\.registerTool|webmcp/i.test(clean2);
  const labeledControls = (() => {
    const buttons = clean2.match(/<button\b[^>]*>[\s\S]*?<\/button>/gi) || [];
    const inputs = clean2.match(/<input\b[^>]*>/gi) || [];
    let total = 0;
    let named = 0;
    for (const b of buttons) {
      total += 1;
      if (/aria-label\s*=|aria-labelledby\s*=/i.test(b) || stripToText(b).trim()) named += 1;
    }
    for (const inp of inputs) {
      if (/type\s*=\s*["']?(hidden|submit|button|image)/i.test(inp)) continue;
      total += 1;
      const id = getTagAttr(inp, "id");
      if (/aria-label\s*=|aria-labelledby\s*=|placeholder\s*=/i.test(inp) || id && new RegExp(`<label\\b[^>]*for\\s*=\\s*["']` + id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + `["']`, "i").test(clean2)) named += 1;
    }
    return { total, named };
  })();
  const timeTags = Array.from(clean2.matchAll(/<time\b[^>]*>/gi)).map((m) => getTagAttr(m[0], "datetime")).filter(Boolean);
  const modifiedMeta = findMetaContent(clean2, "property", "article:modified_time") || findMetaContent(clean2, "name", "last-modified") || findMetaContent(clean2, "property", "og:updated_time") || findMetaContent(clean2, "name", "revised");
  return {
    title,
    metaDescription,
    viewport,
    canonical,
    canonicalRaw,
    canonicalCount: canonicalLinks.length,
    favicon,
    htmlLang,
    og,
    twitterCard,
    h1Count: h1Texts.length,
    h1First: h1Texts[0] || "",
    h2Count,
    h3Count,
    questionHeadings,
    faqMarkup,
    imgTotal: imgTags.length,
    imgWithAlt,
    wordCount,
    isJsShell,
    loginWall,
    contact: { mailto, tel, contactLink, contactForm, emailText, linkedinLink, githubLink },
    resumePdf,
    experienceWords,
    skillsWords,
    noindex,
    metaNoindex: /\bnoindex\b|\bnone\b/.test(robotsMeta),
    headerNoindex: /\bnoindex\b/.test(headers.xRobotsTag || ""),
    mdAlternate: mdAlternate.length > 0,
    mdLinks: mdLinks.length,
    llmsLinked,
    agentToolMarkup,
    labeledControls,
    timeTags,
    modifiedMeta,
    jsonLd: extractJsonLd(clean2)
  };
}
var AI_CRAWLERS_REPORTED = ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot"];
var TRAINING_CRAWLERS = ["GPTBot", "ClaudeBot", "Google-Extended"];
function listItems(items) {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return items[0] + " and " + items[1];
  return items.slice(0, -1).join(", ") + ", and " + items[items.length - 1];
}
function parseRobots(text2, contentType, status) {
  const base = { status, exists: false, soft404: false, unavailable: false, sitemaps: [], crawlers: {}, blockedAiBots: [], googleBlocked: false, explicitAiRules: [], contentSignals: [] };
  if (status === 0 || status >= 500 || status === 429) return { ...base, unavailable: true };
  if (status !== 200 || !text2 || !text2.trim()) return base;
  if (looksLikeHtmlDocument(text2, contentType)) return { ...base, soft404: true };
  const groups = [];
  const sitemaps = [];
  const contentSignals = [];
  let current = null;
  for (const rawLine of text2.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    const colon = line.indexOf(":");
    if (!line || colon === -1) continue;
    const directive = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (directive === "sitemap" && value) {
      sitemaps.push(value);
      continue;
    }
    if (directive === "content-signal" && value) {
      contentSignals.push(value);
      continue;
    }
    if (directive === "user-agent") {
      if (!current || current.rules.length > 0) {
        current = { agents: [value.toLowerCase()], rules: [] };
        groups.push(current);
      } else current.agents.push(value.toLowerCase());
      continue;
    }
    if ((directive === "disallow" || directive === "allow") && current) current.rules.push({ type: directive, path: value });
  }
  function matchesRoot(pattern) {
    if (!pattern) return false;
    const p = pattern.replace(/\$$/, "");
    if (p === "/" || p === "/*") return true;
    if (/^\*?\/?\*?$/.test(p) && p.includes("*")) return true;
    return false;
  }
  function evaluate(bot) {
    const target = bot.toLowerCase();
    const specific = groups.filter((g) => g.agents.includes(target));
    const applicable = specific.length ? specific : groups.filter((g) => g.agents.includes("*"));
    let best = null;
    for (const g of applicable) {
      for (const r of g.rules) {
        if (!matchesRoot(r.path)) continue;
        const len = r.path.replace(/\$$/, "").length;
        if (!best || len > best.len || len === best.len && r.type === "allow") best = { len, type: r.type };
      }
    }
    return { state: best && best.type === "disallow" ? "blocked" : "allowed", explicit: specific.length > 0 };
  }
  const crawlers = {};
  const explicitAiRules = [];
  for (const b of ["Googlebot", "Bingbot", ...AI_BOTS]) {
    const e = evaluate(b);
    crawlers[b] = e.state;
    if (e.explicit && AI_CRAWLERS_REPORTED.includes(b)) explicitAiRules.push(b);
  }
  return {
    ...base,
    exists: true,
    sitemaps,
    crawlers,
    explicitAiRules,
    blockedAiBots: AI_CRAWLERS_REPORTED.filter((b) => crawlers[b] === "blocked"),
    googleBlocked: crawlers.Googlebot === "blocked",
    contentSignals
  };
}
function parseSitemap(text2, contentType, status) {
  const none = { exists: false, soft404: status === 200 && looksLikeHtmlDocument(text2, contentType), urlCount: 0, isIndex: false, lastmods: [], childSitemaps: [] };
  if (status !== 200 || !text2 || looksLikeHtmlDocument(text2, contentType)) return none;
  const hasUrlset = /<urlset\b/i.test(text2);
  const hasIndex = /<sitemapindex\b/i.test(text2);
  if (!hasUrlset && !hasIndex) return none;
  const lastmods = Array.from(text2.matchAll(/<lastmod\b[^>]*>([\s\S]*?)<\/lastmod>/gi)).map((m) => m[1].trim()).filter(Boolean);
  const locs = Array.from(text2.matchAll(/<loc\b[^>]*>([\s\S]*?)<\/loc>/gi)).map((m) => decodeHtmlEntities(m[1].trim()));
  return { exists: true, soft404: false, urlCount: locs.length, isIndex: hasIndex && !hasUrlset, lastmods, childSitemaps: hasIndex && !hasUrlset ? locs : [] };
}
function parseLlms(text2, contentType, status) {
  if (status !== 200 || !text2 || looksLikeHtmlDocument(text2, contentType)) {
    return { exists: false, soft404: status === 200 && looksLikeHtmlDocument(text2, contentType), wordCount: 0 };
  }
  const cleaned = text2.trim();
  if (cleaned.length < 40) return { exists: false, soft404: false, wordCount: 0 };
  return { exists: true, soft404: false, wordCount: cleaned.split(/\s+/).filter(Boolean).length };
}
function detectFirewall(res) {
  if (!res || res.status === 0) return false;
  const body = String(res.text || "").slice(0, 2e4);
  const markers = [
    /<title>\s*just a moment/i,
    /attention required!\s*\|\s*cloudflare/i,
    /cf-browser-verification|cf_chl_opt|challenge-platform|cf-challenge/i,
    /checking your browser before accessing/i,
    /pardon our interruption|perimeterx|px-captcha/i,
    /verify you are (a )?human|are you a robot|unusual traffic from your/i
  ];
  if (res.cfMitigated === "challenge") return true;
  if (markers.some((re) => re.test(body)) && [200, 403, 429, 503].includes(res.status)) return true;
  return false;
}
function verdictFor(score) {
  if (score >= 80) return { label: "Strong", tone: "working", secondary: "Easy to read" };
  if (score >= 55) return { label: "Good start", tone: "warn", secondary: "Room to grow" };
  return { label: "Needs work", tone: "missing", secondary: "Hard to read" };
}
function formatDate() {
  return (/* @__PURE__ */ new Date()).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
}
function parseDateSafe(s) {
  const t = Date.parse(String(s || "").trim());
  return Number.isFinite(t) ? t : null;
}
function latestDate(list) {
  let best = null;
  for (const s of list) {
    const t = parseDateSafe(s);
    if (t != null && (best == null || t > best.t)) best = { t, s: String(s).trim() };
  }
  return best;
}
function shortDate(t) {
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}
var WEIGHTS = {
  "https": { google: 6, ai: 4 },
  "mobile": { google: 4, ai: 2 },
  "public": { google: 8, ai: 6 },
  "raw-html": { google: 12, ai: 14 },
  "headline": { google: 6, ai: 4 },
  "metadata": { google: 8, ai: 4 },
  "canonical": { google: 4, ai: 2 },
  "og": { google: 2, ai: 2 },
  "schema": { google: 6, ai: 6 },
  "entity": { google: 2, ai: 6 },
  "entity-id": { google: 2, ai: 4 },
  "search-action": { google: 4, ai: 2 },
  "robots": { google: 6, ai: 8 },
  "ai-firewall": { google: 4, ai: 6 },
  "sitemap": { google: 4, ai: 2 },
  "ai-formats": { google: 2, ai: 6 },
  "content-signals": { google: 0, ai: 2 },
  "qa": { google: 2, ai: 4 },
  "freshness": { google: 4, ai: 4 },
  "contact": { google: 4, ai: 2 },
  "content": { google: 2, ai: 2 },
  "structure": { google: 4, ai: 2 },
  "agent-tools": { google: 2, ai: 4 },
  "jobposting": { google: 2, ai: 2 }
};
var WHY_BY_ID = {
  https: "A slow page, or one without a secure connection, is harder for visitors and search tools to trust and revisit.",
  mobile: "Most recruiters and many AI tools open links on a phone first.",
  public: "Google and AI crawlers cannot sign in, and a noindex tag asks them to skip the page.",
  "raw-html": "Most AI crawlers read the HTML the server sends and do not run JavaScript.",
  headline: "A clear main heading tells visitors and search tools what the page is about.",
  metadata: "The title and description are often the first lines Google and AI tools quote.",
  canonical: "A canonical tag stops duplicate addresses from splitting ranking signals.",
  og: "Link previews shape how the page looks when it is shared in messages and AI tools.",
  schema: "Structured data tells search tools who the page is about in a form they can parse.",
  entity: "Profile links and identity details help tools connect the page to the right individual or company.",
  "entity-id": "A Wikidata, Wikipedia, or similar knowledge link helps tools confirm the entity behind the page.",
  "search-action": "A site search action tells tools how to search this website from the structured data.",
  robots: "If robots.txt blocks a search crawler, that crawler cannot read the page.",
  "ai-firewall": "A firewall can block AI crawlers even when robots.txt allows them.",
  sitemap: "A sitemap helps search engines find every page you want seen.",
  "ai-formats": "A plain text or Markdown version is easier for AI tools to read than a designed page.",
  "content-signals": "A Content-Signal line states whether search and AI tools may use the page.",
  qa: "Clear questions and answers are easy for AI answer tools to quote.",
  freshness: "A last-updated date helps tools see that the page is current.",
  contact: "Visitors who find the page need a clear way to get in touch.",
  content: "The page needs enough real detail for a reader to understand the individual or company.",
  structure: "Headings, language, and image text help both visitors and automated readers.",
  "agent-tools": "Published tools and labeled controls help AI agents use the site, not only read it.",
  jobposting: "JobPosting structured data helps search tools read a careers page as a real opening."
};
function buildPlatformReadiness(ctx) {
  const { checks, robots, html: html2, llms, llmsFull, mdMirror, sitemap } = ctx;
  const byId = {};
  for (const c of checks) byId[c.id] = c;
  const factorOf = (id) => {
    const c = byId[id];
    if (!c) return 0;
    return c.status === "working" ? 1 : c.status === "warn" ? 0.5 : 0;
  };
  const unreadable = html2.loginWall || html2.isJsShell || html2.noindex;
  function botAccess(names) {
    if (robots.unavailable) return { factor: 0.5, text: "robots.txt could not be read, so access is unknown" };
    const blocked = robots.exists ? names.filter((n) => robots.crawlers[n] === "blocked") : [];
    if (!blocked.length) {
      return { factor: 1, text: robots.exists ? names.join(" and ") + " allowed in robots.txt" : "no robots.txt, so " + names.join(" and ") + " allowed by default" };
    }
    if (blocked.length === names.length) return { factor: 0, text: blocked.join(" and ") + " blocked in robots.txt" };
    return { factor: 0.5, text: blocked.join(" and ") + " blocked in robots.txt, " + names.filter((n) => !blocked.includes(n)).join(" and ") + " allowed" };
  }
  const checkSignal = (id, points, label) => ({ label, points, factor: factorOf(id), text: byId[id] ? byId[id].title + ": " + (byId[id].status === "working" ? "working" : byId[id].status === "warn" ? "partial" : "missing") : "" });
  const botSignal = (names, points) => {
    const b = botAccess(names);
    return { label: "Crawler access (" + names.join(", ") + ")", points, factor: b.factor, text: b.text };
  };
  const readable = (points) => {
    let f = factorOf("raw-html");
    let t = byId["raw-html"].status === "working" ? "readable raw HTML" : byId["raw-html"].status === "warn" ? "thin raw HTML" : "JavaScript only shell";
    if (unreadable) {
      f = 0;
      t = html2.loginWall ? "page is behind a login" : html2.noindex ? "page is marked noindex" : "JavaScript only shell";
    }
    return { label: "Readable page text", points, factor: f, text: t };
  };
  const j = html2.jsonLd;
  const company = html2.siteType === "company";
  const org = j.org || { present: false, app: false, sameAs: [], knowsAbout: false };
  const orgPresent = Boolean(org.present || org.app);
  const personSchema = (points) => {
    if (company) {
      const f2 = orgPresent && org.sameAs.length ? 1 : orgPresent || j.validBlocks > 0 ? 0.5 : 0;
      return { label: "Organization structured data with sameAs", points, factor: f2, text: orgPresent ? org.sameAs.length ? "Organization with " + org.sameAs.length + " sameAs link" + (org.sameAs.length === 1 ? "" : "s") : "Organization without sameAs" : j.validBlocks > 0 ? "other structured data only" : "no structured data" };
    }
    const f = j.hasPerson || j.hasProfilePage ? 1 : j.validBlocks > 0 ? 0.5 : 0;
    return { label: "Person or ProfilePage structured data", points, factor: f, text: f === 1 ? "Person or ProfilePage found" : f === 0.5 ? "other structured data only" : "no structured data" };
  };
  const formats = (points, includeFull) => {
    const found = [];
    if (llms.exists) found.push("llms.txt");
    if (includeFull && llmsFull.exists) found.push("llms-full.txt");
    if (mdMirror.verified) found.push("Markdown version");
    const f = found.length ? 1 : html2.mdLinks > 0 || mdMirror.declared ? 0.5 : 0;
    return { label: "Optional AI bonus (" + (includeFull ? "llms.txt, llms-full.txt, or Markdown" : "llms.txt or Markdown") + ")", points, factor: f, text: found.length ? "found " + found.join(", ") : "none found (optional)" };
  };
  const qa = (points) => {
    const f = factorOf("qa");
    return { label: "Direct answers and Q&A", points, factor: f, text: f === 1 ? "FAQ or question headings found" : "no FAQ or question headings (optional)" };
  };
  const platforms = [
    {
      id: "chatgpt",
      name: "ChatGPT",
      signals: [
        botSignal(["OAI-SearchBot"], 24),
        readable(32),
        personSchema(22),
        { label: company ? "Organization sameAs links" : "sameAs profile links", points: 10, factor: (company ? org.sameAs.length : j.sameAs.length) ? 1 : 0, text: (company ? org.sameAs.length : j.sameAs.length) ? (company ? org.sameAs.length : j.sameAs.length) + " sameAs link" + ((company ? org.sameAs.length : j.sameAs.length) === 1 ? "" : "s") : "no sameAs links" },
        qa(10),
        formats(2, false)
      ]
    },
    {
      id: "perplexity",
      name: "Perplexity",
      signals: [
        botSignal(["PerplexityBot"], 20),
        (() => {
          const r = readable(16);
          const fast = byId["https"].status !== "missing";
          return { ...r, label: "Fast, clean HTML", factor: fast ? r.factor : 0, text: r.text + (fast ? "" : ", no HTTPS") };
        })(),
        { label: "Canonical and meta clarity", points: 16, factor: (factorOf("canonical") + factorOf("metadata")) / 2, text: "canonical " + byId["canonical"].status + ", title and description " + byId["metadata"].status },
        { label: "sitemap.xml", points: 16, factor: sitemap.exists ? 1 : 0, text: sitemap.exists ? "sitemap found" : "no sitemap found" },
        { label: "Freshness dates", points: 16, factor: factorOf("freshness"), text: byId["freshness"].badge.toLowerCase() },
        qa(16)
      ]
    },
    {
      id: "claude",
      name: "Claude",
      signals: [
        botSignal(["Claude-SearchBot"], 24),
        formats(2, true),
        { label: "Readable text and clear headings", points: 32, factor: (readable(1).factor + (html2.h1Count >= 1 && html2.h2Count + html2.h3Count >= 1 ? 1 : html2.h1Count >= 1 || html2.h2Count + html2.h3Count >= 1 ? 0.5 : 0)) / 2, text: readable(1).text + ", " + html2.h1Count + " main heading and " + (html2.h2Count + html2.h3Count) + " subheadings" },
        company ? { label: "Organization structured data with knowsAbout", points: 42, factor: orgPresent ? org.knowsAbout ? 1 : 0.5 : 0, text: orgPresent ? org.knowsAbout ? "Organization with knowsAbout" : "Organization without knowsAbout" : "no Organization structured data" } : { label: "Person structured data with knowsAbout", points: 42, factor: j.hasPerson || j.hasProfilePage ? j.personFields.includes("knowsAbout") ? 1 : 0.5 : 0, text: j.hasPerson || j.hasProfilePage ? j.personFields.includes("knowsAbout") ? "Person with knowsAbout" : "Person without knowsAbout" : "no Person structured data" }
      ]
    },
    {
      id: "google-ai",
      name: "Google AI Overviews",
      signals: [
        botSignal(["Googlebot"], 20),
        checkSignal("https", 16, "HTTPS and speed"),
        checkSignal("mobile", 8, "Mobile friendly setup"),
        { label: "Canonical and sitemap.xml", points: 16, factor: (factorOf("canonical") + (sitemap.exists ? 1 : 0.5)) / 2, text: "canonical " + byId["canonical"].status + ", sitemap " + (sitemap.exists ? "found" : "not found") },
        (() => {
          const p = company ? orgPresent : j.hasPerson || j.hasProfilePage;
          const f = j.faqPages > 0;
          return { label: company ? "Organization or FAQ structured data" : "Person, ProfilePage, or FAQ structured data", points: 24, factor: p && f ? 1 : p || f ? 0.5 : 0, text: [p ? company ? "Organization" : "Person or ProfilePage" : "", f ? "FAQPage" : ""].filter(Boolean).join(" and ") || "none found" };
        })(),
        { label: "Clear content structure", points: 16, factor: (readable(1).factor + factorOf("structure")) / 2, text: readable(1).text + ", structure " + byId["structure"].status }
      ]
    }
  ];
  const results = platforms.map((p) => {
    const possible = p.signals.reduce((s, x) => s + x.points, 0);
    if (possible !== 100) throw new Error("Platform weights for " + p.name + " do not add up to 100.");
    const signals = p.signals.map((x) => ({ label: x.label, points: x.points, earned: x.points * x.factor, result: x.factor === 1 ? "working" : x.factor > 0 ? "partial" : "missing", detail: x.text }));
    const score = signals.reduce((s, x) => s + x.earned, 0);
    const crawlers = p.signals.flatMap((x) => {
      const match = /^Crawler access \((.+)\)$/.exec(x.label || "");
      return match ? match[1].split(",").map((name) => name.trim()).filter(Boolean) : [];
    });
    const summary = signals.map((x) => x.label + ": " + x.detail).slice(0, 3).join(". ");
    return { id: p.id, name: p.name, score, verdict: verdictFor(score), signals, crawlers, summary, note: summary };
  });
  const sorted = [...results].sort((a, b) => b.score - a.score);
  const bestScore = sorted[0].score;
  const worstScore = sorted[sorted.length - 1].score;
  const allEqual = bestScore === worstScore;
  const best = results.filter((p) => p.score === bestScore).map((p) => p.name);
  const worst = results.filter((p) => p.score === worstScore).map((p) => p.name);
  const joinNames = (arr) => arr.length <= 1 ? arr.join("") : arr.slice(0, -1).join(", ") + " and " + arr[arr.length - 1];
  return {
    platforms: results,
    allEqual,
    bestPrepared: best,
    biggestGap: allEqual ? [] : worst,
    headline: allEqual ? "All four platforms score the same (" + bestScore + " out of 100)." : "Best prepared for: " + joinNames(best) + " (" + bestScore + " out of 100). Biggest gap: " + joinNames(worst) + " (" + worstScore + " out of 100).",
    note: "These are technical readiness scores based on each platform's crawler rules in your robots.txt and on signals in your site. They are not live rankings, and they do not measure whether a platform currently mentions you."
  };
}
async function runAudit(target) {
  const inputHost = target.hostname;
  const inputPath = (target.pathname || "/") + (target.search || "");
  const httpsUrl2 = "https://" + inputHost + inputPath;
  let main = await safeFetch(httpsUrl2, { timeoutMs: FETCH_TIMEOUT_MS, maxBytes: MAX_HTML_BYTES });
  if (main.blocked) return { error: main.error };
  let httpsWorks = main.status >= 200 && main.status < 400 && /^https:/i.test(main.finalUrl || httpsUrl2);
  if (!(main.status >= 200 && main.status < 400) && main.status === 0) {
    const httpTry = await safeFetch("http://" + inputHost + inputPath, { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: MAX_HTML_BYTES });
    if (httpTry.blocked) return { error: httpTry.error };
    if (httpTry.status >= 200 && httpTry.status < 400) {
      main = httpTry;
      httpsWorks = /^https:/i.test(httpTry.finalUrl);
    }
  }
  if (main.status === 0) {
    return { error: "We could not reach " + inputHost + ". " + (main.error || "The site did not respond in time.") + " Check the address and try again." };
  }
  if (detectFirewall(main)) {
    return {
      error: inputHost + " uses a bot protection check (HTTP " + main.status + ") that blocked this automated review, so the page could not be read. That is a setting on that site, not a problem with your page content.",
      blockedByFirewall: true
    };
  }
  if (main.status >= 400) {
    return { error: inputHost + " returned HTTP " + main.status + ". Check that the address is correct and the page is public." };
  }
  if (!looksLikeHtmlDocument(main.text || "", main.contentType)) {
    return { error: inputHost + " did not return a web page (content type: " + (main.contentType || "unknown") + "). Enter the address of your career website page." };
  }
  const finalUrl = main.finalUrl || httpsUrl2;
  const finalParsed = new URL(finalUrl);
  const origin = finalParsed.origin;
  const domain = finalParsed.hostname.replace(/^www\./i, "");
  const responseMs = main.elapsedMs;
  const redirectCount = (main.chain || []).length;
  const [httpUpgrade, robotsRes, llmsRes, llmsFullRes] = await Promise.all([
    singleFetch("http://" + finalParsed.hostname + (finalParsed.port ? ":" + finalParsed.port : "") + "/", { timeoutMs: SHORT_TIMEOUT_MS, readBody: false }),
    safeFetch(origin + "/robots.txt", { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: MAX_TEXT_BYTES, accept: "text/plain,*/*;q=0.5" }),
    safeFetch(origin + "/llms.txt", { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: MAX_TEXT_BYTES, accept: "text/plain,text/markdown,*/*;q=0.5" }),
    safeFetch(origin + "/llms-full.txt", { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: MAX_TEXT_BYTES, accept: "text/plain,text/markdown,*/*;q=0.5" })
  ]);
  const robots = parseRobots(robotsRes.text, robotsRes.contentType, robotsRes.status);
  const defaultSitemapPaths = [origin + "/sitemap.xml", origin + "/sitemap_index.xml"];
  const robotsSitemapPaths = [];
  for (const s of robots.sitemaps.slice(0, 3)) {
    const abs = resolveUrl(s, origin + "/");
    if (abs && !defaultSitemapPaths.includes(abs) && !robotsSitemapPaths.includes(abs)) robotsSitemapPaths.push(abs);
  }
  const sitemapDeadline = Date.now() + 8e3;
  let sitemap = { exists: false, soft404: false, urlCount: 0, isIndex: false, lastmods: [], childSitemaps: [] };
  let sitemapUrl = "";
  let sitemapStatus = 0;
  const considerSitemap = async (candidate, timeoutMs) => {
    try {
      const c = new URL(candidate);
      if (!(c.protocol === "https:" || c.protocol === "http:") || isBlockedHostname(c.hostname)) return false;
    } catch {
      return false;
    }
    const res = await safeFetch(candidate, { timeoutMs, maxBytes: 500 * 1024, accept: "application/xml,text/xml,*/*;q=0.5" });
    const parsed = parseSitemap(res.text, res.contentType, res.status);
    if (!sitemapUrl) {
      sitemapUrl = candidate;
      sitemapStatus = res.status;
      sitemap = parsed;
    }
    if (parsed.exists) {
      sitemap = parsed;
      sitemapUrl = res.finalUrl || candidate;
      sitemapStatus = res.status;
      return true;
    }
    if (sitemap.soft404 === false && parsed.soft404) sitemap = { ...sitemap, soft404: true };
    return false;
  };
  for (const candidate of robotsSitemapPaths) {
    const remainingMs = sitemapDeadline - Date.now();
    if (remainingMs <= 0) break;
    if (await considerSitemap(candidate, Math.min(SHORT_TIMEOUT_MS, remainingMs))) break;
  }
  if (!sitemap.exists) {
    for (const candidate of defaultSitemapPaths) {
      if (await considerSitemap(candidate, SHORT_TIMEOUT_MS)) break;
    }
  }
  let childNote = "";
  if (sitemap.exists && sitemap.isIndex && sitemap.childSitemaps.length) {
    const child = resolveUrl(sitemap.childSitemaps[0], sitemapUrl);
    try {
      const cu = new URL(child);
      if (cu.origin === new URL(sitemapUrl).origin) {
        const childRes = await safeFetch(child, { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: 500 * 1024, accept: "application/xml,text/xml,*/*;q=0.5" });
        const childParsed = parseSitemap(childRes.text, childRes.contentType, childRes.status);
        if (childParsed.exists && !childParsed.isIndex) {
          childNote = "index of " + sitemap.urlCount + " sitemaps, first child lists " + childParsed.urlCount + " pages";
          sitemap = { ...sitemap, lastmods: sitemap.lastmods.concat(childParsed.lastmods) };
        }
      }
    } catch {
    }
  }
  const llms = parseLlms(llmsRes.text, llmsRes.contentType, llmsRes.status);
  const llmsFull = parseLlms(llmsFullRes.text, llmsFullRes.contentType, llmsFullRes.status);
  const AI_PROBE_AGENTS = [
    { name: "OAI-SearchBot", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot" },
    { name: "GPTBot", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)" },
    { name: "ClaudeBot", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +anthropic.com)" },
    { name: "PerplexityBot", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)" }
  ];
  const [mdNegotiate, agentJson, agentCard, webmcpManifest, mcpCard, missingPage, ...aiProbes] = await Promise.all([
    safeFetch(finalUrl, { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: MAX_TEXT_BYTES, accept: "text/markdown,text/plain;q=0.8,*/*;q=0.1" }),
    safeFetch(origin + "/.well-known/agent.json", { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: MAX_TEXT_BYTES, accept: "application/json,*/*;q=0.5" }),
    safeFetch(origin + "/.well-known/agent-card.json", { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: MAX_TEXT_BYTES, accept: "application/json,*/*;q=0.5" }),
    safeFetch(origin + "/.well-known/webmcp.json", { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: MAX_TEXT_BYTES, accept: "application/json,*/*;q=0.5" }),
    safeFetch(origin + "/.well-known/mcp.json", { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: MAX_TEXT_BYTES, accept: "application/json,*/*;q=0.5" }),
    safeFetch(origin + "/romeen-audit-missing-page", { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: 40 * 1024, accept: "text/html,*/*;q=0.5" }),
    ...AI_PROBE_AGENTS.map((bot) => safeFetch(finalUrl, { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: 40 * 1024, userAgent: bot.ua, accept: "text/html,*/*;q=0.5" }))
  ]);
  const html2 = parseHtml(main.text || "", finalUrl, main);
  {
    const o = html2.jsonLd.org || { present: false, app: false };
    const bodyMatch = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(main.text || "");
    const vt = stripToText(bodyMatch ? bodyMatch[1] : main.text || "");
    html2.visibleText = vt;
    const resumeSignals = html2.resumePdf || /\b(curriculum vitae|work experience|employment history|download (my )?resume|resume pdf)\b/i.test(vt);
    const rawHtml = main.text || "";
    const linkLabels = [];
    for (const m of rawHtml.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const label = stripToText(m[2]).replace(/\s+/g, " ").trim().toLowerCase();
      const aria = /aria-label\s*=\s*["']([^"']+)["']/i.exec(m[1]);
      if (label && label.length <= 40) linkLabels.push(label);
      if (aria && aria[1].length <= 40) linkLabels.push(aria[1].trim().toLowerCase());
    }
    const linkPaths = [];
    for (const m of rawHtml.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["']/gi)) {
      try {
        const u = new URL(m[1], finalUrl);
        if (u.hostname.replace(/^www\./i, "") === domain) linkPaths.push(u.pathname.toLowerCase());
      } catch (e) {
      }
    }
    const labelHas = (re) => linkLabels.some((t) => re.test(t));
    const pathHas = (re) => linkPaths.some((p) => re.test(p));
    const titleText = String(html2.title || "");
    const COMPANY_NAV = [
      ["pricing", /\bpricing\b|\bplans? (and|&) pricing\b/, /\/pricing(\/|$)/],
      ["customers", /\bcustomers?\b|\bcustomer stories\b|\bcase studies\b|\bclients\b/, /\/(customers|customer-stories|case-studies|clients)(\/|$)/],
      ["careers", /\bcareers\b|\bjobs\b|\bwe'?re hiring\b|\bjoin (our|the) team\b/, /\/(careers|jobs)(\/|$)/],
      ["products", /\bproducts?\b|\bfeatures\b|\bplatform\b/, /\/(products?|features|platform)(\/|$)/],
      ["enterprise", /\benterprise\b/, /\/enterprise(\/|$)/],
      ["solutions", /\bsolutions\b/, /\/solutions(\/|$)/],
      ["docs", /\bdocs\b|\bdocumentation\b|\bdevelopers?\b|\bapi\b/, /\/(docs|documentation|developers?)(\/|$)/],
      ["signin", /^(sign ?in|log ?in|login|sign ?up|get started( free)?|start free trial|try (it )?free|free trial)\b/, /\/(login|signin|sign-in|signup|sign-up)(\/|$)/],
      ["sales", /\b(contact|talk to|book a demo|request a demo|get a demo)\b.*\b(sales|demo)\b|\brequest a demo\b|\bbook a demo\b/, /\/(contact-sales|demo|request-demo)(\/|$)/],
      ["company", /\babout us\b|\bcompany\b|\bnewsroom\b|\bpress\b|\binvestors?\b|\binvestor relations\b/, /\/(about-us|company|newsroom|press|investors?)(\/|$)/],
      ["reports", /\bannual( (and|&) interim)? reports?\b|\bshareholders?\b|\bsec filings\b|\bcorporate governance\b/, /\/(annual-reports?|investors?|shareholders?)(\/|$)/]
    ];
    const companyNavHits = COMPANY_NAV.filter(([, lre, pre]) => labelHas(lre) || pathHas(pre)).map(([k]) => k);
    const legalEntity = /\b(inc\.?|llc|l\.l\.c\.|corp\.?|corporation|ltd\.?|limited|plc|gmbh|foundation|holdings)\b/i.test(titleText) || /\b(inc\.|llc|corporation|ltd\.|plc|gmbh)\s*(all rights reserved)?|all rights reserved\b.{0,40}\b(inc|llc|corp)/i.test(vt.slice(-3e3)) || /copyright\s*(©|\(c\)|&copy;)?\s*(\d{4}\s*[-–]\s*)?\d{4}\s+[^.\n]{0,60}\b(inc\.?|llc|corporation|corp\.|ltd\.?|foundation)\b/i.test(vt);
    const orgStructured = Boolean(o.present || o.app);
    const personStructured = Boolean(html2.jsonLd.hasPerson || html2.jsonLd.hasProfilePage);
    const ogProfile = /<meta\b[^>]*(property|name)\s*=\s*["']og:type["'][^>]*content\s*=\s*["']profile["']/i.test(rawHtml) || /<meta\b[^>]*content\s*=\s*["']profile["'][^>]*(property|name)\s*=\s*["']og:type["']/i.test(rawHtml);
    const firstPerson = countFirstPersonWords(vt);
    const wordTotal = Math.max(1, (vt.match(/\S+/g) || []).length);
    const firstPersonRate = firstPerson / wordTotal;
    const personalWords = /\b(about me|my (resume|cv|portfolio|work|projects|writing|blog|newsletter|story)|hire me|contact me|curriculum vitae|download (my )?resume|resume pdf|portfolio)\b/i.test(vt) || labelHas(/\b(about me|my (resume|cv|portfolio|work|projects)|hire me|contact me|resume|cv|portfolio)\b/);
    let companyScore = 0;
    if (orgStructured) companyScore += 3;
    companyScore += Math.min(companyNavHits.length, 6);
    if (legalEntity) companyScore += 2;
    let personalScore = 0;
    if (personStructured) personalScore += 4;
    const resumeWords = /\b(curriculum vitae|work experience|employment history|download (my )?resume|resume pdf|my resume|my cv)\b/i.test(vt) || labelHas(/\b(resume|cv|curriculum vitae)\b/);
    if (resumeWords) personalScore += 3;
    if (ogProfile) personalScore += 3;
    if (personalWords) personalScore += 2;
    if (firstPersonRate >= 0.02) personalScore += 2;
    else if (firstPersonRate >= 0.01) personalScore += 1;
    const headingName = String(html2.h1First || html2.title || "").split(/[|:]/)[0].replace(/\s+/g, " ").trim();
    const titleName = String(html2.title || "").split(/[|:]/)[0].replace(/\s+/g, " ").trim();
    const looksLikePersonName = (value) => /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3}$/.test(value);
    const nameLooksPersonal = looksLikePersonName(headingName) || looksLikePersonName(titleName);
    const businessSchema = Boolean(o.present || o.app);
    const profileLinks = Boolean(html2.jsonLd.sameAs && html2.jsonLd.sameAs.length);
    const productOrEmployer = /\b(job bot|employers?|hiring teams?|for teams|early access|candidates?|product|platform|careers page)\b/i.test(titleText + " " + String(html2.h1First || "") + " " + vt.slice(0, 1800));
    const companyGuardsClear = companyNavHits.length < 2 && !legalEntity;
    const topLevelPersonalEntity = Boolean(html2.jsonLd.hasTopLevelProfilePage || html2.jsonLd.hasTopLevelPerson);
    const strongPersonalSignal = Boolean(topLevelPersonalEntity || firstPersonRate >= 0.01 || profileLinks || personalWords || resumeWords || ogProfile);
    const personalProfile = companyGuardsClear && (topLevelPersonalEntity || (strongPersonalSignal && nameLooksPersonal));
    const companyHomepage = !personalProfile && (companyNavHits.length >= 1 || productOrEmployer || legalEntity);
    const legacyCompany = orgStructured && !personStructured && !resumeSignals;
    html2.siteType = personalProfile ? "personal" : !personalProfile && (businessSchema || companyHomepage) || legacyCompany || companyScore >= 3 && companyScore > personalScore ? "company" : "personal";
    let internalLinks = 0;
    try {
      const fu = new URL(finalUrl);
      const seen = /* @__PURE__ */ new Set();
      for (const m of (main.text || "").matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["']/gi)) {
        try {
          const u = new URL(m[1], finalUrl);
          if (u.hostname.replace(/^www\./, "") === fu.hostname.replace(/^www\./, "") && u.pathname !== fu.pathname && u.pathname !== "/") seen.add(u.pathname);
        } catch (e) {
        }
      }
      internalLinks = seen.size;
    } catch (e) {
    }
    html2.internalLinks = internalLinks;
  }
  let mdMirror = { declared: html2.mdAlternate, verified: false, url: "" };
  if (html2.mdAlternate) {
    const link = findLinks(main.text || "", ["alternate"]).find((l) => l.type.includes("markdown") || /\.md($|[?#])/i.test(l.href));
    const mdUrl = link ? resolveUrl(link.href, finalUrl) : "";
    if (mdUrl) {
      mdMirror.url = mdUrl;
      try {
        const mu = new URL(mdUrl);
        if (!isBlockedHostname(mu.hostname)) {
          const mdRes = await safeFetch(mdUrl, { timeoutMs: SHORT_TIMEOUT_MS, maxBytes: MAX_TEXT_BYTES, accept: "text/markdown,text/plain,*/*;q=0.5" });
          mdMirror.verified = mdRes.status === 200 && !looksLikeHtmlDocument(mdRes.text, mdRes.contentType) && (mdRes.text || "").trim().length > 40;
        }
      } catch {
      }
    }
  }
  const mdNegotiated = mdNegotiate && mdNegotiate.status === 200 && ((mdNegotiate.contentType || "").includes("markdown") || !looksLikeHtmlDocument(mdNegotiate.text || "", mdNegotiate.contentType) && /^\s{0,3}#\s+\S/m.test(mdNegotiate.text || "") && (mdNegotiate.text || "").trim().length > 40);
  const linkHeader = String(main.linkHeader || "");
  const llmsInLinkHeader = /llms(-full)?\.txt/i.test(linkHeader);
  const contentSignalText = [robots.contentSignals.join(" "), main.contentSignal || "", robotsRes.contentSignal || ""].join(" ").trim();
  const agentFiles = [];
  if (agentJson.status === 200 && !looksLikeHtmlDocument(agentJson.text || "", agentJson.contentType) && (agentJson.text || "").trim().startsWith("{")) agentFiles.push("agent description");
  if (agentCard.status === 200 && !looksLikeHtmlDocument(agentCard.text || "", agentCard.contentType) && (agentCard.text || "").trim().startsWith("{")) agentFiles.push("agent card");
  if (webmcpManifest.status === 200 && !looksLikeHtmlDocument(webmcpManifest.text || "", webmcpManifest.contentType)) agentFiles.push("browser tool list");
  if (mcpCard.status === 200 && !looksLikeHtmlDocument(mcpCard.text || "", mcpCard.contentType) && (mcpCard.text || "").trim().startsWith("{")) agentFiles.push("tool server card");
  const blockedAiFetches = [];
  AI_PROBE_AGENTS.forEach((bot, i) => {
    const res = aiProbes[i];
    if (!res) return;
    const challenged = detectFirewall(res) || [401, 403, 429, 503].includes(res.status);
    if (challenged) blockedAiFetches.push(bot.name + " HTTP " + (res.status || "no response"));
  });
  const real404 = missingPage && (missingPage.status === 404 || missingPage.status === 410);
  const httpUpgradeLocation = httpUpgrade.location ? resolveUrl(httpUpgrade.location, "http://" + finalParsed.hostname + "/") : "";
  const httpUpgrades = httpUpgrade.status >= 300 && httpUpgrade.status < 400 && /^https:\/\//i.test(httpUpgradeLocation);
  const ogCount = [html2.og.title, html2.og.description, html2.og.image].filter(Boolean).length;
  const contactWays = Object.entries(html2.contact).filter(([, v]) => v).map(([k]) => k);
  const headline = html2.h1First;
  const headlineHasRole = ROLE_WORDS.test(headline) || ROLE_WORDS.test(html2.title);
  const checks = [];
  const add = (c) => {
    const w = WEIGHTS[c.id];
    const factor = c.status === "working" ? 1 : c.status === "warn" ? 0.5 : 0;
    checks.push({
      ...c,
      fix: c.status === "working" ? "" : c.fix,
      points: {
        google: { earned: w.google * factor, possible: w.google },
        ai: { earned: w.ai * factor, possible: w.ai }
      }
    });
  };
  {
    const fast = responseMs <= 2500;
    let status = "working";
    if (!httpsWorks) status = "missing";
    else if (!fast || !httpUpgrades) status = "warn";
    const redirectNote = redirectCount ? " The address redirected " + redirectCount + " " + (redirectCount === 1 ? "time" : "times") + " before reaching this page." : "";
    add({
      id: "https",
      category: "technical",
      title: "Secure HTTPS and fast response",
      status,
      badge: status === "working" ? "WORKING" : status === "warn" ? "PARTIAL" : "NOT SECURE",
      detail: (httpsWorks ? "Loaded over HTTPS in " + responseMs + " ms" + (fast ? "" : ", which is slower than ideal") + (httpUpgrades ? ". Plain http:// visits redirect to https://." : httpUpgrade.status === 0 ? ". The plain http:// version did not respond, so the redirect to https:// could not be confirmed." : ". Plain http:// visits do not redirect to https://.") : "The page was served without HTTPS. Browsers show a Not Secure warning, and recruiters may not trust the link.") + redirectNote,
      fix: [
        !httpsWorks ? "Serve your site over HTTPS (most hosts include a free certificate)." : "",
        !httpUpgrades ? httpUpgrade.status === 0 ? "Check that plain http:// visits redirect to https://. The plain http:// version did not respond during this check." : "Redirect plain http:// visits to https://." : "",
        httpsWorks && !fast ? "Speed up your server response to 2500 ms or less." : ""
      ].filter(Boolean).join(" "),
      impact: "HIGH IMPACT"
    });
  }
  add({
    id: "mobile",
    category: "technical",
    title: "Mobile friendly setup",
    status: html2.viewport ? "working" : "missing",
    badge: html2.viewport ? "WORKING" : "MISSING",
    detail: html2.viewport ? "A mobile viewport tag is set, so the page can adapt to phones." : "No mobile viewport tag found. Many recruiters open links on a phone, and the page may look zoomed out.",
    fix: "Add a mobile viewport meta tag to the page head so the page fits phone screens. Google uses the mobile version of a page for indexing.",
    impact: "MEDIUM IMPACT"
  });
  {
    const status = html2.loginWall || html2.noindex ? "missing" : "working";
    const { metaNoindex, headerNoindex } = html2;
    add({
      id: "public",
      category: "technical",
      title: "Public, with no login wall",
      status,
      badge: html2.loginWall ? "LOGIN WALL" : html2.noindex ? "NOINDEX" : "WORKING",
      detail: html2.loginWall ? "The page looks like it asks visitors to sign in" + (html2.noindex ? ", and it also tells search engines not to index it (noindex)" : "") + ". Recruiters, Google, and AI crawlers cannot read pages behind a login." : html2.noindex ? "The page tells search engines not to index it (a noindex tag or header). It will not appear in Google results, and AI search tools that rely on search indexes may skip it." : "The page returned HTTP " + main.status + " and is readable without signing in, and it does not block indexing.",
      fix: [
        html2.loginWall ? "Publish a public version of your career page that anyone can open without an account. Google and AI crawlers cannot sign in, so a login wall hides your career from them." : "",
        html2.noindex ? "Remove the indexing restriction from " + listItems([metaNoindex ? "your robots meta tag" : "", headerNoindex ? "your X-Robots-Tag header" : ""].filter(Boolean)) + " if you want the page to be found in Google and AI search." : ""
      ].filter(Boolean).join(" "),
      impact: "HIGH IMPACT"
    });
  }
  {
    const status = html2.isJsShell ? "missing" : html2.wordCount >= 150 ? "working" : "warn";
    add({
      id: "raw-html",
      category: "seo",
      title: "Readable text for search and AI",
      status,
      badge: html2.isJsShell ? "JS ONLY" : html2.wordCount >= 150 ? "WORKING" : "THIN",
      detail: html2.isJsShell ? "The raw HTML has only about " + html2.wordCount + " readable words and an empty app container. The content seems to load with JavaScript, which many AI crawlers do not run." : "The raw HTML contains about " + html2.wordCount + " readable words" + (html2.wordCount >= 150 ? ", enough for search engines and AI tools to understand the page." : ", which is thin for a career page."),
      fix: html2.isJsShell ? "Put the main content of your page directly in the HTML itself, not only after JavaScript runs. Many AI crawlers, including those used by ChatGPT and Claude, do not run JavaScript, so they may see a blank page." : "Add at least " + (150 - html2.wordCount) + " more words of plain text to the page HTML so Google and AI assistants have enough to understand the page.",
      impact: "HIGH IMPACT"
    });
  }
  {
    let status = "missing";
    if (html2.siteType === "company") {
      const status2 = html2.h1Count >= 1 ? "working" : "missing";
      add({
        id: "headline",
        category: "career",
        title: "Clear company or product headline",
        status: status2,
        badge: status2 === "working" ? "WORKING" : "MISSING",
        detail: html2.h1Count === 0 ? "No main heading (H1) found. Add a visible headline that names the company or product and what it offers." : 'Main heading: "' + headline.slice(0, 120) + '".' + (html2.h1Count > 1 ? " The page has " + html2.h1Count + " main headings; one is usually clearest." : ""),
        fix: "Add one main heading (H1) that names the company or product and what it offers.",
        impact: "HIGH IMPACT"
      });
    } else {
      if (html2.h1Count >= 1 && headlineHasRole) status = "working";
      else if (html2.h1Count >= 1 || headlineHasRole) status = "warn";
      add({
        id: "headline",
        category: "career",
        title: "Clear name and role headline",
        status,
        badge: status === "working" ? "WORKING" : status === "warn" ? "PARTIAL" : "MISSING",
        detail: html2.h1Count === 0 ? "No main heading (H1) found." + (headlineHasRole ? " The page title mentions a role, but a visible headline with your name and role is clearer." : " Add a main heading with your name and role.") : 'Main heading: "' + headline.slice(0, 120) + '".' + (headlineHasRole ? " A role is mentioned in the heading or title." : ' No role was detected in the heading or title. Consider adding your role or target role, for example "Jane Doe, Registered Nurse".') + (html2.h1Count > 1 ? " The page has " + html2.h1Count + " main headings; one is usually clearest." : ""),
        fix: html2.h1Count === 0 ? headlineHasRole ? "Add a visible main heading (H1) with your name. Your page title already mentions a role." : 'Add one main heading (H1) that states your name and your role, such as "Alex Rivera, Product Designer".' : "Add your role or target role to your existing main heading or page title.",
        impact: "HIGH IMPACT"
      });
    }
  }
  {
    const hasTitle = html2.title.length >= 5;
    const descLen = html2.metaDescription.length;
    const hasDesc = descLen >= 40;
    const descLenOk = descLen >= 70 && descLen <= 160;
    let status = "missing";
    if (hasTitle && hasDesc && descLenOk) status = "working";
    else if (hasTitle || html2.metaDescription) status = "warn";
    add({
      id: "metadata",
      category: "seo",
      title: "Page title and search description",
      status,
      badge: status === "working" ? "WORKING" : status === "warn" ? "PARTIAL" : "MISSING",
      detail: (hasTitle ? 'Title: "' + html2.title.slice(0, 110) + '" (' + html2.title.length + " characters). " : "Missing page title. ") + (html2.metaDescription ? "Meta description present (" + descLen + " characters)" + (descLenOk ? "." : descLen > 160 ? ", which is longer than 160 characters and may be cut off." : ", but it is shorter than 70 characters.") : "Missing meta description."),
      fix: [
        !hasTitle ? html2.title ? "Expand your page title to at least 5 characters." : 'Add a page title, for example "Your Name | Your Role".' : "",
        !html2.metaDescription ? 'Add this tag in the page head: <meta name="description" content="One or two sentences, 70 to 160 characters, that say what this page is.">' : "",
        html2.metaDescription && !descLenOk ? "Rewrite the meta description so it is 70 to 160 characters. Current length: " + descLen + "." : ""
      ].filter(Boolean).join(" "),
      impact: "HIGH IMPACT"
    });
  }
  {
    let status = "missing";
    let canonicalFix = `Add one canonical tag that points to your page's main address, for example <link rel="canonical" href="https://yourname.com/">. It helps Google combine duplicate versions into one result.`;
    let detail = "No canonical tag found. A canonical tag tells Google which address is the main version of this page.";
    if (html2.canonical) {
      try {
        const c = new URL(html2.canonical);
        const sameHost = c.hostname.replace(/^www\./i, "") === finalParsed.hostname.replace(/^www\./i, "");
        const relative = !/^https?:\/\//i.test(html2.canonicalRaw);
        if (sameHost) {
          status = "working";
          detail = "Canonical tag points to " + html2.canonical + (relative ? ' (written as a relative address, "' + html2.canonicalRaw + '", which is valid)' : "") + "." + (html2.canonicalCount > 1 ? " Note: " + html2.canonicalCount + " canonical tags found; use only one." : "");
          if (html2.canonicalCount > 1) {
            status = "warn";
            canonicalFix = "Remove the extra canonical tags so only one remains, pointing to your page's main address.";
          }
        } else {
          status = "warn";
          canonicalFix = "Change your existing canonical tag to point to your page's main address on this site, unless the other site is intentionally the main version.";
          detail = "Canonical tag points to a different site, " + c.hostname + ". Google may treat that other address as the main version of your page.";
        }
      } catch {
        status = "warn";
        canonicalFix = "Correct the address in your existing canonical tag so it points to your page's main address.";
        detail = 'Canonical tag found but its address could not be read: "' + html2.canonicalRaw + '".';
      }
    }
    if (!html2.canonical && html2.canonicalRaw) {
      canonicalFix = "Correct the address in your existing canonical tag so it points to your page's main address.";
    }
    add({
      id: "canonical",
      category: "seo",
      title: "Canonical address",
      status,
      badge: status === "working" ? "WORKING" : status === "warn" ? "CHECK" : "MISSING",
      detail,
      fix: canonicalFix,
      impact: "LOW IMPACT"
    });
  }
  {
    const status = ogCount === 3 ? "working" : ogCount >= 1 ? "warn" : "missing";
    const missingOg = [["og:title", html2.og.title], ["og:description", html2.og.description], ["og:image", html2.og.image]].filter(([, v]) => !v).map(([k]) => k);
    add({
      id: "og",
      category: "seo",
      title: "Link preview tags (Open Graph)",
      status,
      badge: status === "working" ? "WORKING" : status === "warn" ? "PARTIAL" : "MISSING",
      detail: "Open Graph tags set: " + ogCount + " of 3 (title, description, image)." + (missingOg.length ? " Missing: " + missingOg.join(", ") + "." : "") + (html2.twitterCard ? " Twitter card tag present." : "") + (ogCount === 3 ? html2.siteType === "company" ? " Shared links can show a preview with your company name, logo or image." : " Shared links can show a clean preview with your name and photo." : " Without them, links shared in messages or on social sites may show a plain or empty preview."),
      fix: "Add " + listItems(missingOg) + (missingOg.length === 1 ? " tag" : " tags") + " so your link looks polished when you share it with recruiters or on social sites.",
      impact: "MEDIUM IMPACT"
    });
  }
  {
    const j = html2.jsonLd;
    if (html2.siteType === "company") {
      const o = j.org;
      const ok = o.present || o.app || o.website;
      const st = ok ? "working" : j.validBlocks > 0 ? "warn" : "missing";
      add({
        id: "schema",
        category: "ai",
        title: "Organization, SoftwareApplication, or WebSite structured data",
        status: st,
        badge: st === "working" ? "WORKING" : st === "warn" ? "PARTIAL" : j.invalidBlocks ? "INVALID" : "MISSING",
        detail: ok ? "Company or product site. Found " + o.types.join(", ") + " JSON-LD." : j.validBlocks > 0 ? "JSON-LD found (" + j.types.join(", ") + "), but no Organization, SoftwareApplication, or WebSite type." : "No JSON-LD structured data found.",
        fix: j.invalidBlocks && !j.validBlocks ? "Fix the JSON-LD block that could not be read as valid JSON, and make sure it contains an Organization, SoftwareApplication, or WebSite node." : "Add details about your company in a format search engines can read. Details for your web team: Add JSON-LD with an Organization, SoftwareApplication, or WebSite node that identifies your company or product." + (j.invalidBlocks ? " Also fix the JSON-LD block that could not be read as valid JSON." : ""),
        impact: "MEDIUM IMPACT"
      });
    } else {
      const status = j.hasPerson || j.hasProfilePage ? "working" : j.validBlocks > 0 ? "warn" : "missing";
      add({
        id: "schema",
        category: "ai",
        title: "Person or ProfilePage structured data",
        status,
        badge: status === "working" ? "WORKING" : status === "warn" ? "PARTIAL" : j.invalidBlocks ? "INVALID" : "MISSING",
        detail: j.hasPerson || j.hasProfilePage ? "Found " + [j.hasProfilePage ? "ProfilePage" : "", j.hasPerson ? "Person" : ""].filter(Boolean).join(" and ") + " JSON-LD" + (j.personFields.length ? " with " + j.personFields.join(", ") : "") + "." : j.validBlocks > 0 ? "JSON-LD found (" + j.types.join(", ") + "), but " + (j.personOnlyAsAuthor ? "its Person is only listed as an author, founder, or publisher, not as the subject of a profile page." : "no Person or ProfilePage type that describes you.") : j.invalidBlocks > 0 ? "A JSON-LD block exists but could not be read as valid JSON." : "No JSON-LD structured data found.",
        fix: j.invalidBlocks && !j.validBlocks ? "Fix the JSON-LD block that could not be read as valid JSON, and make sure it contains a Person or ProfilePage node that describes you." : "Add JSON-LD with a Person or ProfilePage node that describes you as the main subject of this page." + (j.invalidBlocks ? " Also fix the JSON-LD block that could not be read as valid JSON." : ""),
        impact: "MEDIUM IMPACT"
      });
    }
  }
  if (html2.siteType === "company") {
    const o = html2.jsonLd.org;
    const parts = [
      { ok: o.sameAs.length > 0, label: o.sameAs.length ? "sameAs with " + o.sameAs.length + " profile " + (o.sameAs.length === 1 ? "link" : "links") : "sameAs profile links" },
      { ok: o.knowsAbout || o.description, label: o.knowsAbout ? "knowsAbout" : "description" },
      { ok: o.contactPoint || o.founder, label: "contactPoint or founder" }
    ];
    const okCount = parts.filter((p) => p.ok).length;
    const st = okCount === 3 ? "working" : okCount >= 1 ? "warn" : "missing";
    add({
      id: "entity",
      category: "ai",
      title: "Company details that identify the organization (sameAs, topics, contact)",
      status: st,
      badge: st === "working" ? "WORKING" : st === "warn" ? "PARTIAL" : "MISSING",
      detail: "Company or product site. Present: " + (parts.filter((p) => p.ok).map((p) => p.label).join(", ") || "none") + "." + (okCount < 3 ? " Missing: " + parts.filter((p) => !p.ok).map((p) => p.label).join(", ") + "." : ""),
      fix: "Link your company to its official profiles, and include a description and a way to contact you. Details for your web team: In the Organization structured data, add " + listItems([
        !o.sameAs.length ? "sameAs links to official company profiles" : "",
        !(o.knowsAbout || o.description) ? "knowsAbout for the topics the company covers (or a clear description)" : "",
        !(o.contactPoint || o.founder) ? "a contactPoint or founder" : ""
      ].filter(Boolean)) + ".",
      impact: "MEDIUM IMPACT"
    });
  } else {
    {
      const j = html2.jsonLd;
      const f = new Set(j.personFields);
      const sameAsCount = j.sameAs.length;
      const parts = [
        { key: "sameAs", ok: sameAsCount > 0, label: sameAsCount ? "sameAs with " + sameAsCount + " profile " + (sameAsCount === 1 ? "link" : "links") : "sameAs profile links" },
        { key: "jobTitle", ok: f.has("jobTitle"), label: "jobTitle" },
        { key: "knowsAbout", ok: f.has("knowsAbout"), label: "knowsAbout (skills)" },
        { key: "history", ok: f.has("worksFor") || f.has("alumniOf"), label: "worksFor or alumniOf" },
        { key: "location", ok: f.has("homeLocation") || f.has("address"), label: "homeLocation or address" }
      ];
      const okCount = parts.filter((p) => p.ok).length;
      let status = "missing";
      if (okCount >= 4 && sameAsCount > 0) status = "working";
      else if (okCount >= 1) status = "warn";
      const present = parts.filter((p) => p.ok).map((p) => p.label);
      const absent = parts.filter((p) => !p.ok).map((p) => p.label);
      add({
        id: "entity",
        category: "ai",
        title: "Profile details that identify you (sameAs, job title, skills)",
        status,
        badge: status === "working" ? "WORKING" : status === "warn" ? "PARTIAL" : "MISSING",
        detail: !(j.hasPerson || j.hasProfilePage) ? "No Person or ProfilePage structured data to hold these details." + (j.personOnlyAsAuthor ? " The Person on this page is only listed as an author, founder, or publisher." : "") : "Present: " + (present.length ? present.join(", ") : "none") + "." + (absent.length ? " Missing: " + absent.join(", ") + "." : ""),
        fix: (j.hasPerson || j.hasProfilePage ? "In your Person structured data, add " : "Add Person structured data with ") + listItems(parts.filter((p) => !p.ok).map((p) => ({
          sameAs: "sameAs links to your public profiles",
          jobTitle: "jobTitle",
          knowsAbout: "knowsAbout for your skills",
          history: "worksFor or alumniOf",
          location: "homeLocation or address"
        })[p.key])) + ".",
        impact: "MEDIUM IMPACT"
      });
    }
  }
  {
    let status = "working";
    let badge = "WORKING";
    let detail = "";
    const blocked = robots.blockedAiBots;
    if (robots.unavailable) {
      status = "warn";
      badge = "COULD NOT CHECK";
      detail = "robots.txt could not be read (HTTP " + (robots.status || "no response") + "), so crawler rules are unknown.";
    } else if (!robots.exists) {
      status = "working";
      badge = "ALLOWED BY DEFAULT";
      detail = (robots.soft404 ? "robots.txt returns an HTML page instead of a text file, so it is treated as missing. " : "No robots.txt file found (HTTP " + robots.status + "). ") + "That is fine: when robots.txt is missing, Google and AI crawlers are allowed by default. Adding one is optional and lets you point to your sitemap.";
    } else if (robots.googleBlocked) {
      status = "missing";
      badge = "GOOGLE BLOCKED";
      detail = "robots.txt blocks Googlebot from the whole site." + (blocked.length ? " It also blocks: " + blocked.join(", ") + "." : "");
    } else if (blocked.length) {
      status = blocked.length >= 2 ? "missing" : "warn";
      badge = "AI RESTRICTED";
      const allowed = AI_CRAWLERS_REPORTED.filter((b) => !blocked.includes(b));
      detail = "robots.txt allows Googlebot but blocks " + blocked.length + " of " + AI_CRAWLERS_REPORTED.length + " AI search crawlers: " + blocked.join(", ") + "." + (allowed.length ? " Allowed: " + allowed.join(", ") + "." : "");
    } else {
      detail = "robots.txt allows Googlebot and all AI search crawlers checked (" + AI_CRAWLERS_REPORTED.join(", ") + ")" + (robots.explicitAiRules.length ? ". It names these AI search crawlers directly: " + robots.explicitAiRules.join(", ") : "") + (robots.sitemaps.length ? ". It lists a sitemap." : ". It does not list a sitemap.");
    }
    if (robots.exists && !robots.unavailable) {
      detail += " Training crawlers: " + TRAINING_CRAWLERS.map((b) => b + " " + (robots.crawlers[b] === "blocked" ? "blocked" : "allowed")).join(", ") + ". Blocking training crawlers is your choice and does not affect your AI search score.";
    }
    const searchCrawlerNames = {
      Googlebot: "Googlebot (Google search)",
      "OAI-SearchBot": "OAI-SearchBot (ChatGPT search)",
      "Claude-SearchBot": "Claude-SearchBot (Claude search)",
      PerplexityBot: "PerplexityBot (Perplexity search)"
    };
    const blockedSearch = robots.exists && !robots.unavailable ? [...robots.googleBlocked ? ["Googlebot"] : [], ...blocked] : [];
    add({
      id: "robots",
      category: "ai",
      title: "Crawler access for Google and AI search",
      status,
      badge,
      detail,
      fix: robots.unavailable ? "Make sure robots.txt returns a readable text file, then run this check again." : blockedSearch.length ? "Allow these blocked search crawlers in robots.txt: " + listItems(blockedSearch.map((b) => searchCrawlerNames[b])) + ". A blocked crawler cannot read your page." : "",
      impact: "HIGH IMPACT"
    });
  }
  add({
    id: "sitemap",
    category: "seo",
    title: "sitemap.xml",
    status: sitemap.exists ? "working" : "warn",
    badge: sitemap.exists ? "WORKING" : "MISSING",
    detail: sitemap.exists ? "A sitemap was found at " + sitemapUrl + (childNote ? " (" + childNote + ")" : sitemap.isIndex ? " (a sitemap index listing " + sitemap.urlCount + " sitemaps)" : " with " + sitemap.urlCount + " listed " + (sitemap.urlCount === 1 ? "page" : "pages")) + "." : (sitemap.soft404 ? "The sitemap address returns an HTML page instead of XML. " : "No sitemap.xml found. ") + "For a one page site this is optional, but it helps search engines discover every page.",
    fix: (sitemap.soft404 ? "Replace the HTML page returned at your sitemap address with an XML sitemap" : "Publish a sitemap.xml") + " that lists your pages, with lastmod dates." + (robots.sitemaps.length ? " Update the Sitemap entry in robots.txt if the sitemap address changes." : " Then reference it from robots.txt.") + " It helps Google and Bing discover your pages, and Bing's index supports some AI search answers.",
    impact: "LOW IMPACT"
  });
  {
    const formats = [];
    if (llms.exists) formats.push("llms.txt (about " + llms.wordCount + " words)");
    if (llmsFull.exists) formats.push("llms-full.txt (about " + llmsFull.wordCount + " words)");
    if (mdMirror.verified) formats.push("a Markdown version linked from the page");
    else if (mdMirror.declared) formats.push("a Markdown link that could not be confirmed");
    if (mdNegotiated) formats.push("Markdown when a client asks for text/markdown");
    const linked = html2.llmsLinked || llmsInLinkHeader;
    const strong = (llms.exists ? 1 : 0) + (mdMirror.verified || mdNegotiated ? 1 : 0);
    let status = "missing";
    if (strong >= 1 && (linked || llmsFull.exists)) status = "working";
    else if (strong >= 1 || html2.mdLinks > 0 || mdMirror.declared) status = "warn";
    add({
      id: "ai-formats",
      category: "ai",
      title: "Plain text and Markdown versions for AI tools",
      status,
      badge: status === "working" ? "WORKING" : status === "warn" ? "PARTIAL" : "MISSING",
      detail: (formats.length ? "Found: " + formats.join(", ") + "." : "No llms.txt or Markdown version found.") + (linked ? " The home page or response headers point to llms.txt." : " The home page does not link to llms.txt.") + (llmsFull.exists ? "" : " No llms-full.txt file was found."),
      fix: [
        !llms.exists ? "Publish a plain text file at " + origin + "/llms.txt that names the site and links the main pages." : "",
        !llmsFull.exists ? "Optionally publish " + origin + "/llms-full.txt with the longer page text." : "",
        !(mdMirror.verified || mdNegotiated) ? 'Serve a Markdown version of this page, either at a .md address linked with <link rel="alternate" type="text/markdown" href="/index.md"> or when the request asks for Accept: text/markdown.' : "",
        llms.exists && !linked ? 'Add a link to /llms.txt on the home page, or send a Link header such as </llms.txt>; rel="describedby".' : ""
      ].filter(Boolean).join(" "),
      impact: "MEDIUM IMPACT"
    });
  }
  {
    const j = html2.jsonLd;
    const hasFaqSchema = j.faqPages > 0 || j.qaPages > 0;
    const qCount = html2.questionHeadings.length;
    const status = hasFaqSchema || qCount >= 2 ? "working" : qCount === 1 || html2.faqMarkup ? "warn" : "warn";
    const bits = [];
    if (hasFaqSchema) bits.push(j.faqPages ? "FAQPage structured data" + (j.faqQuestions ? " with " + j.faqQuestions + " question" + (j.faqQuestions === 1 ? "" : "s") : "") : "QAPage structured data");
    if (qCount) bits.push(qCount + " question style heading" + (qCount === 1 ? "" : "s") + ' (for example "' + html2.questionHeadings[0].slice(0, 80) + '")');
    add({
      id: "qa",
      category: "ai",
      title: "Questions and answers AI can quote",
      status,
      badge: status === "working" ? "WORKING" : "OPTIONAL",
      detail: bits.length ? "Found " + bits.join(" and ") + "." : "No FAQ structured data or question style headings found. This is optional, but clear questions and answers are easy for AI answer engines to quote.",
      fix: qCount === 1 ? "Optionally add one more question style heading with a direct answer, or mark up your existing question and answer with FAQPage structured data." : html2.faqMarkup ? "Optionally mark up your existing questions and answers with FAQPage structured data, or add two question style headings with direct answers." : "Optionally add two question style headings with direct answers, or add an FAQ marked up with FAQPage structured data.",
      impact: "LOW IMPACT"
    });
  }
  {
    const j = html2.jsonLd;
    const modified = latestDate(j.dates.filter((d) => d.key === "dateModified").map((d) => d.value).concat(html2.modifiedMeta ? [html2.modifiedMeta] : []));
    const anyDate = latestDate(j.dates.map((d) => d.value).concat(html2.timeTags, html2.modifiedMeta ? [html2.modifiedMeta] : [], sitemap.lastmods));
    const sitemapLastmod = latestDate(sitemap.lastmods);
    let status = "warn";
    if (modified || sitemapLastmod && (html2.timeTags.length || j.dates.length)) status = "working";
    else if (anyDate) status = "warn";
    const found = [];
    if (modified) found.push("dateModified " + shortDate(modified.t));
    if (j.dates.some((d) => d.key === "datePublished")) found.push("datePublished in structured data");
    if (html2.timeTags.length) found.push(html2.timeTags.length + " dated <time> tag" + (html2.timeTags.length === 1 ? "" : "s"));
    if (sitemapLastmod) found.push("sitemap lastmod " + shortDate(sitemapLastmod.t));
    add({
      id: "freshness",
      category: "ai",
      title: "Signs the page is up to date",
      status,
      badge: status === "working" ? "WORKING" : found.length ? "PARTIAL" : "NO DATES",
      detail: found.length ? "Found: " + found.join(", ") + "." + (anyDate ? " Most recent date seen: " + shortDate(anyDate.t) + "." : "") : "No update dates found in structured data, time tags, or the sitemap. Dates are optional, but they help search tools see that your career information is current.",
      fix: (html2.siteType === "company" ? "Show the date this page was last updated. Details for your web team: " : "") + (latestDate(j.dates.map((d) => d.value).concat(html2.timeTags)) ? sitemap.exists ? "Add dateModified to your structured data, or add a lastmod date to your existing sitemap." : "Add dateModified to your structured data." : sitemapLastmod ? "Add dateModified to your structured data or add a dated time tag to your page." : sitemap.exists ? "Add dateModified to your structured data, or add a dated time tag to your page and a lastmod date to your existing sitemap." : "Add dateModified to your structured data, or add a dated time tag to your page and publish a sitemap with a lastmod date."),
      impact: "LOW IMPACT"
    });
  }
  {
    const labels = { mailto: "email link", tel: "phone link", contactLink: "contact or resume link", contactForm: "contact form", emailText: "email address", linkedinLink: "LinkedIn link", githubLink: "GitHub link" };
    const status = contactWays.length >= 1 ? "working" : "missing";
    add({
      id: "contact",
      category: "career",
      title: "Clear way to contact you",
      status,
      badge: status === "working" ? "WORKING" : "MISSING",
      detail: contactWays.length ? "Found: " + contactWays.map((k) => labels[k]).join(", ") + "." : "No email link, contact form, or profile link was found in the page HTML.",
      fix: "Add a visible contact option, such as a professional email link, a contact form, or a link to your LinkedIn profile, so recruiters who find your page can reach you.",
      impact: "HIGH IMPACT"
    });
  }
  if (html2.siteType === "company") {
    const vt = html2.visibleText || "";
    const overview = html2.wordCount >= 150 && Boolean(html2.h1First);
    const audience = /\b(for (teams|businesses|companies|candidates|recruiters|developers|customers|people|job seekers|professionals|startups|enterprises)|who (it|we) (is|are) for|built for|designed for|use cases?|customers|clients)\b/i.test(vt);
    const resources = html2.internalLinks >= 3 || /\b(guides?|resources|blog|documentation|docs|help center|faq|case stud(y|ies)|pricing)\b/i.test(vt);
    const n = [overview, audience, resources].filter(Boolean).length;
    const st = n === 3 ? "working" : n >= 1 ? "warn" : "missing";
    add({
      id: "content",
      category: "career",
      title: "Product overview, audience, and helpful resources",
      status: st,
      badge: st === "working" ? "WORKING" : st === "warn" ? "PARTIAL" : "THIN",
      detail: "Company or product site. " + [overview ? "Clear overview with a main heading and " + html2.wordCount + " words." : "Thin overview (" + html2.wordCount + " words).", audience ? "Describes who it is for or its use cases." : "No clear audience or use cases found.", resources ? "Links to other pages or helpful resources." : "Few links to other pages or resources."].join(" "),
      fix: [
        !overview ? !html2.h1First ? html2.wordCount < 150 ? "Add a main heading and expand your overview to at least 150 words describing what your product or service does." : "Add a main heading to your product or service overview." : "Expand your product or service overview to at least 150 words." : "",
        !audience ? "Describe who your product or service is for, or give examples of how it is used." : "",
        !resources ? "Link to helpful pages such as guides, resources, plans, or FAQs." : ""
      ].filter(Boolean).join(" "),
      impact: "MEDIUM IMPACT"
    });
  } else {
    {
      const n = [html2.experienceWords, html2.skillsWords, html2.resumePdf].filter(Boolean).length;
      const status = n >= 2 ? "working" : n === 1 ? "warn" : "missing";
      add({
        id: "content",
        category: "career",
        title: "Experience, skills, and resume",
        status,
        badge: status === "working" ? "WORKING" : status === "warn" ? "PARTIAL" : "THIN",
        detail: [
          html2.experienceWords ? "Mentions experience or projects." : "No clear experience or projects section found.",
          html2.skillsWords ? "Mentions skills, tools, or certifications." : "No clear skills section found.",
          html2.resumePdf ? "Links to a PDF, which may be your resume." : "No PDF link found."
        ].join(" "),
        fix: n === 0 ? "Add your work experience or projects and your key skills. You can link a resume PDF instead of one of these." : html2.resumePdf ? "Add your work experience or projects, or add your key skills." : html2.experienceWords ? "Add your key skills, or optionally link a resume PDF." : "Add your work experience or projects, or optionally link a resume PDF.",
        impact: "MEDIUM IMPACT"
      });
    }
  }
  {
    const altOk = html2.imgTotal === 0 || html2.imgWithAlt / html2.imgTotal >= 0.75;
    const n = [html2.h2Count + html2.h3Count >= 1, Boolean(html2.htmlLang), altOk, real404].filter(Boolean).length;
    const status = n === 4 ? "working" : n >= 2 ? "warn" : "missing";
    add({
      id: "structure",
      category: "seo",
      title: "Page structure and accessibility",
      status,
      badge: status === "working" ? "WORKING" : status === "warn" ? "PARTIAL" : "WEAK",
      detail: html2.h2Count + html2.h3Count + " subheadings. " + (html2.htmlLang ? "Page language set to " + html2.htmlLang + ". " : "No language set on the html tag. ") + (html2.imgTotal ? html2.imgWithAlt + " of " + html2.imgTotal + " images have an alt attribute. " : "No images found. ") + (real404 ? "A made up missing page returned a real not-found response." : "A made up missing page did not return a real 404, so crawlers may treat missing pages as real."),
      fix: [
        html2.h2Count + html2.h3Count < 1 ? "Add subheadings to divide your page into sections." : "",
        !html2.htmlLang ? 'Set the page language on the html tag, for example <html lang="en">.' : "",
        !altOk ? "Add alt text to the " + (html2.imgTotal - html2.imgWithAlt) + " image" + (html2.imgTotal - html2.imgWithAlt === 1 ? "" : "s") + " missing it." : "",
        !real404 ? "Make unknown addresses return HTTP 404 instead of a normal page." : ""
      ].filter(Boolean).join(" "),
      impact: "LOW IMPACT"
    });
  }
  {
    const j = html2.jsonLd;
    const knowledge = j.knowledgeLinks || [];
    const authorOk = !j.authorCount || j.authorSameAs && j.authorSameAs.length;
    let status = "missing";
    if (knowledge.length && authorOk) status = "working";
    else if (knowledge.length || j.sameAs && j.sameAs.length || j.org && j.org.sameAs && j.org.sameAs.length || authorOk && j.authorCount) status = "warn";
    add({
      id: "entity-id",
      category: "ai",
      title: "Knowledge links that confirm who this is",
      status,
      badge: status === "working" ? "WORKING" : status === "warn" ? "PARTIAL" : "MISSING",
      detail: (knowledge.length ? "Found knowledge links: " + knowledge.slice(0, 4).join(", ") + "." : "No Wikidata, Wikipedia, or Crunchbase link in the structured data.") + (j.authorCount ? authorOk ? " Author sameAs links are present." : " An author is named without sameAs profile links." : ""),
      fix: 'Add a sameAs link to a Wikidata or Wikipedia page if one exists, for example "sameAs": ["https://www.wikidata.org/wiki/QID"]. If the page names an author, add sameAs links on that author too.',
      impact: "MEDIUM IMPACT"
    });
  }
  {
    const j = html2.jsonLd;
    const status = j.hasSearchAction ? "working" : j.hasAnyPotentialAction || j.org && j.org.website ? "warn" : "missing";
    add({
      id: "search-action",
      category: "seo",
      title: "Site search action in structured data",
      status,
      badge: status === "working" ? "WORKING" : status === "warn" ? "PARTIAL" : "MISSING",
      detail: j.hasSearchAction ? "WebSite structured data includes a SearchAction." : j.hasAnyPotentialAction ? "Structured data includes an action, but not a SearchAction for site search." : "No SearchAction was found in the structured data.",
      fix: 'Add a SearchAction on the WebSite node, for example: "potentialAction": {"@type": "SearchAction", "target": "https://example.com/search?q={search_term_string}", "query-input": "required name=search_term_string"}. Use your real search address.',
      impact: "LOW IMPACT"
    });
  }
  {
    const status = blockedAiFetches.length === 0 ? "working" : blockedAiFetches.length >= 3 ? "missing" : "warn";
    add({
      id: "ai-firewall",
      category: "ai",
      title: "AI crawlers can fetch the page",
      status,
      badge: status === "working" ? "WORKING" : status === "warn" ? "PARTIAL" : "BLOCKED",
      detail: blockedAiFetches.length ? "The page opened for a normal browser check, but these AI crawler requests were blocked or challenged: " + blockedAiFetches.join(", ") + "." : "Requests that identify as ChatGPT, Claude, Perplexity, and related crawlers received the page without a firewall challenge.",
      fix: "Allow the AI search crawlers through the firewall or bot check for public pages. A robots.txt allow rule is not enough if the firewall still returns 403 or a challenge page.",
      impact: "HIGH IMPACT"
    });
  }
  {
    const declared = /search\s*=|ai-input\s*=|ai-train\s*=/i.test(contentSignalText);
    const status = declared ? "working" : "warn";
    add({
      id: "content-signals",
      category: "ai",
      title: "Content use preferences for AI tools",
      status,
      badge: declared ? "WORKING" : "OPTIONAL",
      detail: declared ? "A Content-Signal preference was found: " + contentSignalText.slice(0, 180) + "." : "No Content-Signal line was found in robots.txt or the page headers. This is optional, but it states whether search and AI tools may use the page.",
      fix: "Add a line to robots.txt such as: Content-Signal: search=yes, ai-input=yes, ai-train=no. Choose the values that match your policy.",
      impact: "LOW IMPACT"
    });
  }
  {
    const labels = html2.labeledControls || { total: 0, named: 0 };
    const labelsOk = labels.total === 0 || labels.named / labels.total >= 0.75;
    const tools = [];
    if (html2.agentToolMarkup) tools.push("page tool markup");
    tools.push(...agentFiles);
    let status = "missing";
    if (tools.length && labelsOk) status = "working";
    else if (tools.length || labelsOk) status = "warn";
    add({
      id: "agent-tools",
      category: "ai",
      title: "Tools AI agents can use",
      status,
      badge: status === "working" ? "WORKING" : status === "warn" ? "PARTIAL" : "MISSING",
      detail: (tools.length ? "Found: " + tools.join(", ") + ". " : "No published agent tools or tool list was found. ") + (labels.total ? labels.named + " of " + labels.total + " buttons and fields have a readable name." : "No buttons or fields needed a name check."),
      fix: [
        !tools.length ? "Publish a public agent description at /.well-known/agent.json, or add tool names on forms with attributes such as toolname and tooldescription." : "",
        !labelsOk ? "Give every button and field a visible label or an aria-label so an agent can tell what it does." : ""
      ].filter(Boolean).join(" "),
      impact: "LOW IMPACT"
    });
  }
  {
    const path = finalParsed.pathname.toLowerCase();
    const careersPage = /\/(careers|jobs|job|openings|positions)(\/|$)/i.test(path);
    const hasJob = (html2.jsonLd.jobPostingCount || 0) > 0;
    let status = "working";
    let detail = "This page does not look like a careers listing, so JobPosting structured data is not required here.";
    let fix = "";
    if (careersPage && hasJob) {
      detail = "Careers page with " + html2.jsonLd.jobPostingCount + " JobPosting " + (html2.jsonLd.jobPostingCount === 1 ? "entry" : "entries") + ".";
    } else if (careersPage) {
      status = "missing";
      detail = "This looks like a careers page, but no JobPosting structured data was found.";
      fix = "Add JobPosting JSON-LD for each open role, including title, description, datePosted, hiringOrganization, and jobLocation or jobLocationType.";
    }
    add({
      id: "jobposting",
      category: "career",
      title: "Job details on careers pages",
      status,
      badge: !careersPage ? "NOT A CAREERS PAGE" : hasJob ? "WORKING" : "MISSING",
      detail,
      fix,
      impact: careersPage ? "HIGH IMPACT" : "LOW IMPACT"
    });
  }
  const googlePossible = checks.reduce((s, c) => s + c.points.google.possible, 0);
  const aiPossible = checks.reduce((s, c) => s + c.points.ai.possible, 0);
  const googleScore = checks.reduce((s, c) => s + c.points.google.earned, 0);
  const aiScore = checks.reduce((s, c) => s + c.points.ai.earned, 0);
  if (googlePossible !== 100 || aiPossible !== 100) {
    throw new Error("Scoring weights do not add up to 100.");
  }
  const overall = Math.round((googleScore + aiScore) / 2);
  const googleVerdict = verdictFor(googleScore);
  const aiVerdict = verdictFor(aiScore);
  const companySite = html2.siteType === "company";
  const googleSummary = html2.loginWall ? "The page appears to be behind a login, so Google cannot read it." : html2.isJsShell ? "Google may see very little text at first because the content loads with JavaScript." : googleScore >= 80 ? companySite ? "Google can read this page and find details about the company and what it offers." : "Google can read your page and has clear signals about who you are and what you do." : googleScore >= 55 ? companySite ? "Google can read this page, but a few missing signals make it harder to understand the company and what it offers." : "Google can read your page, but a few missing signals make it harder to understand and show it." : companySite ? "Several basics are missing, which makes it hard for Google to understand this page and the company." : "Several basics are missing, which makes it hard for Google to understand and show your page.";
  const aiSummary = html2.loginWall ? "AI assistants cannot read pages behind a login." : html2.isJsShell ? "Most AI crawlers do not run JavaScript, so they may see a nearly blank page." : aiScore >= 80 ? companySite ? "AI search tools can read this page and find structured details about the company and its work." : "AI assistants can read your page as plain text and have structured details about your career." : aiScore >= 55 ? companySite ? "AI search tools can read this page. Adding structured data, which labels key details for search engines, would help them identify the company and its work." : "AI assistants can read your text, but clearer structure or structured data would help them describe you accurately." : companySite ? "AI search tools have little plain text or structured detail to identify this company and its work." : "AI assistants have little plain text or structured context to describe your career from.";
  const workingWell = checks.filter((c) => c.status === "working").map((c) => ({ title: c.title, detail: c.detail }));
  const holdingBack = checks.filter((c) => c.status !== "working" && !(c.id === "jobposting" && c.badge === "NOT A CAREERS PAGE")).map((c) => ({ title: c.title, detail: c.detail, status: c.status }));
  if (!holdingBack.length) holdingBack.push({ title: "No major issues found", detail: "Every scored check on this list passed. Keep the page current as the details change.", status: "working" });
  const rank = { "HIGH IMPACT": 0, "MEDIUM IMPACT": 1, "LOW IMPACT": 2 };
  const priorityFixes = checks.filter((c) => c.status !== "working").map((c) => ({ c, lost: c.points.google.possible - c.points.google.earned + (c.points.ai.possible - c.points.ai.earned) })).sort((a, b) => b.lost - a.lost || rank[a.c.impact] - rank[b.c.impact]).slice(0, 8).map(({ c, lost }) => {
    const why = WHY_BY_ID[c.id] || "This gap makes the page harder for Google or AI search tools to use.";
    const change = c.fix || "Review this check and update the page.";
    const problem = c.detail;
    return {
      title: c.title,
      impact: c.impact,
      problem,
      why,
      change,
      detail: problem + " Why it matters: " + why + " What to change: " + change,
      pointsAvailable: lost,
    pointsLost: lost
    };
  });
  const summaryNote = companySite ? overall >= 80 ? "This page gives Google and AI search tools a clear picture of your company. Keep it updated and link to your careers page from your main website." : overall >= 55 ? "This page has a solid base. Working through the priority fixes above will make it easier for Google and AI search tools to understand your company." : "A few focused changes, starting with the priority fixes above, can make this page easier for Google and AI search tools to read." : overall >= 80 ? "Your career website gives Google and AI assistants a clear picture of who you are. Keep it updated and link to it from your resume and profiles." : overall >= 55 ? "Your career website has a solid base. Working through the priority fixes above will make it easier for recruiters, Google, and AI assistants to understand you." : "A few focused changes, starting with the priority fixes above, can make your career website much easier to find and understand.";
  return {
    domain,
    auditedUrl: finalUrl,
    siteType: html2.siteType,
    reviewedDate: formatDate(),
    overallScore: overall,
    googleScore,
    aiScore,
    googleSeoScore: googleScore,
    aiSearchScore: aiScore,
    googleVerdict,
    aiVerdict,
    googleSummary,
    aiSummary,
    scoring: {
      method: "Each check is worth fixed points for Google and for AI. Working earns full points, partial earns half, missing earns none. Each score is the sum of its points, out of 100. These scores measure technical readiness. They do not measure whether AI tools currently cite or mention the site.",
      googlePointsPossible: googlePossible,
      aiPointsPossible: aiPossible,
      googlePointsEarned: googleScore,
      aiPointsEarned: aiScore
    },
    metrics: {
      httpStatus: main.status,
      elapsedMs: responseMs,
      htmlBytes: main.bytes,
      wordCount: html2.wordCount,
      isJsShell: html2.isJsShell,
      loginWall: html2.loginWall,
      redirects: redirectCount,
      robotsStatus: robots.status,
      sitemapUrl: sitemap.exists ? sitemapUrl : ""
    },
    platformReadiness: buildPlatformReadiness({ checks, robots, html: html2, llms, llmsFull, mdMirror, sitemap }),
    checks: checks.map(({ fix, ...rest }) => rest),
    snapshot: checks.map(({ fix, points, ...rest }) => ({
      ...rest,
      points,
      googlePoints: points.google.earned,
      aiPoints: points.ai.earned,
      googleMax: points.google.possible,
      aiMax: points.ai.possible,
      why: WHY_BY_ID[rest.id] || ""
    })),
    workingWell,
    holdingBack,
    priorityFixes,
    summaryNote
  };
}
function cleanDashes(value) {
  if (typeof value === "string") return value.replace(/\s*[\u2014\u2013]\s*/g, ", ").replace(/,\s*,/g, ",");
  if (Array.isArray(value)) return value.map(cleanDashes);
  if (value && typeof value === "object") {
    const out = {};
    for (const k of Object.keys(value)) out[k] = cleanDashes(value[k]);
    return out;
  }
  return value;
}

export {
  AI_BOTS,
  WEIGHTS,
  WHY_BY_ID,
  isPrivateIpv4,
  isBlockedHostname,
  validateUrl,
  validateUrl as normalizeAndValidateUrl,
  parseRobots,
  parseHtml,
  buildPlatformReadiness,
  runAudit,
  cleanDashes,
  resolvesToPrivateAddress
};

export function countFirstPersonWords(text) {
  return (String(text || "").match(/\b(i|i['’]m|i am|i['’]ve|i['’]d|i['’]ll|my|me|myself)\b/gi) || []).length;
}

export function scoringWeights() {
  const keys = Object.keys(WEIGHTS);
  const google = keys.reduce((s, k) => s + WEIGHTS[k].google, 0);
  const ai = keys.reduce((s, k) => s + WEIGHTS[k].ai, 0);
  return { google, ai, checks: keys.length };
}

export function sumCheckScores(checks) {
  const google = checks.reduce((sum, item) => sum + (item.googlePoints ?? item.points?.google?.earned ?? 0), 0);
  const ai = checks.reduce((sum, item) => sum + (item.aiPoints ?? item.points?.ai?.earned ?? 0), 0);
  const googleMax = checks.reduce((sum, item) => sum + (item.googleMax ?? item.points?.google?.possible ?? 0), 0);
  const aiMax = checks.reduce((sum, item) => sum + (item.aiMax ?? item.points?.ai?.possible ?? 0), 0);
  return { google, ai, googleMax, aiMax };
}
