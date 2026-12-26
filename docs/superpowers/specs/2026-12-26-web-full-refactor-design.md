# NineGrid Web Full Refactor Design

**Date:** 2026-12-26
**Scope:** `web/` client (+ regenerating `shared/academy/lessons.json` to fix an exporter bug)
**Status:** Draft (pending review & approval)

---

## 1. Intent & Why

Over multiple feature and performance iterations (Match Archive, 9 multi-variant Academy lessons, WASM `tsify` contract, perf isolation passes), `web/` accumulated half-finished refactors and duplicated UI code:

- Dead legacy Play clock state (`TICK`, `elapsedSeconds`) coexists with a hand-written external clock store.
- Tab-SPA keep-alive hacks (`.tab-panel`, `.is-hidden`, render-time `setPlayMounted`, 6-point `isActive` guards) remain in `App.tsx`, and holding `launchIntent` in component state causes real data-loss bugs on `#/play` refresh and Daily Challenge rematches.
- `usePlaySession.ts` has grown into a 539-line God Hook with 10 `useRef`s, 5 `useState`s, a `useReducer`, and duplicated debounce/cleanup code.
- Styling is split across global classes (`base.css`), duplicated per-page CSS Modules, and `:global(...)` overrides; Ark UI `Tabs` is misused without `Tabs.Content` (ARIA violations) while progress indicators and popovers are hand-rolled.
- Bundle splits have regressed: the initial `index.js` is ~389 kB (full `zod` v4) and `AcademyHubView` eagerly bundles all 73.6 kB of lesson boards and steps.

This refactor cleans out all legacy artifacts, fixes the uncovered functional/a11y bugs, establishes a strict atomic UI primitive system without Tailwind, migrates Play state to Zustand + `zundo`, and trims bundle sizes.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Zero legacy compatibility shims or dead code** in `web/` (dead `TICK` / `elapsedSeconds`, `computeLessonCandidateMasks` wrapper, `.tab-panel` keep-alive scaffolding, redundant `version: 2` / `isDaily` session fields, opaque string-keyed `stats`, stale comments).
2. **Fix real functional, ARIA, and cross-platform bugs** discovered in the review (`#/play` refresh overwriting saved sessions, Daily Challenge rematch overwriting normal variant saves, `export-academy-json.mjs` `showAllCandidates` drift, dark-mode initial FOUC, Ark UI `Tabs` without `Tabs.Content`).
3. **Clean v3 persistence & store boundaries**: drop v2 `localStorage` compatibility constraints and redesign persisted stores into three crisp domains (`usePreferencesStore`, `useSessionStore`, `useRecordsStore`) with typed nested stats, explicit `daily.date` matching, and validated lesson IDs.
4. **Clean Play architecture**: decompose `usePlaySession.ts` into `usePlayStore` (Zustand + `zundo` undo/redo) + `usePlayClockStore` (wall-clock delta timer) + URL-driven launch routing.
5. **Unified atomic UI & CSS architecture**: CSS Modules + CSS `@layer` + `class-variance-authority` (`cva`), zero component styles in `base.css`, zero `:global(...)` styling hacks, shared `Button` / `IconButton` / `Card` / `EmptyState` / `Popover` / `SegmentedControl` / `Progress` / `SubpageLayout`, and `HomeView` reusing `SudokuBoard`.
6. **Leaner bundles**: switch to `zod/v4-mini`, split Academy catalog metadata from lazy lesson payloads, and lazy-load `VictoryDialog`.

### Non-Goals
- Redesigning the Paper & Ink visual look, layout proportions, or user flows (visual parity must be preserved across Light and Dark themes).
- Refactoring `crates/` (Rust/WASM) or `android/` in this pass (handled in a separate pass if requested).
- Migrating or preserving legacy `ninegrid_*_v2` `localStorage` payloads (explicitly dropped per user approval so data models can be designed cleanly from scratch in v3).

