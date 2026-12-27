# Android Client Architecture (`android/`)

The NineGrid Android client (`九格`, `applicationId = "dev.ninegrid.sudoku"`) is an offline-first native Jetpack Compose application built with **Kotlin 2.3**, **AGP 9.5**, **Jetpack Compose BOM + Material 3**, **Navigation 3** (with Predictive Back), **Hilt** (`@AssistedInject`), **Room v2**, **Preferences DataStore**, **Mozilla UniFFI**, and **Spotless (`ktlint` + Compose Rules) + Android Lint**.

- **SDK Targets**: `minSdk = 26` (Android 8.0), `targetSdk = 35` (Android 15), `compileSdk = 37.1`, Java/Kotlin 17 target.
- **Native ABIs**: `arm64-v8a`, `armeabi-v7a`, `x86_64` (ABI-filtered in `app/build.gradle.kts` to keep APK size lean).
- **UI Copy**: Simplified Chinese (`纯中文`), matching the Web experience.

---

## 6-Module Unidirectional Architecture

Gradle build configuration is centralized via `android/gradle/libs.versions.toml` and `android/build-logic` convention plugins (`ninegrid.android.application`, `ninegrid.android.library`, `ninegrid.android.compose`, `ninegrid.android.hilt`, `ninegrid.jvm.library`).

```mermaid
flowchart TD
    app[":app\nMainActivity, NavHost, Hilt,\nfeature/{home,play,archive,records,academy}"]
    ui[":core:ui\nPaper & Ink Theme, Canvas SudokuBoard,\nShared M3 Primitives, Icons, Haptics"]
    data[":core:data\nRoom v2 DB, DAOs, Repositories,\nDataStore, LocalDateMonitor"]
    engine[":core:engine\nUniFFI Bindings, RustSudokuEngine,\nDispatchers & Prefetch Cache"]
    model[":core:model\nPure JVM Models, BoardGeometry,\nDailySeed, SeedCodec, HintFormatter"]
    testing[":core:testing\nFakeDaos, MutableClock\n(testImplementation only)"]

    app --> ui & data & engine & model
    ui --> model
    data --> model
    engine --> model
    app -. "testImplementation" .-> testing
    data -. "testImplementation" .-> testing
```

### Module Responsibilities
- **`:core:model` (Pure Kotlin JVM)**: Zero `android.*` dependencies. Owns immutable puzzle/hint/record/academy models, `BoardGeometry` (5-variant peers, conflicts, 9-bit candidate masks), `DailySeed` (byte-identical to Rust `daily.rs`), `SeedCodec`, `VariantMeta`, and `HintFormatter`. Runs millisecond JVM unit tests.
- **`:core:engine` (Android Library)**: Houses generated UniFFI bindings (`uniffi/sudoku_ffi/sudoku_ffi.kt`) and compiled `jniLibs/*/libsudoku_ffi.so`, wrapped behind `SudokuNativeGateway` and `SudokuEngine` (`RustSudokuEngine`) so ViewModels remain 100% unit-testable with fakes.
- **`:core:data` (Android Library)**: Offline SQLite Room v2 database (`NineGridDatabase`), `TransactionRunner`, `SessionRepository`, `RecordsRepository`, `AcademyProgressRepository`, `UserPreferencesDataSource` (DataStore), and `LocalDateMonitor` + `@Singleton Clock` for midnight rollover awareness and deterministic time testing.
- **`:core:ui` (Android Library)**: Paper & Ink M3 design system, high-FPS Canvas `SudokuBoard`, 7 shared primitives (`NineGridBottomSheet`, `NineGridCard`, `NineGridFilterPill`, `NineGridButtons`, `NineGridSubpageScaffold`, `NineGridEmptyState`, `SeedShareActions`), `VariantArtwork`, `NineGridHaptics`, and `NineGridIcons` (`material-icons-core` + 15 local Vector Drawables — replacing `material-icons-extended`).
- **`:core:testing` (Pure JVM)**: Shared `FakeDaos` and `MutableClock` fixtures for repository and ViewModel unit tests.
- **`:app` (Application)**: `MainActivity` (Edge-to-Edge, dynamic light/dark system bars, `FLAG_KEEP_SCREEN_ON`), Navigation 3 `NineGridNavHost` + `NineGridRoutes`, `SyncAcademyAssetsTask`, adaptive/monochrome launcher icon resources, and the 5 feature packages (`home`, `play`, `archive`, `records`, `academy`).

