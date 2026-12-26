# Android Refactor Batch 3: `core:ui` Design System, Local Vector Icons, `SudokuBoard` Architecture & Home Modernization

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the Paper & Ink Material 3 design system in `:core:ui`, eliminate the ~15MB `material-icons-extended` dependency via 15 local Vector Drawables, decompose and harden `SudokuBoard` (zero blank frame 1, px-clamped `fontScale`, concave Killer corners, keyboard navigation), extract reusable UI primitives, and modernize `HomeScreen` / sheets to reuse `SudokuBoard` and shared primitives.

**Architecture:** `:core:ui` becomes the single source of truth for Paper & Ink tokens (WCAG AA-verified palette, static M3 `ColorScheme`s with full `surfaceContainer*` hierarchy, `PaperInkShapes`, `TextStyle.tabularMono()`, `NineGridIcons`), hardware-backed `LocalHapticFeedback`, `ShareCompat` seed sharing, and shared UI primitives (`NineGridBottomSheet`, `NineGridCard`, `NineGridFilterPill`, `NineGridPrimaryButton`/`SecondaryButton`, `NineGridSubpageScaffold`, `NineGridEmptyState`, `SeedShareActions`). `SudokuBoard` splits cleanly into pure geometry (`BoardGeometryLayout`), px-bounded glyph caching (`BoardGlyphAtlas`), cached Canvas rendering (`SudokuBoardRenderer`), and a lean public Composable using `drawWithCache` so frame 1 is never blank.

**Tech Stack:** Kotlin 2.3.21, Jetpack Compose + Material 3 (BOM `2026.12.00`), `material-icons-core` + Android Vector Drawables, `androidx.core:core-ktx` (`ShareCompat`), JUnit 4, Spotless (`ktlint 1.8.0` + `compose-rules 0.5.6`), Android Lint.

**Spec:** Approved user direction from the Android architectural audit (Batch 3 of 4 on `main`; pure Simplified Chinese UI strings; 6-module consolidated layout; replace `material-icons-extended` with local Vector Drawables).

## Global Constraints

- **Work directly on `main`** with small, focused, logically grouped commits (no `phase*` commit messages).
- **Pure Simplified Chinese UI strings** — do not introduce `strings.xml` i18n extraction.
- **Do NOT alter `crates/sudoku-ffi/src/lib.rs` public UniFFI ABI** or generated UniFFI bindings.
- **Keep scope focused on `:core:ui`, icon migration across `:app`, `HomeScreen` + Home/Play sheets** — deep behavioral/state refactors of `Archive`, `Records`, and `Academy` screens are reserved for Batch 4 (only swap their extended icon imports cleanly in Task 1 so `material-icons-extended` can be removed immediately).
- **Code style:** logical blank lines, clear KDoc headers on public types/functions, and concise why-comments on non-obvious invariants.
- **Quality gate:** every commit must pass `./gradlew spotlessCheck :core:model:test testDebugUnitTest`; final batch gate adds `./gradlew lintDebug :app:assembleDebug` with zero `rememberModalBottomSheetState` deprecation warnings.

## Review Focus

1. **High `fontScale` (1.5x–2.0x) on `SudokuBoard`:** Board digits, 3×3 pencil notes, and Killer sum badges must be clamped in pixels against `cellPx` so they never overflow or collide across cell/sub-cell boundaries at any system font scale.
2. **Killer Sudoku concave cage corners (L/T/Z shapes):** Dashed inset borders must connect cleanly across concave interior corners without broken `inset`-wide gaps or bleeding into non-member cells.
3. **Dark Mode cold launch & WCAG AA contrast:** Cold-starting in Dark Mode must render `#14161A` immediately via `values-night/themes.xml` (no warm-white `#F5F0E6` flash), and muted/gold/ink-on-surface pairs must meet WCAG AA (`>= 4.5:1`) in both light and dark themes.
4. **Frame-1 rendering & scrollable host ergonomics on `SudokuBoard`:** `SudokuBoard` must render on Frame 1 via `drawWithCache` (zero blank initial frame from `boardSizePx == 0`) and must respect parent vertical scrolling while allowing crisp tap selection and hardware keyboard arrow navigation.
5. **Bottom sheet rotation preservation & landscape scrolling:** Rotating the device while `LaunchConfigBottomSheet` or `PreferencesBottomSheet` is open must preserve visibility and draft selections via `rememberSaveable`, and every `NineGridBottomSheet` must scroll cleanly on short landscape phones without clipping primary CTAs.

---

