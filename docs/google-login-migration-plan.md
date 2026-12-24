# Google Login and Huka ID Migration Plan (Draft Only)

## Status and safety boundary

This is a planning document on a dedicated Draft PR branch. It does not implement login, allocate IDs, reset accounts, send notifications, change Firebase or Render settings, alter production data, or deploy anything. Keep the PR in Draft until the design, tests, privacy requirements, and rollback plan are reviewed.

## Confirmed product requirements

1. Huka ID `100001` is the Owner account. Preserve its existing profile and associated Owner data.
2. Only the specifically enrolled and server-verified Owner Google/Firebase identity may open Huka ID `100001`. A typed email, typed Huka ID, or client-side flag is never sufficient.
3. Every non-Owner legacy account is to be treated as a fresh account for the new Google Login system. Do not carry forward or silently attach a legacy non-Owner Huka ID as the user's new identity.
4. New non-Owner Huka IDs begin at `100011` and are allocated sequentially: `100011`, `100012`, `100013`, and so on. Never allocate an ID before server-side verification of the Firebase ID token.
5. The first screen on both the website and app should be Google Login. No protected profile, room, wallet, or account data should load merely because a client supplies a stored Huka ID from local storage.
6. One verified Google/Firebase UID maps to exactly one Huka ID. Repeated login with that same UID must reopen the same Huka ID; it must never allocate a second ID.
7. The Owner identity must be enrolled through a separate Owner-controlled recovery/enrollment process. Do not guess the Owner Google account from an email address or existing local-storage values.
8. Do not collect or store a Google password. The client obtains a Google/Firebase ID token and the server verifies it using Firebase Admin.

## Existing-code findings to resolve before implementation

- The current `POST /api/auth/google` route verifies a Firebase ID token and returns UID/email/name, but the inspected route does not itself create or retrieve a Huka ID mapping.
- The current home-page script reads a Huka ID from local storage and emits the legacy Socket.IO `register` event on connection. This must not remain an authentication bypass once Google Login becomes mandatory.
- The current sequential ID allocator derives the next ID from the existing profile map and counter. The new registration path must instead enforce the reserved starting floor of `100011`, check the Google UID mapping transactionally, and prevent duplicate allocations under concurrent requests.
- Existing local JSON and Firestore persistence both exist. Migration must account for both and must not assume that changing only one copy updates the other.

These findings are based on source inspection only; they are not a live Firebase, browser, or production test.

## Identity and registration design

1. Client signs in with Google through the configured Firebase Authentication provider and sends the Firebase ID token to the server over HTTPS.
2. Server verifies the token with Firebase Admin, including token validity and expected project/audience; reject missing, expired, malformed, or invalid tokens.
3. Server performs an atomic UID lookup/create operation. If the UID is already mapped, return its existing Huka ID. If not mapped, allocate the next available ID at or above `100011` and persist both directions of the mapping atomically.
4. Enforce a unique constraint/transaction strategy for UID-to-Huka-ID and Huka-ID-to-UID so simultaneous logins cannot create duplicates or overwrite another identity.
5. Do not trust a Huka ID, email, display name, avatar, or UID supplied separately by the client. Use only the verified token claims for identity.
6. Return a minimal authenticated session/profile response. Protect all profile, room, wallet, gift, coin, and Owner APIs/socket events using the authenticated server-side identity, not a client-provided ID.
7. Logout clears the local session and returns the app/site to the Google Login screen. Re-login with the same Google account restores the same Huka ID.

## Owner account protection

- Preserve Owner Huka ID `100001` and its existing Owner profile/data.
- Enroll exactly one Firebase UID using an Owner-controlled, independently verified recovery challenge.
- Once enrolled, every Owner login must compare the verified token UID against the stored Owner UID on the server.
- Reject any other UID attempting to claim or open `100001`; do not expose Owner panel access based only on a profile field or local storage.
- Do not change, print, or request Owner secrets in this migration plan. Existing Owner-key/session controls must be reviewed separately and must not be weakened.

## Legacy non-Owner data reset: staged, reversible proposal

