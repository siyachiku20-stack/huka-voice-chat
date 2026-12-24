# Huka Voice Chat — Android app project

This folder contains the Android launcher project for Huka Voice Chat, using Google's Android Browser Helper to open the website as a Trusted Web Activity (TWA).

## App settings

These values match the Android Gradle configuration and TWA manifest on the Play-readiness branch.

- App name: Huka Voice Chat
- Application ID: `com.huka.voicechat`
- Version: `1.0.1` (version code `2`)
- Minimum Android: API 26 (Android 8.0)
- Target Android: API 36 (Android 16 target)
- Orientation: portrait
- Theme and splash background: `#071b48`
- Website: `https://huka-voice-chat.onrender.com/`

## GitHub Actions build

1. Open the repository's **Actions** tab.
2. Select **Huka Android Build** and choose **Run workflow** (or let an Android-project change trigger it).
3. Open the completed run and download the AAB from **Artifacts**.

The workflow can build an unsigned test AAB until release-signing secrets are configured. An unsigned AAB is **not publishable on Google Play**.

## Release signing — adult/guardian must do this

A parent or guardian should create and safeguard the app's permanent release keystore on a trusted computer. Do not create, upload, commit, or share the keystore or its passwords in chat. Keep secure offline backups: losing the release key can prevent future updates to the same Play app.

After the adult has created the keystore, they can add these four GitHub Actions repository secrets under **Settings → Secrets and variables → Actions → New repository secret**:

- `ANDROID_KEYSTORE_BASE64`: Base64-encoded keystore file contents
- `ANDROID_KEYSTORE_PASSWORD`: keystore password
- `ANDROID_KEY_ALIAS`: key alias
- `ANDROID_KEY_PASSWORD`: key password

Only the adult should handle these values. Never put the raw keystore or passwords in the repository. The workflow detects the secrets and signs the release AAB when all required values are present; without them it builds an unsigned AAB. If the secrets are incomplete, do not publish the resulting file.

## Digital Asset Links for full-screen TWA

Full-screen Trusted Web Activity mode needs a valid Digital Asset Links file served by the website at:

`https://huka-voice-chat.onrender.com/.well-known/assetlinks.json`

The JSON must name package `com.huka.voicechat` and contain the SHA-256 fingerprint of the **same release certificate used to sign the Play Store AAB**. The fingerprint must be obtained from the adult-managed release keystore/certificate; never guess it, use a debug fingerprint, or publish a placeholder.

Once the adult has securely generated the release certificate fingerprint, create the website file in this format (replace the example text with the real fingerprint before publishing):

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.huka.voicechat",
      "sha256_cert_fingerprints": [
        "REPLACE_WITH_REAL_RELEASE_CERTIFICATE_SHA256"
      ]
    }
  }
]
```

Do not deploy this example while the placeholder remains. The file must be publicly reachable as JSON over HTTPS with no redirect or login wall. After deployment, verify it with Google's Digital Asset Links verification tool and test the installed signed app. If Play App Signing is enabled, use the **Play App Signing app-signing certificate** fingerprint for the published app's website association, not automatically the upload-key fingerprint.

Until the exact matching Digital Asset Links statement is live and verified, the app may fall back to a browser custom tab instead of full-screen TWA mode.

## Before release

- Wait until the Render deployment quota resets, then deploy website changes and verify the live manifest, service worker, and launcher icon URLs.
- Have an adult/guardian manage the release key, Play Console account, and publishing steps.
- Test login, room navigation, microphone permissions, voice chat, and Android back navigation on a real device.
- Verify Digital Asset Links against the certificate used by the published app.
- Build and test the signed release AAB.

## Limitations

- The website and network are required for live rooms and voice chat.
- The service worker caches only the web manifest and launcher icons; it does not cache account data, rooms, or messages.
- No release signing key or certificate fingerprint is currently stored in this repository.