### Task 1: Paper & Ink Design System Completion, Dark Launch Theme & `NineGridIcons` Replacing `material-icons-extended`

**Files:**
- Modify: `android/gradle/libs.versions.toml`
- Modify: `android/core/ui/build.gradle.kts`
- Modify: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/theme/PaperInkColors.kt`
- Modify: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/theme/NineGridTheme.kt`
- Modify: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/theme/PaperInkTypography.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/theme/PaperInkShapes.kt`
- Create: `android/app/src/main/res/values-night/themes.xml`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/icons/NineGridIcons.kt`
- Create: 15 Vector Drawables under `android/core/ui/src/main/res/drawable/` (`ic_undo.xml`, `ic_redo.xml`, `ic_backspace.xml`, `ic_auto_fix.xml`, `ic_lightbulb.xml`, `ic_pause.xml`, `ic_star_outline.xml`, `ic_content_copy.xml`, `ic_content_paste.xml`, `ic_trophy.xml`, `ic_error_outline.xml`, `ic_tag.xml`, `ic_delete_outline.xml`, `ic_replay.xml`, `ic_history.xml`)
- Modify: `PlayControls.kt`, `PlayTopBar.kt`, `PlaySheets.kt`, `HintBar.kt`, `LaunchConfigSheet.kt`, `ArchiveScreen.kt`, `LessonDetailScreen.kt` (replace extended icon usages with `NineGridIcons` + `painterResource`, and `ExpandLess`/`ExpandMore` with core `KeyboardArrowUp`/`KeyboardArrowDown`)
- Test: `android/core/ui/src/test/kotlin/dev/ninegrid/sudoku/core/ui/theme/PaperInkContrastTest.kt`

**Interfaces:**
- Produces:
  - `PaperInkColors.onInkPrimary: Color` (`0xFFFFFDF8` light / `0xFF14161A` dark) + WCAG AA-adjusted `inkMuted` (light `0xFF636973`, dark `0xFF8B93A1`) and light `accentGold` (`0xFF94640E`).
  - `PaperInkShapes: Shapes` wired into `NineGridTheme`'s `MaterialTheme(shapes = PaperInkShapes)`.
  - Pre-allocated `LightMaterialColorScheme` / `DarkMaterialColorScheme` populating full M3 `surfaceContainer*`, `tertiaryContainer`, `errorContainer`, `inverseSurface`, `scrim`.
  - `fun TextStyle.tabularMono(): TextStyle`.
  - `object NineGridIcons` exposing `@DrawableRes` constants for all 15 previously-extended icons.

- [ ] **Step 1: Write failing WCAG AA contrast unit test in `PaperInkContrastTest.kt`**

Assert `contrastRatio(fg, bg) >= 4.5` for both `LightPaperInkColors` and `DarkPaperInkColors` across:
- `inkPrimary`, `inkSecondary`, `inkMuted`, `accentPrimary`, `accentGold`, `accentCrimson`, `accentJade` on `bgCanvas` and `bgSurface`;
- `onInkPrimary` on `inkPrimary`.

- [ ] **Step 2: Run targeted test to verify failure**

Run: `cd android && ./gradlew :core:ui:testDebugUnitTest --tests "*PaperInkContrastTest*" --console=plain`
Expected: FAIL (light `inkMuted` ~2.9:1, dark `inkMuted` ~3.6:1, light `accentGold` ~4.1:1, and `onInkPrimary` missing).

- [ ] **Step 3: Implement Paper & Ink theme updates, `values-night/themes.xml`, and `NineGridIcons`**

- Update `PaperInkColors.kt` (`onInkPrimary` + AA-compliant `inkMuted` and `accentGold`).
- Create `PaperInkShapes.kt` and add `TextStyle.tabularMono()` to `PaperInkTypography.kt`.
- Refactor `NineGridTheme.kt` to use top-level cached `LightMaterialColorScheme` / `DarkMaterialColorScheme` with full M3 container tokens and `shapes = PaperInkShapes`.
- Create `android/app/src/main/res/values-night/themes.xml` with `android:windowBackground` `#FF14161A`.
- Add the 15 crisp 24dp Material Rounded Vector Drawables (`android:autoMirrored="true"` on `ic_undo`, `ic_redo`, `ic_backspace`) and `NineGridIcons.kt`.
- Replace `androidx-compose-material-icons-extended` with BOM-managed `androidx-compose-material-icons-core` in `libs.versions.toml` and `core/ui/build.gradle.kts`, and migrate the 7 screen/component files to `NineGridIcons` + `painterResource(...)`.

