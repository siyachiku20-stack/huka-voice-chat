# Huka Voice Chat — Account Deletion Safety Plan

Status: design and non-destructive test stage only. No account deletion endpoint is enabled.

## Confirmed current state
- Google sign-in tokens are verified with Firebase Admin `verifyIdToken`.
- Google UID-to-Huka-ID mappings are stored in `db.googleAccounts`.
- User profile data is stored in `db.profiles`; active socket sessions are tracked in memory.
- User-linked data also appears in inbox, notifications, blocked-user lists, families, CP requests, rooms, support tickets, staff roles, coin sales, gift transactions, owner activity, and security events.
- The Owner profile with Huka ID `100001` is protected by the backup-restore validation.
- The Owner data-protection status currently reports `accountDeletion: "disabled"`.

## Proposed safe flow (not yet implemented)
1. Require a fresh, verified Firebase ID token and prove that its UID is linked to the signed-in Huka profile. Never accept a Huka ID supplied by the client as proof of ownership.
2. Require an explicit confirmation step and a short pending period; provide a cancel path. Re-authenticate immediately before finalization.
3. Reject deletion for Huka ID `100001`, staff/owner-protected identities, missing profile records, mismatched UID mappings, or incomplete backups.
4. Take and verify a backup before any destructive operation. A failed backup or failed integrity check must stop the process.
5. Revoke active sessions and Firebase refresh tokens, then remove the Firebase-to-Huka mapping and delete the Firebase account only after ownership checks pass.
6. Remove the profile and private user data: inbox copies belonging to the deleting user, notifications, blocked-user edges in both directions, CP requests, personal profile fields, and user-specific settings.
7. Repair shared structures without deleting other people's data: transfer or safely close owned rooms; update family leader/admin/member references; remove staff permissions; preserve other users' messages and room state where feasible.
8. Retain only records that have an approved operational/legal retention basis. For retained coin/gift/support/audit records, replace Huka ID, username, email, and other direct identifiers with a stable non-reversible deletion reference. Do not keep a lookup table back to the deleted account.
9. Make the operation idempotent, auditable without retaining direct identifiers, and fail-closed. A retry must not duplicate or partially re-create records.

## Data handling matrix
- Delete: profile, Google account mapping, Firebase account, private notifications, personal inbox copy, personal blocks, CP requests, personal staff permissions.
- Repair: family memberships and leadership, room ownership/admin references, seller/buyer references, support-ticket ownership/assignment.
- Anonymize only when retention is approved: coin sales, gift transactions, support tickets, owner/security audit events.
- Preserve: unrelated users' profiles, messages, rooms, wallet balances, and historical records not tied to the deleted user.

## Required tests before enabling
- Ownership mismatch and invalid/expired token are rejected.
- Owner Huka ID `100001` is always rejected.
- Missing Firebase mapping is rejected safely.
- Backup failure prevents deletion.
- Each linked-data collection is checked for remaining direct identifiers.
- Other users' inbox copies, profiles, room membership, family membership, and wallet balances remain intact.
- Repeat request is safe (idempotent); partial failure can be resumed or rolled back.
- Firebase account deletion and refresh-token revocation are verified.
- Integration tests run against disposable test accounts and an isolated test database only.

## Release gate
Do not enable, deploy, or merge destructive account-deletion code until an adult Owner/Guardian reviews the final retention rules, privacy policy and terms are reviewed, all tests pass on isolated test data, and a verified backup/restore drill succeeds. This document and the source-level tests do not constitute legal approval or proof of production readiness.
