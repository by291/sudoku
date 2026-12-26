# Android Refactor Batch 4: `Archive`, `Records` & `Academy` Architecture, Shared UI Adoption & Final Hygiene

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all correctness, durability, performance, and accessibility defects across `Academy`, `Archive`, and `Records`; adopt the Batch 3 `:core:ui` primitives across all remaining screens; split the 807-line `ArchiveScreen`; and clean up all remaining cross-repo hygiene items to close out the 4-batch Android refactor.

**Architecture:** `Academy` fixes candidate-mask filtering for beginner lessons (`showAllCandidates == false`), multi-target drill overlays, thread-safe `@Volatile` curriculum caching, injectable `Clock` in `AcademyProgressRepository`, and resilient loading/error/retry UI with `key = lessonId`. `Archive` moves Room mutations onto `@ApplicationScope`, replaces duplicate date formatting with `DailySeed.formatRelativeTimestamp`, preserves note-sheet state across rotation via `editingBookmarkKey`, dismisses queued snackbars, and splits into focused tab components. `Records` isolates `inspectedDate` inside a leaf `DailyFootprintCard`, eliminates per-frame `Stroke` allocation via `drawWithCache`, removes hardcoded `20`, fixes null `bestSeconds` `"00:00"` rendering, and adds 28-day TalkBack & month-rollover cues.

**Tech Stack:** Kotlin 2.3.21, Jetpack Compose + Material 3 (BOM `2026.12.00`), Hilt 2.61 (`@ApplicationScope`, `@AssistedInject`), Room 2.8.5, JUnit 4 + `kotlinx-coroutines-test`, Spotless (`ktlint 1.8.0` + `compose-rules 0.5.6`), Android Lint.

**Spec:** Approved user direction from the Android architectural audit (Batch 4 of 4 on `main`; pure Simplified Chinese UI strings; 6-module consolidated layout).

## Global Constraints

- **Work directly on `main`** with small, focused, logically grouped commits (no `phase*` commit messages).
- **Pure Simplified Chinese UI strings** — do not introduce `strings.xml` i18n extraction.
- **Do NOT alter `crates/sudoku-ffi/src/lib.rs` public UniFFI ABI** or generated UniFFI bindings.
- **Code style:** logical blank lines, clear KDoc headers on public types/functions, and concise why-comments on non-obvious invariants.
- **Quality gate:** every commit must pass `./gradlew spotlessCheck :core:model:test testDebugUnitTest`; final batch gate adds `./gradlew lintDebug :app:assembleDebug` with zero Kotlin warnings across all 6 modules.

## Review Focus

1. **Beginner Academy lessons (`showAllCandidates == false`) with highlighted candidates:** Stepping through a lesson where `showAllCandidates == false` and a step highlights specific candidates must display ONLY those highlighted/eliminated candidates rather than flooding all 81 empty cells with full candidate masks.
2. **Academy curriculum load failure & missing lesson:** If `AcademyCurriculumSource.loadLessons()` throws (except `CancellationException`) or returns empty, both `AcademyCatalogScreen` and `LessonDetailScreen` must show an error/empty UI with a working Back button and Retry action — never an infinite loading spinner.
3. **Archive mutation durability & sheet rotation preservation:** Tapping Back immediately after toggling/removing/updating a bookmark must finish persisting via `@ApplicationScope`; rotating while `BookmarkNoteBottomSheet` is open must keep the sheet open via `editingBookmarkKey` (`rememberSaveable`) with the live draft intact.
4. **Records null `bestSeconds` & 28-day footprint isolation/a11y:** A conquered difficulty cell with `bestSeconds == null` must display `"—"` (never `"00:00"`), tapping a date stamp must recompose only `DailyFootprintCard`, and every stamp must announce its full date & status in TalkBack.
5. **Final 4-batch hygiene verification:** Zero compiler warnings, zero Spotless violations, zero Android Lint errors, zero `material-icons-extended` or `rememberModalBottomSheetState` references, and all JVM unit tests green across all 6 modules.

---

### Task 1: `Academy` Logic Fixes, Injectable `Clock` & Core Hygiene Cleanup