- [ ] **Step 4: Run Spotless and tests**

Run: `cd android && ./gradlew spotlessApply spotlessCheck :core:ui:testDebugUnitTest :core:model:test testDebugUnitTest --console=plain`
Expected: PASS; `grep -rn "material-icons-extended" android/` returns empty.

- [ ] **Step 5: Commit**

Commit (`refactor(core-ui): complete M3 Paper & Ink tokens, dark launch theme, and replace material-icons-extended with local vectors`).

---

### Task 2: `SudokuBoard` Decomposition, Frame-1 `drawWithCache`, High-`fontScale` Clamping, Concave Killer Corners & Keyboard Navigation

**Files:**
- Modify: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/board/BoardGeometryLayout.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/board/BoardGlyphAtlas.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/board/SudokuBoardRenderer.kt`
- Modify: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/board/SudokuBoard.kt`
- Test: `android/core/ui/src/test/kotlin/dev/ninegrid/sudoku/core/ui/board/BoardGeometryLayoutTest.kt`

**Interfaces:**
- Produces in `BoardGeometryLayout`:
  - `data class CellPerimeter(val top: Boolean, val right: Boolean, val bottom: Boolean, val left: Boolean, val concaveTopLeft: Boolean = false, val concaveTopRight: Boolean = false, val concaveBottomLeft: Boolean = false, val concaveBottomRight: Boolean = false)`
  - `data class BoardFontSizesSp(val digitSp: Float, val noteSp: Float, val killerSumSp: Float)`
  - `fun computeBoardFontSizesSp(cellPx: Float, density: Float, fontScale: Float): BoardFontSizesSp` (clamps target sizes in pixels first so `fontSp * density * fontScale` never overflows cell/sub-cell bounds even at `fontScale = 2.0f`)
  - `fun moveCellSelection(currentCell: Int?, deltaRow: Int, deltaCol: Int): Int` (clamps to `0..8` row/col; defaults to cell `0` when `currentCell == null`)
- Preserves public `SudokuBoard(...)` signature cleanly (100% source-compatible with `PlayScreen`, `LessonDetailScreen`, and previews) while upgrading internals:
  - Renders via `drawWithCache` (zero `boardSizePx == 0` blank Frame 1, zero `onSizeChanged` extra recomposition).
  - Allocates `valuesArray` only when `variant == VariantKind.Killer && !readOnly && cages.isNotEmpty()`, uses static `BoxDividerIndices = intArrayOf(3, 6)` instead of per-frame `listOf(3, 6)`.
  - Draws concave corner stub ticks inside `buildKillerCagePath` so L/T/Z cages form continuous dashed enclosures.
  - Respects `change.isConsumed` in pointer scrubbing and consumes drag changes only when scrubbing across cells.
  - Supports hardware keyboard D-pad / arrow-key cell navigation via `onPreviewKeyEvent` + `focusable()` when `!readOnly`, and enriched TalkBack `contentDescription` / `stateDescription` (given vs user, notes count, conflict state).

- [ ] **Step 1: Write failing geometry, font-clamp, and keyboard-navigation tests in `BoardGeometryLayoutTest.kt`**

Add unit tests asserting:
- `killerCageBorders` flags `concaveBottomRight = true` on cell `0` of L-shaped cage `[0, 1, 9]` (cells `0`, `1`, `9` in cage; diagonal `10` outside cage) and `false` on a full 2×2 square cage `[0, 1, 9, 10]`.
- `computeBoardFontSizesSp(cellPx = 99f, density = 3f, fontScale = 2.0f)` produces rendered pixel heights (`sp * density * fontScale`) strictly `<= cellPx * 0.68f` for digits and `<= cellPx * 0.28f` for notes (never overflowing a `33px` sub-cell).
- `moveCellSelection` clamps cleanly at top/bottom/left/right board edges and initializes to `0` when `currentCell == null`.

- [ ] **Step 2: Run targeted test to verify failure**

Run: `cd android && ./gradlew :core:ui:testDebugUnitTest --tests "*BoardGeometryLayoutTest*" --console=plain`
Expected: FAIL (missing `concave*` flags, `computeBoardFontSizesSp`, and `moveCellSelection`).

- [ ] **Step 3: Implement `BoardGeometryLayout` enhancements and decompose `SudokuBoard` into `BoardGlyphAtlas.kt`, `SudokuBoardRenderer.kt`, and `SudokuBoard.kt`**

