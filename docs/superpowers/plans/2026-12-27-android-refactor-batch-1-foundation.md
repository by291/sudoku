# Android Refactor Batch 1: Foundation, Quality Gate, Data Layer & Navigation Contract

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Establish Android's automated Kotlin formatter/lint quality gate (Spotless + `ktlint` + Compose Rules + Android Lint), redesign the Room database and DataStore cleanly without legacy compatibility constraints, introduce an injectable `Clock` + midnight-rollover monitor, unify duplicated test fakes into `:core:testing`, and upgrade Navigation 3 + ViewModel initialization to sealed `PlayLaunchIntent` + Hilt `@AssistedInject` + `SavedStateHandle` so process death no longer wipes active games.

**Architecture:** Clean break on persistence (`NineGridDatabase` v2 with `fallbackToDestructiveMigration(dropAllTables = true)`), projecting lightweight session summaries directly from SQLite columns so cell edits never trigger JSON decoding across all 6 session slots. Navigation routes carry a `@Serializable sealed interface PlayLaunchIntent`, and parameterized ViewModels (`PlayViewModel`, `LessonDetailViewModel`) receive their launch arguments via Hilt `@AssistedInject` instead of `LaunchedEffect` + mutable `hasInitialized` guards.

**Tech Stack:** Kotlin 2.3.21, AGP 9.5.3, Gradle 9.9.3, Room 2.8.5, DataStore Preferences 1.3.0, Hilt 2.61 + `androidx.hilt:hilt-lifecycle-viewmodel-compose` 1.4.0, Navigation 3 1.2.2, Spotless 8.12.0, ktlint 1.8.0, `io.nlopez.compose.rules:ktlint` 0.7.0.

**Spec:** Approved user direction from the full Android architectural audit (pure Simplified Chinese copy, no `strings.xml` i18n migration; clean Room redesign with no legacy data compatibility; 4-batch incremental refactor on `main`; add Kotlin lint + formatter gate).

## Global Constraints

- **Work directly on `main`** with small, focused, logically grouped commits (never hoard giant commits, never use `phase*` commit messages).
- **Pure Simplified Chinese UI strings** — do not introduce `strings.xml` i18n extraction.
- **No legacy Room data compatibility** — redesign Room v2 cleanly with `TypeConverter`s, `@Index`es, and `fallbackToDestructiveMigration(dropAllTables = true)`.
- **Do NOT alter `crates/sudoku-ffi/src/lib.rs` public UniFFI ABI** or touch `android/core/engine/src/main/kotlin/dev/ninegrid/sudoku/core/engine/uniffi/` generated bindings.
- **Code style:** logical blank lines, clear KDoc headers on public types/functions, and concise why-comments on non-obvious invariants.
- **Quality gate:** every commit must keep `./gradlew spotlessCheck testDebugUnitTest` green; final batch gate adds `./gradlew lintDebug`.

## Review Focus

1. **Process death after `PlayLaunchIntent.NewGame`:** When a player starts a new random game, makes moves, backgrounds the app, and Android kills and recreates the process, `PlayViewModel` must restore the saved slot via `SavedStateHandle` rather than re-running `NewGame` and wiping the saved session.
2. **Cross-midnight Daily Challenge settlement:** When a player starts Day N's Daily Challenge at 23:50 and completes it at 00:05 on Day N+1 (including across process death), `recordCompletion` must stamp Day N (`dailyDate`) rather than Day N+1.
3. **Cross-midnight Home & Records refresh:** When the app remains in memory across `00:00` and resumes to foreground, `LocalDateMonitor.refreshIfDateChanged()` must push the new `LocalDate`, updating `HomeUiState.todayInfo` / `todayDailySession` and `RecordsUiState.todayDate` / `last28Days` / `dailyCompletedInWindow` without restarting the app.
4. **Corrupted DataStore recovery:** A corrupted `ninegrid_preferences.preferences_pb` file must recover cleanly to `UserPreferences()` defaults via `ReplaceFileCorruptionHandler` instead of crashing cold start.
5. **Rapid double-tap navigation guard:** Double-tapping Home/Records/Academy/Play triggers must not push duplicate identical destinations onto Navigation 3's `backStack`.

