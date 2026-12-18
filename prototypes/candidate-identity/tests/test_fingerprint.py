import json
import unittest
from pathlib import Path

from candidate_identity.fingerprint import extract_fingerprint

FIXTURE = Path(__file__).parent / "fixtures" / "sample_snapshot.json"


class FingerprintTests(unittest.TestCase):
    def test_extracts_language_share_and_commit_patterns(self):
        snapshot = json.loads(FIXTURE.read_text())
        fingerprint = extract_fingerprint(snapshot)

        self.assertEqual(fingerprint["subject"], "sampledev")
        self.assertEqual(fingerprint["repos_sampled"], 2)
        self.assertEqual(fingerprint["commits_sampled"], 3)
        self.assertEqual(fingerprint["languages"]["Python"], 0.4)
        self.assertEqual(fingerprint["languages"]["JavaScript"], 0.5)
        self.assertEqual(fingerprint["languages"]["HTML"], 0.1)
        self.assertEqual(fingerprint["commit_hours_utc"]["14"], 2)
        self.assertEqual(fingerprint["commit_hours_utc"]["09"], 1)
        self.assertEqual(fingerprint["commit_weekdays"]["Tue"], 1)
        self.assertEqual(fingerprint["commit_weekdays"]["Wed"], 1)
        self.assertEqual(fingerprint["commit_weekdays"]["Sun"], 1)
        self.assertEqual(fingerprint["conventional_commit_share"], 0.6667)
        self.assertGreater(fingerprint["message_length"]["mean"], 0)
        self.assertTrue(any("Does not prove" in item for item in fingerprint["limits"]))


if __name__ == "__main__":
    unittest.main()
