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

Missing `robots.txt` counts as allowed by default. Bot-specific `robots.txt` groups override the wildcard group.

Platform scores for ChatGPT, Perplexity, Claude, and Google AI Overviews measure technical readiness for each platform's crawlers and on-page signals. They are not live rankings.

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
