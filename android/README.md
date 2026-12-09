# Dashboard — Android app

A tiny Android app that opens the homelab dashboard full-screen in a WebView, so it
looks and feels like a real app on your phone. That's all it does: it loads your
dashboard address, keeps the dark background, remembers the page settings
(localStorage), and shows a friendly screen if the phone is off the home network.

The app is **optional** — the dashboard already works in any phone browser. This just
gives it a home-screen icon and a cleaner full-screen view.

## Why the app asks for your address

Every homelab has its own dashboard address (for example `http://192.168.100.10:8085/`),
so it can't be built into a ready-made app. Instead, the app asks for it **on first
launch** and saves it on the phone only. That way you can install the ready-made APK
without Android Studio. You can change the address later with **Change address** on
the "Dashboard unavailable" screen (or clear the app's data to start over).

## Option 1 — install the ready-made APK (easiest)

1. On the repository page, open **Releases** and download `homelab-dashboard.apk`
   from the latest "Android app" release.
2. Open the file on the phone to install it (Android asks once to allow
   "install unknown apps" for your browser or file manager).
3. Open **Dashboard** and type your dashboard address, the same one you open in a
   browser. Tap **Save and open**.

The end of the address chooses the start page and the style (from 1.3, the **Classic**,
**Aurora** and **Light** buttons under the field fill it in for you):

| End of the address | Opens |
|---|---|
| `…:8085/` or `…/index.html` | Home page, Classic style |
| `…/index-aurora.html` | Home page, Aurora style |
| `…/index-light.html` | Home page, Light style |
| any other page, e.g. `…/menaces.html` | That page (here the threat map) |

Before typing: open the address in the phone's browser first (if it works there, it works
in the app), check every number, keep `http://` and the port, and turn your VPN on when
you are away from home. A wrong address gives a black screen for a while, then the error
screen with **Change address**.

### Warnings you may see while installing (normal)

Android and security apps are careful with any app that does not come from the Play
Store. You may see some of these; they are expected:

| Where | What it says (roughly) | What to do |
|---|---|---|
| Browser, while downloading | "This type of file can harm your device" | Download anyway |
| Android | "For your security, your phone is not allowed to install unknown apps from this source" | Settings, allow for this browser or file manager (once) |
| Google Play Protect | "Unknown app" or "App scan recommended" | More details, then Install anyway (or scan it: it comes back clean) |
| Samsung phones | "Auto Blocker" blocks the install | Turn Auto Blocker off for the install, then back on |
| Antivirus (Norton, Avast, Bitdefender…) | "App from an unknown source" or "not from Google Play" | Allow or trust the app |

Why: the app is not on the Play Store and it is signed with a free developer key, so
nobody at Google reviewed it. It is not a virus warning: these messages appear for every
app installed this way. You can check the app yourself: all its code is in this folder,
the APK is built by GitHub from that code (Actions tab, nothing built on a private
computer), and the only permission it asks for is Internet, to open your dashboard
address. It does not read your contacts, photos, location or messages.

The APK is built by GitHub from the code in this folder (see
`.github/workflows/android-apk.yml`). It is signed with a debug key: fine for your own
phone, but it is not a Play Store build. Install it only from this repository's
Releases page.

**Updating the app:** from version 1.2, every APK is signed with the same key
(`app/dashboard-debug.keystore`), so a new version installs over the old one and keeps
your address and page settings. Coming from **1.1 or an app you built yourself**,
uninstall the old app once first (Android refuses an app signed with a different key),
then type your address again.

## Option 2 — build it yourself with Android Studio

Use this if you want to change the app (name, icon, texts) or you prefer to build from
the code yourself.

1. Open the `android` folder in **Android Studio** (File → Open). Let it sync Gradle; it
   recreates the Gradle wrapper on its own.
2. Optional: to skip the first-launch question, put your address in
   `app/src/main/java/app/homelab/dashboard/MainActivity.kt`, on the line
   `private const val DEFAULT_URL = ""` (for example `"http://192.168.100.10:8085/"`).
3. Build the app: **Build → Build Bundle(s) / APK(s) → Build APK(s)**. Android Studio
   shows a link to the finished `.apk`.
4. Copy that `.apk` to the phone and open it to install.

## Good to know

- Plain `http` is allowed (`app/src/main/res/xml/network_security_config.xml`), because
  the address is typed on the phone and most homelab dashboards are local without TLS.
  The app only opens the address you type.
- From outside the house, the address only works through your VPN (for example
  WireGuard), unless your dashboard is published some other way.
- The visible app name is **Dashboard** (`app/src/main/res/values/strings.xml`).
- Package id: `app.homelab.dashboard`. If you change it, the phone treats it as a new
  app (the old one stays until you uninstall it).
- The texts of the address screen and the error screen are in English in
  `MainActivity.kt`.
- After updating the dashboard pages on the server, clear the app's cache on the phone
  (Settings → Apps → Dashboard → Storage → Clear cache) so it reloads the new version.
  ("Clear storage" also forgets the saved address.)
- File buttons work in the app (from 1.2): for example **Import** on the Supervision page
  opens the phone's file picker, to load your saved settings file (.json).
- Each device keeps its own page settings (for example the Home Assistant address and
  token on the Supervision page): enter or import them once in the app.
- Requires Android 8 (API 26) or newer.

---
Built by **Playback71** for the MY HOMELAB project, with the help of Claude (Anthropic).
November 2026, updated December 2026.
