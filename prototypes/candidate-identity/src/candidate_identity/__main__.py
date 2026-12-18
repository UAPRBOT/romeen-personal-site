"""CLI for the working ingestion and fingerprint module."""

from __future__ import annotations

import argparse
import json
import sys

from candidate_identity.fingerprint import extract_fingerprint
from candidate_identity.github_ingest import GitHubIngestError, ingest_public_profile


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Candidate identity prototype")
    sub = parser.add_subparsers(dest="command", required=True)

    fingerprint = sub.add_parser("fingerprint", help="Ingest public GitHub activity and print a fingerprint")
    fingerprint.add_argument("username")
    fingerprint.add_argument("--max-repos", type=int, default=5)
    fingerprint.add_argument("--max-commits", type=int, default=20)

    serve = sub.add_parser("serve", help="Run the scaffold API")
    serve.add_argument("--host", default="127.0.0.1")
    serve.add_argument("--port", type=int, default=8765)

    args = parser.parse_args(argv)

    if args.command == "fingerprint":
        try:
            snapshot = ingest_public_profile(
                args.username,
                max_repos=args.max_repos,
                max_commits=args.max_commits,
            )
        except GitHubIngestError as exc:
            print(str(exc), file=sys.stderr)
            return 1
        print(json.dumps(extract_fingerprint(snapshot), indent=2))
        return 0

    from candidate_identity.api import create_app

    create_app().run(host=args.host, port=args.port)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
