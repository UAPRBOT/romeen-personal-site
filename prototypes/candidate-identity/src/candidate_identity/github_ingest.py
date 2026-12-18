"""Ingest public GitHub activity for one username.

Uses the public GitHub REST API. Does not clone repositories or read private data.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Callable

API_ROOT = "https://api.github.com"
USER_AGENT = "candidate-identity-prototype/0.1"

Transport = Callable[[str], Any]


class GitHubIngestError(RuntimeError):
    """Raised when public GitHub data cannot be read."""


def _headers() -> dict[str, str]:
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": USER_AGENT,
        "X-GitHub-Api-Version": "2022-11-28",
    }
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def github_get(url: str) -> Any:
    request = urllib.request.Request(url, headers=_headers())
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            payload = response.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise GitHubIngestError(f"GitHub request failed ({exc.code}) for {url}: {detail}") from exc
    except urllib.error.URLError as exc:
        raise GitHubIngestError(f"GitHub request failed for {url}: {exc.reason}") from exc
    return json.loads(payload)


def _api(path: str, params: dict[str, str] | None = None) -> str:
    query = f"?{urllib.parse.urlencode(params)}" if params else ""
    return f"{API_ROOT}{path}{query}"


def ingest_public_profile(
    username: str,
    *,
    max_repos: int = 5,
    max_commits: int = 20,
    transport: Transport | None = None,
) -> dict[str, Any]:
    """Return a snapshot of public repos, languages, and recent commits."""
    login = username.strip().lstrip("@")
    if not login or "/" in login or " " in login:
        raise GitHubIngestError("Username must be a single GitHub login.")
    if max_repos < 1 or max_commits < 1:
        raise GitHubIngestError("max_repos and max_commits must be at least 1.")

    get = transport or github_get
    profile = get(_api(f"/users/{urllib.parse.quote(login)}"))
    if not isinstance(profile, dict) or profile.get("login") is None:
        raise GitHubIngestError(f"GitHub did not return a public profile for {login}.")

    repos_payload = get(
        _api(
            f"/users/{urllib.parse.quote(login)}/repos",
            {"type": "owner", "sort": "updated", "per_page": str(min(max_repos, 100))},
        )
    )
    if not isinstance(repos_payload, list):
        raise GitHubIngestError(f"GitHub did not return a repository list for {login}.")

    repos: list[dict[str, Any]] = []
    for repo in repos_payload[:max_repos]:
        if not isinstance(repo, dict) or repo.get("private") or repo.get("fork"):
            continue
        full_name = str(repo.get("full_name") or "")
        if "/" not in full_name:
            continue
        owner, name = full_name.split("/", 1)
        languages = get(_api(f"/repos/{urllib.parse.quote(owner)}/{urllib.parse.quote(name)}/languages"))
        commits_payload = get(
            _api(
                f"/repos/{urllib.parse.quote(owner)}/{urllib.parse.quote(name)}/commits",
                {"per_page": str(min(max_commits, 100)), "author": login},
            )
        )
        if not isinstance(languages, dict):
            languages = {}
        if not isinstance(commits_payload, list):
            commits_payload = []

        commits = []
        for item in commits_payload[:max_commits]:
            if not isinstance(item, dict):
                continue
            commit = item.get("commit") if isinstance(item.get("commit"), dict) else {}
            author = commit.get("author") if isinstance(commit.get("author"), dict) else {}
            commits.append(
                {
                    "sha": item.get("sha"),
                    "message": commit.get("message") or "",
                    "authored_at": author.get("date"),
                    "author_login": (item.get("author") or {}).get("login")
                    if isinstance(item.get("author"), dict)
                    else None,
                }
            )

        repos.append(
            {
                "full_name": full_name,
                "html_url": repo.get("html_url"),
                "default_branch": repo.get("default_branch"),
                "language": repo.get("language"),
                "languages": {str(key): int(value) for key, value in languages.items()},
                "commits": commits,
            }
        )

    return {
        "source": "github-public",
        "login": profile.get("login"),
        "html_url": profile.get("html_url"),
        "public_repos": profile.get("public_repos"),
        "repos": repos,
    }
