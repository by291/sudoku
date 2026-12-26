# Android Refactor Batch 2: Play Engine Orchestration, Serialized Persistence, GameClock & Lifecycle/Layout Fixes

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Decompose the monolithic `PlayViewModel` into focused single-responsibility collaborators (`SessionPersistenceCoordinator` and `MonotonicGameClock`), close all `GameReducer` / `HintFormatter` / persistence / lifecycle race bugs, separate Haptics from Snackbar events, and fix Play screen rotation, landscape clipping, victory typography, and accessibility defects.

**Architecture:** All active-session writes, clears, abandoned-match archives, and victory settlements pass through a single mutex-serialized `SessionPersistenceCoordinator` with a monotonic write epoch so stale debounced or flushed writes can never resurrect completed or abandoned games. Timing moves into a drift-free `MonotonicGameClock` backed by `kotlin.time.TimeSource` that banks sub-second fractions across pause/resume cycles. `PlayViewModel` becomes a lean coordinator exposing independent `hapticEvents` and `messages` streams, while `PlayScreen` uses `LifecycleEventEffect` with `isChangingConfigurations` guards and height-aware responsive sizing.

**Tech Stack:** Kotlin 2.3.21 (`kotlin.time.TimeSource`), Coroutines (`Mutex`, `Channel`, `SharedFlow`), Jetpack Compose + Material 3 (BOM 2026.12.00), `lifecycle-runtime-compose` 2.11.1 (`LifecycleEventEffect`), Hilt 2.61, JUnit 4 + `kotlinx-coroutines-test`, Spotless (`ktlint` + Compose Rules), Android Lint.

**Spec:** Approved user direction from the full Android architectural audit (Batch 2 of 4 on `main`; pure Simplified Chinese UI strings; 6-module consolidated layout).

## Global Constraints

- **Work directly on `main`** with small, focused, logically grouped commits (never hoard giant commits, never use `phase*` commit messages).
- **Pure Simplified Chinese UI strings** — do not introduce `strings.xml` i18n extraction.
- **Do NOT alter `crates/sudoku-ffi/src/lib.rs` public UniFFI ABI** or touch `android/core/engine/src/main/kotlin/dev/ninegrid/sudoku/core/engine/uniffi/` generated bindings.
- **Keep scope strictly inside Play & its direct core contracts** (`:app` `feature/play/*`, `:core:model/HintFormatter.kt`, `:core:data/SessionRepository.kt` cache eviction) — shared `core:ui` design-system primitives (`NineGridBottomSheet`, `TextStyle.tabularMono()`, etc.) are reserved for Batch 3.
- **Code style:** logical blank lines, clear KDoc headers on public types/functions, and concise why-comments on non-obvious invariants.
- **Quality gate:** every commit must pass `./gradlew spotlessCheck :core:model:test testDebugUnitTest`; final batch gate adds `./gradlew lintDebug :app:assembleDebug`.

## Review Focus

1. **Flush vs. Victory settlement ordering:** An in-flight `flushNow()` (e.g., from pausing or requesting a hint) running concurrently with `settleVictory()` must NEVER upsert the solved session back into `active_sessions` after `recordCompletion()` deletes the slot.
2. **Failed new-game generation preserves existing save:** Calling `launch(PlayLaunchIntent.NewGame(...))` when `engine.generatePuzzle(...)` returns `EngineResult.Error` must leave the player's previous saved normal session for that variant intact in Room (not prematurely archived and deleted).
3. **Backgrounding during puzzle generation:** If the player backgrounds the app while `loading == true` and Rust finishes generating the puzzle in the background, the game must load in `paused = true` state with `MonotonicGameClock` stopped at `0` (not ticking invisibly while backgrounded).
4. **Screen rotation & Back exit lifecycle:** Rotating the device must NOT pause the game or flush to Room; pressing Back must flush once (not twice) without flashing the pause overlay.
5. **Snackbar & Haptic independence + live haptics toggle:** Showing a 4-second Snackbar must NEVER delay or drop haptic cues, and toggling `hapticsEnabled` in Preferences must take effect immediately on an open `PlayScreen` without capturing a stale first-frame `LocalNineGridHaptics`.

---

### Task 1: `GameReducer` Invariants, Dead `Tick` Removal & `HintFormatter` Target Overlay