### Anti-Goals
- **No Tailwind CSS** (explicit user preference).
- **No new CSS build plugins or codegen layers** that risk incompatibility with Vite 8 / Rolldown.
- **No weakening of TypeScript strictness, WASM compile-time contracts (`wasmContract.test.ts`), or mathematical lesson validation (`lessons.validation.test.ts`)**.

---

## 3. Constraints

- **Toolchain:** Vite 8 (`^8.4.6`) + Rolldown Babel (`babel-plugin-react-compiler` 1.0) + React 19 + TypeScript 7 (`strict: true`, `noUnusedLocals`, `noUnusedParameters`) + Oxlint (`0` warnings/errors) + Oxfmt + Vitest 5.
- **Approved new dependencies:** `class-variance-authority` (~1 kB) and `zundo` (~1 kB). All other capabilities use existing packages (`@ark-ui/react`, `zustand`, `zod/v4-mini`, `react-router`, `lucide-react`, `clsx`).
- **React Compiler compatibility:** components and hooks must remain pure during render (no reading mutable non-reactive refs/stores during render).
- **Cross-platform contract:** `web/src/services/engine/wasmContract.test.ts` and `web/src/features/academy/data/lessons.validation.test.ts` (including `shared/academy/lessons.json` parity) must pass unchanged in contract rigor.

---

## 4. Approaches Considered

### Styling System (User Selected: Option A)
1. **Option A — CSS Modules + CSS `@layer` + `cva` + Atomic UI Primitives (Selected):**
   - Keeps native Vite 8 CSS Modules (zero plugin risk, instant builds) while enforcing strict layer ordering (`@layer reset, tokens, base, primitives, pages`).
   - Moves all button/card/pill/popover/progress styles into `src/ui/` components using `cva` for type-safe variant matrices, leaving page CSS Modules strictly for page layout.
   - Trade-off: page-level flex/grid layouts remain standard CSS in page modules, which stays clean once component skins are extracted.
2. **Option B — Vanilla Extract (`.css.ts`):**
   - Maximum TypeScript token safety, but requires `@vanilla-extract/vite-plugin` (ecosystem maturity risk on Vite 8 / Rolldown) and rewriting ~3,000 lines of CSS into `.css.ts`.
3. **Option C — Panda CSS:**
   - Natural fit for Ark UI multi-part slot recipes, but adds a codegen build step (`styled-system/`) that is heavier than needed for a 7-screen app.

### Play State & Navigation (Recommended & Confirmed)
- **Zustand + `zundo` + URL search params:** Moving live board state and undo/redo into `usePlayStore` means `PlayView` can unmount cleanly as a standard React Router route while still preserving in-memory board edits and undo history when users visit Home/Academy/Archive and return. Encoding launch intents in URL search params (and replacing to `#/play` once consumed) fixes page refresh without losing state.
- Rejected alternative: keeping `useReducer` inside a keep-alive `.tab-panel` wrapper — preserves the `isActive` guard sprawl and refresh bug.

---

## 5. Architecture & Detailed Design

### 5.1 P0 — Bug Fixes, Legacy Cleanup & Theme Consolidation

1. **Remove dead Play clock fields:**
   - Remove `elapsedSeconds` and `TICK` from Play state (superseded by `usePlayClockStore`).
   - Update unit tests to test `usePlayStore` and `usePlayClockStore` directly.

2. **Remove `computeLessonCandidateMasks` wrapper:**
   - Delete `computeLessonCandidateMasks` and `LessonBoardGeometry` from `web/src/features/academy/data/types.ts`.
   - Call `computeCandidateMasks({ variant, regions, cages }, board, overrides)` directly in `LessonPlayer`, `PracticeDrill`, and `lessons.validation.test.ts` without cloning `regions` or `cages`, restoring `WeakMap` peer-table cache hits.

