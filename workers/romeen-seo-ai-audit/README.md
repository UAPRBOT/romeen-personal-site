# romeen-seo-ai-audit Worker

This folder holds the Cloudflare Worker that backs `https://romeenkhakzad.com/audit/`.

Live endpoint today: `https://romeen-seo-ai-audit.romkhakzad.workers.dev/api/audit`

The GitHub Pages site and this Worker deploy separately. Do not deploy this Worker until Romeen approves the pull request.

## Files

- `index.js`: Worker entry, CORS, rate limit, and `/api/audit`
- `audit-engine.js`: fetch, parse, 18 check scoring, and platform readiness
- `wrangler.toml`: Worker name and entry
- `test/`: automated scoring and live edge case tests

## Scoring

Google SEO and AI search scores each add 18 checks to 100. Each check returns exact `googlePoints` and `aiPoints`. There are no hidden caps and no rounding.

AI search crawlers are `OAI-SearchBot`, `Claude-SearchBot`, and `PerplexityBot`. `GPTBot`, `ClaudeBot`, and `Google-Extended` are labeled training crawlers. Blocking only those training crawlers does not reduce the AI search score. The Claude platform score uses `Claude-SearchBot`.

`llms.txt` is optional and worth 2 AI points. It awards no Google points. The freed points moved as follows: Google 1 to JSON-LD, and AI 8 to AI search crawler access (+4), JSON-LD (+2), and entity details (+2).

Freshness is complete when `dateModified` and sitemap `lastmod` are present. Time elements are optional in that case. Priority fixes name only the signals that are actually missing.

Missing `robots.txt` counts as allowed by default. Bot-specific `robots.txt` groups override the wildcard group.

Platform scores for ChatGPT, Perplexity, Claude, and Google AI Overviews measure technical readiness for each platform's search crawlers and on-page signals. They are not live rankings.

## Tests

```bash
cd workers/romeen-seo-ai-audit
npm test
```

## Deploy after approval

From this folder, after Romeen approves:

```bash
npx wrangler deploy
```

That updates the existing Worker named `romeen-seo-ai-audit`. The audit page already calls `https://romeen-seo-ai-audit.romkhakzad.workers.dev/api/audit`. Until this Worker is deployed, the page still works with the current live API and shows the new sections when the new fields are present.