---

### Task 1: Configure Spotless (`ktlint` + Compose Rules) and Android Lint Gate

**Files:**
- Create: `android/.editorconfig`
- Modify: `android/gradle/libs.versions.toml`
- Modify: `android/build.gradle.kts`
- Modify: `android/build-logic/convention/src/main/kotlin/NineGridAndroidApplicationConventionPlugin.kt`
- Modify: `android/build-logic/convention/src/main/kotlin/NineGridAndroidLibraryConventionPlugin.kt`
- Modify: existing `.kt` / `.kts` files formatted by `spotlessApply` (mechanical formatting + Compose lint fixes only; excludes `**/uniffi/**`)

**Interfaces:**
- Produces: Gradle tasks `./gradlew spotlessCheck`, `./gradlew spotlessApply`, and `./gradlew lintDebug` enforcing consistent Kotlin formatting, Compose lint rules, and Android Lint across all modules.

- [ ] **Step 1: Add Spotless, ktlint, and Compose Rules versions to `android/gradle/libs.versions.toml`**

Add version entries:
- `spotless = "8.12.0"`
- `ktlint = "1.8.0"`
- `composeRules = "0.7.0"`
Add plugin alias:
- `spotless = { id = "com.diffplug.spotless", version.ref = "spotless" }`

- [ ] **Step 2: Create `android/.editorconfig`**

Configure `root = true`, UTF-8, LF, 4-space indentation, `max_line_length = 120`, official `ktlint_code_style = ktlint_official`, `ktlint_function_naming_ignore_when_annotated_with = Composable`, wildcard imports disallowed, and sensible Compose Rules configuration (allowing `LocalPaperInkColors` and `LocalNineGridHaptics` via `compose_allowed_composition_locals`). Exclude `**/uniffi/**`.

- [ ] **Step 3: Apply Spotless in `android/build.gradle.kts`**

Apply `alias(libs.plugins.spotless)` on the root project (resolving `ktlint` and `compose-rules` through `libs.versions`), configuring:
- `kotlin`: `target("**/*.kt")`, `targetExclude("**/build/**", "**/uniffi/**")`, `ktlint(libs.versions.ktlint.get()).setEditorConfigPath(rootProject.file(".editorconfig")).customRuleSets(listOf("io.nlopez.compose.rules:ktlint:${libs.versions.composeRules.get()}"))`
- `kotlinGradle`: `target("**/*.kts")`, `targetExclude("**/build/**")`, `ktlint(libs.versions.ktlint.get()).setEditorConfigPath(rootProject.file(".editorconfig"))`

- [ ] **Step 4: Configure Android Lint defaults in convention plugins**

In `NineGridAndroidApplicationConventionPlugin.kt` and `NineGridAndroidLibraryConventionPlugin.kt`, add a `lint { ... }` block:
- `abortOnError = true`
- `checkReleaseBuilds = false`
- `disable += setOf("AndroidGradlePluginVersion", "GradleDependency", "NewerVersionAvailable")` (keeps `lintDebug` deterministic offline while failing on real Android bugs)

- [ ] **Step 5: Run formatter and verify baseline lint & tests pass**

Run: `cd android && ./gradlew spotlessApply && ./gradlew spotlessCheck lintDebug testDebugUnitTest`
Fix any non-auto-fixable ktlint / Compose Rules / Android Lint violations cleanly (only disabling genuinely noisy rules in `.editorconfig` with an inline comment explaining why).
Expected: `BUILD SUCCESSFUL` with 0 Spotless violations, 0 Android Lint errors, and all existing unit tests passing.

- [ ] **Step 6: Commit**

