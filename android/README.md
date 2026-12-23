# Huka Voice Chat — Android TWA packaging

This folder contains the Bubblewrap Trusted Web Activity (TWA) configuration for the Huka Voice Chat website.

## Selected settings

- App name: Huka Voice Chat
- Android application ID: `com.huka.voicechat`
- Version name/code: `1.0.0` / `1`
- Minimum Android API: 26 (Android 8.0)
- Orientation: portrait
- Display: standalone
- Theme and splash background: `#071b48`
- Website host: `huka-voice-chat.onrender.com`

The settings are stored in `twa-manifest.json`. Bubblewrap uses this file to generate the native Android project.

## Remaining build steps

1. Wait until the Render deployment quota resets. Deploy the latest website files, then verify these live URLs return successfully:
   - `https://huka-voice-chat.onrender.com/manifest.webmanifest`
   - `https://huka-voice-chat.onrender.com/sw.js`
   - `https://huka-voice-chat.onrender.com/assets/launchericon-192x192.png`
   - `https://huka-voice-chat.onrender.com/assets/launchericon-512x512.png`
2. Test the live PWA on Android Chrome, including login, room navigation, microphone permissions, voice calls, and back navigation.
3. On a trusted computer with Node.js and Android SDK/build tools installed, install Bubblewrap CLI and run its setup/doctor checks. From this folder, use Bubblewrap to generate/update the Android project from `twa-manifest.json`.
4. Create or configure the release signing key locally with a parent/guardian's help. Keep the keystore and passwords private, backed up, and outside GitHub. Never send them in chat.
5. Build the signed Android App Bundle (AAB), then test it on an Android device.
6. Obtain the SHA-256 fingerprint from the exact release signing certificate. Only then create `public/.well-known/assetlinks.json` for package ID `com.huka.voicechat`, deploy it, and verify Digital Asset Links.
7. Complete any app-store account and publishing steps with a parent or guardian.

## Important limitations

- This is a Bubblewrap configuration and setup guide, **not a completed Android Studio project or an AAB**. The Android project has not yet been generated, and no signing key or AAB has been created.
- The live Render site may still serve an older deployment until the quota resets and the latest GitHub changes are deployed.
- Do not create `assetlinks.json` using a guessed certificate fingerprint.
- The app depends on the website/network for live rooms and voice chat; the service worker only caches the manifest and launcher icons, not rooms or account data.
- Keep signing material out of source control. The `.gitignore` in this folder excludes common signing-key and build-output files.
