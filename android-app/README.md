# Huyamba for Android TV and Android phones

This is a WebView-based Android app for https://ru.huyamba.name/.

## Build
The GitHub Actions workflow **Build Huyamba APK** builds a debug APK automatically after changes under android-app/, or manually from Actions > Build Huyamba APK > Run workflow.

The APK is uploaded as the workflow artifact named **Huyamba-Android-APK**.

## Notes
- JavaScript, DOM storage, cookies, inline media playback and fullscreen media are enabled.
- Android TV Leanback launcher category is included; touchscreen is optional.
- Only the Huyamba website is kept inside the app. External hosts are not opened inside the WebView.
- This first build is a compatibility prototype. Actual playback must be tested on the user's TV box and phone.