- Implement `concave*` corner detection, `computeBoardFontSizesSp`, and `moveCellSelection` in `BoardGeometryLayout.kt`.
- Extract `BoardGlyphAtlas.kt` using `computeBoardFontSizesSp` and pre-allocated `Stroke`s.
- Extract `SudokuBoardRenderer.kt` with concave-corner Killer path stubs, static `BoxDividerIndices`, and cached `Path` builders.
- Refactor `SudokuBoard.kt` to use `Modifier.drawWithCache` (zero blank Frame 1), conditional `valuesArray`, `change.isConsumed`-safe pointer scrubbing, hardware keyboard arrow navigation (`focusable()` + `onPreviewKeyEvent`), and enriched TalkBack semantics.

- [ ] **Step 4: Run Spotless and full test suite**

Run: `cd android && ./gradlew spotlessApply spotlessCheck :core:ui:testDebugUnitTest :core:model:test testDebugUnitTest --console=plain`
Expected: PASS.

- [ ] **Step 5: Commit**

Commit (`refactor(core-ui): decompose SudokuBoard with drawWithCache, px-clamped fontScale, concave Killer paths, and keyboard nav`).

---

### Task 3: Shared `core:ui` Primitives, `LocalHapticFeedback` Migration & `ShareCompat` Seed Sharing

**Files:**
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/components/NineGridBottomSheet.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/components/NineGridCard.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/components/NineGridFilterPill.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/components/NineGridButtons.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/components/NineGridSubpageScaffold.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/components/NineGridEmptyState.kt`
- Create: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/components/SeedShareActions.kt`
- Modify: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/haptics/NineGridHaptics.kt`
- Modify: `android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/components/SeedShareHelper.kt`

**Interfaces:**
- Produces:
  - `NineGridBottomSheet(onDismissRequest: () -> Unit, modifier: Modifier = Modifier, scrollable: Boolean = true, content: @Composable ColumnScope.() -> Unit)` — uses non-deprecated Material 3 sheet state API (eliminating `rememberModalBottomSheetState` warnings), consistent `bgSurface` container, optional `verticalScroll`, and `20.dp` horizontal / `28.dp` bottom padding.
  - `NineGridCard(modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, contentPadding: PaddingValues = PaddingValues(16.dp), content: @Composable ColumnScope.() -> Unit)`.
  - `NineGridFilterPill(label: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier, showDot: Boolean = false, dotColor: Color? = null, role: Role = Role.Tab)`.
  - `NineGridPrimaryButton(title: String, onClick: () -> Unit, modifier: Modifier = Modifier, subtitle: String? = null, trailingIcon: ImageVector? = Icons.AutoMirrored.Rounded.ArrowForward, enabled: Boolean = true)` & `NineGridSecondaryButton(...)` using `colors.onInkPrimary` and `heightIn(min = 48.dp)`.
  - `NineGridSubpageScaffold(title: String, onBack: () -> Unit, modifier: Modifier = Modifier, subtitle: String? = null, actions: @Composable RowScope.() -> Unit = {}, snackbarHostState: SnackbarHostState? = null, content: @Composable (PaddingValues) -> Unit)`.
  - `NineGridEmptyState(icon: Painter, title: String, subtitle: String, modifier: Modifier = Modifier)`.
  - `SeedShareActions(onCopy: () -> Unit, onShare: () -> Unit, modifier: Modifier = Modifier, compact: Boolean = false)`.
- Updates:
  - `NineGridHaptics.kt`: migrates implementation from raw `LocalView` + `Build.VERSION` branching to Compose `LocalHapticFeedback.current` (`HapticFeedbackType.SegmentTick`, `HapticFeedbackType.VirtualKey`/`ContextClick`, `HapticFeedbackType.Reject`, `HapticFeedbackType.Confirm`), preserving the exact `NineGridHaptics` interface.
  - `SeedShareHelper.kt`: migrates `shareSeed` to `ShareCompat.IntentBuilder(context)` and only adds `FLAG_ACTIVITY_NEW_TASK` when `context !is Activity`.

- [ ] **Step 1: Implement the 7 shared `core:ui` primitives**

Create `NineGridBottomSheet.kt`, `NineGridCard.kt`, `NineGridFilterPill.kt`, `NineGridButtons.kt`, `NineGridSubpageScaffold.kt`, `NineGridEmptyState.kt`, and `SeedShareActions.kt` following Paper & Ink tokens, `PaperInkShapes`, and TalkBack accessibility (`Role`, merged semantics, >= 48dp touch targets where interactive).

- [ ] **Step 2: Migrate `NineGridHaptics.kt` to `LocalHapticFeedback` and `SeedShareHelper.kt` to `ShareCompat`**

Verify exact `HapticFeedbackType` constants available in Compose BOM `2026.12.00` so all 4 tactile intensities (`tick`, `click`, `reject`, `confirm`) map cleanly with zero deprecations.

- [ ] **Step 3: Run Spotless and tests**

Run: `cd android && ./gradlew spotlessApply spotlessCheck :core:ui:compileDebugKotlin :core:ui:lintDebug :core:ui:testDebugUnitTest --console=plain`
Expected: PASS with 0 warnings in `:core:ui`.

- [ ] **Step 4: Commit**

Commit (`feat(core-ui): add shared Paper & Ink UI primitives and modernize haptics and ShareCompat`).

---

### Task 4: Modernize `HomeScreen`, Home Sheets & `PlaySheets` onto Shared Primitives & `SudokuBoard`

**Files:**
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/home/HomeScreen.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/home/components/LaunchConfigSheet.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/home/components/PreferencesSheet.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/play/components/PlaySheets.kt`
- Modify: `android/app/src/main/kotlin/dev/ninegrid/sudoku/feature/archive/components/BookmarkNoteSheet.kt` (adopt `NineGridBottomSheet` so zero raw `ModalBottomSheet` deprecation sites remain)

