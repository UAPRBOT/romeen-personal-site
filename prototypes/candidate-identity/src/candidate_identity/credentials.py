"""Wrap a contribution fingerprint as a W3C Verifiable Credential.

Not implemented in this scaffold.
"""

from __future__ import annotations

from typing import Any


def issue_fingerprint_credential(fingerprint: dict[str, Any]) -> dict[str, Any]:
    raise NotImplementedError(
        "Verifiable credential issuance is planned and not implemented. "
        f"Fingerprint subject: {fingerprint.get('subject')!r}."
    )