The requested end state is that all non-Owner legacy accounts start fresh under the new Google identity system. This is a destructive data migration and is NOT authorized to run as part of this Draft PR.

Before any reset:
1. Inventory every legacy non-Owner profile and every related record/reference in local JSON and Firestore, including rooms, messages/inbox, notifications, wallet/coins, gifts/transactions, family, events, support, blocks, staff-role references, and audit/security records.
2. Produce a verified, encrypted, access-controlled full backup of all relevant data and metadata. Confirm restore works in an isolated test project before proceeding.
3. Preserve Owner `100001` and every Owner-linked record explicitly. Create a protected allowlist and automated tests proving the Owner record cannot be reset.
4. Generate a dry-run report showing record counts by collection, orphan references, duplicate IDs, and exactly which non-Owner records would be reset. Do not mutate data during dry run.
5. Define the exact retention/deletion policy for financial-like coin history, safety/security logs, support records, and legal/privacy obligations. Do not silently erase records that must be retained.
6. Use a versioned migration script with an immutable audit log, idempotency key, checkpoints, and a transaction/batch strategy. Keep a mapping from old record identifiers to migration actions for audit and support; do not use old IDs as the new login identity.
7. Run first against a staging copy. Validate counts, Owner integrity, no cross-account references, and successful new-user registration.
8. Obtain explicit final approval from the responsible adult Owner/reviewer before any production reset. Schedule a maintenance window and pause writes during the final snapshot/migration.
9. Keep the verified backup and a tested rollback procedure. If any invariant fails, stop immediately and restore from the verified snapshot; never continue partially.
10. Only after the reset is approved and verified may the production migration be considered. No bulk delete, overwrite, or reset is included in this PR.

## Security and privacy requirements

- Google identity verification must happen server-side; never accept client-asserted authentication.
- Rate-limit authentication and recovery endpoints and record security-relevant events without logging raw ID tokens or secrets.
- Use HTTPS, short-lived authenticated sessions, secure cookie/token handling appropriate to the app, and CSRF protection where cookie sessions are used.
- Require authentication for Socket.IO registration and all private socket events; ignore or reject client-supplied user IDs that conflict with the verified session.
- Do not reveal whether an arbitrary email or UID is registered.
- Provide a clear logout and account-recovery path. Do not allow an account to be rebound to a different Google UID without a separately verified recovery process.
- Avoid bulk migration notices until the login flow and support path are implemented and tested. Any future notice must be idempotent and shown only to the intended account.

## Required test coverage

- Owner UID can open Owner ID `100001`; any other UID is rejected and cannot read Owner data.
- Owner profile and associated records remain byte-for-byte or semantically unchanged through dry-run and staging migration.
- First verified non-Owner UID receives `100011`; subsequent new UIDs receive the next sequential ID.
- The same UID always returns the same Huka ID across logout/login and multiple devices.
- Concurrent first logins for one UID cannot allocate multiple Huka IDs.
- Different UIDs cannot map to the same Huka ID; mappings cannot be overwritten.
- Invalid, expired, missing, or wrong-project tokens allocate no ID and return no private data.
- Local-storage Huka IDs and unauthenticated Socket.IO `register` messages cannot bypass Google Login.
- All protected HTTP and socket actions reject unauthenticated clients.
- Dry-run migration is read-only; reset script is idempotent; audit log is complete; rollback restores the staging snapshot.
- No test sends real notifications or touches production Firebase/Render.

## Release gates

- Complete implementation and automated tests on a non-production branch.
- Browser and Android integration tests using a dedicated Firebase test project.
- Verified backup and restore rehearsal in an isolated environment.
- Independent security/privacy review and responsible adult Owner approval before any production migration.
- Separate explicit approval for production deployment. Keep this PR Draft until all gates are satisfied.

## Explicit non-goals for this draft

- No production account deletion/reset or migration.
- No production Firebase or Render setting/secret changes.
- No Google account enrollment or linking performed on behalf of the user.
- No live notification delivery.
- No merge, release, or deployment.