**Files:**
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/play/model/GameState.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/play/model/GameReducer.kt`
- Modify: `android/core/model/src/main/kotlin/dev/ninegrid/sudoku/core/model/HintFormatter.kt`
- Test: `android/app/src/test/kotlin/dev/ninegrid/sudoku/feature/play/model/GameReducerTest.kt`
- Test: `android/core/model/src/test/kotlin/dev/ninegrid/sudoku/core/model/HintFormatterTest.kt`

**Interfaces:**
- Removes: `GameAction.Tick` (unused legacy action).
- Produces:
  - `GameReducer.reduce(state, action)` invariants:
    - `Undo` and `Redo` return `state` (`===`) while `state.paused == true`.
    - `TapCellWithLock` on an already-selected given cell returns `state` (`===`); on another given cell updates `selectedCell` only without mutating `values`/`notes`/`history`.
    - `ToggleAllNotes` returns `state` (`===`) without mutating `history`/`future` when `nextNotes == state.notes`.
    - `SetHint` does not increment `hintsUsed` for `HintKind.AlreadySolved` or when `state.activeHint == action.detail`.
  - `HintFormatter.buildHintOverlay(detail)`:
    - `HintKind.RevealCell` -> `BoardOverlaySpec(highlightCells = mapOf(detail.targetCell to CellHighlightTone.Target))`.
    - `HintKind.LogicalPlacement` -> always returns a `BoardOverlaySpec` with `detail.targetCell` mapped to `CellHighlightTone.Target` (even when `focusCells`, `eliminations`, and `links` are empty).

- [ ] **Step 1: Write failing tests in `GameReducerTest.kt` and `HintFormatterTest.kt`**

In `GameReducerTest.kt`, add tests asserting:
- `undo and redo are blocked while paused`
- `toggleAllNotes is a no-op when candidate masks are unchanged and preserves redo stack`
- `tapCellWithLock on a given cell only updates selection and leaves values, notes, and history untouched`
- `setHint does not increment hintsUsed for AlreadySolved or repeated identical hint`

In `HintFormatterTest.kt`, add tests asserting:
- `buildHintOverlay highlights targetCell for RevealCell`
- `buildHintOverlay highlights targetCell for LogicalPlacement even when focusCells, eliminations, and links are empty`

- [ ] **Step 2: Run targeted tests to verify failure**

Run: `cd android && ./gradlew :core:model:test :app:testDebugUnitTest --tests "*GameReducerTest*" --tests "*HintFormatterTest*" --console=plain`
Expected: FAIL.

- [ ] **Step 3: Implement `GameState`, `GameReducer`, and `HintFormatter` fixes**

- Delete `GameAction.Tick` from `GameState.kt` and its branch in `GameReducer.kt`.
- Add `|| state.paused` guard to `applyUndo` and `applyRedo`.
- In `TapCellWithLock`, return `state` directly if `action.cell == state.selectedCell && puzzle?.givens?.getOrNull(action.cell) != 0`; otherwise select and apply digit only for editable cells.
- In `applyToggleAllNotes`, return `state` when `nextNotes == state.notes`.
- In `SetHint`, increment `hintsUsed` only when `action.detail !is HintKind.AlreadySolved && action.detail != state.activeHint`.
- Update `HintFormatter.buildHintOverlay` to handle `HintKind.RevealCell` and non-empty `LogicalPlacement` target highlights.

- [ ] **Step 4: Run Spotless and tests**

Run: `cd android && ./gradlew spotlessApply spotlessCheck :core:model:test testDebugUnitTest --console=plain`
Expected: PASS.

- [ ] **Step 5: Commit**

Commit (`fix(play,core-model): enforce GameReducer pause/no-op invariants and complete hint overlays`).

---

### Task 2: Serialized `SessionPersistenceCoordinator` & `SessionRepository` Cache Eviction

**Files:**
- Modify: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/repository/SessionRepository.kt`
- Modify: `android/core/data/src/main/kotlin/dev/ninegrid/sudoku/core/data/repository/RecordsRepository.kt`
- Create: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/play/SessionPersistenceCoordinator.kt`
- Test: `android/app/src/test/kotlin/dev/ninegrid/sudoku/feature/play/SessionPersistenceCoordinatorTest.kt`

**Interfaces:**
- Consumes: `SessionRepository`, `RecordsRepository`, `@ApplicationScope CoroutineScope`.
- Produces:
  - `SessionRepository.evictEncodedPuzzleCache(slotKey: String)` (called when a slot is deleted/settled so stale `Puzzle` JSON entries are freed).
  - `SessionPersistenceCoordinator`:
    - `fun scheduleDebouncedSave(snapshot: SavedSession, delayMs: Long = 350L)`
    - `fun flushNow(snapshot: SavedSession)`
    - `fun settleVictory(variant: VariantKind, difficulty: Difficulty, seconds: Int, seed: Long, mistakes: Int, hintsUsed: Int, isDaily: Boolean, dateStr: String, nowMillis: Long)`
    - `suspend fun archiveAndClearSession(session: SavedSession, dateStr: String, nowMillis: Long)` (records abandoned match if progressed AND clears the slot — including `"daily"` when `session.isDaily` is true)
    - `suspend fun archiveOverwrittenNormalVariant(variant: VariantKind, nowMillis: Long)` (serialized under the same mutex)
    - `fun cancelPendingDebounce()`

- [ ] **Step 1: Write failing concurrency & ordering tests in `SessionPersistenceCoordinatorTest.kt`**

Write unit tests covering:
- `debounced save superseded by settleVictory never resurrects cleared session slot`
- `in-flight flushNow followed immediately by settleVictory executes strictly in FIFO order leaving slot empty`
- `archiveAndClearSession on a progressed Daily session records Abandoned with original date and clears daily slot`
- `cancelPendingDebounce aborts un-fired debounced save`

- [ ] **Step 2: Run test to verify failure**

Run: `cd android && ./gradlew :app:testDebugUnitTest --tests "*SessionPersistenceCoordinatorTest*" --console=plain`
Expected: FAIL (`SessionPersistenceCoordinator` does not exist yet).

- [ ] **Step 3: Implement `SessionPersistenceCoordinator` and `SessionRepository.evictEncodedPuzzleCache`**

- Add `fun evictEncodedPuzzleCache(slotKey: String)` to `SessionRepository`.
- Implement `SessionPersistenceCoordinator` backed by a single `Mutex` (`ioMutex`), a monotonic `writeEpoch: AtomicLong`, and `@ApplicationScope persistenceScope`:
  - `scheduleDebouncedSave` captures `epoch = writeEpoch.incrementAndGet()`, delays `delayMs`, then acquires `ioMutex` and writes only if `writeEpoch.get() == epoch`.
  - `flushNow` cancels `debounceJob`, captures `epoch = writeEpoch.incrementAndGet()`, and launches on `persistenceScope` acquiring `ioMutex` and writing only if `writeEpoch.get() == epoch`.
  - `settleVictory` cancels `debounceJob`, increments `writeEpoch`, and launches on `persistenceScope` acquiring `ioMutex` to call `recordsRepository.recordCompletion(...)` + `sessionRepository.evictEncodedPuzzleCache(slotKey)`.
  - `archiveAndClearSession` and `archiveOverwrittenNormalVariant` cancel `debounceJob`, increment `writeEpoch`, and execute inside `ioMutex.withLock`.

- [ ] **Step 4: Run Spotless and tests**

Run: `cd android && ./gradlew spotlessApply spotlessCheck :core:model:test testDebugUnitTest --console=plain`
Expected: PASS.

- [ ] **Step 5: Commit**

Commit (`refactor(play): extract mutex-serialized SessionPersistenceCoordinator to eliminate save/settle races`).

---

### Task 3: Drift-Free `MonotonicGameClock` & `PlayViewModel` Decomposition

**Files:**
- Create: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/play/MonotonicGameClock.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/play/PlayViewModel.kt`
- Test: `android/app/src/test/kotlin/dev/ninegrid/sudoku/feature/play/MonotonicGameClockTest.kt`
- Test: `android/app/src/test/kotlin/dev/ninegrid/sudoku/feature/play/PlayViewModelTest.kt`

