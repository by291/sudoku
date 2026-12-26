# NineGrid Full Architectural Refactor Design

## 1. Intent & Why

Over multiple rapid feature iterations (5 variants, Zen Play, Techniques Academy, Daily Challenge, View Transition theme animation, Match Archive), technical debt has accumulated across both the Rust WASM engine and the React/TypeScript web app:

- **Mixed naming across the wire boundary**: Rust Serde structs mostly emit `snake_case` (`max_logic_tier`, `target_cell`, `wrong_cells`, `current_board`) while `SolveResponse` and TS-native fields use `camelCase` (`solutionCount`, `elapsedSeconds`), creating inconsistent field names throughout TypeScript and Zod schemas.
- **Legacy compatibility & dead code**: Old `moge_sudoku_*` storage keys, `moge-sudoku:` daily seed prefix, optional/default legacy `MatchRecord` fields, fake `legacy-...` IDs, unused `AUTO_FILL_NOTES` / `ActiveHint.stage` / `ModalDialog.leadingVisual` / `.section-label`, and unused WASM/client exports (`grade_puzzle`, `EngineClient.solvePuzzle`).
- **Split persistence & runtime overhead**: `theme` and `completedLessons` live in Zustand, while sessions, stats, bookmarks, daily dates, and match history live in a 593-line hand-rolled `storage.ts`. This forces `PlayView` to run synchronous `localStorage.getItem` + `JSON.parse` + Zod parsing on every 1-second timer tick (`isPuzzleBookmarked`), serialize the full 81-cell session to `localStorage` every second, and rely on a manual `bookmarkRevision` hack that drifts when bookmarks change in `ArchiveView`.
- **Inverted feature boundaries & duplication**: Four peer features import deep into `features/play/model/*`, while three features import `PlayLaunchIntent` from `features/home`. Six views duplicate the subpage header/shell scaffold and receive `theme`/`onToggleTheme` via 7-level prop drilling. Three independent implementations draw 9×9 Sudoku boards (`SudokuBoard`, 491-line `VariantBoardPreview.tsx`, and `HomeView` hero board). `PlayView.tsx` has grown to 852 lines.
- **Rust core bloat & lint debt**: `crates/sudoku-core/src/solver/logic.rs` is a 1,888-line monolith, Killer cage pruning is duplicated between `exact.rs` and `logic.rs`, `fallback.rs` re-probes up to 500 attempts on every fallback without caching, and `cargo clippy --workspace --all-targets -- -D warnings` fails with 58 errors.

This refactor performs a clean, complete structural overhaul across Rust, WASM, and Web — not incremental patches.

---

## 2. Approaches Considered

1. **Approach 1 (Chosen) — Clean 4-Layer Architecture & Maximizing Installed Libraries**
   - Strictly unidirectional frontend layering (`app/` → `features/` → `ui/` → `stores/` + `services/` + `lib/`), zero cross-feature imports.
   - All wire contracts unified to `camelCase` at the Rust Serde / `wasm-bindgen` boundary; `lib/schemas.ts` (Zod) becomes the single TypeScript type source (`z.infer`).
   - Replace `storage.ts` with Zustand `persist` stores backed by a shared Zod-validated storage adapter; leverage already-installed `@ark-ui/react` (`Clipboard`, `RadioGroup`) and add only lightweight `clsx`.
   - Modularize Rust `solver/logic`, deduplicate Killer pruning, cache fallback base puzzles, and clear all Clippy errors.
   - **Trade-off**: Zero extra Rust proc-macro/codegen toolchain; Rust `types.rs` and TS `schemas.ts` stay aligned via unit tests and WASM round-trip tests.
2. **Approach 2 — Approach 1 + `ts-rs` / `tsify` Auto-Generated TS Types**
   - Generates static TS interfaces from Rust structs during `build:wasm`, but frontend persistence still needs hand-written Zod runtime schemas, creating two parallel type definitions and extra Rust macro build coupling.
