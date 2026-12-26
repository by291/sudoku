# NineGrid Native Android Client Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a production-grade, offline-first native Android client for NineGrid in `android/` with 100% functional parity to the Web app, Paper & Ink Craft visual continuity, game-style Hub-and-Spoke navigation (no bottom bar), and native Rust engine reuse via `crates/sudoku-jni`.

**Architecture:** Extract shared daily-seed generation and validated `camelCase` dispatch into `crates/sudoku-core`, expose 4 `catch_unwind`-protected JSON JNI entrypoints in `crates/sudoku-jni` compiled with a dedicated `[profile.release-android]` (`panic = "unwind"`), export Web's verified 23-lesson curriculum to `shared/academy/lessons.json`, and build a 10-module Gradle project (`build-logic` + `:app` + `:core:{model,engine,data,ui}` + `:feature:{home,play,archive,records,academy}`) using Jetpack Compose, Material 3, Hilt, Room, DataStore, and `kotlinx.serialization`.

**Tech Stack:** Rust 2024 (`sudoku-core`, `sudoku-jni`, `cargo-ndk`, NDK 28/29), Kotlin 2.1, AGP 8.8+, Gradle 8.11+, Jetpack Compose BOM + Material 3 1.3+, Navigation Compose (type-safe routes), Hilt + KSP, Room + SQLite, Preferences DataStore, Kotlin Coroutines & StateFlow, `kotlinx.serialization`, JUnit + Coroutines Test + Robolectric.

**Spec:** [`docs/superpowers/specs/2026-12-26-android-app-design.md`](../specs/2026-12-26-android-app-design.md)

## Global Constraints

- **SDK & Namespace**: `minSdk = 26`, `compileSdk = 35`, `targetSdk = 35`, namespace & `applicationId = "dev.ninegrid.sudoku"`.
- **ABIs**: Native `.so` built for `arm64-v8a`, `armeabi-v7a`, and `x86_64` using `[profile.release-android]` (`panic = "unwind"`), while keeping root `[profile.release]` (`panic = "abort"`) untouched for `sudoku-wasm`.
- **Forbidden Naming**: The word `domain` MUST NOT appear in any Android Gradle module name, Kotlin package name, directory name, or class name.
- **Navigation & Theme**: Strictly Hub-and-Spoke game navigation with NO bottom `NavigationBar`; disable Material You Dynamic Color so Paper & Ink Craft warm-paper/deep-ink tokens remain exact across Light/Dark/System modes; enable Edge-to-Edge and Predictive Back.
- **Persistence Discipline**: Routine 1-second Play timer ticks MUST NOT trigger Room writes; flush sessions only on meaningful edits, pause, backgrounding (`ON_PAUSE`/`ON_STOP`), or exit.
- **Code Style & Commits**: All Rust and Kotlin source files must include logical blank lines between distinct blocks and informative doc comments/KDoc explaining intent and invariants; commit in cohesive, meaningful Conventional Commit groups (never `phaseN` commit messages).
- **Build Environment**: Local JDK 21 lives at `/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home`; Android SDK lives at `~/Library/Android/sdk` (with `platforms/android-35`, `build-tools/35.0.0`, `ndk/29.0.14206865`).

## Review Focus

1. **Stale async puzzle/hint completion after rapid switch** — Rapidly switching variant/difficulty or mutating the board while JNI generation or hinting is in flight must discard superseded responses via monotonic sequence guards without starving hint latency. (Pinned in Tasks 5 & 8.)
2. **Lifecycle backgrounding & zero-tick persistence** — Backgrounding during active Play must auto-pause the timer and flush exact `elapsedSeconds` + board state to Room, while normal 1-second ticks perform zero DB I/O. (Pinned in Task 8.)
3. **Win deduplication reset on replayed seed** — Replaying an identical `(variant, difficulty, seed)` after winning must reset the win guard so subsequent victories still record cleanly in Room stats and history. (Pinned in Task 8.)
4. **Malformed or out-of-range custom seeds & share text** — Pasting `0`, negative numbers, `> 2^50 - 1`, or arbitrary text into Home's Custom Seed field must fail cleanly with inline validation instead of throwing or overflowing. (Pinned in Tasks 4 & 9.)
5. **Cross-platform daily seed & 23-lesson JSON drift** — Golden test vectors must hold identically across Rust (`sudoku-core::daily`), Web (`dailySeed.ts`), and Kotlin (`:core:model`), and both Web & Android tests must verify `shared/academy/lessons.json` contains all 23 valid 81-cell lessons. (Pinned in Tasks 1, 2, 4, & 10.)