Commit build config, `.editorconfig`, and formatting/lint cleanup with a descriptive commit message (e.g. `chore(android): configure Spotless ktlint Compose rules and Android Lint`).

---

### Task 2: Domain Contracts — `SavedSessionSummary`, Injectable `Clock` Helpers & Pure Seed Validator

**Files:**
- Modify: `android/core/model/src/main/kotlin/dev/ninegrid/sudoku/core/model/RecordModels.kt`
- Modify: `android/core/model/src/main/kotlin/dev/ninegrid/sudoku/core/model/DailySeed.kt`
- Modify: `android/core/model/src/main/kotlin/dev/ninegrid/sudoku/core/model/SeedCodec.kt`
- Test: `android/core/model/src/test/kotlin/dev/ninegrid/sudoku/core/model/DailySeedAndCodecTest.kt`

**Interfaces:**
- Produces in `dev.ninegrid.sudoku.core.model`:
  - `data class SavedSessionSummary(val variant: VariantKind, val difficulty: Difficulty, val seed: Long, val progressPct: Int, val elapsedSeconds: Int, val mistakes: Int, val hintsUsed: Int, val isDaily: Boolean, val dailyDate: String?, val savedAt: Long)`
  - `SavedSession` gains `val dailyDate: String? = null`
  - `DailySeed.todayDateString(clock: Clock = Clock.systemDefaultZone()): String`
  - `DailySeed.recentDateStrings(days: Int, clock: Clock = Clock.systemDefaultZone()): List<String>` (retaining `anchor: LocalDate` overload)
  - `DailySeed.formatClock(totalSeconds: Int): String` using `Locale.ROOT`
  - `DailySeed.formatRelativeTimestamp(epochMillis: Long, clock: Clock = Clock.systemDefaultZone()): String` using `Locale.ROOT`
  - `data class SeedValidationResult(val seed: Long? = null, val error: String? = null)` and `SeedCodec.validateCustomSeedInput(raw: String): SeedValidationResult`

- [ ] **Step 1: Write failing tests in `DailySeedAndCodecTest.kt`**

Add unit tests covering:
- `DailySeed.todayDateString(fixedClock)` and `DailySeed.recentDateStrings(7, fixedClock)` returning deterministic dates independent of system clock.
- `DailySeed.formatClock` returning ASCII `01:05` even when `Locale.getDefault()` is set to Arabic (`ar-EG`), restoring default locale in `finally`.
- `DailySeed.formatRelativeTimestamp(epochMillis, fixedClock)` formatting same-year timestamps as `MM-dd HH:mm` and prior-year timestamps as `yyyy-MM-dd` using `Locale.ROOT`.
- `SeedCodec.validateCustomSeedInput` accepting blank (`null, null`), plain digits, `#seed` share text, and rejecting `0`, `MAX_SAFE_SEED + 1`, and garbage text with Chinese error copy.

- [ ] **Step 2: Run `:core:model:test` to verify new tests fail**

Run: `cd android && ./gradlew :core:model:test`
Expected: FAIL (missing new `Clock` overloads, `formatRelativeTimestamp`, and `validateCustomSeedInput`).

- [ ] **Step 3: Implement additive domain model upgrades**

Update `RecordModels.kt`, `DailySeed.kt`, and `SeedCodec.kt` to match the Interfaces block above. Keep `DailySeed` pure JVM (`java.time.Clock`, `java.time.Instant`, `java.time.LocalDate`, `java.util.Locale`).

- [ ] **Step 4: Run tests and Spotless**

Run: `cd android && ./gradlew spotlessCheck testDebugUnitTest`
Expected: PASS across all modules.

- [ ] **Step 5: Commit**

Commit `SavedSessionSummary`, `SavedSession.dailyDate`, `DailySeed` `Clock`/`Locale.ROOT` helpers, `SeedCodec.validateCustomSeedInput`, and tests (`refactor(core-model): add SavedSessionSummary, injectable Clock helpers, and pure seed validator`).