3. **Approach 3 — Full Styling & State-Machine Rewrite (Tailwind CSS + XState)**
   - High churn with negative ROI; existing Paper & Ink design tokens, View Transition theme animations, and CSS Modules specificity layering work well once duplicated primitives are consolidated.

---

## 3. Goals, Non-Goals & Anti-Goals

**Goals:**
- 100% `camelCase` field names and WASM JS function names across the Rust ↔ WASM ↔ TypeScript boundary.
- Clean-break persistence with zero legacy compatibility or migration code (new `ninegrid_*_v2` storage keys, strict non-optional schemas, `ninegrid:` daily seed prefix).
- Zero cross-feature imports (`features/*` only import from `lib/`, `stores/`, `services/`, `ui/`, and `app/routes`).
- Reactive Zustand persistence for all client state (app preferences, academy progress, bookmarks, match history, stats, daily dates, active game sessions), eliminating per-second `localStorage` reads/writes and stale cross-screen state.
- Shared UI primitives (`SubpageLayout`, `Badge`, `BookmarkButton`, `CopySeedButton`, `ModalDialog`, read-only preview mode on `SudokuBoard`) and a clean decomposition of `PlayView.tsx`.
- Modular Rust `solver/logic/` submodules, deduplicated Killer cage pruning, cached `fallback.rs`, and zero warnings under `cargo clippy --workspace --all-targets -- -D warnings`.
- Preserve all existing user-facing functionality, visual Paper & Ink aesthetic, accessibility, and full test coverage across Rust and Web.

**Non-Goals:**
- Adding new Sudoku variants, new solving techniques, or new user-facing screens.
- Switching away from CSS Modules, React Router, Ark UI, Zustand, or Zod.
- Backend / cloud sync or preserving backward compatibility with pre-refactor `localStorage` data.

**Anti-Goals:**
- Leaving compatibility shims, unused fields, or adapter layers that translate `snake_case` ↔ `camelCase` in TypeScript instead of fixing the Rust serialization boundary.
- Introducing heavy libraries where 10 lines of standard code suffice (e.g., no date library replacing `formatClock` / `formatLocalDate`).

---

## 4. Rust & WASM Architecture (`crates/`)

### 4.1 Uniform `camelCase` Serialization & WASM Exports
- **`crates/sudoku-core/src/model/types.rs`**:
  - Add `#[serde(rename_all = "camelCase")]` to `Cage`, `DifficultyReport`, `Puzzle`, `HintElimination`, `HintLink`, `Hint`.
  - Change `HintKind` attribute to `#[serde(tag = "kind", rename_all_fields = "camelCase")]` so variant tags remain PascalCase (`MistakeFound`, `AlreadySolved`, `LogicalPlacement`, `RevealCell`) while all variant struct fields serialize as `camelCase` (`wrongCells`, `primaryTechnique`, `prerequisiteTechniques`, `focusCells`, `targetCell`).
  - Wire field renames:
    - `DifficultyReport`: `maxLogicTier`, `requiresSearch`, `searchNodes` (`tier`, `score`, `backtracks` unchanged)
    - `HintLink`: `fromCell`, `fromDigit`, `toCell`, `toDigit` (`strong` unchanged)
    - `HintKind`: `wrongCells`, `primaryTechnique`, `prerequisiteTechniques`, `focusCells`, `targetCell`
- **`crates/sudoku-wasm/src/dispatch.rs` & `lib.rs`**:
  - Add `#[serde(rename_all = "camelCase")]` to `GenerateRequest`, `HintRequest` (`current_board` → `currentBoard`), `SolveRequest` (`SolveResponse` already has it).
  - Remove unused `grade_puzzle` WASM export and `GradeRequest` / `dispatch_grade` from `sudoku-wasm` (keep `grade_puzzle` inside `sudoku-core` as part of the core library API).
  - Keep `solve_puzzle` in `sudoku-wasm` because `web/src/features/academy/data/lessons.validation.test.ts` imports it directly to verify lesson board uniqueness.
  - Export WASM functions in `camelCase` via `#[wasm_bindgen(js_name = generatePuzzle)]`, `#[wasm_bindgen(js_name = getHint)]`, `#[wasm_bindgen(js_name = solvePuzzle)]`.
  - Rebuild `web/src/services/engine/pkg/` via `pnpm build:wasm`.