3. **Fix `showAllCandidates` & `variant` cross-platform drift:**
   - Make both `variant: VariantKind` and `showAllCandidates: boolean` **required** fields on `TechniqueLesson` (eliminating every `lesson.variant ?? 'Classic'` and `lesson.showAllCandidates ?? ...` fallback across `LessonPlayer`, `PracticeDrill`, `export-academy-json.mjs`, and `lessons.validation.test.ts`):
     - `beginner.ts`: `variant: 'Classic'`, `showAllCandidates: false` (3 lessons)
     - `intermediate.ts`, `advanced.ts`, `master.ts`: `variant: 'Classic'`, `showAllCandidates: true` (11 lessons — matching current Web runtime behavior)
     - `variants.ts`: keep each lesson's existing explicit `variant` and `showAllCandidates` (9 lessons)
   - Update `web/scripts/export-academy-json.mjs` and `lessons.validation.test.ts` to emit `ACADEMY_LESSONS` directly with zero fallback patching, and re-run `pnpm export:academy` so `shared/academy/lessons.json` matches Web.

4. **Consolidate theme management & fix dark-mode FOUC:**
   - Add a tiny synchronous inline `<script>` in `web/index.html` `<head>` that reads `localStorage.getItem('ninegrid_prefs_v3')`, checks `state?.theme === 'dark'`, and sets `document.documentElement.dataset.theme = 'dark'` before first paint (wrapped in `try/catch`).
   - Create `web/src/lib/theme.ts` as the single owner of `document.documentElement.dataset.theme`, `data-themeSwitching`, and View Transition circular reveal (`applyThemeInstant(theme)` and `toggleThemeWithTransition(originEl)`).
   - Remove the competing `useEffect` in `App.tsx`; hydrate DOM theme once when `usePreferencesStore` initializes or updates via `usePreferencesStore.subscribe`.