---

### Task 3: Clean Room v2 Schema, Resilient DataStore, `LocalDateMonitor`, Narrow FFI Catch & `:core:testing` Shared Fakes

**Files:**
- Create: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/db/NineGridTypeConverters.kt`
- Create: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/time/LocalDateMonitor.kt`
- Create: `android/core/testing/build.gradle.kts`
- Create: `android/core/testing/src/main/kotlin/dev/ninegrid/sudoku/core/testing/FakeDaos.kt`
- Create: `android/core/testing/src/main/kotlin/dev/ninegrid/sudoku/core/testing/MutableClock.kt`
- Modify: `android/settings.gradle.kts` (include `:core:testing`)
- Modify: `android/core/data/build.gradle.kts` (add `testImplementation(projects.core.testing)`)
- Modify: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/db/Entities.kt`
- Modify: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/db/Daos.kt`
- Modify: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/db/NineGridDatabase.kt`
- Modify: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/di/DataModule.kt`
- Modify: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/repository/SessionRepository.kt`
- Modify: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/repository/RecordsRepository.kt`
- Modify: `android/core/engine/src/main/kotlin/dev/ninegrid/sudoku/core/engine/SudokuNativeGateway.kt`
- Test: `android/core/data/src/test/kotlin/dev/ninegrid/sudoku/core/data/RecordsAndSessionRepositoryTest.kt`

**Interfaces:**
- Consumes: `SavedSessionSummary`, `SavedSession.dailyDate`, `DailySeed.todayDateString(Clock)` from Task 2.
- Produces:
  - `NineGridTypeConverters` converting `VariantKind`, `Difficulty`, `MatchOutcome`
  - `ActiveSessionSummaryRow` Room projection (`slotKey`, `variant`, `difficulty`, `seed`, `progressPct`, `elapsedSeconds`, `mistakes`, `hintsUsed`, `isDaily`, `dailyDate`, `savedAt`) + `SessionDao.observeSummaries(): Flow<List<ActiveSessionSummaryRow>>`
  - `SessionOverview(val primarySession: SavedSessionSummary? = null, val sessionsByVariant: Map<VariantKind, SavedSessionSummary> = emptyMap(), val todayDailySession: SavedSessionSummary? = null, val dailyCompleted: Boolean = false)`
  - `SessionRepository.observeSessionOverview(todayDateFlow: Flow<String>): Flow<SessionOverview>` (plus `observePrimarySession(todayDateFlow: Flow<String>)` and `observeTodayDailySession(todayDateFlow: Flow<String>)`)
  - `LocalDateMonitor`: `@Singleton` with `val todayDateFlow: StateFlow<String>` and `fun refreshIfDateChanged(): Boolean`
  - `DataModule`: provides `@Singleton Clock`, Room v2 with `fallbackToDestructiveMigration(dropAllTables = true)`, and DataStore with `ReplaceFileCorruptionHandler { emptyPreferences() }`
  - `:core:testing`: `FakeSessionDao`, `FakeMatchRecordDao`, `FakeBookmarkDao`, `FakeStatBucketDao`, `FakeDailyCompletionDao`, `FakeLessonProgressDao`, `FakeTransactionRunner`, `MutableClock`, `InMemoryDataFixtures`

- [ ] **Step 1: Add `:core:testing` module and shared test fixtures**

Register `:core:testing` in `android/settings.gradle.kts`, create `android/core/testing/build.gradle.kts` (`ninegrid.android.library`, depends on `api(projects.core.data)` and `api(libs.kotlinx.coroutines.core)`), and implement `MutableClock` + `FakeDaos.kt` matching the Room v2 DAO contracts.

- [ ] **Step 2: Write failing repository tests in `RecordsAndSessionRepositoryTest.kt`**