### 4.2 Modularizing `crates/sudoku-core/src/solver/`
- Replace the 1,888-line `solver/logic.rs` with directory module `solver/logic/`:
  - `mod.rs`: `LogicStep`, `find_next_logic_step`, shared helpers (`push_mask_eliminations`, `collect_common_peer_eliminations`), and unit tests.
  - `basic.rs`: L1 (`find_naked_single`, `find_hidden_single`).
  - `intermediate.rs`: L2 (`find_pointing_claiming`, `find_naked_pair`, `find_hidden_pair`).
  - `advanced.rs`: L3 (`find_naked_triple`, `find_hidden_triple`, `find_x_wing`, `find_xy_wing`, `find_skyscraper`, `find_swordfish`, `find_unique_rectangle`, `find_xy_chain`).
  - `killer.rs`: Killer deductions (`find_killer_cage_single`, `find_killer_cage_pruning`, `find_killer_rule_of_45`).
- **Shared Killer Cage Pruning (`solver/killer_pruning.rs`)**:
  - Extract a single pure function (e.g., `evaluate_cage_pruning(board, candidates, cage) -> CagePruningOutcome`) implementing both exact 2-cell asymmetric pair matching and sound 3+-cell union filtering.
  - Both `SolverState::prune_killer_cages` in `exact.rs` and `find_killer_cage_pruning` in `logic/killer.rs` call this single implementation, preserving identical contradiction/elimination behavior.

### 4.3 Cached Fallback Pool (`crates/sudoku-core/src/generator/fallback.rs`)
- Cache the first verified base puzzle per `(VariantKind, Difficulty)` slot in a process-wide `OnceLock`-backed table (`[OnceLock<Puzzle>; 20]`, indexed by `(variant as usize) * 4 + (difficulty as usize)`).
- On fallback, resolve or read the cached base puzzle for the slot and return `apply_isomorphism(&base, seed)` directly. Determinism per `(variant, difficulty, seed)` is preserved identically while eliminating repeated up-to-500-attempt probes on subsequent fallbacks.

### 4.4 Clippy Cleanliness & Shared Test Utility
- Clean every warning/error under `cargo clippy --workspace --all-targets -- -D warnings`:
  - Replace manual `x & x.wrapping_neg()` with `.isolate_lowest_one()`.
  - Fix `needless_range_loop` warnings using idiomatic iterators/slices.
  - Clean test index expressions (`0 * 9 + 0` → small `cell(r, c)` helper).
- Extract a single `#[cfg(test)] pub(crate) fn parse_board(s: &str) -> [u8; 81]` in `crates/sudoku-core/src/lib.rs` and remove duplicated definitions in `hint.rs` and `grader.rs`.

---

## 5. Web Frontend Architecture (`web/src/`)