**Files:**
- Modify: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/repository/AcademyProgressRepository.kt`
- Modify: `android/core/testing/src/main/kotlin/dev/ninegrid/sudoku/core/testing/FakeDaos.kt`
- Modify: `android/.editorconfig`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/academy/AcademyCurriculumRepository.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/academy/AcademyCatalogViewModel.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/academy/LessonDetailViewModel.kt`
- Test: `android/app/src/test/kotlin/dev/ninegrid/sudoku/feature/academy/AcademyRepositoryAndDrillTest.kt`

**Interfaces:**
- Updates:
  - `AcademyProgressRepository(lessonProgressDao: LessonProgressDao, clock: Clock)` (`nowMillis: Long = clock.millis()`).
  - `AssetAcademyCurriculumRepository`: marks `cached` `@Volatile`.
  - `AcademyCatalogUiState`: adds `val errorMessage: String? = null` + `AcademyCatalogViewModel.retry()`.
  - `LessonDetailUiState`: adds `val errorMessage: String? = null` + `LessonDetailViewModel.retry()`.
  - `LessonDetailViewModel.buildDemoSnapshot`: when `!lesson.showAllCandidates`, populates `notes` strictly with bitmasks for `combinedCandidates` (not full 81-cell `baseMasks`).
  - `LessonDetailViewModel.buildDrillSnapshot`: when `solved && drill.mode == DrillMode.Eliminate`, overlays all `drill.targets` as `CandidateTone.Eliminate` so multi-target eliminations show complete technique impact.

- [ ] **Step 1: Write failing unit tests in `AcademyRepositoryAndDrillTest.kt`**

Add tests asserting:
- `demo snapshot for beginner lesson with showAllCandidates false only populates notes for highlighted candidates instead of flooding all empty cells`
- `solving a multi-target elimination drill highlights all drill targets as eliminated`
- `curriculum load failure surfaces errorMessage and retry recovers cleanly`
- `AcademyProgressRepository stamps completedAt using injected Clock`

- [ ] **Step 2: Run targeted test to verify failure**

Run: `cd android && ./gradlew :app:testDebugUnitTest --tests "*AcademyRepositoryAndDrillTest*" --console=plain`
Expected: FAIL.

- [ ] **Step 3: Implement `Academy` logic fixes, `AcademyProgressRepository` `Clock` injection, `FakeMatchRecordDao` replace-by-id, and `.editorconfig` cleanup**

- Inject `Clock` into `AcademyProgressRepository` and wire `clock` in `InMemoryDataFixtures`.
- Update `FakeMatchRecordDao.insert` in `FakeDaos.kt` to replace existing entries with matching `id` (matching Room `OnConflictStrategy.REPLACE`).
- Remove stale Batch 3 comment and blank `compose_treat_as_lambda =` line in `android/.editorconfig`.
- Add `@Volatile` to `AssetAcademyCurriculumRepository.cached`.
- Add `try/catch` (preserving `CancellationException`) + `errorMessage` + `retry()` in `AcademyCatalogViewModel` and `LessonDetailViewModel`.
- Fix beginner candidate mask filtering and multi-target elimination overlay in `LessonDetailViewModel`.

- [ ] **Step 4: Run Spotless and tests**

Run: `cd android && ./gradlew spotlessApply spotlessCheck :core:model:test testDebugUnitTest --console=plain`
Expected: PASS.

- [ ] **Step 5: Commit**

Commit (`fix(academy,core-data): fix beginner candidate flood, multi-target drill overlay, error recovery, and Clock injection`).

---

### Task 2: `AcademyCatalogScreen` & `LessonDetailScreen` Modernization onto `:core:ui` Primitives