**Interfaces:**
- Consumes: `SessionPersistenceCoordinator` from Task 2, `kotlin.time.TimeSource`.
- Produces:
  - `MonotonicGameClock(timeSource: TimeSource = TimeSource.Monotonic)`:
    - `val elapsedSeconds: StateFlow<Int>`
    - `fun reset(initialSeconds: Int)`
    - `fun start(scope: CoroutineScope)`
    - `fun pause(): Int` (banks sub-second elapsed duration and returns current whole seconds)
    - `fun currentSeconds(): Int`
  - `PlayViewModel`:
    - Splits `events` into `val hapticEvents: SharedFlow<HapticCue>` (DROP_OLDEST, never blocked by Snackbar) and `val messages: Flow<String>` (`Channel.BUFFERED`).
    - Adds `fun onAppForegrounded()` paired with `fun onAppBackgrounded()`.
    - Preserves existing saved variant session if `engine.generatePuzzle` returns `EngineResult.Error`.
    - Loads paused (`paused = true`, clock stopped) if generation finishes while `isAppInBackground == true`.
    - Emits `HapticCue.Tick` without DB write on pure selection change (e.g., tapping a given cell with digit lock active).
    - Recomputes conflicts only when `values` changed or `conflictHighlightEnabled` changed.
    - Settles an already-solved restored session cleanly when `status == GameStatus.Won` and not recovered from `wasWon`.
    - Cancels pending generation, prefetch, debounce, and clock in `onCleared()`.

