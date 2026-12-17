# OptiCore

**All-in-one Android device care and storage management.**

OptiCore v1.0 bundles five genuinely functional modules — Smart Storage
Analyzer, Duplicate File Cleaner, Junk File Detector, App Storage Manager and
a Device Health Dashboard — into one premium, privacy-first app. Everything
is processed **on-device**; no data ever leaves your phone.

Built with **React Native CLI (TypeScript)** for the UI and **Kotlin** native
modules for every platform integration. No fake boosters, no simulated
measurements: when Android does not expose a value, OptiCore says so.

---

## Modules

### 1. Smart Storage Analyzer
- Total / used / available storage from `StatFs`
- Image, video, audio and document categories via `MediaStore` (counts + bytes)
- Large-file detection with configurable thresholds (100 MB / 500 MB / 1 GB)
- File previews (images inline, metadata for everything else, "open in app")
- Sorting (date / size / name, direction), name search, size filters
- Storage ring + stacked category visualization
- **Safe deletion**: user selects files, confirms, then OptiCore removes them
  through `MediaStore`; anything scoped storage blocks is handed to the
  system delete dialog for explicit approval — never deleted silently

### 2. Duplicate File Cleaner
- Exact duplicate detection: size grouping followed by streaming
  **SHA-256** cryptographic verification of candidates
- Duplicate image, video and audio identification (videos/audio optional)
- Optional **visually similar** image detection via perceptual **dHash**
  (64-bit difference hash + Hamming-distance clustering, union-find)
- Duplicate grouping with thumbnails, "keep the oldest" smart selection
- Selective deletion with confirmation; nothing is ever auto-deleted

### 3. Junk File Detector
- Temporary files created by OptiCore itself (its own cache directory)
- Empty-folder detection inside a folder **you** grant through Android's
  official Storage Access Framework picker (revocable at any time)
- Old-download identification via `MediaStore` (30 / 90 / 365 days)
- Cleanup recommendations with one-tap access to official system screens
- Selective, confirmed deletion only
- Other apps' private caches are **never** accessed; the app points to the
  official Android app-info settings instead

### 4. App Storage Manager
- Full installed-application listing (icons rendered to cache PNGs, labels,
  versions, install/update times, system flags)
- Search and All / User / System filters
- Per-app storage sizes (app / user data / cache) via `StorageStatsManager` —
  shown **only** when the Usage Access special permission is granted and the
  platform API exists; otherwise honestly marked unavailable
- Open app, open system app settings, uninstall via the system installer
  dialog (user always confirms)

### 5. Device Health Dashboard
- Battery percentage, charging state, plug type, health, voltage, current
- Battery temperature and thermal status where the platform exposes them
- Total / in-use / available RAM from `ActivityManager.MemoryInfo`
- CPU architecture, cores, max frequency, ABI list from `Build` + sysfs
- Manufacturer, brand, model, Android version, security patch, build
- No fake RAM boosters or fake battery optimization — Android manages that

### Dashboard integration
Unified home screen with storage overview, RAM and battery cards, cleanup
opportunities, five module shortcuts, a **Smart Scan** button (runs real
scans across modules and records results) and a recent-activity feed stored
in **SQLite**.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| UI | React Native 0.89 (New Architecture), TypeScript, React 19 |
| Navigation | React Navigation (bottom tabs + native stack) |
| Animation | React Native Reanimated 4 (+ worklets) |
| Graphics | React Native SVG (icons, storage ring) |
| Persistence | SQLite via a Kotlin native module (`DatabaseModule`) |
| Native | Kotlin modules: storage, duplicates, junk, apps, device health |
| Storage access | `StatFs`, `MediaStore`, SAF (tree access), `StorageStatsManager` |

## Architecture

```
src/
  native/OptiCore.ts        typed bridge wrapper for all Kotlin modules
  theme/ThemeContext.tsx    light/dark themes, persisted in SQLite
  navigation/               bottom tabs + stack (Health, Settings)
  components/               reusable UI (cards, rings, rows, dialogs, icons)
  screens/                  Dashboard, Storage, Duplicates, Junk, Apps,
                            Health, Settings
  utils/format.ts           byte/date/percent formatting helpers
android/app/src/main/java/com/opticore/modules/
  StorageModule.kt          StatFs + MediaStore scans, scoped-storage deletion
  DuplicateModule.kt        SHA-256 + dHash duplicate detection
  JunkModule.kt             own cache, SAF empty folders, old downloads
  AppManagerModule.kt       PackageManager listing, icons, system actions
  DeviceHealthModule.kt     battery / RAM / CPU / thermal telemetry
  DatabaseModule.kt         SQLite activity log + settings
  MediaUtils.kt             shared MediaStore cursor mapping + tree store
```

## Permissions

| Permission | Why | Required? |
| --- | --- | --- |
| `READ_MEDIA_IMAGES/VIDEO/AUDIO` (or legacy `READ_EXTERNAL_STORAGE`) | MediaStore scans | Yes, for scanning |
| SAF tree grant (user-picked, revocable) | Empty-folder cleanup | Only for that feature |
| `QUERY_ALL_PACKAGES` | Installed-app listing | For the App manager |
| `PACKAGE_USAGE_STATS` (Usage Access special permission) | Per-app storage sizes | Optional; sizes hidden without it |
| All-files access | **Never requested by default** | — |

Scoped storage is respected throughout: OptiCore deletes through
`MediaStore`/SAF and falls back to the system confirmation dialog for files
it does not own.

## Getting started

```bash
npm install
npm start          # Metro
# Android device connected:
npm run android
```

Requirements: Node ≥ 22, JDK 21, Android SDK (compileSdk 37, build-tools 37,
NDK 28.2 — Android Studio/AGP downloads these automatically).

### Checks & tests

```bash
npx tsc --noEmit      # TypeScript validation
npx jest --runInBand  # unit tests
cd android && ./gradlew :app:assembleDebug
```

The APK lands in `android/app/build/outputs/apk/debug/app-debug.apk`.

### CI

GitHub Actions (`.github/workflows/android.yml`) runs the TypeScript
typecheck, unit tests and a full debug APK build on every push and pull
request, and uploads the APK as an artifact.

## Privacy

OptiCore has no analytics, no network calls and no accounts. Scans, hashes
and the activity log stay in the app's private storage. The AI assistant and
automated optimization features are deliberately **not** part of v1.0.

## Roadmap (post-1.0)

- AI assistant (on-device, opt-in)
- Advanced automated optimization profiles
- Larger SAF-based bulk analysis

---

**OptiCore 1.0** — your device, your data, genuinely cared for.