**Interfaces:**
- Consumes from Tasks 1–3: `SudokuBoard`, `NineGridBottomSheet`, `NineGridFilterPill`, `NineGridPrimaryButton`, `NineGridSecondaryButton`, `SeedShareActions`, `TextStyle.tabularMono()`, `PaperInkColors.onInkPrimary`.

- [ ] **Step 1: Refactor `HomeScreen.kt`**

- Delete the ~160-line duplicate `HeroDecorativeBoard` and `HeroBoardGlyphs` Canvas implementation; replace with a ~20-line wrapper calling `SudokuBoard` (`VariantKind.Classic`, `givens = HERO_GIVENS`, `values = VariantMetaCatalog.SAMPLE_CLASSIC_BOARD`, `selectedCell = activeCell`, `onSelectCell = { activeCell = it }`) tilted at `-4.5°` with subtle elevation.
- Replace local `PrimaryInkButton` and `SecondaryPaperButton` with `NineGridPrimaryButton` and `NineGridSecondaryButton`.
- Switch `showLaunchSheet` and `showPreferences` to `rememberSaveable`.
- Ensure `EditorialMenuRow` has `heightIn(min = 48.dp)` and merged `Role.Button` semantics.

- [ ] **Step 2: Refactor `LaunchConfigSheet.kt`, `PreferencesSheet.kt`, `PlaySheets.kt`, and `BookmarkNoteSheet.kt`**

- **`LaunchConfigSheet.kt`:** Wrap in `NineGridBottomSheet`; use `rememberSaveable` for `selectedVariant`, `selectedDifficulty`, `showSeedInput`, and `seedDraft`; use `NineGridFilterPill` for the 5-variant strip and `NineGridPrimaryButton` for the launch CTA.
- **`PreferencesSheet.kt`:** Wrap in `NineGridBottomSheet`; convert `PreferenceToggleRow` to full-row `Modifier.toggleable(value = checked, role = Role.Switch, onValueChange = onCheckedChange)` with `Switch(checked = checked, onCheckedChange = null)` for accessible TalkBack switch announcements.
- **`PlaySheets.kt`:** Wrap `GameInfoBottomSheet` and `VictoryBottomSheet` in `NineGridBottomSheet`, replace duplicate copy/share button rows with `SeedShareActions`, and replace inline `copy(fontFamily = FontFamily.Monospace, fontFeatureSettings = "tnum")` with `MaterialTheme.typography.titleLarge.tabularMono()`.
- **`BookmarkNoteSheet.kt`:** Wrap in `NineGridBottomSheet` so every modal sheet in the app shares the single non-deprecated sheet implementation and scrolls cleanly in landscape.

- [ ] **Step 3: Run full Android verification gate**

Run: `cd android && ./gradlew spotlessApply spotlessCheck lintDebug :core:model:test testDebugUnitTest :app:assembleDebug --console=plain`
Expected: `BUILD SUCCESSFUL` — 0 Spotless violations, 0 Android Lint errors, 0 `rememberModalBottomSheetState` deprecation warnings, all unit tests passing, and Debug APK assembled cleanly.

- [ ] **Step 4: Commit**

Commit (`refactor(home,play): reuse SudokuBoard on Home hero and adopt shared NineGrid UI primitives across sheets`).