**Files:**
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/academy/AcademyCatalogScreen.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/academy/LessonDetailScreen.kt`

**Interfaces:**
- Consumes from Task 1 & Batch 3: `AcademyCatalogUiState.errorMessage`, `AcademyCatalogViewModel.retry()`, `LessonDetailUiState.errorMessage`, `LessonDetailViewModel.retry()`, `NineGridSubpageScaffold`, `NineGridFilterPill`, `NineGridCard`, `NineGridEmptyState`, `NineGridIcons`.

- [ ] **Step 1: Refactor `AcademyCatalogScreen.kt`**

- Wrap in `NineGridSubpageScaffold` with `TopAppBarDefaults.pinnedScrollBehavior()` and mastery progress indicator in `actions`.
- Replace local `TierFilterPill` with `NineGridFilterPill`.
- Render `NineGridEmptyState` with retry button when `uiState.errorMessage != null` or filtered list is empty.
- Add `heightIn(min = 56.dp)` and merged `Role.Button` semantics to `LessonIndexRow`.

- [ ] **Step 2: Refactor `LessonDetailScreen.kt`**

- Pass `key = lessonId` to `hiltViewModel<LessonDetailViewModel, LessonDetailViewModel.Factory>(key = lessonId, ...)` so `onOpenNextLesson` creates a fresh Assisted ViewModel per lesson.
- Wrap in `NineGridSubpageScaffold` (keeping back navigation always reachable even during loading, errors, or missing lesson IDs!) with `NineGridEmptyState` + retry for `errorMessage` / missing lesson.
- In Demo mode (`uiState.mode == LessonViewMode.Demo`), pass `enableKeyboardNav = false`, `enableDragScrub = false`, `selectedCell = null`, `onSelectCell = {}` so tapping/focusing does not interfere with reading, while preserving candidate notes and overlays.
- Render a compact **ChainLink Legend** (`实线：强链` / `虚线：弱链`) whenever `uiState.board.overlay.links.isNotEmpty()`.
- Adopt `NineGridCard` for the lesson step card, collapsible notes card, and drill prompt card, and switch `showLessonNotes` to `rememberSaveable(lessonId)`.

- [ ] **Step 3: Run Spotless and tests**

Run: `cd android && ./gradlew spotlessApply spotlessCheck :app:compileDebugKotlin :core:model:test testDebugUnitTest --console=plain`
Expected: PASS with 0 warnings.

- [ ] **Step 4: Commit**

Commit (`refactor(academy): adopt NineGridSubpageScaffold, error/retry states, ChainLink legend, and keyed ViewModels`).

---

### Task 3: `Archive` Durability, Timestamp Reuse, Rotation Preservation & Screen Split

**Files:**
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/archive/ArchiveViewModel.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/archive/ArchiveScreen.kt`
- Create: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/archive/components/BookmarksTab.kt`
- Create: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/archive/components/HistoryTab.kt`
- Create: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/archive/components/ArchiveCardParts.kt`
- Test: `android/app/src/test/kotlin/dev/ninegrid/sudoku/feature/archive/ArchiveViewModelTest.kt`

**Interfaces:**
- Updates `ArchiveViewModel`:
  - Injects `@ApplicationScope persistenceScope: CoroutineScope` and `clock: Clock` (exposing `formatTimestamp(epochMillis: Long): String` via `DailySeed.formatRelativeTimestamp(epochMillis, clock)` so UI stays pure and deterministic).
  - Runs `toggleBookmark`, `updateBookmarkNote`, `removeBookmark`, and `restoreBookmark` on `persistenceScope` so rapid Back navigation never cancels SQLite writes.
  - Simplifies `ArchiveStatusFilter` to a single canonical `shortLabel` property (`"全部"`, `"已通关"`, `"未完成"`, `"每日"`).

- [ ] **Step 1: Write failing durability & timestamp tests in `ArchiveViewModelTest.kt`**

Add tests asserting:
- `bookmark mutations survive viewModelScope cancellation via ApplicationScope`
- `formatTimestamp delegates deterministically to injected Clock via DailySeed.formatRelativeTimestamp`

- [ ] **Step 2: Run targeted test to verify failure**

Run: `cd android && ./gradlew :app:testDebugUnitTest --tests "*ArchiveViewModelTest*" --console=plain`
Expected: FAIL.

- [ ] **Step 3: Refactor `ArchiveViewModel` and split `ArchiveScreen.kt` into `ArchiveScreen.kt`, `BookmarksTab.kt`, `HistoryTab.kt`, and `ArchiveCardParts.kt`**

- Inject `@ApplicationScope persistenceScope` and `Clock` into `ArchiveViewModel`; update `ArchiveStatusFilter` to `shortLabel`.
- Delete local `formatArchiveTimestamp` from `ArchiveScreen.kt` and use `viewModel::formatTimestamp`.
- Replace `var editingBookmark by remember` with `var editingBookmarkKey by rememberSaveable` resolved against `uiState.bookmarks`.
- Dismiss current snackbar (`snackbarHostState.currentSnackbarData?.dismiss()`) before showing new snackbars, and gate copy-seed snackbar to `Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU`.
- Adopt `NineGridSubpageScaffold` (with `pinnedScrollBehavior`), `NineGridCard`, `NineGridFilterPill`, `NineGridEmptyState`, and `colors.onInkPrimary`.
- Extract `BookmarksTab.kt`, `HistoryTab.kt`, and `ArchiveCardParts.kt` (`ArchiveStatusMetric`, `ArchiveSeedCopyPill`, `ArchiveActionPill`).

- [ ] **Step 4: Run Spotless and tests**

Run: `cd android && ./gradlew spotlessApply spotlessCheck :core:model:test testDebugUnitTest --console=plain`
Expected: PASS.

- [ ] **Step 5: Commit**

Commit (`refactor(archive): move mutations to ApplicationScope, reuse DailySeed timestamps, preserve note sheet state, and split ArchiveScreen`).

---

### Task 4: `Records` Recomposition Isolation, `drawWithCache`, Null Best-Time Fix & Full 4-Batch Gate

**Files:**
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/records/RecordsViewModel.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/records/RecordsScreen.kt`
- Test: `android/app/src/test/kotlin/dev/ninegrid/sudoku/feature/records/RecordsViewModelTest.kt`

