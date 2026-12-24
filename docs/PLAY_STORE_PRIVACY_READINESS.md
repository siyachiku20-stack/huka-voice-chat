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