---

### Task 1: Shared Rust Daily Seed, Protocol Dispatch, & `sudoku-jni` Bridge

**Files:**
- Create: `crates/sudoku-core/src/daily.rs`
- Create: `crates/sudoku-core/src/dispatch.rs`
- Create: `crates/sudoku-jni/Cargo.toml`
- Create: `crates/sudoku-jni/src/lib.rs`
- Create: `android/scripts/build-rust-jni.sh`
- Modify: `Cargo.toml`
- Modify: `crates/sudoku-core/src/lib.rs`
- Modify: `crates/sudoku-wasm/src/dispatch.rs`
- Modify: `crates/sudoku-wasm/src/lib.rs`

**Interfaces:**
- Produces (Rust `sudoku-core`):
  - `pub struct DailyChallengeInfo { pub date: String, pub variant: VariantKind, pub difficulty: Difficulty, pub seed: u64 }`
  - `pub fn daily_featured_variant(date_str: &str) -> (VariantKind, Difficulty)`
  - `pub fn compute_daily_seed(date_str: &str, variant: VariantKind, difficulty: Difficulty) -> u64`
  - `pub fn compute_daily_info(date_str: &str) -> DailyChallengeInfo`
  - `pub mod dispatch` exporting `GenerateRequest`, `HintRequest`, `SolveRequest`, `SolveResponse`, `validate_variant_constraints`, `dispatch_generate`, `dispatch_hint`, `dispatch_solve`
- Produces (JNI `dev.ninegrid.sudoku.core.engine.NativeSudokuBridge`):
  - `nativeGeneratePuzzle(requestJson: String): String` -> `{"ok": Puzzle}` | `{"err": String}`
  - `nativeGetHint(requestJson: String): String` -> `{"ok": Hint}` | `{"err": String}`
  - `nativeSolvePuzzle(requestJson: String): String` -> `{"ok": SolveResponse}` | `{"err": String}`
  - `nativeComputeDailyInfo(dateStr: String): String` -> `{"ok": DailyChallengeInfo}` | `{"err": String}`

- [ ] **Step 1: Write failing Rust tests for `sudoku-core::daily` golden vectors & `sudoku-core::dispatch`**
  Add unit tests verifying exact parity with `web/src/lib/dailySeed.ts` for dates `2026-01-01`, `2026-12-25`, `2026-12-26` (all 5 variants × `Medium` + `Expert` seeds & featured variant rotation), plus `dispatch` round-trip and invalid Jigsaw/Killer constraint guards.

- [ ] **Step 2: Implement `crates/sudoku-core/src/daily.rs` and `crates/sudoku-core/src/dispatch.rs`**
  Expose both modules from `crates/sudoku-core/src/lib.rs`, and slim `crates/sudoku-wasm/src/dispatch.rs` to re-export `sudoku_core::dispatch::*` while keeping existing WASM tests intact.

- [ ] **Step 3: Add `[profile.release-android]` (`inherits = "release"`, `panic = "unwind"`) to root `Cargo.toml` and create `crates/sudoku-jni`**
  Implement pure JSON-in/JSON-out handlers (`handle_generate_json`, `handle_hint_json`, `handle_solve_json`, `handle_daily_info_json`) wrapped with `std::panic::catch_unwind` and thin `extern "system"` JNI entrypoints for `Java_dev_ninegrid_sudoku_core_engine_NativeSudokuBridge_*`, plus unit tests verifying valid envelopes, malformed JSON error envelopes, and panic recovery.

- [ ] **Step 4: Add `android/scripts/build-rust-jni.sh`**
  Shell script invoking `cargo ndk -t arm64-v8a -t armeabi-v7a -t x86_64 -o android/core/engine/src/main/jniLibs build --profile release-android -p sudoku-jni`.

