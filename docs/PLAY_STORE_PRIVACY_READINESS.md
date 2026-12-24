# Google Play privacy and Data safety readiness audit

Status: INTERNAL DRAFT — NOT A FINAL PLAY CONSOLE DECLARATION

Repository review date: 2026-12-24

## Confirmed from the current default-branch code

- The app has a public `/privacy.html` page and links to it from the home page.
- The current privacy page is a draft. With owner approval, it now lists `siyachiku20@gmail.com` as the proposed public privacy/support contact; verify that this inbox is monitored before publication.
- The owner health endpoint reports `accountDeletion: "disabled"`; the Owner Panel also states that no account deletion action is exposed.
- The app has a Google token verification endpoint at `POST /api/auth/google`. When Firebase Admin is configured, it verifies a Firebase ID token and returns UID, email, and name. This is not proof that the newer Google Login PR is deployed.
- Profiles and service records are persisted by the server; the database schema includes profiles, rooms, inbox, notifications, blocked users, families, events, support tickets, content items, staff roles, gift transactions, coin sales, wallet-related records, and security events.
- Room voice uses browser microphone permission via `getUserMedia({audio: ..., video: false})` and WebRTC peer connections. Do not describe this as audio recording or storage unless a separate recording feature is verified.
- Firebase Authentication/Firestore are referenced by the app; the current privacy page also identifies the application hosting provider generically. Exact provider processing, retention, and SDK disclosures still need verification against the deployed build and provider settings.

## Google Play requirements that remain blockers

- A public `/delete-account.html` request page and an in-app link have been added on this draft branch. The page opens an email request; it is not an automated deletion system. The owner must verify and process requests securely, and end-to-end deletion across the app database and Firebase still needs implementation and testing. This is not yet sufficient evidence to mark Play account-deletion compliance complete.

1. Publish a complete, app-specific privacy policy at a public HTTPS URL, and link it both in the app and Play Console.
2. Verify that the public privacy/support contact is monitored and identify the developer/entity consistently with the store listing.
3. Implement account deletion in the app and an external web request path. A support-only path that requires the user to reinstall/open the app is not sufficient.
4. Implement deletion that removes the account and associated personal data across the app database and applicable Firebase/provider systems. Define any lawful/security retention exceptions and disclose them.
5. Audit all SDKs, libraries, network endpoints, permissions, logs, hosting, Firebase Auth/Firestore, and any analytics/crash reporting before completing the Data safety form.
6. Complete Play Console Data safety and data-deletion declarations using the verified implementation, not assumptions from this draft.
7. Separately complete target audience/content rating, ads declaration, app access instructions, and any sensitive permission declarations as applicable.

## Preliminary data inventory (must be verified before submission)

| Data area | Evidence in code | Likely purpose |
| --- | --- | --- |
| Account identifiers | Huka profile IDs; Firebase UID in Google token verification path | Account identity and authentication |
| Email/name | Google token verification returns email/name when present | Sign-in and account display |
| Profile details | Profile records and profile editing UI | User profile and social features |
| User-generated content | Room messages, inbox, support messages, reports | Communication and moderation |
| Voice/microphone | Browser microphone permission and WebRTC peer connections | Live voice chat |
| Wallet/gift/game records | Wallet history, gift transactions, coin sales, game/event records | In-app feature operation and abuse prevention |
| Support/moderation | Support tickets, reports, blocked users, moderation history | Support and safety |
| Technical/security | Session/authentication handling, rate limiting, security events, runtime errors | Security, reliability, abuse prevention |

This table is an engineering inventory, not a completed Data safety answer. Data types, collection, sharing, encryption, retention, and optionality must be checked against the exact release artifact and all SDKs.

## Remaining owner/release checks

- Confirm the exact developer/entity name to show on the Play Store listing (if different from “Huka Voice Chat”).
- Confirm the exact release build and enabled sign-in/providers.
- Confirm any analytics, ads, crash-reporting, or other SDKs enabled in the release build.
- Verify that the public contact inbox is monitored and establish an operational process for handling account deletion requests.

## Release safety

Do not publish this draft as the final privacy policy, do not submit guessed Data safety answers, and do not claim account deletion compliance until deletion is implemented and tested end to end.

## Account-deletion engineering gate (verified against this branch)

A direct self-service deletion endpoint must **not** be added until the following identity and data-scope gaps are closed:

- `POST /api/auth/google` verifies a Firebase ID token and returns UID/email/name, but does not authenticate that UID as the owner of a particular Huka profile for later deletion requests.
- The current account association is represented by `profiles[profileId].googleUid` / `googleEmail` and the reverse `googleAccounts[uid] = profileId`. Owner-only link/change routes can modify this association. A deletion form's typed Huka ID and email are user-supplied values and are not ownership proof.
- The application database is spread across the maps in `FIRESTORE_MAPS`, including profiles, rooms, inbox, notifications, blocked users, families, events, support tickets, content items, staff roles, gift transactions, coin sellers/sales, reward catalog, security events, and Google account links. The current code has no verified, complete per-profile deletion index for every map or nested record.
- Daily backups are stored separately in `huka_voice_chat_backups` and retained as seven snapshots. The current backup workflow has no account-specific erasure mechanism; deletion from the live maps alone would leave historical copies until expiry.
- The local `huka-data.json` persistence path and Firestore save queue must be handled consistently so a delayed snapshot cannot recreate records after a deletion.
- Firebase Authentication user deletion, Firestore deletion, backup retention/expiry handling, session revocation, and an auditable completion result have not been implemented or tested together.

