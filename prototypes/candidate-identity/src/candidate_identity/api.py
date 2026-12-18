"""Minimal Flask scaffold. Credential serving is not implemented."""

from __future__ import annotations

from flask import Flask, jsonify

from candidate_identity import __version__


def create_app() -> Flask:
    app = Flask(__name__)

    @app.get("/health")
    def health():
        return jsonify(
            {
                "status": "scaffold",
                "version": __version__,
                "implemented": ["github_ingest", "fingerprint"],
                "planned": ["stylometry", "verifiable_credential", "ojcp_credential_endpoint"],
            }
        )

    @app.get("/credentials/<username>")
    def credential(username: str):
        return (
            jsonify(
                {
                    "error": "not_implemented",
                    "username": username,
                    "detail": "Credential serving is planned and not implemented.",
                }
            ),
            501,
        )

    return app
