# Candidate identity prototype

A thin prototype that reads a software engineer's **public** GitHub activity, extracts a contribution fingerprint, and is meant to wrap that fingerprint as a W3C Verifiable Credential that an OJCP (Open Job Context Protocol) agent could request.

This directory is a scaffold plus the first working module. It is not part of the public romeenkhakzad.com site, and it is not a finished identity product.

## Scope

1. **GitHub data ingestion** from public repositories: profile, owned public repos, language bytes, and recent commits. Implemented in `src/candidate_identity/github_ingest.py`.
2. **Contribution fingerprinting**: commit timing, message-shape patterns, and language distribution. Basic extraction is implemented in `src/candidate_identity/fingerprint.py`.
3. **Stylometry** of commit messages and code comments. Planned in `src/candidate_identity/stylometry.py`. Not implemented.
4. **W3C Verifiable Credential** wrapping of the fingerprint. Planned in `src/candidate_identity/credentials.py`. Not implemented.
5. **Minimal OJCP-compatible endpoint** that serves the credential on request. A Flask health check is in `src/candidate_identity/api.py`. Credential serving is not implemented.

## What a fingerprint is, and is not

The fingerprint is a summary of public contribution patterns: when commits land, how commit messages are shaped, and which languages appear in public repos. It is a prototype signal for later credential work.

It does not prove that the person presenting a GitHub username wrote that code. Public activity can be copied, and a username is not a verified identity. A later credential must say who issued it, what was checked, and what was not checked.

Ingestion uses only public GitHub API data. It does not clone repositories, and it does not read private repos, emails, or tokens unless `GITHUB_TOKEN` is set to raise the public API rate limit.

## Layout

```
prototypes/candidate-identity/
  README.md
  requirements.txt
  src/candidate_identity/
    github_ingest.py    # working: public GitHub ingestion
    fingerprint.py      # working: basic contribution fingerprint
    stylometry.py       # scaffold
    credentials.py      # scaffold
    api.py              # scaffold: Flask health check
    __main__.py         # CLI for the working module
  tests/
    fixtures/sample_snapshot.json
    test_fingerprint.py
    test_github_ingest.py
```

## Run the working module

From this directory:

```bash
python3 -m pip install -r requirements.txt
PYTHONPATH=src python3 -m candidate_identity fingerprint octocat --max-repos 3 --max-commits 10
```

A virtual environment works too, if `python3 -m venv` is available.

Optional: set `GITHUB_TOKEN` if the unauthenticated GitHub rate limit is exhausted.

Run the tests without network access:

```bash
PYTHONPATH=src python3 -m unittest discover -s tests -v
```

Start the scaffold API:

```bash
PYTHONPATH=src python3 -m candidate_identity serve
```

`GET /health` returns the prototype status. Credential routes are not available yet.

## Later modules

Stylometry should measure commit-message and comment style only after the ingestion snapshot is stable. The credential module should wrap the fingerprint as a W3C Verifiable Credential with an explicit issuer, subject, and evidence list. The OJCP endpoint should return that credential only when a provider or agent requests it, and it should not treat the fingerprint as a substitute for OJCP candidate verification.