5. **Minor cleanup:**
   - Replace `Math.min(...cage.cells)` in `BoardSvgOverlay.tsx` with `cage.cells[0]` (matching `CageSchema`'s sorted-cells invariant; guard `cage.cells.length > 0`).
   - Update stale JSDoc comments in `AcademyHubView.tsx` (23 lessons) and `VariantArtwork.tsx` (shared across Play/Archive/Records).

---

### 5.2 P1 — Clean v3 Persistence, Play State, Timer, Routing & Utility Decomposition

#### 5.2.0 Clean v3 Persisted Store Architecture (No v2 Shims)
Drop legacy `ninegrid_*_v2` storage keys and `useAppStore` (which mixed UI theme with Academy completion progress). Replace with three cohesive v3 persisted stores using Zustand `persist` (`version: 3`) + `zod/v4-mini`:

1. **`usePreferencesStore` (`ninegrid_prefs_v3`):**
   - Owns UI preferences only: `{ theme: ThemeMode }`.
   - Tiny payload (~40 bytes) read synchronously by `index.html` pre-hydration script to prevent dark-mode FOUC without touching game/records JSON.
2. **`useSessionStore` (`ninegrid_sessions_v3`):**
   - `SavedBoardSession` drops the redundant inner `version: 2` (Zustand `persist` envelope already carries `version`) and drops the redundant `isDaily: boolean` field:
     - `SavedBoardSession`: `{ puzzle, values, notes, elapsedSeconds, mistakes, hintsUsed, savedAt }`
     - `DailySavedSession`: `SavedBoardSession & { date: DateString }` (explicit calendar date, eliminating hash recomputation in `selectDailySession(daily, today)`!)
   - Store shape: `{ byVariant: Partial<Record<VariantKind, SavedBoardSession>>, daily: DailySavedSession | null }`.
   - `saveNormalSession(input)` writes to `byVariant[puzzle.variant]`; `saveDailySession(date, input)` writes to `daily`.
   - `selectDailySession(daily, today = todayDateString())` simply checks `daily?.date === today`.
   - `selectPrimarySession(sessions, dailyCompletedDates, today = todayDateString())` returns `{ session, isDaily }` ranked strictly by `savedAt`.
3. **`useRecordsStore` (`ninegrid_records_v3`):**
   - Consolidates **all** long-term player achievements and history in one store (moving `completedLessons` here from the deleted `useAppStore`):
     - `stats`: strongly-typed nested map `Partial<Record<VariantKind, Partial<Record<Difficulty, StatBucket>>>>` (eliminating opaque `statKey(variant, difficulty)` string concatenation and `z.record(z.string(), ...)`!). Helper `getStatBucket(stats, variant, difficulty)` provides clean lookup.
     - `completedLessons: LessonId[]` (validated against the known 23 lesson IDs in `ACADEMY_CATALOG` so invalid/stale IDs can never corrupt mastery progress).
     - `history: MatchRecord[]` (bounded to 100 entries, discriminated union `'won' | 'abandoned'`).
     - `bookmarks: BookmarkedPuzzle[]` (keyed cleanly via `PuzzleRef = { variant, difficulty, seed }` helpers on the store: `toggleBookmark(ref)`, `isBookmarked(ref)`, `updateBookmarkNote(ref, note)`, `removeBookmark(ref)` — callers no longer assemble raw `bookmarkKey` strings manually).
     - `dailyCompletedDates: DateString[]` (deduplicated, sorted `YYYY-MM-DD`).

#### 5.2.1 Split `dailySeed.ts` by responsibility
- `web/src/lib/date.ts`: `formatLocalDate`, `todayDateString`, `formatShortDate`, `recentDateStrings`.
- `web/src/lib/format.ts`: `formatClock`.
- `web/src/lib/dailySeed.ts`: `getDailyFeaturedVariant`, `computeDailySeed` (pure deterministic daily challenge math matching Rust `computeDailyInfo`).

#### 5.2.2 Typed Engine Port
- Extract `EnginePort` interface in `web/src/services/engine/types.ts` (`warmup`, `generatePuzzle`, `getHint`, `prefetch`, `cancelPendingGeneration`, `dispose`), implemented by `EngineClient`.
- Type `AppProps.engine` and `PlayViewProps.engine` as `EnginePort` so tests pass clean typed mocks without `as unknown as EngineClient`.

#### 5.2.3 `usePlayClockStore` (`web/src/stores/usePlayClockStore.ts`)
Replaces hand-rolled `createPlayClock()` with a minimal Zustand store using wall-clock deltas:
- State:
  - `baseSeconds: number` (accumulated elapsed seconds prior to current running segment)
  - `startedAtMs: number | null` (timestamp when current running segment started)
  - `displaySeconds: number` (reactive integer seconds subscribed ONLY by `<PlayClock />` and `<VictoryDialog />`)
- Actions:
  - `reset(seconds = 0)`: stops clock, sets `baseSeconds = seconds`, `startedAtMs = null`, `displaySeconds = seconds`.
  - `start()`: if not running, sets `startedAtMs = Date.now()`.
  - `pause()`: if running, folds `Math.floor((Date.now() - startedAtMs) / 1000)` into `baseSeconds`, sets `startedAtMs = null`, updates `displaySeconds = baseSeconds`.
  - `syncNow()`: computes `const elapsed = baseSeconds + (startedAtMs ? Math.floor((Date.now() - startedAtMs) / 1000) : 0)` and updates `displaySeconds` only if changed; returns `elapsed`.
- A single 1s interval (or 500ms tick calling `syncNow()`) runs only while `PlayView` is mounted, playing, unpaused, not loading, and no blocking header popover is open.
- **Benefit:** Accurate across tab throttling and rapid pause/resume; `VictoryDialog` subscribes reactively to `displaySeconds` (100% pure for React Compiler).

#### 5.2.4 `usePlayStore` (`web/src/stores/usePlayStore.ts`)
Replaces `gameReducer` + `usePlaySession.ts` with a single Zustand store wrapped in `zundo`'s `temporal` middleware:
- **Tracked temporal slice** (`partialize: (s) => ({ values: s.values, notes: s.notes })`, `limit: 200`):
  - `values: number[]`
  - `notes: number[]`
  - Using `zundo`'s `equality` comparator (array value equality) ensures non-mutating actions never pollute undo history.
  - `usePlayStore.temporal.getState().clear()` resets undo/redo on `loadPuzzle` and `restoreSession`.
  - Undo/Redo actions call `temporal.getState().undo()` / `.redo()` and clear `activeHint`.
- **Non-tracked session state:**
  - `puzzle: Puzzle | null`
  - `variant: VariantKind`
  - `difficulty: Difficulty`
  - `selectedCell: number | null`
  - `notesMode: boolean`
  - `paused: boolean`
  - `status: 'idle' | 'playing' | 'won'`
  - `mistakes: number`
  - `hintsUsed: number`
  - `activeHint: HintKind | null`
  - `isDaily: boolean`
  - `loading: boolean`
  - `hintLoading: boolean`
  - `errorMsg: string | null`
- **Concurrency & lifecycle fields** (module-scoped controller / internal store fields, never React refs):
  - `reqSeq`, `hintSeq`, `recordedWinKey`, `saveTimer`, `prefetchTimer`.
- **Actions:**
  - Pure board actions: `selectCell`, `inputDigit(digit, asNote?)`, `eraseCell`, `toggleNotesMode`, `toggleAllNotes`, `undo`, `redo`, `revealHint`, `clearHint`, `setPaused`.
  - Session lifecycle actions (accepting `engine: EnginePort`):
    - `launchFromIntent(intent: PlayLaunchIntent | null, engine)`:
      - When `intent === null` (direct `#/play` entry or refresh):
        1. If store already holds an active `status === 'playing'` puzzle (returning from Home/Academy/Archive), keep it intact!
        2. Else look up `selectPrimarySession(useSessionStore.getState(), useRecordsStore.getState().dailyCompletedDates)` and restore that exact session (preserving its real `variant`, `difficulty`, `isDaily`, `elapsedSeconds`).
        3. Only if no saved session exists anywhere, start a new `Classic / Easy` game.
      - When `intent` is explicit (`resumeSaved: true` or `false`):
        - Restores matching saved session (checking `selectDailySession(sessionStore.daily, todayDateString())` when `isDaily`, or `sessionStore.byVariant[variant]` when normal and `saved.puzzle.difficulty === difficulty` and no custom seed).
        - Otherwise archives any overwritten normal `byVariant[variant]` session via `recordAbandonedGame` and starts generation.
    - `startNewGame(variant, difficulty, opts, engine)`:
      - Always archives an overwritten normal `byVariant[variant]` session if `!opts?.isDaily` and a different saved normal session exists for `variant` (fixes the Daily Challenge VictoryDialog "再来一局" silent-overwrite bug!).
      - In `VictoryDialog`, when the completed match was `isDaily`, display the rematch CTA label as 「继续同玩法」 (so the player clearly knows it starts a normal game of that variant/difficulty, and any prior normal save for that variant is safely archived).
    - `confirmAbandonAndStartNew(engine)`: archives current in-progress game and starts a fresh puzzle of the current variant/difficulty.
    - `requestHint(engine)`: toggles off existing hint or requests a new hint with `hintSeq` + `values` staleness guard.
    - `flushSession()`: cancels debounce timer and writes current playing state + `usePlayClockStore.getState().syncNow()` to `useSessionStore`.
    - `reset()`: resets store + temporal history + clock + timers (clean test isolation).
- **Persistence cadence:**
  - Board/state edits schedule a single `450ms` debounced `flushSession()`.
  - Immediate `flushSession()` on new puzzle load, pause, route unmount (`PlayView` cleanup), `visibilitychange (hidden)`, and `pagehide`.
  - Victory transition immediately clears the saved session slot and records completion in `useRecordsStore` (guarded by `recordedWinKey`).

#### 5.2.5 URL-Driven Play Routing & Elimination of `.tab-panel`
- `web/src/app/routes.ts`:
  - Add `buildPlayRoute(intent: PlayLaunchIntent): string` encoding `variant`, `difficulty`, `mode` (`'new' | 'resume'`), optional `seed`, optional `daily=1` as URL search params on `/play`.
  - Add `parsePlaySearchParams(search: string): PlayLaunchIntent | null` returning `null` when no launch query params are present (validated against `VariantKindSchema` / `DifficultySchema` so malformed URLs fall back cleanly to `null`).
  - Add `useLaunchPlay()` hook that preloads `PlayView` and navigates smoothly to `buildPlayRoute(intent)`.
- `web/src/app/App.tsx`:
  - Remove `playMounted`, `launchIntent`, `launchNonce`, `isPlayRoute`, `.tab-panel`, `.is-hidden`, and all navigation callback prop-drilling (`onBackHome`, `onLaunchPlay`, `onOpenAcademy`, `onSelectLesson`).
  - Render `<Route path={ROUTES.play} element={<PlayView engine={engine} />} />` as a normal route.
- `PlayView.tsx`:
  - On mount / search-param change: parses `searchParams` via `parsePlaySearchParams`; calls `usePlayStore.getState().launchFromIntent(intent, engine)`; if `intent !== null`, calls `navigate(ROUTES.play, { replace: true })` so refreshing `#/play` resumes the active session rather than re-triggering a new generation.
  - On unmount: pauses clock (`usePlayClockStore.getState().pause()`) and flushes session (`usePlayStore.getState().flushSession()`) — preserving live edits, exact elapsed time, and full undo history in `usePlayStore` if the user returns during the same tab session!
  - Thin `usePlayLifecycle(engine, timerBlocked)` hook handles only the 1s clock interval, `visibilitychange` / `pagehide` listeners, and unmount pause+flush (~50 lines).

---

### 5.3 P2 — CSS Cascade Layers & Atomic UI Primitives (Option A)

#### 5.3.1 CSS Layer Hierarchy
1. `web/src/styles/layers.css` (imported FIRST in `main.tsx`):
   ```css
   @layer reset, tokens, base, primitives, pages;
   ```
2. `web/src/styles/tokens.css` (`@layer tokens`):
   - Retains all Paper & Ink light/dark design tokens.
   - Adds shared layout geometry tokens (`--page-max-width: 1140px`, `--page-gutter: clamp(20px, 3.5vw, 40px)`, `--header-pad-top: clamp(20px, 3vh, 32px)`, `--header-height: calc(var(--header-pad-top) + 52px)`) so `HomeView` and `SubpageLayout` share identical header coordinates without duplicating CSS math.
3. `web/src/styles/base.css` (`@layer reset` and `@layer base`):
   - Contains **only** box-sizing reset, `html/body` defaults, form font inheritance, View Transition rules, and `.app-shell`.
   - **Deletes** `.tab-panel`, `.subpage-*`, `.icon-btn`, `.round-icon-btn`, `.text-link-btn`, `.panel-card`, `.primary-btn`, `.secondary-btn`.
4. All `src/ui/**/*.module.css` wrap rules in `@layer primitives { ... }`; all `src/features/**/*.module.css` wrap rules in `@layer pages { ... }`.
5. **Zero `:global(...)` styling overrides** in feature modules (exception: `:global([data-theme='dark'])` where a component needs a dark-mode shadow override if not tokenized — even better, tokenize dark shadows in `tokens.css` so `:global` count drops to 0!).

#### 5.3.2 Shared UI Primitives (`web/src/ui/`)
All primitives use `cva` + CSS Modules:

| Component | Replaces / Standardizes | Key Props / Underlying Library |
|---|---|---|
| `Button.tsx` | `.primary-btn`, `.secondary-btn`, `.icon-btn`, `.text-link-btn`, `.confirmCancelBtn`, `.confirmOkBtn`, `.hintApplyBtn`, `.replayBtn`, `HomeView` CTA buttons | `variant`: `'primary' \| 'secondary' \| 'subtle' \| 'ghost' \| 'link'`, `size`: `'sm' \| 'md' \| 'lg'`, `pill?: boolean`, `fullWidth?: boolean` |
| `IconButton.tsx` | `.round-icon-btn`, `.compactRound`, `.removeBtn`, `.hintCloseBtn`, `BookmarkButton` square/round, `CopySeedButton` icon | `shape`: `'round' \| 'square'`, `size`: `'sm' \| 'md'`, `tone`: `'neutral' \| 'primary' \| 'gold' \| 'danger'`, `active?: boolean` |
| `Card.tsx` | `.panel-card`, `RecordsView` `.card`, `ArchiveView` `.bookmarkCard` / `.filterBar` / `.historyList` | `padding`: `'none' \| 'sm' \| 'md' \| 'lg'`, `interactive?: boolean` |
| `EmptyState.tsx` | `ArchiveView` `.emptyCard` (Bookmarks & History empty states) | `icon`, `title`, `description`, `action?: ReactNode` |
| `Popover.tsx` | Two duplicated Ark UI Popover blocks in `PlayHeader.tsx` | Wraps `@ark-ui/react/popover` (`Root`, `Trigger asChild`, `Portal`, `Positioner`, `Content`, `Arrow`, `ArrowTip`) |
| `SegmentedControl.tsx` | `ArchiveView` variant/status `RadioGroup` pills + `AcademyHubView` ARIA-broken `Tabs` tier filter | Wraps `@ark-ui/react/segment-group` with `appearance`: `'pill' \| 'surface'`, `options`, `value`, `onChange`, `ariaLabel` |
| `Progress.tsx` | `RecordsView` hand-rolled `ProgressRing` + `AcademyHubView` hand-rolled linear progress bar | Wraps `@ark-ui/react/progress` (`Progress.Circle` for `'ring'`, `Progress.Track/Range` for `'linear'`) |
| `SubpageLayout.tsx` | Global `.subpage-*` styles in `base.css` | Own `SubpageLayout.module.css` using shared layout tokens from `tokens.css`; uses `Button` for back action |
| `Badge.tsx` | Existing `Badge` | Migrate to `cva` in `@layer primitives` |
| `BookmarkButton.tsx` | Existing `BookmarkButton` | Composes `IconButton` (for `round`/`square`) and `Button` (for `wide`), dropping duplicated 32×32 CSS |
| `CopySeedButton.tsx` | Existing `CopySeedButton` | Uses `@ark-ui/react/clipboard` + `cva` in `@layer primitives`, sharing dimensions with `IconButton`/`Button` |
| `ModalDialog.tsx` | Existing `ModalDialog` | Uses `IconButton` for close trigger, `@layer primitives` |
| `VariantArtwork.tsx` | Existing 249-line SVG with hardcoded `.variant-artwork` class | Accepts `size?: number` (default `40`) and `className?: string`; eliminates all `:global(.variant-artwork)` rules |
| `SudokuBoard/` | Also replaces `HomeView` `HeroBoard` | Add `presentation?: 'play' \| 'compact' \| 'hero'` and `hoverSelect?: boolean` (using single delegated `onPointerOver` when `hoverSelect` is true); `HomeView` renders `<SudokuBoard presentation="hero" hoverSelect ... />` instead of maintaining a second 9×9 grid implementation! |

#### 5.3.3 Feature Component Fixes
- **`LessonDetailView.tsx`:** Keep `@ark-ui/react/tabs` for Demo / Drill switching, and place `LessonPlayer` and `PracticeDrill` inside proper `<Tabs.Content value="demo">` and `<Tabs.Content value="drill">` with `lazyMount unmountOnExit` so ARIA tab/tabpanel roles are 100% valid.
- **`AcademyHubView.tsx`:** Replace the `Tabs` tier filter with `<SegmentedControl>` (valid `radiogroup` semantics for filtering) and `<Progress variant="linear">` for mastery progress.
- **`TechniqueMotifIcon.tsx`:** Refactor the 466-line `if` cascade into a typed `MOTIF_RENDERERS: Record<string, () => ReactNode>` map (or split per tier) so each motif is clean, self-contained, and easy to maintain.

---

### 5.4 P3 — Bundle Trimming & Academy Data Splitting

1. **Migrate schemas to `zod/v4-mini`:**
   - Rewrite `web/src/lib/schemas.ts` and the 3 persisted v3 store schemas (`usePreferencesStore`, `useSessionStore`, `useRecordsStore`) using `zod/v4-mini` (`z.object`, `z.enum`, `z.int().check(z.minimum(0), z.maximum(9))`, `z.array(...).check(z.length(81))`, `z.discriminatedUnion`, `z.partialRecord`, `z.nullable`, `z.refine`).
   - Keep `z.infer<typeof ...>` derived types 100% identical (enforced by `wasmContract.test.ts` compile-time `AssertExact`).
   - Verify `zodStorage.ts` works with `z.ZodMiniType<T>`.
   - Expected result: eliminate full Zod v4 runtime + locale overhead from the initial `index.js` bundle.

2. **Split Academy catalog metadata from lazy lesson payloads:**
   - Create `web/src/features/academy/data/catalog.ts`:
     - Exports `LessonSummary` (`id`, `order`, `tier`, `variant`, `name`, `englishName`), `ACADEMY_CATALOG: readonly LessonSummary[]` (23 entries, ~2 kB), `ACADEMY_LESSON_COUNT = ACADEMY_CATALOG.length`, and `loadLessonById(id: string): Promise<TechniqueLesson | null>` which dynamically imports only the tier module (`./beginner`, `./intermediate`, `./advanced`, `./master`, or `./variants`) needed for that lesson.
   - Delete `web/src/lib/constants.ts` (or re-export `ACADEMY_LESSON_COUNT` from `catalog.ts` — `catalog.ts` is ~2 kB with zero board data, safe to import from `HomeView`, `RecordsView`, and `AcademyHubView`).
   - `AcademyHubView` imports ONLY `ACADEMY_CATALOG` (never full `ACADEMY_LESSONS`), cutting ~70 kB out of the Academy Hub chunk.
   - `LessonDetailView` reads prev/next/header metadata synchronously from `ACADEMY_CATALOG` and loads the full `TechniqueLesson` via `loadLessonById(lessonId)` (preloaded on card hover/focus for zero perceived latency).
   - `web/src/features/academy/data/index.ts` remains the full aggregator for `scripts/export-academy-json.mjs` and `lessons.validation.test.ts`.

3. **Lazy-load `VictoryDialog`:**
   - Inside `PlayView.tsx`, lazy-load `VictoryDialog` (`React.lazy`) and mount it only when `status === 'won'`, keeping `@ark-ui/react/dialog` out of the initial Play render chunk.

---

## 6. Verification Criteria

Before marking the refactor complete:
1. `cd web && pnpm lint` — 0 warnings, 0 errors.
2. `cd web && pnpm format:check` — clean formatting.
3. `cd web && pnpm test` — all existing tests updated/passing PLUS new regression tests covering:
   - `#/play` refresh with existing Hard session preserves Hard session (no overwrite with Classic Easy);
   - Daily Challenge victory -> "继续同玩法" archives any existing normal session for that variant rather than silently overwriting it;
   - `usePlayClockStore` wall-clock delta accuracy across pause/resume;
   - `usePlayStore` + `zundo` undo/redo bounds & clearing on puzzle switch;
   - `AcademyHubView` and `LessonDetailView` valid ARIA roles (`SegmentedControl` + `Tabs.Content`);
   - `lessons.validation.test.ts` validating explicit `showAllCandidates` parity with `shared/academy/lessons.json`;
   - `wasmContract.test.ts` passing with `zod/v4-mini`.
4. `cd web && pnpm build` — clean build with measurable reduction in `index.js` and `AcademyHubView` chunk sizes, and zero `:global(` styling overrides in `web/src`.

---

## 7. Left to the Builder

- Exact file-by-file commit breakdown and task ordering in the implementation plan.
- Fine-grained CSS pixel/spacing values inside `@layer primitives` to maintain visual parity with existing Light/Dark Paper & Ink styling.
- Whether `TechniqueMotifIcon` stays as a single clean lookup map or splits into per-tier motif files.
- Exact `loadLessonById` caching map (module-level Promise cache by tier) and preload hook wiring on Academy Hub card hover/focus.