### 5.1 Four-Layer Unidirectional Structure
```text
web/src/
├── app/
│   ├── App.tsx                  # Slim HashRouter + PlayView keep-alive + theme DOM sync
│   ├── routes.ts                # Central route paths, lazy preloaders, useSmoothNavigate()
│   └── App.test.tsx
├── features/                    # Screen features (NO cross-feature imports!)
│   ├── home/
│   ├── modes/
│   ├── play/
│   │   ├── PlayView.tsx         # ~150-200 line orchestrator
│   │   ├── components/          # PlayHeader, ControlPanel, HintHud, VictoryDialog
│   │   ├── hooks/               # usePlaySession, usePlayHotkeys
│   │   └── model/               # gameState.ts, hintFormatter.ts
│   ├── archive/
│   ├── records/
│   └── academy/
├── ui/                          # Reusable UI components
│   ├── SubpageLayout/           # Unified subpage header + back button + ThemeToggleButton + main
│   ├── SudokuBoard/             # Shared 9×9 board (+ read-only preview mode)
│   ├── ModalDialog/             # Moved from features/play; unused leadingVisual removed
│   ├── Badge/                   # Shared neutral/gold/jade/muted pill primitive
│   ├── BookmarkButton.tsx       # Shared star toggle (icon + full-width variants)
│   ├── CopySeedButton.tsx       # Built on @ark-ui/react/clipboard
│   ├── ThemeToggleButton.tsx    # Reads useAppStore directly (no required props)
│   └── VariantArtwork.tsx
├── stores/                      # Zustand persisted stores (replaces storage.ts & app/store.ts)
│   ├── zodStorage.ts            # Reusable localStorage adapter with Zod validation & error safety
│   ├── useAppStore.ts           # theme + completedLessons (key: ninegrid_app_v2)
│   ├── useRecordsStore.ts       # stats + history + bookmarks + dailyCompletedDates (key: ninegrid_records_v2)
│   ├── useSessionStore.ts       # per-variant sessions + daily session (key: ninegrid_sessions_v2)
│   └── stores.test.ts
├── services/
│   └── engine/                  # engine.worker.ts, engineClient.ts (solvePuzzle removed from client/worker)
├── lib/                         # Pure shared logic (zero React / DOM / storage)
│   ├── schemas.ts               # Zod schemas = single TS type source via z.infer
│   ├── types.ts                 # Thin re-export of z.infer types + PlayLaunchIntent / SolveResult
│   ├── variants.ts              # VARIANT_LIST, VARIANT_MAP, getVariantMeta, shortName, DIFFICULTY_*, SAMPLE_BOARDS
│   ├── conflicts.ts             # getKnightPeers, getPeerCells, computeConflicts, computeCandidateMasks
│   └── dailySeed.ts             # Daily seed (prefix `ninegrid:`), date & clock formatting
└── styles/
    ├── tokens.css
    └── base.css                 # Only true global reset & shared button primitives
```

### 5.2 Single Type Source & Strict Schemas (`web/src/lib/schemas.ts`)
- All wire and persistence types are defined once in `lib/schemas.ts` using Zod v4 and exported as TypeScript types via `z.infer<typeof ...Schema>` (re-exported from `lib/types.ts`). No hand-duplicated interfaces or `as SavedSession` casts.
- All field names are strictly `camelCase`, matching the updated Rust Serde output.
- Zero legacy optional/default shims:
  - `SavedSessionSchema`: `{ version: 2, puzzle, values, notes, elapsedSeconds, mistakes, hintsUsed, isDaily, savedAt }` (`savedAt` required).
  - `MatchRecordSchema`: discriminated union on `outcome`:
    - `'won'`: `{ id, date, finishedAt, variant, difficulty, seed, outcome: 'won', seconds, mistakes, hintsUsed, isDaily }`
    - `'abandoned'`: `{ id, date, finishedAt, variant, difficulty, seed, outcome: 'abandoned', seconds, mistakes, hintsUsed, progressPct, isDaily }`
  - `BookmarkedPuzzleSchema`: `{ key, variant, difficulty, seed, note, createdAt, bestSeconds }`.
  - `StatsMapSchema`: `z.record(z.string(), StatBucketSchema)`.
- Move `PlayLaunchIntent` into `lib/types.ts` so `HomeView`, `ModesView`, `ArchiveView`, `PlayView`, and `App` all import from `@/lib/types`.

### 5.3 Zustand Persisted Stores (`web/src/stores/`)
- **`zodStorage.ts`**: `createValidatedStorage(stateSchema)` implements Zustand's `PersistStorage<T>`:
  - `getItem`: reads `localStorage`, parses JSON, validates `parsed.state` against `stateSchema`. On missing/malformed/schema-invalid payload, returns `null` so Zustand initializes cleanly without throwing.
  - `setItem` / `removeItem`: wraps `localStorage` calls in `try/catch` to survive private-mode or quota errors.
- **`useAppStore.ts`** (`ninegrid_app_v2`):
  - State: `theme: 'light' | 'dark'`, `completedLessons: string[]`.
  - Actions: `toggleTheme`, `setTheme`, `markLessonCompleted`.