Switch `RecordsAndSessionRepositoryTest` to use `:core:testing` fixtures and add tests verifying:
- `observeSessionOverview(todayDateFlow)` emits `SavedSessionSummary` directly from `observeSummaries()` even when `puzzleJson` contains unparseable sentinel text (proving zero JSON decoding occurs on overview observation).
- Advancing `todayDateFlow` across midnight (`"2026-12-26"` -> `"2026-12-27"`) hides yesterday's stale daily session and clears `dailyCompleted` reactively.
- `saveSession` + `getDailySession` round-trips `dailyDate` and `progressPct`.
- `LocalDateMonitor` emits a new date when `MutableClock` advances past midnight and `refreshIfDateChanged()` is called.
- Corrupted DataStore file recovers cleanly to `UserPreferences()` defaults via `UserPreferencesDataSource` factory helper.

- [ ] **Step 3: Implement Room v2 entities, converters, DAOs, database, DataModule, `LocalDateMonitor`, and repositories**

- `NineGridTypeConverters.kt`: `@TypeConverter` pairs for `VariantKind`, `Difficulty`, `MatchOutcome`.
- `Entities.kt`:
  - `ActiveSessionEntity`: add `variant: VariantKind`, `difficulty: Difficulty`, `seed: Long`, `progressPct: Int`, `dailyDate: String?`, plus `indices = [Index(value = ["savedAt"])]`.
  - `MatchRecordEntity`: type `variant: VariantKind`, `difficulty: Difficulty`, `outcome: MatchOutcome`, plus `indices = [Index(value = ["finishedAt"]), Index(value = ["outcome", "variant", "difficulty", "seed"])]`.
  - `BookmarkEntity`: type `variant: VariantKind`, `difficulty: Difficulty`, plus `indices = [Index(value = ["createdAt"])]`.
  - `StatBucketEntity`: type `variant: VariantKind`, `difficulty: Difficulty`.
- `Daos.kt`:
  - Add `ActiveSessionSummaryRow` and `SessionDao.observeSummaries()` selecting only metadata columns (excluding `puzzleJson`, `valuesJson`, `notesJson`).
  - Update `MatchRecordDao.findBestWonSeconds(variant: VariantKind, difficulty: Difficulty, seed: Long, outcome: MatchOutcome = MatchOutcome.Won): Int?`.
- `NineGridDatabase.kt`: `version = 2`, `@TypeConverters(NineGridTypeConverters::class)`.
- `DataModule.kt`: add `@Provides @Singleton fun provideClock(): Clock = Clock.systemDefaultZone()`, `.fallbackToDestructiveMigration(dropAllTables = true)` on Room builder, and `corruptionHandler = ReplaceFileCorruptionHandler { emptyPreferences() }` on `PreferenceDataStoreFactory.create`.
- `SessionRepository.kt`:
  - `observeSessionOverview(todayDateFlow: Flow<String>)` uses `combine(sessionDao.observeSummaries(), dailyCompletionDao.observeDates(), todayDateFlow)` — zero JSON decoding, reactive to midnight rollover.
  - `saveSession` computes `progressPct = BoardGeometry.computeProgressPct(session.puzzle.givens, session.values)` once at write time and persists `variant`, `difficulty`, `seed`, `progressPct`, `dailyDate`.
  - Catch only `SerializationException` and `IllegalArgumentException` in `toModelOrNull()`.
- `RecordsRepository.kt`:
  - Remove `VARIANT_BY_NAME`, `DIFFICULTY_BY_NAME`, `OUTCOME_BY_NAME` maps and nullable `toModelOrNull()` conversions.
  - Inject `clock: Clock = Clock.systemDefaultZone()`, using `DailySeed.todayDateString(clock)` and `clock.millis()` as defaults.
- `UniffiSudokuGateway.kt`: narrow `runFfiCatching` to catch `FfiException` and `RuntimeException` (never `CancellationException` or `Error`).

- [ ] **Step 4: Update downstream callers & feature tests for Room v2 + `SavedSessionSummary` + `:core:testing`**