- [ ] **Step 5: Run Rust verification and commit**
  Run: `cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace`
  Expected: 0 warnings, all tests in `sudoku-core`, `sudoku-wasm`, and `sudoku-jni` PASS.
  Commit: `feat(rust): share daily seed and dispatch in sudoku-core and add sudoku-jni bridge`

---

### Task 2: Shared 23-Lesson Academy JSON Asset & Parity Verification

**Files:**
- Create: `web/scripts/export-academy-json.mjs`
- Create: `shared/academy/lessons.json`
- Modify: `web/package.json`
- Modify: `web/src/features/academy/data/academyData.test.ts` (or create parity test file alongside)

**Interfaces:**
- Produces: `shared/academy/lessons.json` — JSON array of 23 `TechniqueLesson` objects (`id`, `order`, `tier`, `variant`, `showAllCandidates`, `name`, `englishName`, `coreIdea`, `whenToUse`, `mnemonic`, `demoBoard`, `demoRegions?`, `demoCages?`, `demoCandidateOverrides?`, `steps`, `drill`) matching `web/src/features/academy/data/types.ts`.

- [ ] **Step 1: Add failing parity test asserting `shared/academy/lessons.json` exists and deep-equals `ACADEMY_LESSONS`**
  Run: `cd web && pnpm test` -> Expected: FAIL (missing `shared/academy/lessons.json`).

- [ ] **Step 2: Implement `web/scripts/export-academy-json.mjs` and generate `shared/academy/lessons.json`**
  Use Vite/Node TypeScript execution (`npx tsx` or clean esbuild/vitest-compatible loader / Node `--experimental-strip-types` if supported, checking local Node version) to serialize `ACADEMY_LESSONS` with explicit `variant: lesson.variant ?? 'Classic'` normalized so Android never guesses defaults. Register `"export:academy"` in `web/package.json`.

- [ ] **Step 3: Run Web checks & verify parity test passes**
  Run: `cd web && pnpm format:check && pnpm lint && npx tsc -b --noEmit && pnpm test`
  Expected: All Web tests (including 23-lesson WASM + JSON parity) PASS.
  Commit: `feat(academy): export verified 23-lesson curriculum to shared JSON asset`

---

### Task 3: Android Multi-Module Gradle Scaffold & `build-logic` Convention Plugins

**Files:**
- Create: `android/settings.gradle.kts`, `android/build.gradle.kts`, `android/gradle.properties`, `android/.gitignore`, `android/gradle/libs.versions.toml`
- Create: `android/gradlew`, `android/gradle/wrapper/gradle-wrapper.properties`, `android/gradle/wrapper/gradle-wrapper.jar`
- Create: `android/build-logic/settings.gradle.kts`, `android/build-logic/convention/build.gradle.kts`, and 5 convention plugin files (`NineGridAndroidApplicationConventionPlugin.kt`, `NineGridAndroidLibraryConventionPlugin.kt`, `NineGridAndroidComposeConventionPlugin.kt`, `NineGridAndroidHiltConventionPlugin.kt`, `NineGridJvmLibraryConventionPlugin.kt`)
- Create minimal module `build.gradle.kts` stubs for `:app`, `:core:{model,engine,data,ui}`, `:feature:{home,play,archive,records,academy}`
- Modify: root `.gitignore` (ignore `android/.gradle`, `android/local.properties`, `android/**/build`, `android/.idea`)

**Interfaces:**
- Produces: Gradle plugin IDs `ninegrid.android.application`, `ninegrid.android.library`, `ninegrid.android.compose`, `ninegrid.android.hilt`, `ninegrid.jvm.library`, and centralized catalog `libs`.

- [ ] **Step 1: Bootstrap Gradle wrapper and `android/` multi-module skeleton**
  Configure `JAVA_HOME=/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home` and `sdk.dir=/Users/by291/Library/Android/sdk` in `android/local.properties` (git-ignored).
  Ensure zero occurrence of the word `domain` in any module, package, or plugin ID.

