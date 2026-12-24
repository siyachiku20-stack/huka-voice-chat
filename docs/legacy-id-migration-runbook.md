# Legacy Huka ID inventory and migration runbook

## Status and safety boundary

This document is a preparation checklist, not authorization to migrate production data.
The inventory script is read-only. Do not run a write migration as part of inventory.
Keep PR #6 in Draft until its code review and the private data review are complete.

## Phase 1 — Prepare a private, consistent source snapshot

1. An authorized project administrator creates a point-in-time backup/export of the relevant Firestore data and legacy UID mapping collections from the Huka Voice Chat production project.
2. Capture the allocator/state document in the same maintenance window. Record export time and project/environment identity in a private audit log.
3. Do not commit, attach to an issue, or upload raw exports, raw UIDs, emails, names, tokens, or credentials to GitHub or chat.
4. Keep the source export in an access-controlled local environment. Work from a copy and preserve the untouched backup.

A Firestore export is not automatically a transactionally consistent snapshot across independently changing documents. Pause identity writes or use a tested snapshot procedure before treating related collections and allocator state as one reconciliation input.

## Phase 2 — Run read-only inventory

1. Use the inventory script from this PR against a local sanitized export in the trusted project environment.
2. Confirm the script performs no network calls and no writes.
3. Save the generated report only in the private review location.
4. Verify report counts and ensure no raw UID or email is present.
5. Re-run against the same immutable input and confirm deterministic output.

## Phase 3 — Private conflict review

Review every conflict using the protected source records, not the fingerprint alone. Resolve each case manually with an authorized account owner/project administrator.

Do not infer ownership from display names, email similarity, profile contents, or a single mapping row. Do not assign an old Huka ID when evidence is missing or contradictory.

Classify each candidate as:
- confirmed: one profile and all independent mapping sources agree;
- unresolved: missing evidence or incomplete mapping;
- conflict: duplicate profile, UID-to-multiple-ID, ID-to-multiple-UID, or source disagreement.

Only confirmed candidates may be considered for a separate migration plan. Unresolved and conflict cases remain untouched.

## Phase 4 — Approve a migration plan (not yet executed)

Before any write operation, produce a separate private plan containing:
- source snapshot identifier and timestamp;
- exact old Huka ID to authenticated UID pair for each approved candidate;
- evidence sources and reviewer approval;
- explicit exclusions for every unresolved/conflicting candidate;
- expected before/after counts and allocator impact;
- rollback procedure and restore test evidence.

Require a second authorized reviewer to approve the plan. Do not put raw identifiers in public PR comments or commit history.

## Phase 5 — Implement and rehearse separately

A future migration implementation must:
1. Be idempotent and reject duplicate UID/ID associations.
2. Re-read and validate the profile, reverse mapping, and allocator inside a Firestore transaction (or a tested compare-and-set equivalent).
3. Abort on any changed source version, missing profile, duplicate, or disagreement.
4. Never allocate an existing legacy ID to a new account.
5. Preserve a before-image/backup and write an auditable migration record.
6. Be rehearsed on a restored non-production copy, including concurrent-login and rollback tests.

## Phase 6 — Production gate

Production migration requires a separately reviewed implementation, passing CI, a successful non-production rehearsal, a verified backup/restore, explicit project-owner approval, and a scheduled maintenance window. Until every gate is met, do not merge or deploy this migration and do not modify production identity data.

## Current limitations

The repository workflow cannot access the private Firebase project or run an inventory against production by itself. No production export has been supplied to this workflow, and this PR does not change Firebase data or deploy the service.
