# How this site is verified

Canonical URL: https://romeenkhakzad.com/verify/
Last updated: 2026-12-21
Markdown version: https://romeenkhakzad.com/verify.md

This site publishes a public identity document and a signed resume. Anyone can check that the resume file matches the signature from this domain.

Verified identity date: December 20, 2026.

The files below are public. They do not include a private email, phone number, street address, or personal documents.

- [Domain identity document](https://romeenkhakzad.com/.well-known/did.json): Public DID document for did:web:romeenkhakzad.com, including the public signing key.
- [Structured resume](https://romeenkhakzad.com/resume.json): Machine readable career history in JSON Resume format.
- [Signed resume](https://romeenkhakzad.com/resume.jws): Compact JWS of the resume, signed with the domain identity key.
- [Resume proof](https://romeenkhakzad.com/resume-proof.json): SHA-256 digest, signing time, and verification notes for the signed resume.

To verify, fetch the DID document and confirm the public key has no private field. Then confirm the signed payload matches the exact resume.json bytes, confirm the SHA-256 digest in the proof file, and verify the Ed25519 signature with the public key from the DID document.