- [ ] **Step 1: Write failing tests in `MonotonicGameClockTest.kt` and `PlayViewModelTest.kt`**

In `MonotonicGameClockTest.kt`:
- Test sub-second accumulation across 3 pause/resume cycles (`400ms + 400ms + 400ms` -> `1s`, not `0s`).
- Test `reset(initialSeconds)` sets initial offset and stops any prior loop.
- Test drift-free progression over 60 seconds using `TestTimeSource`.

In `PlayViewModelTest.kt`:
- Test `backgrounding during puzzle generation loads paused with clock frozen at 0`.
- Test `failed NewGame generation preserves existing saved variant session untouched`.
- Test `tapping a given cell with digit lock active emits Tick haptic and triggers zero Room writes`.
- Test `hapticEvents and messages flow independently without blocking each other`.
- Test `onCleared cancels pending Rust generation and prefetch`.
- Test `abandoning a Daily session via onConfirmNewGame clears the daily slot so Home no longer reports daily in progress`.

- [ ] **Step 2: Run targeted tests to verify failure**

Run: `cd android && ./gradlew :app:testDebugUnitTest --tests "*MonotonicGameClockTest*" --tests "*PlayViewModelTest*" --console=plain`
Expected: FAIL.

- [ ] **Step 3: Implement `MonotonicGameClock` and refactor `PlayViewModel`**

- Implement `MonotonicGameClock` using `TimeSource.Mark` (`markNow().elapsedNow()`) accumulating `accumulatedDuration: Duration` across pause/resume cycles, ticking smoothly at the next whole-second boundary (`1_000L - (totalMillis % 1_000L)`).
- Refactor `PlayViewModel` to delegate persistence to `SessionPersistenceCoordinator` and timing to `MonotonicGameClock`, split `hapticEvents` / `messages`, enforce `requestSeq` checks before all post-suspend mutations, archive overwritten normal saves ONLY after `EngineResult.Success`, respect `isAppInBackground` in `applyLoadedGame`, and clean up in `onCleared()`.
- Temporarily keep `PlayScreen.kt` compiling cleanly against the split `hapticEvents`/`messages` streams (full `PlayScreen` lifecycle/layout refactor lands in Task 4 — or update the two `LaunchedEffect` collectors in `PlayScreen.kt` here so every commit compiles and stays green!).

- [ ] **Step 4: Run Spotless and full test suite**

Run: `cd android && ./gradlew spotlessApply spotlessCheck :core:model:test testDebugUnitTest --console=plain`
Expected: PASS.

- [ ] **Step 5: Commit**

Commit (`refactor(play): add MonotonicGameClock, split event channels, and harden PlayViewModel lifecycle`).

---

### Task 4: `PlayScreen` Lifecycle/Responsive Layout, `PlaySheets` Typography/Scroll & Control Accessibility