Update `HomeViewModel`, `HomeScreen`, `LaunchConfigSheet`, `RecordsViewModel`, and all feature unit tests (`HomeViewModelTest`, `RecordsViewModelTest`, `ArchiveViewModelTest`, `PlayViewModelTest`, `AcademyRepositoryAndDrillTest`) to consume `SavedSessionSummary`, `LocalDateMonitor`, `SeedCodec.validateCustomSeedInput`, and `:core:testing` fakes (removing duplicated fake DAO classes from all 5 test files). Also remove dead `HomeUiState.historyCount` / `conqueredSlotCount` / `fastestSeconds` fields and unused `projects.core.engine` from `feature/home/build.gradle.kts` and unused `turbine` from `feature/home` & `feature/play`.

- [ ] **Step 5: Run full test suite & Spotless check**

Run: `cd android && ./gradlew spotlessApply && ./gradlew spotlessCheck testDebugUnitTest`
Verify Room KSP exported `android/core/data/schemas/dev.ninegrid.sudoku.core.data.db.NineGridDatabase/2.json` and all unit tests pass across all modules.

- [ ] **Step 6: Commit in two clean logical commits**

1. `refactor(core-data): redesign Room v2 schema with type converters, indexes, and lightweight session summaries` (includes `:core:testing`, `LocalDateMonitor`, DataStore corruption handler, `UniffiSudokuGateway` catch narrowing).
2. `refactor(features): adopt LocalDateMonitor, SavedSessionSummary, and shared test fixtures` (includes `HomeViewModel`, `RecordsViewModel`, dead field cleanup, and feature test fixture migration).

---

### Task 4: Sealed `PlayLaunchIntent` & Navigation 3 Double-Tap Guard + `MainActivity` Date Refresh

**Files:**
- Modify: `android/core/model/src/main/kotlin/dev/ninegrid/sudoku/core/model/RecordModels.kt`
- Modify: `android/core/model/src/test/kotlin/dev/ninegrid/sudoku/core/model/DailySeedAndCodecTest.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/navigation/NineGridRoutes.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/navigation/NineGridNavHost.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/MainActivity.kt`
- Modify: `android/feature/home/src/main/kotlin/dev/ninegrid/sudoku/feature/home/HomeScreen.kt`
- Modify: `android/feature/home/src/main/kotlin/dev/ninegrid/sudoku/feature/home/components/LaunchConfigSheet.kt`
- Modify: `android/feature/archive/src/main/kotlin/dev/ninegrid/sudoku/feature/archive/ArchiveScreen.kt`
- Modify: `android/feature/play/src/main/kotlin/dev/ninegrid/sudoku/feature/play/PlayViewModel.kt`
- Modify: `android/feature/play/src/main/kotlin/dev/ninegrid/sudoku/feature/play/PlayScreen.kt`
- Test: `android/app/src/test/kotlin/dev/ninegrid/sudoku/navigation/NineGridNavGuardTest.kt` (new pure unit test for backstack push guard & `PlayRoute` serialization)

**Interfaces:**
- Produces:
  - `@Serializable sealed interface PlayLaunchIntent` (`Daily`, `ResumeVariant`, `NewGame`, `Seeded`)
  - `@Serializable data class PlayRoute(val intent: PlayLaunchIntent, val launchNonce: Long = System.nanoTime()) : NavKey`
  - `internal fun MutableList<NavKey>.pushGuarded(route: NavKey)`: skips pushing when the top entry already represents the same destination (for `PlayRoute`, compares `intent`; for `LessonDetailRoute`, compares `lessonId`; for singletons/other routes, compares equality)

- [ ] **Step 1: Write failing tests for sealed `PlayLaunchIntent` and `pushGuarded`**