- **`useRecordsStore.ts`** (`ninegrid_records_v2`):
  - State: `stats: Record<string, StatBucket>`, `history: MatchRecord[]` (capped at 100, newest first), `bookmarks: BookmarkedPuzzle[]` (newest first), `dailyCompletedDates: string[]` (sorted unique `YYYY-MM-DD`).
  - Actions:
    - `recordCompletion(variant, difficulty, seconds, options)`: updates `stats`, prepends `won` `MatchRecord` (with `id: crypto.randomUUID()`), appends today's date to `dailyCompletedDates` when `isDaily`, and tightens `bestSeconds` on any matching bookmark.
    - `recordAbandonedGame(variant, difficulty, options)`: checks `hasSessionProgress`; if true, prepends `abandoned` `MatchRecord` with `progressPct` and `id: crypto.randomUUID()`.
    - `toggleBookmark(target)`: adds/removes bookmark (pre-populating `bestSeconds` from existing `won` history on add), returns new bookmarked boolean.
    - `updateBookmarkNote(key, note)`: trims & clamps note to 80 chars.
    - `removeBookmark(key)`.
  - Exported pure helpers: `statKey`, `bookmarkKey`, `hasSessionProgress`, `computeProgressPct`.
- **`useSessionStore.ts`** (`ninegrid_sessions_v2`):
  - State: `byVariant: Partial<Record<VariantKind, SavedSession>>`, `daily: SavedSession | null`.
  - Actions: `saveSession(session)`, `clearVariantSession(variant)`, `clearDailySession()`.
  - Pure selector helpers: `selectDailySession(daily, expectedSeed)`, `selectPrimarySession(state, dailyCompletedDates, todayDailySeed)` (ranks by `savedAt` descending — no legacy `elapsedSeconds` fallback needed).
- **Eliminating Per-Second `localStorage` Thrashing in `PlayView`**:
  - `usePlaySession` keeps a ref to the latest live `GameState`.
  - Saves immediately on structural board/game changes (`puzzle`, `values`, `notes`, `mistakes`, `hintsUsed`, `paused`), when `isActive` transitions to `false`, and on browser `pagehide` / `visibilitychange` (when `document.visibilityState === 'hidden'`), flushing the latest `elapsedSeconds` from the ref.
  - Pure 1-second `TICK` updates React state only — **zero `localStorage` writes and zero `localStorage` reads** per tick.
  - `isBookmarked` subscribes reactively via `useRecordsStore((s) => ...)`, eliminating `bookmarkRevision` completely and staying 100% in sync with `ArchiveView`.

### 5.4 Shared Pure Utilities (`web/src/lib/`)
- **`variants.ts`**:
  - Add `shortName` to `VariantMeta`: `Classic → 经典`, `Diagonal → 对角线`, `Killer → 杀手`, `Jigsaw → 锯齿`, `AntiKnight → 无马步` (resolving the inconsistency where `ArchiveView` called Jigsaw "不规则" and AntiKnight "骑士").
  - Export `VARIANT_MAP` and `getVariantMeta(kind)`.
  - Export canonical `SAMPLE_CLASSIC_BOARD` (81 cells) plus preview geometry data (`PREVIEW_JIGSAW_REGIONS`, `PREVIEW_KILLER_CAGES`) shared between `HomeView` and `VariantBoardPreview`.
- **`conflicts.ts`**:
  - Add `computeCandidateMasks(puzzle, board, overrides?)` using `getPeerCells`.
  - Both `gameState.ts` (`TOGGLE_ALL_NOTES`) and `academy/data/types.ts` (`computeStandardCandidateMasks`) delegate to this function.
- **`dailySeed.ts`**:
  - Relocated from `features/play/model/dailySeed.ts`.
  - Daily seed hash prefix updated to `ninegrid:${dateStr}:${variant}:${difficulty}`.

