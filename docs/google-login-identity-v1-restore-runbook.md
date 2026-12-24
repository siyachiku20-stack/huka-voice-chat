# Google Login Identity v1 — Backup and Restore Runbook

## Scope

This runbook covers the separate Google UID registry introduced by Google Login Identity v1. It is a non-production rehearsal guide. Do not use it to change production data until the Owner and a qualified maintainer have reviewed the inventory, backup integrity, and rollback plan.

## Important distinction

There are two related stores:

- The ordinary Huka application data and the googleLoginAccounts mirror, stored with the normal Huka state.
- The authoritative identity registry in Firestore at huka_voice_chat_auth/google_users, plus the allocator document at huka_voice_chat_auth/meta.

The automatic Firestore backup copies both stores into each backup document. The manual JSON restore endpoint restores ordinary application data, but deliberately preserves the live googleLoginAccounts mirror and does not restore the authoritative Firestore UID registry. A successful manual JSON restore therefore does not, by itself, constitute a complete Google identity restore.

## Before a rehearsal

1. Use a dedicated non-production Firebase project and isolated test accounts only.
2. Record the target project ID, code commit, backup ID, backup timestamp, and schema version.
3. Confirm that the backup document has status=completed, googleAuthMappingsBackedUp, the auth/google_users/records subcollection, and the auth/meta document.
4. Compare the recorded mapping count with the number of registry records copied into the backup. Investigate any mismatch before continuing.
5. Export a second independent backup of the non-production project and verify that it can be read.
6. Never paste service-account credentials, ID tokens, refresh tokens, or private keys into chat, issues, or logs.

## Restore rules

- Never blindly replace the live UID registry with an older backup.
- Never delete live UID records as part of a restore.
- Never lower nextGoogleUserId; keep it at least the maximum of 100011, the current live counter, the backup counter, and one greater than every reserved numeric Huka ID.
- Restore only into the same isolated test project after checking project identity and backup provenance.
- If a UID maps to different Huka IDs in the live store and backup, stop. Do not choose one automatically; preserve both snapshots and require manual investigation.
- If a Huka ID is already owned by a different UID, stop and investigate. Do not overwrite a profile or silently remap either account.
- Keep Owner ID 100001 separate. Do not infer or enroll an Owner UID from an email address or an old backup.

## Rehearsal acceptance checklist

- [ ] A fresh test UID logs in and receives one Huka ID at or above 100011.
- [ ] Repeating login with the same UID returns the same Huka ID.
- [ ] Two concurrent first logins for one UID cannot allocate two Huka IDs.
- [ ] A different UID cannot claim an already-reserved Huka ID.
- [ ] An older JSON backup cannot roll back the live mapping mirror or allocator.
- [ ] The ordinary app-data restore and authoritative UID-registry recovery are tested as separate operations.
- [ ] Conflicting UID/Huka-ID records fail closed and produce an auditable report.
- [ ] The post-restore counter remains above every allocated ID.
- [ ] A second backup is created and verified after the rehearsal.

## Current implementation boundary

This PR adds backup capture for the authoritative registry and protects the manual JSON restore from rolling back its mirror/counter. It does not yet provide an automated authoritative-registry restore endpoint. Do not describe the restore feature as complete until a separately reviewed, conflict-detecting, merge-only restore operation has been implemented and rehearsed in the isolated project.
