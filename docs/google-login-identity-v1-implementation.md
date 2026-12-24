# Google Login Identity v1 — Draft Implementation Notes

## Branch status

This implementation is on feature/google-login-identity-v1. It is not merged into main, not deployed, and has not touched production Firebase or Render settings.

## Included in this draft

- The Google Login API verifies Firebase ID tokens with revocation checking enabled.
- The API requires the Firebase sign-in provider to be google.com and the email claim to be verified.
- A dedicated Firestore identity registry at huka_voice_chat_auth/registry/google_users maps each verified Firebase UID to one Huka ID; its allocator document is at huka_voice_chat_auth/meta.
- New ID allocation is protected by a Firestore transaction and a counter document at huka_voice_chat_auth/meta.
- New non-Owner IDs start at 100011.
- The Owner UID is accepted only when it exactly matches the server environment variable HUKA_OWNER_GOOGLE_UID, and it can only resolve to protected Huka ID 100001.
- Owner Panel now has a Google popup flow that sends a Firebase ID token to `/api/owner/google-login`; the server verifies revocation, Google provider, verified email, exact configured Owner UID, and the resulting Huka ID before issuing an Owner session.
- Key-only Owner Panel login is disabled; the Owner Panel UI no longer offers the key form. The Owner must use the verified Google identity.
- Legacy googleAccounts mappings are not used to identify non-Owner users. Their new Google login identity is separate.
- If the next reserved ID already exists in legacy profile data, registration fails closed. It does not overwrite or delete the existing profile.
- The login screen no longer offers the unfinished Mobile Number Login button. Staff Login uses the same Google authentication flow.
- Automatic Firestore backups include the separate Google UID mapping collection and allocator metadata.
- Manual JSON backup restore preserves the live Google UID mapping mirror and uses the maximum current/incoming Google ID counter.
- A separate Owner-only, dry-run-first, merge-only endpoint restores missing Google UID mappings from a completed automatic backup. It refuses conflicts, requires matching live profiles, skips Owner ID 100001, and commits at most 400 missing mappings atomically in one Firestore transaction. Dry-run performs no writes.
- Identity restore Apply fails closed because the current backup captures app profile data and the authoritative UID registry in separate reads. Automatic backups are marked `identitySnapshotConsistent: false`; this flag must not be manually changed. A coordinated snapshot protocol and concurrency rehearsal are still required.
- The restore runbook documents the boundary between ordinary application-data restore and authoritative UID-registry recovery.

## Required server configuration before any deployment

Set HUKA_OWNER_GOOGLE_UID to the exact Firebase Authentication UID of the Owner's approved Google account. Do not use an email address in this variable. Do not enable deployment until the Owner identity has been verified independently and the configuration has been reviewed.

If this variable is absent, Google Login intentionally returns a setup-required error for everyone. No Owner UID is guessed.

## Important migration dependency

The code intentionally does not delete or reset old non-Owner data. It also refuses to allocate a new ID if the next sequential ID (starting at 100011) is already occupied by legacy profile data. This is a safety stop, not a migration failure: a complete inventory, verified backup/restore rehearsal, dry-run report, retention review, and approved staged migration must happen before production rollout.

Old non-Owner records remain stored but are not used as the new Google identity. Do not run a bulk reset or enable the new login in production until the migration process has been separately implemented, tested, and approved.

## Validation status

- PR #5 Automated Tests and Node.js 18/20 security checks passed on commit 5f7b22d5038be8ff8841a11775725dc2797e0680.
- Dependent PR #8 Firestore Emulator provisioning, automatic-backup, and restore tests passed on commit d0636bac96b624b4252f4a5000ff9d35032b9b9a; Node.js 18/20 security and client-flow checks also passed.
- These emulator and source-level checks do not replace an isolated non-production Firebase project rehearsal or real browser/Android interaction tests.

## Not done

- The identity restore flow has passed earlier automated Firestore Emulator tests, but the latest transactional restore changes have not yet completed their current CI runs and have not been rehearsed against a separate non-production Firebase project.
- The new Owner Google login and removal of key-only login are awaiting the current CI run results.
- No production account was linked or reset.
- No production Google UID was enrolled or configured.
- No Firebase/Render environment variable or secret was changed.
- No production backup was created by this draft.
- No merge, release, or deployment was performed.
