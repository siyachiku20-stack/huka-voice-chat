# Huka Voice Chat — Android packaging

This folder contains the initial Trusted Web Activity (TWA) packaging configuration.

## Chosen app settings

- App name: Huka Voice Chat
- Application ID: `com.huka.voicechat`
- Version name/code: `1.0.0` / `1`
- Orientation: portrait
- Display: standalone
- Theme/background: `#071b48`
- Website: `https://huka-voice-chat.onrender.com`

## Before building

1. Wait until the website deployment quota is available, deploy the PWA changes, and verify that `/manifest.webmanifest` and both launcher icon URLs load successfully.
2. Check the live site on Android Chrome. Voice rooms, microphone permission, navigation, login, and back navigation must be tested before release.
3. On a trusted computer with Node.js and Android build tools installed, install Bubblewrap CLI and run it from this folder using the TWA manifest.
4. Create the Android signing key locally. Keep the keystore and passwords private and backed up. **Never commit the keystore, passwords, or signing credentials to GitHub or share them in chat.**
5. Build and test a signed Android App Bundle (AAB). Record the SHA-256 certificate fingerprint from the release signing key.
6. Only after the final package ID and signing certificate are confirmed, publish the matching Digital Asset Links file at `public/.well-known/assetlinks.json`, deploy it, and verify the association.
7. Test the release build on a real Android device before any store submission.

## Important

- This is packaging configuration, not a completed Android project or an AAB. No signing key has been generated and no AAB has been built.
- The live Render site may still serve an older version until its deployment quota resets and the latest GitHub commit is deployed.
- Do not create or publish `assetlinks.json` with a guessed SHA-256 fingerprint.
- The app depends on the website and network for live voice chat; this configuration does not make rooms work offline.
- Store registration and publication should be completed with a parent or guardian.
