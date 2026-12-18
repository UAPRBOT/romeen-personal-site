"""Stylometry of commit messages and code comments.

Not implemented in this scaffold. The working fingerprint covers only basic
message length and conventional-commit share.
"""

from __future__ import annotations

from typing import Any


def analyze_stylometry(snapshot: dict[str, Any]) -> dict[str, Any]:
    raise NotImplementedError(
        "Stylometry is planned and not implemented. "
        f"Snapshot subject: {snapshot.get('login')!r}."
    )