### 5.5 Shared UI Components & Library Adoption (`web/src/ui/`)
- Add `clsx` to `web/package.json` and use it across components for conditional class composition.
- **`SubpageLayout`**:
  - Props: `title?: ReactNode`, `backLabel?: string` (default `'首页'`), `onBack: () => void`, `headerLeft?: ReactNode`, `headerRight?: ReactNode`, `centered?: boolean`, `footer?: ReactNode`, `children: ReactNode`.
  - Renders `.subpage-shell`, fixed `.subpage-header` (back button + `title`/`headerLeft` on left; `headerRight` + `<ThemeToggleButton />` on right), `.subpage-main`, and optional `footer`.
  - Adopted by all 6 subpages (`PlayView`, `ModesView`, `ArchiveView`, `RecordsView`, `AcademyHubView`, `LessonDetailView`).
- **`ThemeToggleButton`**:
  - Consumes `theme` and `toggleTheme` directly from `useAppStore`, removing `theme`/`onToggleTheme` props from all 7 screens and `App.tsx`.
- **`Badge`**:
  - Unified pill component (`tone: 'neutral' | 'gold' | 'jade' | 'muted'`, optional `className`) replacing duplicate pill CSS across `PlayView`, `ArchiveView`, and `RecordsView`.
- **`BookmarkButton`**:
  - Unified star toggle button (`bookmarked`, `onToggle`, `variant: 'round' | 'square' | 'wide'`, `ariaLabel`, `title`, `label?`) reused in `PlayHeader`, `VictoryDialog`, and `ArchiveView`.
- **`CopySeedButton`**:
  - Built on `@ark-ui/react/clipboard` (`Clipboard.Root` + `Clipboard.Trigger` + `Clipboard.Indicator`, `timeout={1500}`), supporting `chip` (Play header), `subtle` (Bookmark card), and `icon` (History row) variants. Eliminates both manual `copyTimerRef` + `navigator.clipboard` implementations.
- **`ModalDialog`**:
  - Moved to `web/src/ui/ModalDialog/`, unused `leadingVisual` prop removed, `onOpenChange` made optional when `hideCloseButton` is true.
- **`SudokuBoard` Preview Mode & Replacing 491-line `VariantBoardPreview.tsx`**:
  - Add `readOnly?: boolean` and `compact?: boolean` (or CSS container styling) to `SudokuBoard` so non-interactive boards suppress click/hover/focus cursor affordances while rendering the exact same CSS grid + `BoardSvgOverlay`.
  - Rewrite `VariantBoardPreview.tsx` (~50–70 lines) as a thin wrapper rendering `<SudokuBoard readOnly ... />` for all 5 variants using shared sample data (`Classic`: `selectedCell={40}`; `Diagonal`: diagonal board; `Killer`: empty givens + `PREVIEW_KILLER_CAGES`; `Jigsaw`: `PREVIEW_JIGSAW_REGIONS`; `AntiKnight`: `selectedCell={40}` highlighting all 8 knight peers + violet corner diamonds).
  - **Call on `HomeView` hero board**: Keep `HomeView`'s ~35-line tilted decorative grid bespoke (only sharing `SAMPLE_CLASSIC_BOARD` from `lib/variants.ts`), rather than migrating it onto `SudokuBoard`. Unlike `VariantBoardPreview` (491 lines of multi-variant SVG duplication), the home hero board is an `aria-hidden="true"` decorative element with bespoke mouse-hover selection and inverted solid-ink styling; forcing `SudokuBoard` to support decorative/hover/alternate-palette modes would bloat `SudokuBoard`'s API for negligible savings.
- **Ark UI Controls in Features**:
  - `ArchiveView`: replace hand-rolled `<fieldset>` filter pill groups with `@ark-ui/react/radio-group` (`RadioGroup.Root` / `RadioGroup.Item`).
  - `ModesView`: replace hand-rolled `<nav>` variant buttons with `@ark-ui/react/radio-group` for uniform arrow-key navigation alongside the difficulty `RadioGroup`.
- **Global CSS Cleanup (`web/src/styles/base.css`)**:
  - Remove dead `.section-label`.
  - Move `.progress-track` / `.progress-fill` into `AcademyView.module.css` (only used in `AcademyHubView`).