---

## Native Engine Concurrency (`:core:engine`)

`RustSudokuEngine` isolates synchronous Rust FFI work cleanly off the main thread:
- **Separate bounded dispatchers**: Heavy puzzle generation runs on a bounded generation pool while lightweight `getHint` / `solvePuzzle` calls run on a dedicated hint channel, preventing heavy Expert generations from head-of-line blocking hints.
- **Owner-scoped cancellation**: Generation requests accept an `ownerToken` so cancelling or switching games in one screen does not clobber unrelated work.
- **Single-slot background prefetch**: Pre-generates the next `(variant, difficulty)` puzzle into a mutex-protected cache for zero-wait New Game transitions.

---

## Offline Persistence (`:core:data`)

### Room Database v2 (`NineGridDatabase`)
Exported schema JSON with six tables and targeted indices:

| Table | Primary Key | Key Design Details |
|---|---|---|
| `active_sessions` | `slotKey` (`"daily"` or `"variant:<VariantKind>"`) | Stores lightweight metadata columns (`variant`, `difficulty`, `seed`, `progressPct`, `dailyDate`, indexed `savedAt`) alongside JSON blobs so Home and Launch Config observe summaries without decoding 81-cell puzzles on every move |
| `match_records` | `id` (UUID) | Stores `WON` and progressed `ABANDONED` runs; indexed on `finishedAt` and `(outcome, variant, difficulty, seed)`; atomically trimmed to the latest **100** rows on insert |
| `bookmarks` | `key` (`"<variant>:<difficulty>:<seed>"`) | Seed-based bookmarks with optional trimmed 80-char notes, indexed `createdAt`, and synced `bestSeconds` |
| `stat_buckets` | `key` (`"<variant>:<difficulty>"`) | 5×4 aggregate solve counts and fastest completion times |
| `daily_completions` | `date` (`YYYY-MM-DD`) | Calendar dates of completed Daily Challenges |
| `lesson_progress` | `lessonId` | Completed Techniques Academy lesson IDs |

### Transactional & Write-Discipline Guarantees
- **`RecordsRepository.recordCompletion`**: Executes atomically inside `TransactionRunner.runInTransaction` — updates `stat_buckets`, inserts `match_records` and trims to 100 rows, upserts `daily_completions` if daily, tightens matching `bookmarks.bestSeconds`, and clears the active session slot.
- **Session persistence serialization (`SessionPersistenceCoordinator`)**: A `@Singleton` mutex-serialized coordinator with per-slot epochs and `awaitIdle()` ensures debounced edits, immediate `ON_STOP` flushes, victory clears, and abandoned-game archives never race or resurrect cleared slots.
- **Zero-thrash ticking**: The 1-second game clock updates memory only — Room writes happen exclusively on board mutations (debounced), explicit pause, host-Activity `ON_STOP`, or game exit.

### Preferences DataStore (`UserPreferencesDataSource`)
Reactive `Flow<UserPreferences>` storing:
- `themeMode`: `SYSTEM` (default) / `LIGHT` / `DARK`
- `hapticsEnabled`: `true`
- `keepScreenOn`: `false`
- `conflictHighlightEnabled`: `true`
- `digitLockEnabled`: `true` (long-press digit lock for rapid entry)

---

## Zen Play Architecture (`feature/play/`)

- **Pure state machine (`GameReducer` + `GameState`)**: Pure immutable state transitions covering cell selection, digit/note entry, peer-note auto-cleanup, toggle-all candidates, 200-step undo/redo stacks, long-press `lockedDigit`, mistake counting, two-stage hints, pause veil, and victory detection.
- **Drift-free `MonotonicGameClock`**: Uses monotonic elapsed time rather than naive `delay(1000)` counting so timers remain exact across pause/resume and system scheduling jitter.
- **`PlayViewModel` (`@AssistedInject` + `SavedStateHandle`)**:
  - Recovers active launch parameters cleanly across Android process death via `SavedStateHandle`.
  - Exposes separated `hapticEvents` and `messages` one-shot channels alongside `StateFlow<PlayUiState>`.
  - Applies a post-suspend stale-hint guard so hints computed against an outdated board revision are discarded.
