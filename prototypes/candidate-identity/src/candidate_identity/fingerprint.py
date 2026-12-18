"""Basic contribution fingerprint from a public GitHub snapshot."""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone
from statistics import median
from typing import Any


def _parse_time(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)
    except ValueError:
        return None


def _share(counts: Counter[str], total: int) -> dict[str, float]:
    if total <= 0:
        return {}
    return {key: round(counts[key] / total, 4) for key in sorted(counts)}


def extract_fingerprint(snapshot: dict[str, Any]) -> dict[str, Any]:
    """Summarize public commit patterns and language distribution.

    This is contribution fingerprinting, not stylometry and not identity proof.
    """
    repos = snapshot.get("repos") if isinstance(snapshot.get("repos"), list) else []
    language_bytes: Counter[str] = Counter()
    hours: Counter[str] = Counter()
    weekdays: Counter[str] = Counter()
    message_lengths: list[int] = []
    conventional = 0
    commit_count = 0
    weekday_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

    repo_summaries = []
    for repo in repos:
        if not isinstance(repo, dict):
            continue
        languages = repo.get("languages") if isinstance(repo.get("languages"), dict) else {}
        for language, amount in languages.items():
            try:
                language_bytes[str(language)] += int(amount)
            except (TypeError, ValueError):
                continue
        commits = repo.get("commits") if isinstance(repo.get("commits"), list) else []
        repo_summaries.append(
            {
                "full_name": repo.get("full_name"),
                "commit_count": len(commits),
                "primary_language": repo.get("language"),
            }
        )
        for commit in commits:
            if not isinstance(commit, dict):
                continue
            commit_count += 1
            message = str(commit.get("message") or "")
            first_line = message.splitlines()[0] if message else ""
            message_lengths.append(len(first_line))
            prefix = first_line.split(":", 1)[0].split("(", 1)[0].strip().lower()
            if prefix in {"feat", "fix", "docs", "chore", "refactor", "test", "perf", "ci", "build"}:
                conventional += 1
            authored = _parse_time(commit.get("authored_at") if isinstance(commit.get("authored_at"), str) else None)
            if authored is not None:
                hours[f"{authored.hour:02d}"] += 1
                weekdays[weekday_names[authored.weekday()]] += 1

    language_total = sum(language_bytes.values())
    mean_length = round(sum(message_lengths) / len(message_lengths), 2) if message_lengths else 0.0

    return {
        "subject": snapshot.get("login"),
        "source": snapshot.get("source") or "github-public",
        "repos_sampled": len(repo_summaries),
        "commits_sampled": commit_count,
        "languages": _share(language_bytes, language_total),
        "language_bytes": dict(sorted(language_bytes.items())),
        "commit_hours_utc": {f"{hour:02d}": hours.get(f"{hour:02d}", 0) for hour in range(24)},
        "commit_weekdays": {day: weekdays.get(day, 0) for day in weekday_names},
        "message_length": {
            "mean": mean_length,
            "median": float(median(message_lengths)) if message_lengths else 0.0,
        },
        "conventional_commit_share": round(conventional / commit_count, 4) if commit_count else 0.0,
        "repos": repo_summaries,
        "limits": [
            "Derived only from the public repos and commits included in the snapshot.",
            "Does not prove the GitHub account holder authored the code.",
            "Stylometry of code comments is not included in this fingerprint.",
        ],
    }