**Safe implementation order:** (1) finish and merge the authenticated Google-to-Huka identity flow; (2) define a reviewed per-profile data ownership/deletion inventory for every map and nested record; (3) implement a re-authenticated, rate-limited, idempotent deletion request that derives the profile only from the verified token and server-side UID mapping; (4) revoke active sessions and delete the Firebase Auth user plus associated live records; (5) prevent queued writes/backups from restoring deleted data and define backup expiry/erasure policy; (6) test all of this against isolated Firebase Emulator/demo data, including retries and partial failures. Never accept a profile ID or email from the request body as the authority for deletion.

Until those gates pass, keep the external page clearly labeled as a **request channel only**. Do not report Google Play account-deletion readiness as complete.

## Consolidated release blockers — 2026-12-24

The following checklist is intentionally conservative. A source-code change or emulator test is not evidence that a live production setting, external account, physical device, or Play Console action has been completed.

| Work item | Current verified state | Required completion evidence |
| --- | --- | --- |
| Account deletion | **Not implemented end to end.** The web page is an email request channel only. | Approved per-profile data map; authenticated/re-authenticated ownership proof; idempotent deletion across local persistence, Firestore maps, Firebase Auth, sessions, backups and processors; emulator failure/retry tests; reviewed retention policy. |
| Owner Google UID | **Not enrolled or configured.** PR #5 requires exact `HUKA_OWNER_GOOGLE_UID`; no production secret was changed. | Independently verify the intended Owner Firebase Auth UID in the correct project; have an authorized maintainer enter it directly in the hosting secret manager; verify deployment configuration without exposing the UID in chat/logs. |
| Backup/restore rehearsal | **Emulator automation exists; separate Firebase project rehearsal remains pending.** | Dedicated non-production Firebase project, test-only accounts/data, verified backup, dry-run report, restore, post-restore login/mapping checks, documented rollback and cleanup. Never use production credentials or production user data. |
| Owner Panel controls | **Partially connected.** The UI itself marks level settings, family controls, event controls and SVIP-specific delegated permissions as pending; other catalog editors require endpoint-level verification. | For each control: server-side Owner authorization, input validation, audit log, persistence, negative authorization tests and positive integration tests. Do not expose a UI control as active until its API is verified. |
| Android tablet test | **Not run from this repository workflow.** | Install the exact candidate build on a supported Android tablet and record login, account allocation, rooms, microphone permission, reconnect, profile, gifts, deletion request links and crash results. |
| Privacy/Data Safety | **Draft only.** The current inventory is preliminary and does not establish actual SDK/network behavior or final retention/sharing. | Audit the exact release artifact, SDKs, permissions, endpoints, processors, collection/sharing, encryption, retention and deletion; then complete Play Console declarations from evidence and publish the reviewed HTTPS policy. |
| Play Console registration/payment | **Not completed in repository; no payment action taken.** | Account holder/parent or guardian completes any required registration, identity/legal steps and fee directly in Play Console. Do not send payment details or verification codes through chat. |

### Safe sequencing

1. Keep PR #5, #8 and #9 unmerged until their dependencies and reviews are reconciled. Passing CI does not authorize production rollout.
2. Complete the isolated Firebase project rehearsal before any production Google UID migration or backup/restore operation.
3. Finish the account-to-data ownership map before implementing destructive account deletion.
4. Complete and test Owner Panel APIs individually; do not mark placeholder controls as done.
5. Run physical Android testing against a release candidate after the login branch is reviewed and integrated.
6. Finalize privacy/Data Safety only after the exact release candidate and deletion behavior are known.
7. Complete Play Console registration through the account holder or parent/guardian; payment is not an engineering task.

### Explicit non-actions

No production Firebase/Render secret, Owner UID, production data, backup, or account was changed by this audit. No PR was merged, no deployment was started, no Android device was accessed, and no Play Console payment was made.

### Owner Panel code audit detail

The default-branch `public/owner.html` explicitly labels these Owner-side modules as unconnected or pending:
- Gift catalog editing (category, price, asset, availability).
- SVIP price/benefit editor (individual SVIP grants/removals are separate existing controls).
- Level 1–100 thresholds, XP rules, rewards, titles and celebration settings.
- Owner family directory/member/admin and weekly ranking/reward controls.
- Owner event create/edit/schedule/enable-disable/participants/reward/history controls.
- SVIP-specific delegated permissions and authorized entry workflows.

The Staff page contains separate family and event workflows, but their presence is not proof that equivalent Owner-only routes exist or that the current Owner Panel can use them. Do not wire Owner UI to Staff endpoints or grant broader Staff roles as a workaround. Any Owner implementation must have dedicated Owner-guarded server routes, validation, audit records, persistence, and tests proving non-Owner sessions are rejected.

### Non-repository completion dependencies

The following are outside what a repository commit can establish:
- Owner UID verification must be performed by an authorized project administrator inside the correct Firebase Authentication project. The UID is a secret configuration value and must be entered directly into the hosting provider's protected environment settings, never posted in chat.
- A real isolated Firebase rehearsal requires an independently created non-production Firebase project and authorized access to it. Emulator CI is not a substitute for that project rehearsal.
- Physical Android testing requires the actual tablet and a signed candidate build. A browser or source-level test cannot establish microphone, installation, deep-link, reconnect, or device compatibility.
- Play Console account registration, identity checks, and payment must be performed by the account holder or parent/guardian directly in Play Console. No payment credentials should be shared in chat.