**Interfaces:**
- Adds `val totalConquestSlots: Int = VariantMetaCatalog.variants.size * VariantMetaCatalog.difficulties.size` to `RecordsUiState`.
- Extracts `DailyFootprintCard` leaf composable owning `var inspectedDate by rememberSaveable { mutableStateOf<String?>(null) }` so tapping a day stamp never recomposes the rest of `RecordsScreen`.

- [ ] **Step 1: Write failing test in `RecordsViewModelTest.kt`**

Add test asserting:
- `RecordsUiState exposes computed totalConquestSlots matching variants times difficulties`
- `conquered bucket with null bestSeconds still counts toward conqueredSlots without fabricating 00:00 fastestSeconds`

- [ ] **Step 2: Run targeted test to verify failure**

Run: `cd android && ./gradlew :app:testDebugUnitTest --tests "*RecordsViewModelTest*" --console=plain`
Expected: FAIL (`totalConquestSlots` missing).

- [ ] **Step 3: Refactor `RecordsViewModel.kt` and `RecordsScreen.kt`**

- Add `totalConquestSlots` to `RecordsUiState`.
- Wrap `RecordsScreen` in `NineGridSubpageScaffold` (with `pinnedScrollBehavior`) and replace repeated card boxes with `NineGridCard`.
- Replace hardcoded `total = 20` with `uiState.totalConquestSlots`.
- Fix null `bestSeconds` display (`bucket?.bestSeconds?.let { DailySeed.formatClock(it) } ?: "—"` instead of `bucket.bestSeconds ?: 0`).
- Replace `MasteryRingCard`'s per-frame `Canvas` `Stroke` allocation with `Spacer(...drawWithCache { val stroke = Stroke(...); onDrawBehind { ... } })`, and use `MaterialTheme.typography.titleLarge.tabularMono()` / `headlineSmall.tabularMono()`.
- Extract `DailyFootprintCard` leaf composable owning `rememberSaveable` `inspectedDate`, adding month-start indicator (`"M/1"` on day `"01"`) and full TalkBack `contentDescription` + `Role.Button` + `selected` semantics on every 28-day cell.

- [ ] **Step 4: Run full 6-module final Android verification gate**

Run: `cd android && ./gradlew spotlessApply spotlessCheck lintDebug :core:model:test testDebugUnitTest :app:assembleDebug --console=plain`
Expected: `BUILD SUCCESSFUL` — 0 Spotless violations, 0 Kotlin compiler warnings, 0 Android Lint errors, all unit tests passing, and Debug APK assembled cleanly.

- [ ] **Step 5: Commit**

Commit (`refactor(records): isolate DailyFootprintCard, cache MasteryRing stroke, fix null bestSeconds display, and adopt core:ui primitives`).