### 5.6 App Shell, Routing & PlayView Decomposition
- **`app/routes.ts`**:
  - Centralize route path constants, lazy view preloaders (`preloadModesView`, `preloadPlayView`, `preloadAcademy`, `preloadArchiveView`, `preloadRecordsView`), and `useSmoothNavigate()` (`startTransition(() => void navigate(to))`).
- **`app/App.tsx`**:
  - Remove `theme`/`onToggleTheme` prop drilling and duplicate `navigateSmooth` in `LessonRouteWrapper`.
  - `HomeView` uses `useSmoothNavigate()` and route preloaders directly (keeping `onLaunchPlay` as the single App-coordinated callback for launching/mounting `PlayView`).
- **`features/play/` Decomposition**:
  - `model/gameState.ts`: remove dead `AUTO_FILL_NOTES` action and dead `ActiveHint.stage` field; reuse `computeCandidateMasks`; switch hint property access to `camelCase`.
  - `model/hintFormatter.ts`: update to `camelCase` hint properties.
  - `hooks/usePlaySession.ts`: encapsulates `gameReducer`, `engine.generatePuzzle` with sequence cancellation & prefetch scheduling, session restore/save lifecycle (with flush on blur/hide/pause/board change), 1-second timer, and `requestHint`.
  - `hooks/usePlayHotkeys.ts`: encapsulates all `react-hotkeys-hook` shortcuts and directional cell movement.
  - `components/PlayHeader.tsx`: left cluster (variant title, difficulty/daily `Badge`, rules `Popover`, `CopySeedButton`) and right cluster (metrics, pause button, candidates toggle, new-game confirm `Popover`, `BookmarkButton`).
  - `components/HintHud.tsx`: floating bottom HUD pill for `MistakeFound`, `AlreadySolved`, `LogicalPlacement`, and `RevealCell`.
  - `components/VictoryDialog.tsx`: win summary modal using shared `ModalDialog` + `BookmarkButton`.
  - `PlayView.tsx`: clean ~150–200 line composition tying together `SubpageLayout`, `usePlaySession`, `usePlayHotkeys`, `PlayHeader`, `SudokuBoard`, `ControlPanel`, `HintHud`, `VictoryDialog`, and the shortcut footer.

### 5.7 Engine Client Cleanup (`web/src/services/engine/`)
- Update `engine.worker.ts` to call `camelCase` WASM exports (`generatePuzzle`, `getHint`) and pass `{ puzzle, currentBoard }` (`camelCase`).
- Remove unused `solve` / `solvePuzzle` methods from `engine.worker.ts` and `engineClient.ts` (and corresponding unused mocks from tests).

---

## 6. Verification Criteria

After the refactor is complete:
1. `cargo clippy --workspace --all-targets -- -D warnings` passes with 0 warnings/errors.
2. `cargo test --workspace` passes 100% (including updated camelCase Serde contract tests, shared Killer pruning tests, and fallback cache determinism tests).
3. `pnpm build:wasm` builds cleanly and updates `web/src/services/engine/pkg/`.
4. `cd web && pnpm lint` (`oxlint`), `npx tsc -b --noEmit`, `pnpm test` (`vitest run`), and `pnpm build` (`vite build`) all pass with 0 errors.
5. `rg` confirms zero remaining `moge_sudoku`, `moge-sudoku`, `snake_case` wire fields in `web/src/`, zero cross-feature imports under `web/src/features/`, and zero legacy compatibility shims.

---

## 7. Left to the Builder

- Exact CSS class names and minor spacing tweaks inside `SubpageLayout`, `Badge`, `BookmarkButton`, `CopySeedButton`, and `SudokuBoard` preview mode, provided the Paper & Ink visual appearance and responsive behavior remain faithful.
- Internal helper decomposition inside Rust `solver/logic/{basic,intermediate,advanced,killer}.rs` and `solver/killer_pruning.rs`.
- Updating existing test files to match the new store APIs, camelCase DTOs, and component props while maintaining or expanding behavioral coverage (including adding dedicated tests for the new Zustand stores and `SubpageLayout` / `CopySeedButton` / `BookmarkButton` where useful).