- Add serialization round-trip test for all 4 `PlayLaunchIntent` subtypes in `DailySeedAndCodecTest.kt`.
- Create `NineGridNavGuardTest.kt` asserting:
  - Double-pushing `RecordsRoute`, `AcademyRoute`, `ArchiveRoute(0)`, `LessonDetailRoute("x-wing")`, or `PlayRoute(PlayLaunchIntent.Daily)` keeps backstack size unchanged.
  - Pushing a different `LessonDetailRoute("y-wing")` or `PlayRoute(PlayLaunchIntent.NewGame(...))` succeeds.

- [ ] **Step 2: Run targeted tests to verify failure**

Run: `cd android && ./gradlew :core:model:test :app:testDebugUnitTest`
Expected: FAIL.

- [ ] **Step 3: Implement sealed `PlayLaunchIntent`, `NineGridRoutes`, `NineGridNavHost` guard, `MainActivity` resume refresh, and update callers**

- Replace flat `PlayLaunchIntent` with `@Serializable sealed interface PlayLaunchIntent`.
- Simplify `PlayRoute` to hold `val intent: PlayLaunchIntent` + `launchNonce`.
- Wire `pushGuarded` across all `backStack.add(...)` sites in `NineGridNavHost.kt`.
- Inject `LocalDateMonitor` into `MainActivity` and call `localDateMonitor.refreshIfDateChanged()` inside `LifecycleResumeEffect(Unit)`.
- Update `HomeScreen`, `LaunchConfigSheet`, `ArchiveScreen`, `PlayScreen`, `PlayViewModel`, and `PlayViewModelTest` to construct and pattern-match exhaustively on `PlayLaunchIntent`.

- [ ] **Step 4: Run tests & Spotless**

Run: `cd android && ./gradlew spotlessApply && ./gradlew spotlessCheck testDebugUnitTest`
Expected: PASS across all modules.

- [ ] **Step 5: Commit**

Commit sealed `PlayLaunchIntent`, `NineGridRoutes`, `NineGridNavHost` double-tap guard, `MainActivity` date refresh, and caller updates (`refactor(navigation): replace flat PlayLaunchIntent with sealed route contract and double-tap guard`).

---

### Task 5: Hilt `@AssistedInject` + `SavedStateHandle` Process-Death Recovery (`PlayViewModel` & `LessonDetailViewModel`)

**Files:**
- Modify: `android/feature/play/src/main/kotlin/dev/ninegrid/sudoku/feature/play/PlayViewModel.kt`
- Modify: `android/feature/play/src/main/kotlin/dev/ninegrid/sudoku/feature/play/PlayScreen.kt`
- Modify: `android/feature/play/src/test/kotlin/dev/ninegrid/sudoku/feature/play/PlayViewModelTest.kt`
- Modify: `android/feature/academy/src/main/kotlin/dev/ninegrid/sudoku/feature/academy/LessonDetailViewModel.kt`
- Modify: `android/feature/academy/src/main/kotlin/dev/ninegrid/sudoku/feature/academy/LessonDetailScreen.kt`
- Modify: `android/feature/academy/src/test/kotlin/dev/ninegrid/sudoku/feature/academy/AcademyRepositoryAndDrillTest.kt`

**Interfaces:**
- Produces:
  - `PlayViewModel`: `@HiltViewModel(assistedFactory = PlayViewModel.Factory::class)` with `@AssistedInject constructor(savedStateHandle: SavedStateHandle, @Assisted initialIntent: PlayLaunchIntent, engine: SudokuEngine, sessionRepository: SessionRepository, recordsRepository: RecordsRepository, preferencesDataSource: UserPreferencesDataSource, clock: Clock, @ApplicationScope persistenceScope: CoroutineScope)` and `@AssistedFactory interface Factory { fun create(initialIntent: PlayLaunchIntent): PlayViewModel }`.
  - `LessonDetailViewModel`: `@HiltViewModel(assistedFactory = LessonDetailViewModel.Factory::class)` with `@AssistedInject constructor(@Assisted lessonId: String, curriculumSource: AcademyCurriculumSource, academyProgressRepository: AcademyProgressRepository, @ApplicationScope persistenceScope: CoroutineScope)` and `@AssistedFactory interface Factory { fun create(lessonId: String): LessonDetailViewModel }`.
  - `PlayViewModel` writes active session recovery keys into `SavedStateHandle` (`active_is_daily`, `active_daily_date`, `active_variant`, `active_difficulty`, `active_seed`) whenever a puzzle loads and clears them upon victory.

