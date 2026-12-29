# Feature map

Public site: https://romeenkhakzad.com/

This file tracks the main surfaces on the personal site and the copy that belongs on each one.

## Home

- File: `index.html`
- Markdown mirror: `index.md`
- About (`#bio`): leadership intro, ZipRecruiter paragraph, career glance facts
- How I Lead, Career Experience, Applied AI, Insights, Speaking, FAQ, Connect
- Footer: copyright, tagline, links, identity files, personal views disclaimer

### About copy

ZipRecruiter paragraph:

Before that, I spent several years at ZipRecruiter, where I grew from Senior Account Executive into a leader who built and managed multiple teams, including our enterprise account management team. I hired the people, set the approach for our largest clients and helped those relationships grow year after year.

The standalone line "This is my own site, on my own domain." is not used on the home page or in `index.md`.

## Footer disclaimer

Every page that uses the shared site footer (`footer.foot`) includes this line:

Views expressed on this site are my own and do not necessarily reflect those of my employer.

Styling lives in `assets/upgrade.css` as `.foot__views`. The line uses the existing footer type scale, muted color, and full width so it stays readable on desktop and on a 390px mobile viewport.

## Other public pages

- Career stories: `career/`
- Insights and media: `insights/`, `media/`, `videos/`
- Speaking: `speaking/`
- Verification: `verify/`
- Tools: `calculator/`, `audit/`, `rn-dashboard/`, `auto-tech-dashboard/`
- Machine readable files: `llms.txt`, `llms-full.txt`, `resume.json`

## Out of scope for this map update

Ask Romeen, audit scoring, dashboard apps, and motion scripts are unchanged.
