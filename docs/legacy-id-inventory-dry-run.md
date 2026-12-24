# Legacy Huka ID inventory (dry-run only)

This local tool reads a sanitized JSON export and performs no network calls or writes. The output is a **private reconciliation report**, not an aggregate-only report: it contains Huka IDs, UID fingerprints, confirmed candidate pairs, and conflict entries. Keep the input and full output in an access-controlled local workspace. Never commit or paste them into GitHub or chat.

## Input and run

The input must be a JSON object with a `profiles` object and optional `googleAccounts`, `googleLoginAccounts`, and `nextUserId` fields. Each profile may use its Firestore document ID as the object key and must retain its `__hukaKey` field; the tool uses `__hukaKey` as the Huka ID when present. It reports duplicate Huka keys and numeric document-key mismatches instead of silently treating encoded Firestore document IDs as Huka IDs. Optional UID fields are not inferred: only the explicitly supported `googleUid` profile field and the two mapping objects are inspected.

The shape must be prepared by an authorized maintainer from the actual source collections; do not assume a raw Firestore export already has this shape.

```sh
node scripts/legacy-id-inventory.js /path/to/sanitized-export.json
```

Use a verified backup and an immutable local copy. The tool does not authenticate to Firebase and cannot fetch production data itself.

## Report meaning

- `confirmedLegacyMatches`: only records where a profile explicitly contains a Google UID and every available mapping source agrees on that same Huka ID. Mapping-only entries are **not** confirmed.
- `conflictReport`: cases needing private manual reconciliation. It includes Huka IDs and one-way UID fingerprints; fingerprints are pseudonymous identifiers, not anonymization. Duplicate `__hukaKey` values are reported as conflicts.
- `documentKeyMismatchCount`, `duplicateHukaKeyCount`, and `malformedProfileIdCount`: profile-key integrity checks.
- `legacyProfilesAtOrAboveReservedFloor` and `reservedFloorSlotOccupied`: existing IDs that may block sequential allocation from 100011.
- `duplicateGoogleUidProfileCount`, `conflictingGoogleUidMappingCount`, and `conflictingHukaIdMappingCount`: duplicate or contradictory identity relationships.
- `orphanedGoogleUidMappingCount`: mapping entries with invalid or missing profile targets.
- `firstUnoccupiedSequentialId`: observational only; never permission to allocate or migrate that ID.
- `unresolvedIdentityProfileCount`: profiles with no explicit `googleUid`; these remain unresolved and are never treated as confirmed matches.
- `migrationRequiredBeforeGoogleLoginRollout`: conservative warning flag. Any unresolved profile blocks rollout; it is not a migration decision.

## Safety gate

A clean inventory is not proof migration is safe. Reconcile profile references, room ownership, gifts/wallet history, staff roles, bans, backups, and retention requirements. Keep unresolved/conflicting records untouched. A separate migration implementation must be idempotent, transactional, backed up, rehearsed against a restored non-production copy, and independently reviewed before any production approval. This script never migrates accounts.