- [ ] **Step 1: Write failing unit tests for process-death recovery, midnight daily settlement, and `LessonDetailViewModel` init**

In `PlayViewModelTest.kt`:
- Test `process death recovery restores saved NewGame session via SavedStateHandle instead of wiping it`: construct VM #1 with `PlayLaunchIntent.NewGame(Classic, Easy)` + shared `SavedStateHandle`, make a move, flush via `onExitPlay()`, then instantiate VM #2 with the **same `SavedStateHandle` and the same `PlayLaunchIntent.NewGame(Classic, Easy)`**; assert VM #2 restores the saved note/digit without recording an `Abandoned` match or generating a new puzzle.
- Test `daily puzzle started on Day N and settled after midnight on Day N+1 stamps Day N in daily_completions`: advance `MutableClock` from `2026-12-26T23:55:00Z` to `2026-12-27T00:05:00Z` before making the winning move (and also verify across simulated process death via `SavedStateHandle`); assert `daily_completions` contains `"2026-12-26"` and NOT `"2026-12-27"`.

In `AcademyRepositoryAndDrillTest.kt`:
- Update `LessonDetailViewModel` construction to pass `lessonId` directly to the constructor (removing `loadLesson(...)` calls) and verify it loads immediately upon `init`.

- [ ] **Step 2: Run feature tests to verify failure**

Run: `cd android && ./gradlew :feature:play:testDebugUnitTest :feature:academy:testDebugUnitTest`
Expected: FAIL.

- [ ] **Step 3: Migrate `PlayViewModel` + `PlayScreen` and `LessonDetailViewModel` + `LessonDetailScreen` to `@AssistedInject` + `SavedStateHandle`**

- In `PlayViewModel`:
  - Remove `initializeIfNeeded(intent)` and `hasInitialized`.
  - In `init`, inspect `SavedStateHandle`: if active recovery keys exist, restore the saved daily or variant session (falling back to `PlayLaunchIntent.Seeded` if the Room slot was externally cleared); otherwise invoke `launch(initialIntent)`.
  - Track `activeDailyDate: String?` (persisted in both `SavedSession.dailyDate` and `SavedStateHandle`) and pass it to `recordsRepository.recordCompletion(..., dateStr = activeDailyDate ?: DailySeed.todayDateString(clock))`.
- In `PlayScreen`:
  - Replace `hiltViewModel()` + `LaunchedEffect(launchIntent)` with `hiltViewModel<PlayViewModel, PlayViewModel.Factory>(creationCallback = { it.create(launchIntent) })`.
- In `LessonDetailViewModel` & `LessonDetailScreen`:
  - Replace `hiltViewModel()` + `LaunchedEffect(lessonId)` + `loadedLessonId` with `@AssistedInject` + `hiltViewModel<LessonDetailViewModel, LessonDetailViewModel.Factory>(creationCallback = { it.create(lessonId) })`, loading `lessonId` directly in `init`.

- [ ] **Step 4: Run full Android verification gate**

Run: `cd android && ./gradlew spotlessApply && ./gradlew spotlessCheck lintDebug testDebugUnitTest :app:assembleDebug`
Expected: `BUILD SUCCESSFUL` — Spotless clean, Android Lint 0 errors, all unit tests passing across every module, and debug APK builds cleanly (verifying Hilt + KSP codegen end-to-end).

- [ ] **Step 5: Commit**

Commit `@AssistedInject` + `SavedStateHandle` migration and process-death / midnight settlement tests (`refactor(play,academy): use Hilt AssistedInject and SavedStateHandle for process-death recovery`).