- [ ] **Step 2: Verify Gradle graph resolution**
  Run: `cd android && JAVA_HOME=/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home ./gradlew projects --no-daemon`
  Expected: All 10 modules (`:app`, `:core:model`, `:core:engine`, `:core:data`, `:core:ui`, `:feature:home`, `:feature:play`, `:feature:archive`, `:feature:records`, `:feature:academy`) listed cleanly with BUILD SUCCESSFUL.

- [ ] **Step 3: Commit scaffold**
  Commit: `chore(android): scaffold multi-module Gradle workspace and build-logic plugins`

---

### Task 4: Pure-JVM `:core:model` (Wire Models, Geometry, Candidate Math, Seed Parser, & Hint Formatter)

**Files:**
- Create: `android/core/model/src/main/kotlin/dev/ninegrid/sudoku/core/model/PuzzleModels.kt`
- Create: `android/core/model/src/main/kotlin/dev/ninegrid/sudoku/core/model/RecordModels.kt`
- Create: `android/core/model/src/main/kotlin/dev/ninegrid/sudoku/core/model/AcademyModels.kt`
- Create: `android/core/model/src/main/kotlin/dev/ninegrid/sudoku/core/model/VariantMeta.kt`
- Create: `android/core/model/src/main/kotlin/dev/ninegrid/sudoku/core/model/BoardGeometry.kt`
- Create: `android/core/model/src/main/kotlin/dev/ninegrid/sudoku/core/model/DailySeed.kt`
- Create: `android/core/model/src/main/kotlin/dev/ninegrid/sudoku/core/model/SeedCodec.kt`
- Create: `android/core/model/src/main/kotlin/dev/ninegrid/sudoku/core/model/HintFormatter.kt`
- Test: `android/core/model/src/test/kotlin/dev/ninegrid/sudoku/core/model/BoardGeometryTest.kt`
- Test: `android/core/model/src/test/kotlin/dev/ninegrid/sudoku/core/model/DailySeedAndCodecTest.kt`
- Test: `android/core/model/src/test/kotlin/dev/ninegrid/sudoku/core/model/HintFormatterTest.kt`

**Interfaces:**
- Produces (`dev.ninegrid.sudoku.core.model`):
  - `VariantKind`, `Difficulty`, `Cage`, `DifficultyReport`, `Puzzle`, `TechniqueId`, `HintElimination`, `HintLink`, `HintKind` (sealed with `@SerialName` matching Rust `#[serde(tag = "kind")]`), `Hint`, `SolveResult`, `DailyChallengeInfo`
  - `MatchOutcome`, `MatchRecord`, `BookmarkedPuzzle`, `StatBucket`, `SavedSession`, `ThemeMode`, `UserPreferences`, `PlayLaunchIntent`
  - `LessonTier`, `CellHighlightTone`, `CandidateTone`, `CandidateHighlight`, `ChainLink`, `LessonStep`, `PracticeDrillSpec`, `TechniqueLesson`, `BoardOverlaySpec`
  - `BoardGeometry.getPeerCells(...)`, `BoardGeometry.findConflictCells(...)`, `BoardGeometry.computeCandidateMasks(...)`, `BoardGeometry.parseBoardString(...)`
  - `DailySeed.featuredVariant(dateStr)`, `DailySeed.computeSeed(dateStr, variant, difficulty)`, `DailySeed.formatClock(seconds)`, `DailySeed.formatShortDate(dateStr)`, `DailySeed.recentDateStrings(days, anchor)`
  - `SeedCodec.parseCustomSeed(raw): Long?` (strictly `1..(1L shl 50) - 1`, extracting `#digits` from share strings or plain digits, rejecting `0`/negatives/overflow/garbage), `SeedCodec.formatShareText(variant, difficulty, seed)`
  - `HintFormatter.getTechniqueLabel(id)`, `HintFormatter.formatCellCoord(cell)`, `HintFormatter.formatLogicalHintSummary(detail)`, `HintFormatter.buildHintOverlay(detail)`

