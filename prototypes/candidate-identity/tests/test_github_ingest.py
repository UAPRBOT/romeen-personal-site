import unittest

from candidate_identity.github_ingest import GitHubIngestError, ingest_public_profile


class FakeGitHub:
    def __init__(self):
        self.calls = []

    def __call__(self, url: str):
        self.calls.append(url)
        if url.endswith("/users/sampledev"):
            return {
                "login": "sampledev",
                "html_url": "https://github.com/sampledev",
                "public_repos": 3,
            }
        if "/users/sampledev/repos" in url:
            return [
                {
                    "full_name": "sampledev/alpha",
                    "html_url": "https://github.com/sampledev/alpha",
                    "default_branch": "main",
                    "language": "Python",
                    "private": False,
                    "fork": False,
                },
                {
                    "full_name": "sampledev/forked",
                    "private": False,
                    "fork": True,
                },
                {
                    "full_name": "sampledev/secret",
                    "private": True,
                    "fork": False,
                },
            ]
        if url.endswith("/repos/sampledev/alpha/languages"):
            return {"Python": 1200}
        if "/repos/sampledev/alpha/commits" in url:
            return [
                {
                    "sha": "abc",
                    "author": {"login": "sampledev"},
                    "commit": {
                        "message": "feat: first public commit",
                        "author": {"date": "2026-12-01T14:05:00Z"},
                    },
                }
            ]
        raise AssertionError(f"unexpected url {url}")


class IngestTests(unittest.TestCase):
    def test_ingests_owned_public_repos_and_skips_forks(self):
        snapshot = ingest_public_profile("sampledev", max_repos=5, max_commits=10, transport=FakeGitHub())
        self.assertEqual(snapshot["login"], "sampledev")
        self.assertEqual(len(snapshot["repos"]), 1)
        repo = snapshot["repos"][0]
        self.assertEqual(repo["full_name"], "sampledev/alpha")
        self.assertEqual(repo["languages"], {"Python": 1200})
        self.assertEqual(repo["commits"][0]["message"], "feat: first public commit")

    def test_rejects_invalid_username(self):
        with self.assertRaises(GitHubIngestError):
            ingest_public_profile("not a login", transport=FakeGitHub())


if __name__ == "__main__":
    unittest.main()