- **Host-Activity lifecycle handling (`PlayScreen`)**: Observes the host `Activity` `LifecycleOwner` (rather than Navigation 3's `sceneLifecycleOwner`, which caps at `STARTED` during transitions) to auto-pause and flush progress reliably on backgrounding.
- **Responsive layout**: Full-width portrait single-handed thumb layout automatically switches to side-by-side board + controls in landscape / expanded widths.

---

## Custom Canvas `SudokuBoard` & Design System (`:core:ui`)

### Modular Canvas Board (`core/ui/board/`)
Decomposed into four focused files for 60/120fps stability:
- **`BoardGeometryLayout.kt`**: Precomputes cell metrics, px-clamped `fontScale` (accessible yet overflow-safe), Jigsaw shared boundary edges, and concave Killer cage inset polygons with masked top-left sum badges.
- **`BoardGlyphAtlas.kt`**: Caches `TextMeasurer` layouts for digits and 3×3 candidate pencil marks inside `drawWithCache`.
- **`SudokuBoardRenderer.kt`**: Layered draw pipeline (paper base → Jigsaw/Diagonal tints → peer/knight/same-digit/selected/conflict/hint fills → thin/thick grid strokes → Killer dashed cages & sums → digits/candidates/eliminations → strong/weak curved chain arrows).
- **`SudokuBoard.kt`**: Composable shell supporting tap & optional drag-scrub (`enableDragScrub = false` inside vertically scrollable screens so scroll gestures are never hijacked), hardware keyboard navigation + visible focus ring, TalkBack cell semantics, and read-only reuse across Home and Academy.

### Navigation & Feature Screens (`feature/`)
Hub-and-Spoke navigation (no bottom tab bar) powered by **Navigation 3** with native Predictive Back:
- **Home (`HomeScreen`)**: Editorial wordmark + tilted decorative `SudokuBoard`, conditional Resume Card, Daily Challenge hero card, horizontal 5-variant gallery opening `LaunchConfigSheet` (4 difficulty cards with personal bests, resume-or-new split, optional `#seed` input + clipboard paste), `PreferencesSheet`, and quick links to Academy, Archive, and Records.
- **Archive (`ArchiveScreen`)**: Split cleanly into `BookmarksTab` (with `BookmarkNoteSheet` preserving drafts across process death), `HistoryTab` (variant + status filter pills, 100-entry list, replay/copy/star actions), and `ArchiveCardParts`; mutations run in `@ApplicationScope` so background saves finish reliably if the user exits immediately.
- **Records (`RecordsScreen`)**: Animated `drawWithCache` `MasteryRingCard` (`x/20`, `x/23`), total/fastest summary cards, leaf-isolated `DailyFootprintCard` (28-day stamp grid), and 5×4 conquest matrix.
- **Academy (`AcademyCatalogScreen` + `LessonDetailScreen`)**: `@Volatile`-cached curriculum loader with explicit error/retry UI and missing-ID handling, tier filters, step-by-step board walkthrough with `ChainLinkLegend`, and mobile-friendly multi-target practice drills (candidate picker strip for `eliminate` drills to avoid mis-tapping tiny 3×3 marks).

### Launcher Icon & App Branding
- Adaptive icon in `mipmap-anydpi/` (`ic_launcher.xml`, `ic_launcher_round.xml`) combining `#1E2329` backdrop (`ic_launcher_background.xml`), safe-zone-fitted `44×44dp` (`[32..76]` on `108×108`) 3×3 rounded-tile emblem (`ic_launcher_foreground.xml`), and Android 13+ Material You themed layer (`ic_launcher_monochrome.xml`).
- Localized launcher label `九格` in `values/strings.xml`.
