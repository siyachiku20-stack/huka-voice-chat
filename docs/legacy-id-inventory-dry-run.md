# Legacy Huka ID inventory (dry-run only)

This tool is a local, read-only pre-migration inventory. It does not call Firebase, Render, or any network service. It does not write or modify the supplied export, profiles, IDs, counters, or backups.

## Use

1. A parent/guardian or authorized project maintainer should create and verify a fresh backup through the project's normal secure process.
2. Work only with a local sanitized copy in a trusted development environment. Do not upload production exports, service-account credentials, UID lists, emails, names, or tokens to GitHub or chat.
3. Run:

```sh
node scripts/legacy-id-inventory.js /path/to/sanitized-export.json
```

4. Save the aggregate report locally in the secure project workspace. The script prints counts and allocation checks only; it does not print profile IDs, names, emails, or Google UIDs.

## Report meaning

- `legacyProfilesAtOrAboveReservedFloor`: existing numeric profile IDs at or above 100011. These may block sequential allocation and must be reviewed before rollout.
- `reservedFloorSlotOccupied`: whether 100011 already exists.
- `duplicateGoogleUidProfileCount`: profiles participating in duplicate non-empty Google UID values; investigate privately without copying identifiers into tickets.
- `legacyGoogleAccountMappingCount` and `googleLoginAccountMappingCount`: counts of legacy and newer UID-to-Huka-ID map entries; no UID values are printed.
- `conflictingGoogleUidMappingCount`: UIDs associated with more than one Huka ID across profile and mapping sources.
- `orphanedGoogleUidMappingCount`: mapping entries whose Huka profile is missing. These require private reconciliation.
- `malformedProfileIdCount`: profile keys that are not numeric.
- `firstUnoccupiedSequentialId`: first currently unoccupied numeric key from 100011 upward. This is an observation, not an allocation or permission to use that ID.
- `migrationRequiredBeforeGoogleLoginRollout`: conservative warning flag, not an automated migration decision.

## Release safety

A clean report is not proof that migration is safe. Also reconcile all profile references, room ownership, gifts/wallet history, staff roles, bans, backups, and retention requirements. Do not bulk-delete, rename, merge, or reset accounts. Any migration requires a separately reviewed plan, verified backup and restore rehearsal, conflict report, explicit owner approval, and staged rollback. No production data should be changed by this tool.