**Files:**
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/play/PlayScreen.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/play/components/PlayTopBar.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/play/components/PlayControls.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/play/components/PlaySheets.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/play/components/HintBar.kt`

**Interfaces:**
- Updates `PlayTopBar` to accept `clockContent: @Composable () -> Unit` instead of leaking `StateFlow<Int>` into a presentation composable (keeping per-second recomposition isolated to the single clock leaf inside `PlayScreen`).

- [ ] **Step 1: Refactor `PlayScreen.kt` lifecycle, event collection, and responsive board sizing**

- Replace `DisposableEffect` + `LifecycleEventObserver` with:
  - `LifecycleEventEffect(Lifecycle.Event.ON_PAUSE)` checking `activity?.isChangingConfigurations != true` -> `viewModel.onAppBackgrounded()`
  - `LifecycleEventEffect(Lifecycle.Event.ON_RESUME)` -> `viewModel.onAppForegrounded()`
  - `DisposableEffect(Unit)` `onDispose`: call `viewModel.onExitPlay()` only when `activity?.isChangingConfigurations != true`. Make `PlayViewModel.onExitPlay()` idempotent (`flushedOnExit` guard reset on any edit/launch/resume) so tapping Back freezes the clock immediately during the pop animation without triggering a second Room flush in `onDispose`, while Predictive Back still flushes cleanly in `onDispose`.
- Collect `viewModel.hapticEvents` and `viewModel.messages` in separate `LaunchedEffect(viewModel)` blocks, reading `val latestHaptics by rememberUpdatedState(LocalNineGridHaptics.current)` so live haptics preference toggles apply immediately.
- Use `rememberSaveable` for `showInfoSheet`.
- Remove unused `safeDrawingPadding` import.
- Hide `hintOverlay` and `wrongHintCells` while `paused == true` (`if (paused) null else hintOverlay`, `if (paused) emptySet() else wrongHintCells`).
- Fix landscape clipping in wide mode (`maxWidth >= 600.dp`): size `PlayBoardSection` to `minOf(maxHeight, maxWidth * 0.52f, 480.dp)` and give `PlayControlsSection` `.verticalScroll(rememberScrollState())`.
- Fix compact portrait clipping: constrain `PlayBoardSection` max size against available height (`minOf(maxWidth, 460.dp, (maxHeight - 200.dp).coerceAtLeast(220.dp))`).
- Emit user snackbar feedback on seed copy when `Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU` (avoiding double toast on Android 13+ system clipboard sheet).

- [ ] **Step 2: Fix `PlaySheets.kt`, `PlayTopBar.kt`, `PlayControls.kt`, and `HintBar.kt`**

- **`PlaySheets.kt`:**
  - Fix `VictoryStat` typography bug: replace `MaterialTheme.typography.titleLarge.merge(MonoTabularStyle)` with `MaterialTheme.typography.titleLarge.copy(fontFamily = FontFamily.Monospace, fontFeatureSettings = "tnum")` so victory stats stay `19.sp` instead of shrinking to `13.sp`.
  - Add `.verticalScroll(rememberScrollState())` to both `GameInfoBottomSheet` and `VictoryBottomSheet` so landscape phones never clip CTAs.
- **`PlayTopBar.kt`:**
  - Replace `elapsedSecondsFlow: StateFlow<Int>` parameter with `clockContent: @Composable () -> Unit`.
  - Ensure info pill and clock/pause pill have `heightIn(min = 40.dp)` and explicit `Role.Button` semantics.
- **`PlayControls.kt`:**
  - Fix `ActionChipButton` double TalkBack announcement (`Icon(contentDescription = null)`) and add merged `Role.Button` + `selected`/`stateDescription` semantics.
  - Fix `NumpadDigitKey` high-`fontScale` clipping (`.heightIn(min = 54.dp).padding(vertical = 4.dp)` instead of rigid `.height(54.dp)`) and add merged `Role.Button` + descriptive `contentDescription` + `onClickLabel` / `onLongClickLabel`.
- **`HintBar.kt`:**
  - Remove `.size(32.dp)` shrink on close `IconButton` so it preserves Material 3's 48dp accessible touch target.

- [ ] **Step 3: Run full Android verification gate**

Run: `cd android && ./gradlew spotlessApply spotlessCheck lintDebug :core:model:test testDebugUnitTest :app:assembleDebug --console=plain`
Expected: `BUILD SUCCESSFUL` — 0 Spotless violations, 0 Android Lint errors, all unit tests passing, and debug APK builds cleanly.

- [ ] **Step 4: Commit**

Commit (`fix(play): harden lifecycle rotation handling, responsive board layout, victory typography, and controls a11y`).
