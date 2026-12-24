# Google Login Migration Plan (Draft Only)

## Status
Planning document only. This branch does not change application behavior. Do not merge or deploy this plan as an implementation.

## Product requirements
1. Owner Huka ID 100001 must be bound only to the exact Google identity verified and explicitly approved for the Owner account.
2. Existing users must retain their current Huka IDs and profile data during migration.
3. Existing users should see an in-app Inbox notice explaining Google Login migration, but the notice must not imply that linking is already available.
4. New registrations must complete Google authentication before a new Huka ID is allocated.
5. A Google email address alone is not proof that a person owns an existing Huka ID. Use the verified Firebase UID as the Google identity key.

## Critical legacy-account constraint
The current legacy experience opens an existing Huka ID directly on the user's phone without a login step. The server therefore needs a reliable, server-verifiable way to associate that existing installation/account with its Huka ID before any Google account can claim it.

Do not use email matching, user-entered Huka ID alone, device-provided IDs alone, or a bulk notification click as proof of ownership. Do not reassign or overwrite an existing `googleUid` mapping.

## Required implementation sequence
1. Design and review a legacy-account ownership proof flow. Consider a one-time claim challenge tied to a previously trusted session or another independently verified recovery channel. If no reliable proof exists, keep linking disabled and provide a support/recovery path.
2. Bind Owner ID 100001 through an explicit Owner-controlled enrollment flow, then verify the stored Firebase UID on every Owner login. Fail closed for all other UIDs.
3. Add a notification-only migration notice for eligible legacy profiles after the claim flow and destination screen are ready. Avoid sending bulk/live notifications from tests.
4. Keep new-user registration behind Firebase Google authentication and allocate an ID only after token verification succeeds.
5. Add tests for Owner UID isolation, legacy ID preservation, duplicate-link rejection, notification targeting/idempotency, and new-user token enforcement.
6. Run automated tests and review the complete diff with a parent/guardian before any merge or production deployment.

## Explicit non-goals for this draft
- No live notification delivery.
- No Firebase or Render configuration changes.
- No account migration or bulk database edits.
- No changes to production users, sessions, or Owner credentials.
- No merge or deployment.

## Acceptance criteria
- The Owner ID 100001 cannot be opened by an unapproved Google UID.
- Existing Huka IDs remain unchanged after successful linking.
- No account can be claimed using only a typed email or Huka ID.
- New IDs are not allocated before Google token verification.
- Notifications are shown only to the intended legacy accounts and do not repeat on every app open.
