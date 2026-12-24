# Google Login Identity v1 — Backup and Restore Runbook

## Scope

This runbook covers the separate Google UID registry introduced by Google Login Identity v1. All rehearsals must use a dedicated non-production Firebase project and isolated test accounts. Do not change production data until the Owner and a qualified maintainer have reviewed the inventory, backup integrity, and rollback plan.

## Important distinction

There are two related stores:

- The ordinary Huka application data and the googleLoginAccounts mirror, stored with the normal Huka state.
- The authoritative identity registry in Firestore at huka_voice_chat_auth/registry/google_users, plus the allocator document at huka_voice_chat_auth/meta.

Automatic Firestore backups capture both the ordinary application maps and the authoritative Google UID registry. The UID mapping records are stored under each backup at auth/google_users/records, with the allocator metadata at auth/meta. The manual JSON restore endpoint restores ordinary application data, but deliberately preserves the live googleLoginAccounts mirror and does not restore the authoritative Firestore UID registry. A successful manual JSON restore is not, by itself, a complete Google identity restore.

## New Owner-only identity restore endpoint

The Owner Panel lists automatic identity backups and provides Preview and Apply controls. The endpoint is protected by the existing Owner session guard. Restore conflict checks, profile checks, missing-record creation, and the allocator update now run in one Firestore transaction so concurrent logins/restores cause a transaction retry rather than a stale counter write. Dry-run is read-only. Apply is deliberately blocked unless the backup is explicitly marked `identitySnapshotConsistent: true`.

1. Call with backupId and dryRun=true (or omit dryRun). The endpoint verifies that the backup is completed, the recorded mapping count matches the backup records, record IDs are consistent, and there are no duplicate or conflicting UID/Huka-ID assignments.
2. Before applying, it requires each missing non-Owner mapping to match an already-present live profile whose googleUid is the same UID. It skips Owner ID 100001 rather than restoring or guessing the Owner UID.
3. It calculates nextGoogleUserId as the maximum of the reserved floor, current in-memory counter, live Firestore counter, backup counter, and restored IDs plus one.
4. Only after a clean dry-run, call with dryRun=false and confirmText=RESTORE GOOGLE IDENTITIES. The missing records and counter update are committed in one Firestore batch (maximum 400 missing mappings).
5. Verify the endpoint response, Firestore registry, mirror, and subsequent login in the isolated project. If the request times out or returns an error, inspect the registry before retrying.

This endpoint does not restore missing Huka profiles, does not resolve conflicting mappings, does not restore Owner identity, and does not perform legacy-account migration. A conflict stops the operation without writes.

## Before a rehearsal

1. Record the target Firebase project ID, code commit, backup ID, backup timestamp, and schema version.
2. Confirm backup status=completed, googleAuthMappingsBackedUp, auth/google_users/records, and auth/meta.
3. Compare the recorded mapping count with the number of registry records copied into the backup.
4. Export a second independent backup of the non-production project and verify that it can be read.
5. Never paste service-account credentials, ID tokens, refresh tokens, or private keys into chat, issues, or logs.

## Restore rules

- Never blindly replace the live UID registry with an older backup.
- Never delete live UID records as part of a restore.
- Never lower nextGoogleUserId; keep it above all allocated/reserved numeric Huka IDs.
- Restore only into the same isolated test project after checking project identity and backup provenance.
- If a UID maps to different Huka IDs in the live store and backup, stop; do not choose one automatically.
- If a Huka ID is already owned by a different Google UID, stop and investigate.
- Keep Owner ID 100001 separate. Do not infer or enroll an Owner UID from an email address or an old backup.

## Rehearsal acceptance checklist

- [ ] Fresh test UID receives one Huka ID at or above 100011.
- [ ] Repeating login with the same UID returns the same Huka ID.
- [ ] Concurrent first logins for one UID cannot allocate two Huka IDs.
- [ ] A different UID cannot claim an already-reserved Huka ID.
- [ ] An older JSON backup cannot roll back the live mapping mirror or allocator.
- [ ] Dry-run reports the expected missing mappings and makes no writes.
- [ ] Apply restores missing mappings only, and preserves existing mappings.
- [ ] Conflict cases fail closed with no partial writes.
- [ ] Owner ID 100001 is skipped and remains bound only through the separately verified Owner UID setting.
- [ ] A second backup is created and verified after the rehearsal.

## Current implementation boundary

The restore preflight and apply path now use a Firestore transaction, but the current automatic backup is explicitly marked `identitySnapshotConsistent: false`. Preview is read-only; Apply fails closed until a coordinated snapshot protocol is implemented and validated. This code has not been rehearsed against a separate non-production Firebase project. Legacy-ID inventory/migration, browser/Android validation, Owner Google-auth integration, and Owner UID configuration review remain release gates.