- [ ] **Step 1: Write failing unit tests for geometry, daily seed golden parity, seed codec edge cases (Review Focus #4 & #5), and hint formatter**
- [ ] **Step 2: Run `./gradlew :core:model:test` and confirm failure**
- [ ] **Step 3: Implement all `:core:model` files with thorough KDoc and logical blank lines**
- [ ] **Step 4: Run `./gradlew :core:model:test` and verify all tests PASS**
- [ ] **Step 5: Commit**
  Commit: `feat(android-model): add core models, multi-variant geometry, candidate math, and hint formatter`

---

### Task 5: `:core:engine` JNI Bridge, Isolated Coroutine Lanes, Prefetch Cache, & Native `.so` Build

**Files:**
- Create: `android/core/engine/src/main/kotlin/dev/ninegrid/sudoku/core/engine/NativeSudokuBridge.kt`
- Create: `android/core/engine/src/main/kotlin/dev/ninegrid/sudoku/core/engine/EngineResult.kt`
- Create: `android/core/engine/src/main/kotlin/dev/ninegrid/sudoku/core/engine/SudokuEngine.kt`
- Create: `android/core/engine/src/main/kotlin/dev/ninegrid/sudoku/core/engine/RustSudokuEngine.kt`
- Create: `android/core/engine/src/main/kotlin/dev/ninegrid/sudoku/core/engine/di/EngineModule.kt`
- Modify: `android/core/engine/build.gradle.kts` (add `buildRustJni` exec task)
- Test: `android/core/engine/src/test/kotlin/dev/ninegrid/sudoku/core/engine/RustSudokuEngineTest.kt`

**Interfaces:**
- Consumes: `:core:model` wire types (`Puzzle`, `Hint`, `SolveResult`, `DailyChallengeInfo`, `VariantKind`, `Difficulty`, `Cage`)
- Produces: `EngineResult<T>`, `SudokuEngine`, `RustSudokuEngine` (bound via Hilt `@Singleton`), native `.so` binaries under `android/core/engine/src/main/jniLibs/{arm64-v8a,armeabi-v7a,x86_64}/libsudoku_jni.so`

- [ ] **Step 1: Write failing `RustSudokuEngineTest`**
  Tests covering: JSON `ok`/`err` envelope decoding, prefetch cache hit/miss consumption, stale request rejection via monotonic sequence guard (Review Focus #1), and hint requests executing on their own isolated dispatcher even while generation slots are busy.

- [ ] **Step 2: Implement `NativeSudokuBridge`, `EngineResult`, `SudokuEngine`, `RustSudokuEngine`, and `EngineModule`**
  Inject a `NativeInvoker` interface (defaulting to `NativeSudokuBridge`) so unit tests run cleanly on JVM without loading `.so`, while Android runtime loads `sudoku_jni`.

- [ ] **Step 3: Install Rust Android targets (`aarch64-linux-android`, `armv7-linux-androideabi`, `x86_64-linux-android`) & `cargo-ndk` if absent, then build native `.so` libraries via `android/scripts/build-rust-jni.sh`**
  Verify `libsudoku_jni.so` exists for all 3 ABIs.

- [ ] **Step 4: Run `./gradlew :core:engine:testDebugUnitTest` and confirm PASS**
- [ ] **Step 5: Commit**
  (Note: keep `.so` binaries git-ignored or check whether `jniLibs/*.so` should be git-ignored — git-ignoring generated `*.so` under `android/core/engine/src/main/jniLibs` while documenting `./gradlew :core:engine:buildRustJni` keeps git clean just like `web/src/services/engine/pkg`!)
  Commit: `feat(android-engine): implement JNI bridge, isolated coroutine lanes, and prefetch cache`

---

### Task 6: `:core:data` Room Database, Transactional Repositories, & Preferences DataStore

**Files:**
- Create: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/db/NineGridDatabase.kt`
- Create: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/db/Entities.kt`
- Create: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/db/Daos.kt`
- Create: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/preferences/UserPreferencesDataSource.kt`
- Create: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/repository/SessionRepository.kt`
- Create: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/repository/RecordsRepository.kt`
- Create: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/repository/AcademyProgressRepository.kt`
- Create: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/di/DataModule.kt`
- Test: `android/core/data/src/test/kotlin/dev/ninegrid/sudoku/core/data/RecordsAndSessionRepositoryTest.kt`

**Interfaces:**
- Consumes: `:core:model` persistence types
- Produces:
  - `SessionRepository`: `observePrimarySession(today)`, `observeByVariant()`, `getVariantSession(variant)`, `getDailySession(expectedSeed)`, `saveSession(session)`, `clearVariantSession(variant)`, `clearDailySession()`
  - `RecordsRepository`: `observeStats()`, `observeHistory()`, `observeBookmarks()`, `observeDailyCompletedDates()`, `observeIsBookmarked(variant, difficulty, seed)`, `recordCompletion(...)`, `recordAbandonedGame(...)`, `toggleBookmark(...)`, `updateBookmarkNote(key, note)`, `removeBookmark(key)`, `restoreBookmark(bookmark)`
  - `AcademyProgressRepository`: `observeCompletedLessons()`, `markLessonCompleted(lessonId)`
  - `UserPreferencesDataSource`: `preferencesFlow`, `setThemeMode(...)`, `setHapticsEnabled(...)`, `setKeepScreenOn(...)`, `setConflictHighlightEnabled(...)`, `setDigitLockEnabled(...)`

- [ ] **Step 1: Write failing Robolectric in-memory Room & DataStore tests**
  Assert: atomic `recordCompletion` updates stats + trims history to 100 + records daily date + tightens bookmark `bestSeconds` + clears active slot; `recordAbandonedGame` skips empty boards; `toggleBookmark` backfills `bestSeconds`; `updateBookmarkNote` trims to 80 chars; `observePrimarySession` isolates daily vs per-variant slots and hides completed daily slots; DataStore round-trips all 5 preference toggles.

- [ ] **Step 2: Implement Room entities, DAOs, database, repositories, DataStore, and Hilt `DataModule`**
- [ ] **Step 3: Run `./gradlew :core:data:testDebugUnitTest` and verify PASS**
- [ ] **Step 4: Commit**
  Commit: `feat(android-data): implement Room database, transactional repositories, and DataStore preferences`

---

### Task 7: `:core:ui` Paper & Ink Craft Theme, Haptics, & Custom Canvas `SudokuBoard`

**Files:**
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/theme/PaperInkColors.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/theme/PaperInkTypography.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/theme/NineGridTheme.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/haptics/NineGridHaptics.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/components/VariantArtwork.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/components/NineGridBadge.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/components/SeedShareHelper.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/board/BoardGeometryLayout.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/board/SudokuBoard.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/board/SudokuBoardPreviews.kt`
- Test: `android/core/ui/src/test/kotlin/dev/ninegrid/sudoku/core/ui/board/BoardGeometryLayoutTest.kt`

**Interfaces:**
- Consumes: `:core:model` (`Puzzle`, `Cage`, `VariantKind`, `BoardOverlaySpec`, `CellHighlightTone`, `CandidateTone`, `ChainLink`, `BoardGeometry`)
- Produces: `NineGridTheme`, `LocalPaperInkColors`, `NineGridHaptics`, `LocalNineGridHaptics`, `VariantArtwork`, `NineGridBadge`, `BadgeTone`, `SeedShareHelper`, `SudokuBoard` composable (interactive & `readOnly` preview modes)

- [ ] **Step 1: Write failing unit tests for `BoardGeometryLayout` (hit-testing pixel coordinates to cell `0..80`, Killer cage boundary edge extraction & violation detection, Jigsaw thick border edge detection, curved link offset geometry)**
- [ ] **Step 2: Implement Paper & Ink theme, haptics, shared badges/artwork/share helper, `BoardGeometryLayout`, and custom Canvas `SudokuBoard` with Light/Dark 5-variant `@Preview`s**
- [ ] **Step 3: Run `./gradlew :core:ui:testDebugUnitTest :core:ui:compileDebugKotlin` and verify PASS**
- [ ] **Step 4: Commit**
  Commit: `feat(android-ui): build Paper & Ink theme, haptics, and custom Canvas SudokuBoard`

---

### Task 8: `:feature:play` Pure `GameReducer`, Lifecycle ViewModel, & Immersive Zen Play Screen

**Files:**
- Create: `android/feature/play/src/main/kotlin/dev/ninegrid/sudoku/feature/play/model/GameState.kt`
- Create: `android/feature/play/src/main/kotlin/dev/ninegrid/sudoku/feature/play/model/GameReducer.kt`
- Create: `android/feature/play/src/main/kotlin/dev/ninegrid/sudoku/feature/play/PlayViewModel.kt`
- Create: `android/feature/play/src/main/kotlin/dev/ninegrid/sudoku/feature/play/PlayScreen.kt`
- Create: `android/feature/play/src/main/kotlin/dev/ninegrid/sudoku/feature/play/components/PlayTopBar.kt`
- Create: `android/feature/play/src/main/kotlin/dev/ninegrid/sudoku/feature/play/components/HintBar.kt`
- Create: `android/feature/play/src/main/kotlin/dev/ninegrid/sudoku/feature/play/components/PlayControls.kt`
- Create: `android/feature/play/src/main/kotlin/dev/ninegrid/sudoku/feature/play/components/PlaySheets.kt`
- Test: `android/feature/play/src/test/kotlin/dev/ninegrid/sudoku/feature/play/model/GameReducerTest.kt`
- Test: `android/feature/play/src/test/kotlin/dev/ninegrid/sudoku/feature/play/PlayViewModelTest.kt`

**Interfaces:**
- Consumes: `:core:model`, `:core:engine` (`SudokuEngine`), `:core:data` (`SessionRepository`, `RecordsRepository`, `UserPreferencesDataSource`), `:core:ui` (`SudokuBoard`, `NineGridTheme`, `NineGridHaptics`, `SeedShareHelper`)
- Produces: `PlayScreen(launchIntent, onNavigateBack, ...)` and `@HiltViewModel PlayViewModel`

- [ ] **Step 1: Write failing `GameReducerTest` & `PlayViewModelTest`**
  Cover: cell-first & long-press `lockedDigit` rapid entry, peer note pruning, toggle-all-notes, 200-step undo/redo cap, two-stage hints & mistake highlighting, win deduplication reset on replayed seed (Review Focus #3), zero DB writes on 1-second ticks + immediate flush & auto-pause on `onAppBackgrounded()` (Review Focus #2), stale hint/generation sequence drop (Review Focus #1), and abandoned game archiving on New Game.

- [ ] **Step 2: Implement `GameState`, `GameReducer`, `PlayViewModel`, and `PlayScreen` + components**
  Include adaptive wide-screen split layout (board left, controls right when `maxWidth >= 600.dp`), Pause anti-cheat veil, Game Info & Rules `ModalBottomSheet`, and Victory `ModalBottomSheet`.

- [ ] **Step 3: Run `./gradlew :feature:play:testDebugUnitTest :feature:play:compileDebugKotlin` and verify PASS**
- [ ] **Step 4: Commit**
  Commit: `feat(android-play): implement Zen Play reducer, lifecycle ViewModel, and immersive screen`

---

### Task 9: `:feature:home`, `:feature:archive`, & `:feature:records`

**Files:**
- Create (`:feature:home`): `HomeViewModel.kt`, `HomeScreen.kt`, `components/LaunchConfigSheet.kt`, `components/PreferencesSheet.kt`, `HomeViewModelTest.kt`
- Create (`:feature:archive`): `ArchiveViewModel.kt`, `ArchiveScreen.kt`, `components/BookmarkNoteSheet.kt`, `ArchiveViewModelTest.kt`
- Create (`:feature:records`): `RecordsViewModel.kt`, `RecordsScreen.kt`, `components/MasteryRing.kt`, `RecordsViewModelTest.kt`

**Interfaces:**
- Consumes: `:core:model`, `:core:engine`, `:core:data`, `:core:ui`
- Produces: `HomeScreen(...)`, `ArchiveScreen(...)`, `RecordsScreen(...)`

- [ ] **Step 1: Write failing `HomeViewModelTest`, `ArchiveViewModelTest`, and `RecordsViewModelTest`**
  Cover: Home primary session card, completed daily seal state, custom seed validation rejecting invalid/overflow inputs (Review Focus #4), Archive dual variant×status filtering & undoable bookmark deletion & 80-char note edit, Records 5×4 conquest calculation & 28-day daily window counts.

- [ ] **Step 2: Implement `:feature:home` (Game Hub without bottom bar, 5-variant gallery with `SudokuBoard` previews, Launch Config Sheet with custom seed + clipboard parse, Preferences Sheet)**
  Run: `./gradlew :feature:home:testDebugUnitTest :feature:home:compileDebugKotlin` -> PASS.
  Commit: `feat(android-home): implement game hub home screen, launch sheet, and preferences`

- [ ] **Step 3: Implement `:feature:archive` & `:feature:records`**
  Run: `./gradlew :feature:archive:testDebugUnitTest :feature:records:testDebugUnitTest :feature:archive:compileDebugKotlin :feature:records:compileDebugKotlin` -> PASS.
  Commit: `feat(android-archive-records): implement Match Archive and Personal Records screens`

---

### Task 10: `:feature:academy`, `:app` Navigation Host, & Whole-Project Verification

**Files:**
- Modify: `android/feature/academy/build.gradle.kts` (Gradle task copying `shared/academy/lessons.json` into generated assets)
- Create (`:feature:academy`): `AcademyRepository.kt`, `AcademyViewModel.kt`, `AcademyCatalogScreen.kt`, `LessonDetailViewModel.kt`, `LessonDetailScreen.kt`, `AcademyRepositoryAndDrillTest.kt`
- Create (`:app`): `NineGridApplication.kt`, `MainActivity.kt`, `navigation/NineGridRoutes.kt`, `navigation/NineGridNavHost.kt`, `AndroidManifest.xml`, `res/values/strings.xml`, `res/values/themes.xml`, adaptive launcher icon XMLs

**Interfaces:**
- Consumes: All `:core:*` and `:feature:*` modules, `shared/academy/lessons.json`
- Produces: Complete installable `dev.ninegrid.sudoku` Debug APK with all 23 verified interactive lessons and full Hub-and-Spoke type-safe Navigation Compose graph.

- [ ] **Step 1: Write failing `AcademyRepositoryAndDrillTest`**
  Assert: `shared/academy/lessons.json` parses cleanly into 23 lessons across 5 tiers with valid 81-cell demo & drill boards (Review Focus #5); drill completes on **any single valid target** in `drill.targets`, marks lesson mastered in `AcademyProgressRepository`, and handles wrong taps cleanly.

- [ ] **Step 2: Implement `:feature:academy` (Catalog + Lesson Detail with always-visible `SudokuBoard`, collapsible explanation card, Demo step scrubber, mobile candidate-bar `eliminate` & 1–9 keypad `place` drills)**
  Run: `./gradlew :feature:academy:testDebugUnitTest :feature:academy:compileDebugKotlin` -> PASS.
  Commit: `feat(android-academy): implement 23-lesson interactive Techniques Academy`

- [ ] **Step 3: Implement `:app` (`NineGridApplication`, `MainActivity` with Edge-to-Edge + `FLAG_KEEP_SCREEN_ON` + system-bar theme sync, `AndroidManifest.xml` with `enableOnBackInvokedCallback="true"`, and `NineGridNavHost`)**
  Run: `cd android && JAVA_HOME=/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home ./gradlew testDebugUnitTest assembleDebug --no-daemon`
  Expected: All unit tests across all modules PASS and `app-debug.apk` builds cleanly.
  Commit: `feat(android-app): wire type-safe navigation, edge-to-edge host, and app manifest`

- [ ] **Step 4: Full cross-workspace verification & final independent review**
  Run Rust (`cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace`), Web (`cd web && pnpm format:check && pnpm lint && npx tsc -b --noEmit && pnpm test && pnpm build`), and Android (`cd android && ./gradlew testDebugUnitTest assembleDebug`). Dispatch fresh independent reviewer across the whole diff and resolve any Critical/Important findings via TDD.
