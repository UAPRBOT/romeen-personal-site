# Search and AI Audit Studio

Canonical URL: https://romeenkhakzad.com/audit/
Last updated: 2026-12-23
Markdown version: https://romeenkhakzad.com/audit.md

Applied AI and Business Intelligence

## See how Google and AI assistants read any website

Live Technical Diagnostic

Enter a website address to inspect raw HTML delivery, crawl permissions, sitemap health, optional llms.txt, structured data, and redirects, then export a clean executive PDF report.

The HTML page includes an empty website URL field, a Run Audit button, and example sites:

- romeenkhakzad.com
- stripe.com
- linear.app
- mozilla.org
- berkshirehathaway.com

The URL field starts empty so visitors can enter their own domain. Example pills stay unselected until a visitor clicks one or runs that exact domain.

Before a run, the page shows a compact preview of what the 18-check diagnostic inspects:

- Google and Crawl Health: raw HTML delivery, robots.txt permissions, canonical tags, sitemap health, and redirect chains
- AI and LLM Readiness: AI search crawler access, optional llms.txt, structured JSON-LD identity, clean readable copy, and how AI assistants parse the site
- Prioritized Fixes and PDF Export: instant 0–100 dual score across 18 live technical checks, clear fix priorities, and a clean executive PDF report

That preview hides as soon as an audit starts, including when `?url=` auto-runs on load, and stays hidden while results are displayed.

## What the live audit checks

The audit scores 24 checks. Google SEO and AI search each add those checks to 100, with no hidden caps. Each check shows its exact Google points and AI points. Priority fixes sort by points lost.

The 24 checks cover:

- HTTPS delivery
- Raw HTML content for bots
- Title and meta description
- H1 and heading structure
- Mobile viewport
- Canonical URL, including relative canonicals
- Open Graph and social metadata
- Googlebot crawl access
- AI search crawler access for OAI-SearchBot, Claude-SearchBot, and PerplexityBot. GPTBot, ClaudeBot, and Google-Extended are labeled training crawlers, and blocking only those training crawlers does not reduce the AI search score
- XML sitemap discovery, including sitemap indexes
- Optional llms.txt, worth 2 AI points and no Google points. llms-full.txt and Markdown copies are noted when found and are not required
- Structured data JSON-LD, including nested @graph
- Entity details such as sameAs, knowsAbout, and jobTitle
- FAQ and Q&A structure
- Freshness signals such as dateModified, time elements, and sitemap lastmod
- Redirects and true 404s
- Login wall and soft 404 detection
- Indexability and language

Missing robots.txt counts as allowed by default. Bot-specific robots.txt groups override the wildcard group.

## AI Readiness by Platform

After a run, the report can include ChatGPT, Perplexity, Claude, and Google AI Overviews scores out of 100. Those scores use each platform's crawler rules and the same structured and content signals. They measure technical readiness, not live search rankings. The report highlights Best prepared and Biggest gap.

## What the report includes

- Audited Site, Reviewed date, HTTP status, Response time, and HTML Words
- Overall Verdict with Google SEO and AI / LLM Search scores from 0 to 100
- AI Readiness by Platform
- 18 Check Snapshot with exact Google and AI points
- What Is Working Well
- What Is Holding the Site Back
- Priority Fixes sorted by points lost
- Download PDF Report

Scores and findings appear after a live audit on the HTML page. This Markdown mirror describes the public page and does not invent audit results.

Built by Romeen Khakzad for [romeenkhakzad.com](https://romeenkhakzad.com)

Live checks run on demand with no tracking or stored site data.

Use the interactive audit tool: https://romeenkhakzad.com/audit/
