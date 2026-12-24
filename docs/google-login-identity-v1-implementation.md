# Google Login Identity v1 — Draft Implementation Notes

## Branch status

This implementation is on feature/google-login-identity-v1. It is not merged into main, not deployed, and has not touched production Firebase or Render settings.

## Included in this draft

- The Google Login API verifies Firebase ID tokens with revocation checking enabled.
- The API requires the Firebase sign-in provider to be google.com and the email claim to be verified.
- A dedicated Firestore identity registry at huka_voice_chat_auth/google_users maps each verified Firebase UID to one Huka ID.
- New ID allocation is protected by a Firestore transaction and a counter document at huka_voice_chat_auth/meta.
- New non-Owner IDs start at 100011.
- The Owner UID is accepted only when it exactly matches the server environment variable HUKA_OWNER_GOOGLE_UID, and it can only resolve to protected Huka ID 100001.
- Legacy googleAccounts mappings are not used to identify non-Owner users. Their new Google login identity is separate.
- If the next reserved ID already exists in legacy profile data, registration fails closed. It does not overwrite or delete the existing profile.
- The login screen no longer offers the unfinished Mobile Number Login button. Staff Login uses the same Google authentication flow.
- Automatic Firestore backups include the separate Google UID mapping collection and allocator metadata.
- Manual JSON backup restore preserves the live Google UID mapping mirror and uses the maximum current/incoming Google ID counter.
- A separate Owner-only, dry-run-first, merge-only endpoint restores missing Google UID mappings from a completed automatic backup. It refuses conflicts, requires matching live profiles, skips Owner ID 100001, and commits at most 400 missing mappings atomically.
- The restore runbook documents the boundary between ordinary application-data restore and authoritative UID-registry recovery.

## Required server configuration before any deployment

Set HUKA_OWNER_GOOGLE_UID to the exact Firebase Authentication UID of the Owner's approved Google account. Do not use an email address in this variable. Do not enable deployment until the Owner identity has been verified independently and the configuration has been reviewed.

If this variable is absent, Google Login intentionally returns a setup-required error for everyone. No Owner UID is guessed.

## Important migration dependency

The code intentionally does not delete or reset old non-Owner data. It also refuses to allocate a new ID if the next sequential ID (starting at 100011) is already occupied by legacy profile data. This is a safety stop, not a migration failure: a complete inventory, verified backup/restore rehearsal, dry-run report, retention review, and approved staged migration must happen before production rollout.

Old non-Owner records remain stored but are not used as the new Google identity. Do not run a bulk reset or enable the new login in production until the migration process has been separately implemented, tested, and approved.

## Validation status

- GitHub Actions run #2 completed successfully on Node 20 for the source-level security smoke tests and server syntax check.
- The workflow now tests both Node 18 and Node 20. The matrix run for the latest commit is queued/pending and must finish before claiming both versions pass.
- These source-level checks do not replace Firebase Emulator or isolated-project tests, browser/Android tests, Firestore concurrency checks, or a backup restore rehearsal.
- The merge-only authoritative-registry restore endpoint and source-level tests have been added, but no Firebase Emulator or isolated-project rehearsal has been run yet.

## Not done

- The new identity restore endpoint has not yet been rehearsed against a non-production Firestore project.
- No conflict, timeout, or partial-failure integration tests have been run against Firestore.

- No production account was linked or reset.
- No Google UID was enrolled.
- No Firebase/Render environment variable or secret was changed.
- No production backup was created by this draft.
- No merge, release, or deployment was performed.
