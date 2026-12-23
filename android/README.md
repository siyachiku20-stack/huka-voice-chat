# Huka Voice Chat — Android app project

This folder now contains a native Android launcher project for the Huka Voice Chat website, using Google's Android Browser Helper to open the site as a Trusted Web Activity (TWA).

## App settings

- App name: Huka Voice Chat
- Application ID: `com.huka.voicechat`
- Version: `1.0.0` (version code `1`)
- Minimum Android: API 26 (Android 8.0)
- Target Android: API 35
- Orientation: portrait
- Theme and splash background: `#071b48`
- Website: `https://huka-voice-chat.onrender.com/`

## Cloud build

The GitHub Actions workflow builds an **unsigned** Android App Bundle (AAB):

1. Open the repository's **Actions** tab.
2. Select **Huka Android Build**.
3. Choose **Run workflow** (or wait for an Android-project change to trigger the build).
4. When the run succeeds, open that run's **Artifacts** section and download `huka-android-unsigned-aab`.

The unsigned AAB is for build testing only. It is not ready to publish or install as a release. A release must be signed locally with a private release key. Keep the keystore and passwords private and outside GitHub; never send them in chat. A parent/guardian should help with signing and any store account or publishing steps.

## Trusted Web Activity verification

A full-screen TWA requires Digital Asset Links. The website must publish `/.well-known/assetlinks.json` containing the SHA-256 fingerprint of the exact Android release signing certificate and this package name: `com.huka.voicechat`.

Do not guess the fingerprint or publish a placeholder. Until the matching Digital Asset Links file is deployed and verified, Android Browser Helper may open the website in a browser custom-tab fallback instead of the full-screen TWA experience.

## Before release

- Wait until the Render deployment quota resets, deploy the latest website changes, and verify the live manifest, service worker, and both launcher icon URLs.
- Test login, room navigation, microphone permissions, voice chat, and Android back navigation on a real device.
- Verify Digital Asset Links against the final release certificate.
- Build and test a signed release AAB with adult/guardian help.

## Limitations

- The website and network are still required for live rooms and voice chat.
- The service worker caches only the web manifest and launcher icons; it does not cache account data, rooms, or messages.
- This project does not contain a release signing key. No private signing material belongs in this repository.
- `twa-manifest.json` is retained as the selected app configuration reference; the Gradle project and workflow are the active build path.
