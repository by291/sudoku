# Web Full Refactor — Batch 2: Play Store, Wall-Clock Timer & URL-Driven Routing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 560-line `usePlaySession.ts` God Hook, `gameState.ts` reducer, hand-rolled `createPlayClock()`, `.tab-panel` keep-alive hack, and callback prop-drilling with a clean Zustand + `zundo` Play store (`usePlayStore`), wall-clock delta timer (`usePlayClockStore`), URL search-param Play routing, and direct React Router navigation across all 7 screens.

**Architecture:** Pure 81-cell board domain math (`boardOperations.ts`) and an isolated timestamp-delta timer store (`usePlayClockStore`) sit beneath `usePlayStore` (Zustand + `zundo` temporal middleware tracking only `{ values, notes }` up to 200 steps). Because live game state and undo/redo history survive in `usePlayStore`, `PlayView` becomes a standard lazy `<Route path="/play" />` driven by a ~60-line `usePlayLifecycle` hook that consumes typed URL search params (`buildPlayRoute` / `parsePlaySearchParams`), strips them via `replace: true`, and flushes elapsed time on unmount/hide. All 7 screens navigate directly via `useSmoothNavigate()` and `useLaunchPlay()`, shrinking `App.tsx` to pure route declarations.

**Tech Stack:** TypeScript 7 (`strict`), React 19 + React Compiler 1.0, Vite 8 (Rolldown), React Router 8 (`HashRouter`), Zustand 5, `zundo` (~1 kB), `react-hotkeys-hook`, Vitest 5, Testing Library, Oxlint, Oxfmt.

**Spec:** [docs/superpowers/specs/2026-12-26-web-full-refactor-design.md](file:///Users/by291/devel/js/sudoku/docs/superpowers/specs/2026-12-26-web-full-refactor-design.md)

## Global Constraints

- Vite 8 (`^8.4.6`) + Rolldown Babel (`babel-plugin-react-compiler` 1.0) + React 19 + TypeScript 7 (`strict: true`, `noUnusedLocals`, `noUnusedParameters`).
- **No Tailwind CSS**; only approved new dependency in Batch 2 is `zundo` (~1 kB).
- React Compiler purity: no reading mutable non-reactive external stores or refs during render (`VictoryDialog` and `PlayClock` both subscribe reactively to `usePlayClockStore((s) => s.displaySeconds)`).
- Standard `zod` chainable API retained (per Batch 1 user ruling).
- Preserve all Batch 1 invariants: v3 storage schemas, pinned originating `dailyDate` across midnight rollover, typed `EnginePort`, and `wasmContract` / `lessons.validation` contracts.
- Commits land directly on `main` in clean logical groups (no meaningless `phase`/`batch` commit messages), with thorough comments and logical blank lines.
- Verification gate at batch completion: `cd web && pnpm lint && pnpm format:check && pnpm test && pnpm build` with 0 warnings/errors.

## Review Focus

1. **Direct `#/play` browser refresh with a saved Hard (or Daily) session:** Reloading `#/play` (empty `location.search`, empty in-memory `usePlayStore`) MUST restore `selectPrimarySession(...)` with its true variant/difficulty/elapsedSeconds — NEVER overwrite a saved `Classic / Hard` game with a brand-new `Classic / Easy` game (pinned in Task 2 & Task 4 tests).
2. **Daily Challenge Victory -> Rematch CTA (「继续同玩法」) with an existing normal save:** Winning today's Daily Challenge (e.g. `Diagonal / Medium`) and clicking 「继续同玩法」 MUST archive any progressed normal `byVariant.Diagonal` session as `abandoned` before starting the new normal puzzle — zero silent overwrite (pinned in Task 2 & Task 4 tests).
3. **React 19 StrictMode double-mount + `replace: true` URL consumption:** Navigating to `#/play?variant=Classic&difficulty=Hard&mode=new` under `<StrictMode>` MUST invoke `engine.generatePuzzle` strictly ONCE (deduplicated via `location.key`) and clean the URL to `#/play` so subsequent refreshes resume instead of regenerating (pinned in Task 4 tests).
4. **Undo/Redo isolation across puzzle switches, pause state, and non-board actions:** Selecting cells, pausing, toggling notes mode, or viewing hints MUST NOT pollute `zundo` undo history; switching puzzles MUST clear `zundo` history so `Cmd+Z` never reverts into a prior puzzle; `undo()`/`redo()` MUST be blocked while paused/won and MUST schedule debounced persistence (pinned in Task 2 tests).
5. **Wall-clock timer accuracy & unmount flush:** Pausing/resuming rapidly, background tab throttling (time jumping forward by 12s while unpaused), blocking popovers (`timerBlocked`), and navigating away from `#/play` (unmounting `PlayView`) MUST record exact wall-clock seconds, pause the clock immediately, flush to `useSessionStore`, and preserve in-memory board + undo stack on return (pinned in Task 1 & Task 4 tests).

---

## File Structure

- **Wall-Clock Timer & Pure Board Domain Operations (Task 1)**
  - Create: `web/src/stores/usePlayClockStore.ts` — isolated Zustand wall-clock delta timer store (`baseSeconds`, `startedAtMs`, `displaySeconds`, `reset`, `start`, `pause`, `syncNow`)
  - Create: `web/src/stores/usePlayClockStore.test.ts` — deterministic timestamp tests (no flaky real timers)
  - Create: `web/src/lib/boardOperations.ts` — pure 81-cell Sudoku board operations (`findFirstEmptyCell`, `isBoardSolved`, `placeDigitWithPeerNoteCleanup`, `areAllEmptyCellsNoted`, `computeToggledAllNotes`)
  - Create: `web/src/lib/boardOperations.test.ts` — unit tests for board operations
- **Zustand + `zundo` Play Store (Task 2)**
  - Modify: `web/package.json`, `web/pnpm-lock.yaml` — add `zundo`
  - Create: `web/src/stores/usePlayStore.ts` — runtime Play store wrapped with `zundo` `temporal` (`limit: 200`, `{ values, notes }` partialize + equality), concurrency/debounce controller, `usePlayHistory()` hook
  - Create: `web/src/stores/usePlayStore.test.ts` — comprehensive unit tests covering board edits, `zundo` undo/redo, `#/play` refresh restore, Daily rematch archival, midnight dailyDate pinning, stale hint/generation cancellation, and debounced saves
  - Modify: `web/src/stores/index.ts` — export `usePlayClockStore`, `usePlayStore`, `usePlayHistory`
- **URL-Driven Play Routing Helpers (Task 3)**
  - Modify: `web/src/app/routes.ts` — add `buildPlayRoute`, `parsePlaySearchParams`, `useLaunchPlay`
  - Create: `web/src/app/routes.test.ts` — round-trip encoding/decoding & malformed-query safety tests
- **Thin `usePlayLifecycle`, Refactored `PlayView` Family & Removing `.tab-panel` (Task 4)**
  - Create: `web/src/features/play/hooks/usePlayLifecycle.ts` — ~60-line route launch consumer (`location.key` StrictMode guard + `replace: true`), 1s clock interval, `visibilitychange`/`pagehide` flush, unmount pause+flush
  - Modify: `web/src/features/play/hooks/usePlayHotkeys.ts` — bind directly to `usePlayStore` actions (drop `dispatch` & `selectedCell` dependency churn)
  - Modify: `web/src/features/play/components/PlayHeader.tsx` — `PlayClock` subscribes to `usePlayClockStore((s) => s.displaySeconds)`; drop `clock` & `isActive` props
  - Modify: `web/src/features/play/components/VictoryDialog.tsx` — subscribe reactively to `usePlayClockStore((s) => s.displaySeconds)`; add `isDaily` prop (`继续同玩法` vs `再来一局`)
  - Modify: `web/src/features/play/PlayView.tsx` — drop `launchIntent`, `launchNonce`, `isActive`, `onBackHome` props; orchestrate `usePlayStore`, `usePlayHistory`, `usePlayLifecycle`, `usePlayHotkeys`, `useSmoothNavigate`
  - Modify: `web/src/app/App.tsx` — mount `<Route path={ROUTES.play} element={<PlayView engine={engine} />} />` normally; delete `playMounted`, `launchIntent`, `launchNonce`, `isPlayRoute`, `.tab-panel`, `is-hidden`
  - Modify: `web/src/styles/base.css` — delete `.tab-panel` and `.tab-panel.is-hidden`
  - Delete: `web/src/features/play/hooks/usePlaySession.ts`, `web/src/features/play/model/gameState.ts`, `web/src/features/play/model/gameState.test.ts`
  - Modify: `web/src/features/play/PlayView.test.tsx` — test URL launch, StrictMode single-generation, `#/play` refresh restore, Daily rematch archival, unmount flush, and hotkeys
- **Unify Direct Router Navigation Across All 7 Screens (Task 5)**
  - Modify: `web/src/app/App.tsx` — drop all prop-drilled navigation callbacks (`onBackHome`, `onLaunchPlay`, `onOpenAcademy`, `onSelectLesson`); clean ~75-line route host
  - Modify: `web/src/features/home/HomeView.tsx`, `web/src/features/modes/ModesView.tsx`, `web/src/features/archive/ArchiveView.tsx`, `web/src/features/records/RecordsView.tsx`, `web/src/features/academy/AcademyHubView.tsx`, `web/src/features/academy/LessonDetailView.tsx` — call `useSmoothNavigate()` and `useLaunchPlay()` directly
  - Modify: `web/src/features/home/HomeView.test.tsx`, `web/src/features/modes/ModesView.test.tsx`, `web/src/features/archive/ArchiveView.test.tsx`, `web/src/features/records/RecordsView.test.tsx`, `web/src/features/academy/AcademyView.test.tsx`, `web/src/app/App.test.tsx` — assert real `<MemoryRouter>` route + query-param transitions

---

### Task 1: Wall-Clock Timer Store (`usePlayClockStore`) & Pure Board Domain Operations (`boardOperations.ts`)

**Files:**
- Create: `web/src/stores/usePlayClockStore.ts`
- Create: `web/src/stores/usePlayClockStore.test.ts`
- Create: `web/src/lib/boardOperations.ts`
- Create: `web/src/lib/boardOperations.test.ts`

**Interfaces:**
- Consumes: `computeCandidateMasks`, `getPeerCells` from `@/lib/conflicts`; `Puzzle` from `@/lib/types`.
- Produces:
  - `web/src/stores/usePlayClockStore.ts`:
    ```ts
    export interface PlayClockState {
      baseSeconds: number;
      startedAtMs: number | null;
      displaySeconds: number;
      reset: (seconds?: number) => void;
      start: (nowMs?: number) => void;
      pause: (nowMs?: number) => number;
      syncNow: (nowMs?: number) => number;
    }
    export const usePlayClockStore: UseBoundStore<StoreApi<PlayClockState>>;
    ```
  - `web/src/lib/boardOperations.ts`:
    - `export function createEmptyGrid(): number[]`
    - `export function findFirstEmptyCell(values: readonly number[]): number`
    - `export function isBoardSolved(puzzle: Puzzle, values: readonly number[]): boolean`
    - `export function placeDigitWithPeerNoteCleanup(puzzle: Puzzle, values: readonly number[], notes: readonly number[], cell: number, digit: number): { values: number[]; notes: number[] }`
    - `export function areAllEmptyCellsNoted(values: readonly number[], notes: readonly number[]): boolean`
    - `export function computeToggledAllNotes(puzzle: Puzzle, values: readonly number[], notes: readonly number[]): number[]`

- [ ] **Step 1: Write failing unit tests for `usePlayClockStore` and `boardOperations`**

1. Create `web/src/stores/usePlayClockStore.test.ts` testing:
   - `reset(45)` sets `baseSeconds: 45`, `displaySeconds: 45`, `startedAtMs: null`; negative/fractional inputs clamp cleanly.
   - `start(1_000)` -> `syncNow(13_500)` advances `displaySeconds` by `12` seconds in a single jump (simulating background-tab throttling without dropping seconds); repeated `start()` while already running is a no-op.
   - `pause(13_500)` folds `12` seconds into `baseSeconds` (`57`), clears `startedAtMs: null`, and subsequent `syncNow(99_000)` stays frozen at `57`.
   - Rapid `start` / `pause` cycles accumulate whole seconds cleanly without resetting `baseSeconds`, and `syncNow` does not emit subscriber notifications when the integer second has not changed.
2. Create `web/src/lib/boardOperations.test.ts` testing:
   - `placeDigitWithPeerNoteCleanup` places digit, clears target cell's notes, clears placed digit bit from all row/col/box/variant peers, and leaves non-peer notes untouched.
   - `isBoardSolved` returns `false` with any mismatch and `true` when all 81 values match `puzzle.solution`.
   - `areAllEmptyCellsNoted` + `computeToggledAllNotes` fills legal candidate masks when any empty cell lacks notes, and clears all notes to zeros when every empty cell already carries notes.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd web && pnpm vitest run src/stores/usePlayClockStore.test.ts src/lib/boardOperations.test.ts`
Expected: FAIL (`usePlayClockStore` and `boardOperations` do not exist yet).

- [ ] **Step 3: Implement `usePlayClockStore.ts` and `boardOperations.ts`**

1. Implement `web/src/stores/usePlayClockStore.ts` using pure wall-clock delta computation (`baseSeconds + Math.max(0, Math.floor((nowMs - startedAtMs) / 1000))`); `syncNow` returns early without calling `set(...)` if `elapsed === state.displaySeconds`.
2. Implement `web/src/lib/boardOperations.ts` extracting the pure 81-cell logic cleanly with detailed JSDoc and logical blank lines.

- [ ] **Step 4: Run tests and typecheck to verify Task 1 passes**

Run: `cd web && pnpm vitest run src/stores/usePlayClockStore.test.ts src/lib/boardOperations.test.ts && pnpm tsc -b`
Expected: PASS, 0 TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add web/src/stores/usePlayClockStore.ts web/src/stores/usePlayClockStore.test.ts web/src/lib/boardOperations.ts web/src/lib/boardOperations.test.ts
git commit -m "feat(play): add wall-clock timer store and pure board operations module"
```

---

### Task 2: Install `zundo` & Build `usePlayStore` (`web/src/stores/usePlayStore.ts`)

**Files:**
- Modify: `web/package.json`, `web/pnpm-lock.yaml`
- Create: `web/src/stores/usePlayStore.ts`
- Create: `web/src/stores/usePlayStore.test.ts`
- Modify: `web/src/stores/index.ts`

**Interfaces:**
- Consumes: `temporal` from `zundo`; `useStore` from `zustand`; `useShallow` from `zustand/react/shallow`; `todayDateString` from `@/lib/date`; `EnginePort` from `@/services/engine`; `usePlayClockStore`, `useSessionStore`, `useRecordsStore`, `selectDailySession`, `selectPrimarySession`; `boardOperations.ts`.
- Produces (re-exported via `web/src/stores/index.ts`):
  - `usePlayStore`: Zustand store with `.temporal` (`zundo` `TemporalState<{ values: number[]; notes: number[] }>`):
    - Data fields: `puzzle: Puzzle | null`, `values: number[]`, `notes: number[]`, `selectedCell: number | null`, `notesMode: boolean`, `paused: boolean`, `status: 'idle' | 'playing' | 'won'`, `mistakes: number`, `hintsUsed: number`, `activeHint: HintKind | null`, `isDaily: boolean`, `dailyDate: string | null`, `variant: VariantKind`, `difficulty: Difficulty`, `loading: boolean`, `hintLoading: boolean`, `errorMsg: string | null`.
    - Pure / synchronous actions: `selectCell(cell: number | null)`, `moveSelection(dr: number, dc: number)`, `inputDigit(digit: number, asNote?: boolean)`, `eraseCell()`, `toggleNotesMode()`, `toggleAllNotes()`, `undo()`, `redo()`, `revealHint()`, `clearHint()`, `setPaused(paused: boolean)`.
    - Session orchestration actions:
      - `consumeRouteLaunch(locationKey: string, intent: PlayLaunchIntent | null, engine: EnginePort): boolean` — deduplicates React 19 `<StrictMode>` double-mounts by `locationKey` (reset inside `reset()`), delegates to `launchFromIntent`, and returns `true` when `intent !== null` was newly consumed so the caller strips URL search params via `replace: true`.
      - `launchFromIntent(intent: PlayLaunchIntent | null, engine: EnginePort): Promise<void>`
      - `startNewGame(variant: VariantKind, difficulty: Difficulty, opts: { seed?: number; isDaily?: boolean } | undefined, engine: EnginePort): Promise<void>`
      - `confirmAbandonAndStartNew(engine: EnginePort): Promise<void>`
      - `requestHint(engine: EnginePort): Promise<void>`
      - `flushSession(): void`
      - `reset(): void`
  - `usePlayHistory(): { canUndo: boolean; canRedo: boolean }` — reactive selector over `usePlayStore.temporal`.

- [ ] **Step 1: Install `zundo` in `web/`**

Run: `cd web && pnpm add zundo`
Expected: `zundo` added to `web/package.json` dependencies cleanly.

- [ ] **Step 2: Write failing tests in `web/src/stores/usePlayStore.test.ts`**

Create `web/src/stores/usePlayStore.test.ts` covering:
1. **Board edits & `zundo` temporal history (Review Focus #4):**
   - `inputDigit` cleans peer notes; `undo()` restores both digit and peer notes; `redo()` reapplies; a new edit clears redo stack.
   - `selectCell`, `toggleNotesMode`, `setPaused`, `clearHint` do NOT push entries into `usePlayStore.temporal.getState().pastStates`.
   - `undo()` / `redo()` are no-ops while `paused === true` or `status === 'won'`, clear `activeHint`, and schedule a debounced save.
   - Switching puzzles clears `pastStates` and `futureStates` so `undo()` never reverts into a prior puzzle.
2. **Direct `#/play` refresh restore (Review Focus #1):**
   - With a saved `Classic / Hard` session in `useSessionStore` and empty `usePlayStore`, calling `launchFromIntent(null, engine)` restores `Classic / Hard` without calling `engine.generatePuzzle` and without archiving it as abandoned!
   - When `usePlayStore` already holds an active `status === 'playing'` game, `launchFromIntent(null, engine)` keeps the active in-memory game and its `zundo` undo history untouched.
3. **Daily Challenge rematch archives normal save (Review Focus #2):**
   - With a progressed normal `Diagonal / Medium` session saved in `useSessionStore.byVariant.Diagonal`, winning today's Daily Challenge (`Diagonal / Medium`) and calling `startNewGame('Diagonal', 'Medium', { isDaily: false }, engine)` archives the normal `Diagonal` session as `outcome: 'abandoned'` in `useRecordsStore.history` before starting the fresh normal puzzle.
4. **Midnight rollover & daily restore safety:**
   - Launching a daily challenge at `2026-12-25 23:59:50`, crossing midnight to `2026-12-26 00:01:00`, and calling `flushSession()` preserves `daily.date === '2026-12-25'`.
   - Launching today's daily with a different `(variant, seed)` than a stale entry in `sessionStore.daily` generates fresh instead of restoring the wrong puzzle.
5. **Async concurrency & persistence cadence:**
   - Superseding an in-flight generation with a restored session cancels the pending engine generation and ignores the stale resolution.
   - Stale hints whose board `values` changed before resolution are discarded; requesting a hint while one is active toggles it off without calling `engine.getHint`.
   - Routine edits debounce `useSessionStore` writes by `450ms`; `setPaused(true)` and `flushSession()` persist immediately; winning clears the saved session slot and records completion once (and replaying the same seed resets `recordedWinKey` so a second win records again).

- [ ] **Step 3: Run test to verify it fails**

Run: `cd web && pnpm vitest run src/stores/usePlayStore.test.ts`
Expected: FAIL (`./usePlayStore` does not exist yet).

- [ ] **Step 4: Implement `usePlayStore.ts` and export Play stores from `web/src/stores/index.ts`**

1. Implement `web/src/stores/usePlayStore.ts` wrapping `create` with `temporal(...)`:
   - `partialize: (s) => ({ values: s.values, notes: s.notes })`
   - `limit: 200`
   - `equality: (past, current) => areNumberArraysEqual(past.values, current.values) && areNumberArraysEqual(past.notes, current.notes)`
   - Module-scoped controller state (`reqSeq`, `hintSeq`, `recordedWinKey`, `lastConsumedRouteKey`, `saveDebounceTimer`, `prefetchTimer`) cleared cleanly in `reset()`.
   - `setPaused(paused)` calls `usePlayClockStore.getState().pause()` + `flushSession()` when pausing; when unpausing, the lifecycle hook resumes the clock cleanly (or `setPaused(false)` just sets `paused: false` and `usePlayLifecycle` syncs clock start/pause whenever `status/paused/loading/timerBlocked` changes — single source of truth!).
   - Helper `archiveOverwrittenNormalSession(variant)` called whenever starting a new non-daily puzzle (`startNewGame` with `!opts?.isDaily`) so both Modes/Archive launches AND Daily VictoryDialog rematches safely archive any overwritten normal session!
   - `usePlayHistory()` uses `useStore(usePlayStore.temporal, useShallow((s) => ({ canUndo: s.pastStates.length > 0, canRedo: s.futureStates.length > 0 })))`.
2. Export `usePlayClockStore`, `usePlayStore`, and `usePlayHistory` from `web/src/stores/index.ts`.

- [ ] **Step 5: Run tests, lint, and typecheck**

Run: `cd web && pnpm format && pnpm lint && pnpm tsc -b && pnpm vitest run src/stores/usePlayStore.test.ts`
Expected: PASS, 0 lint warnings, 0 TypeScript errors.

- [ ] **Step 6: Commit**

```bash
git add web/package.json web/pnpm-lock.yaml web/src/stores/usePlayStore.ts web/src/stores/usePlayStore.test.ts web/src/stores/index.ts
git commit -m "feat(play): implement Zustand + zundo usePlayStore replacing reducer and session hook logic"
```

---

### Task 3: URL-Driven Play Routing (`buildPlayRoute`, `parsePlaySearchParams`, `useLaunchPlay`)

**Files:**
- Modify: `web/src/app/routes.ts:1-42`
- Create: `web/src/app/routes.test.ts`

**Interfaces:**
- Consumes: `DifficultySchema`, `VariantKindSchema` from `@/lib/schemas`; `PlayLaunchIntent` from `@/lib/types`; `useNavigate` from `react-router`.
- Produces (`web/src/app/routes.ts`):
  - `export function buildPlayRoute(intent: PlayLaunchIntent): string` — returns `/play?variant=...&difficulty=...&mode=new|resume[&seed=...][&daily=1]`.
  - `export function parsePlaySearchParams(search: string): PlayLaunchIntent | null` — parses and validates URL query parameters; returns `null` when empty or when `variant`/`difficulty` fails Zod validation; ignores invalid/non-positive/unsafe `seed` values.
  - `export function useLaunchPlay(): (intent: PlayLaunchIntent) => void` — preloads `PlayView` chunk and navigates smoothly via `startTransition` to `buildPlayRoute(intent)`.

- [ ] **Step 1: Write failing unit tests in `web/src/app/routes.test.ts`**

Create `web/src/app/routes.test.ts` testing:
1. Round-trip `parsePlaySearchParams(buildPlayRoute(intent).split('?')[1])` for:
   - normal new game (`{ variant: 'Killer', difficulty: 'Hard', resumeSaved: false }`),
   - resumed variant (`{ variant: 'Jigsaw', difficulty: 'Medium', resumeSaved: true }`),
   - seeded rematch (`{ variant: 'Classic', difficulty: 'Expert', seed: 9090, resumeSaved: false }`),
   - daily challenge (`{ variant: 'Diagonal', difficulty: 'Medium', seed: 123456, isDaily: true, resumeSaved: true }`).
2. Empty search string (`''` or `'?'`) returns `null`.
3. Malformed `variant` or `difficulty` (`?variant=Invalid&difficulty=Easy`) returns `null` without throwing.
4. Invalid `seed` (`seed=abc`, `seed=0`, `seed=-5`, `seed=999999999999999999`) is safely omitted (`seed: undefined`) while valid `variant`/`difficulty` still parses.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && pnpm vitest run src/app/routes.test.ts`
Expected: FAIL (`buildPlayRoute` and `parsePlaySearchParams` do not exist yet).

- [ ] **Step 3: Implement `buildPlayRoute`, `parsePlaySearchParams`, and `useLaunchPlay` in `web/src/app/routes.ts`**

Add the three typed helpers with JSDoc comments and strict validation against `VariantKindSchema` / `DifficultySchema` and `Number.isSafeInteger(parsed) && parsed > 0`.

- [ ] **Step 4: Run tests and typecheck**

Run: `cd web && pnpm vitest run src/app/routes.test.ts && pnpm tsc -b`
Expected: PASS, 0 TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add web/src/app/routes.ts web/src/app/routes.test.ts
git commit -m "feat(router): add typed URL search-param builders and parsers for Play route"
```

---

### Task 4: Thin `usePlayLifecycle`, Refactor `PlayView` Family & Remove `.tab-panel` Keep-Alive

**Files:**
- Create: `web/src/features/play/hooks/usePlayLifecycle.ts`
- Delete: `web/src/features/play/hooks/usePlaySession.ts`
- Delete: `web/src/features/play/model/gameState.ts`
- Delete: `web/src/features/play/model/gameState.test.ts`
- Modify: `web/src/features/play/hooks/usePlayHotkeys.ts:1-67`
- Modify: `web/src/features/play/components/PlayHeader.tsx:1-235`
- Modify: `web/src/features/play/components/VictoryDialog.tsx:1-83`
- Modify: `web/src/features/play/PlayView.tsx:1-265`
- Modify: `web/src/app/App.tsx:1-164`
- Modify: `web/src/styles/base.css:75-95`
- Modify: `web/src/features/play/PlayView.test.tsx:1-570`

**Interfaces:**
- Consumes: `usePlayStore`, `usePlayClockStore`, `usePlayHistory` from `@/stores`; `parsePlaySearchParams`, `ROUTES`, `useLaunchPlay`, `useSmoothNavigate` from `@/app/routes`; `EnginePort`, `sharedEngineClient` from `@/services/engine`.
- Produces:
  - `web/src/features/play/hooks/usePlayLifecycle.ts`:
    - `export function usePlayLifecycle(options: { engine: EnginePort; timerBlocked: boolean; onBeforeResetPopovers: () => void }): void`
    - Parses `location.search` via `parsePlaySearchParams`, delegates to `usePlayStore.getState().consumeRouteLaunch(location.key, intent, engine)` (keeping `stores/` strictly acyclic with zero imports from `features/` or `app/`), and calls `navigate(ROUTES.play, { replace: true })` whenever `location.search !== ''`.
    - Manages the 1s clock interval (`start()` + `setInterval(() => syncNow(), 1000)` when `status === 'playing' && !paused && !loading && !timerBlocked`, `pause()` on cleanup).
    - Attaches `visibilitychange` (`hidden`) and `pagehide` flush listeners, and pauses + flushes on unmount.
  - `web/src/features/play/PlayView.tsx`:
    - `export interface PlayViewProps { engine?: EnginePort; }` (zero `launchIntent`, `launchNonce`, `isActive`, or `onBackHome` props!).
  - `web/src/features/play/components/VictoryDialog.tsx`:
    - Drops `elapsedSeconds` prop (reads `usePlayClockStore((s) => s.displaySeconds)` reactively); adds `isDaily: boolean` (renders 「继续同玩法」 when `isDaily`, 「再来一局」 otherwise).

- [ ] **Step 1: Rewrite `web/src/features/play/PlayView.test.tsx` against the new URL-driven `PlayView` API and Review Focus cases**

Update `web/src/features/play/PlayView.test.tsx` to wrap `<PlayView engine={engine} />` in `<MemoryRouter initialEntries={[buildPlayRoute(...)]}>` with a companion `<Route path="/" element={<div>HOME_ROUTE</div>} />`, and assert:
1. All existing behaviors: input guards while paused, stale hint discard, reactive bookmark sync, rules popover, candidate fill/clear toggle, zero localStorage writes on routine 1s ticks + flush on pause/pagehide/unmount, same-seed replay wins twice, Chinese hint HUD + overlay, victory dialog closes on unmount/back home, new-game confirmation popover, resuming daily challenge hides 新开一局, midnight rollover date pinning + mismatched daily variant/seed rejection.
2. **Review Focus #3 (`<StrictMode>` double-mount + URL cleanup):** Rendering `<StrictMode><MemoryRouter initialEntries={['/play?variant=Classic&difficulty=Hard&mode=new']}>...</StrictMode>` calls `engine.generatePuzzle` strictly ONCE and replaces location search to `''`.
3. **Review Focus #1 (Direct `#/play` refresh):** Rendering `<MemoryRouter initialEntries={['/play']}>` with a saved `Classic / Hard` session restores `Classic / Hard` without invoking `engine.generatePuzzle`.
4. **Review Focus #2 (Daily VictoryDialog CTA):** Winning a Daily Challenge shows 「继续同玩法」; clicking it archives any existing progressed normal session of that variant as `abandoned` and starts a fresh normal game.

- [ ] **Step 2: Run `PlayView.test.tsx` to verify it fails**

Run: `cd web && pnpm vitest run src/features/play/PlayView.test.tsx`
Expected: FAIL (new `PlayView` props/URL routing and `VictoryDialog` 「继续同玩法」 not implemented yet).

- [ ] **Step 3: Implement `usePlayLifecycle`, refactor Play components & `App.tsx`, delete `usePlaySession.ts`, `gameState.ts`, and `.tab-panel`**

1. Create `web/src/features/play/hooks/usePlayLifecycle.ts` calling `usePlayStore.getState().consumeRouteLaunch(location.key, intent, engine)` so `stores/` never imports `features/` or `app/` and `usePlayStore.getState().reset()` cleanly resets `lastConsumedRouteKey` between tests.
2. Refactor `web/src/features/play/hooks/usePlayHotkeys.ts` to take `{ enabled, onRequestHint }` and invoke `usePlayStore.getState()` actions directly (`moveSelection`, `inputDigit`, `eraseCell`, `toggleNotesMode`, `undo`, `redo`).
3. Refactor `web/src/features/play/components/PlayHeader.tsx`: `<PlayClock />` reads `usePlayClockStore((s) => s.displaySeconds)`; remove `clock` and `isActive` props from `PlayHeaderLeft` and `PlayHeaderRight`.
4. Refactor `web/src/features/play/components/VictoryDialog.tsx`: read `elapsedSeconds = usePlayClockStore((s) => s.displaySeconds)` directly inside the component; add `isDaily: boolean` and render `{isDaily ? '继续同玩法' : '再来一局'}`.
5. Refactor `web/src/features/play/PlayView.tsx`: accept `{ engine = sharedEngineClient }: PlayViewProps`, subscribe to `usePlayStore` + `usePlayHistory()`, wire `usePlayLifecycle` + `usePlayHotkeys` + `useSmoothNavigate()`, and pass `isDaily={state.isDaily}` to `VictoryDialog`.
6. Update `web/src/app/App.tsx`: mount `<Route path={ROUTES.play} element={<PlayView engine={engine} />} />` normally, wire `handleLaunchPlay = useLaunchPlay()`, and delete `playMounted`, `launchIntent`, `launchNonce`, `isPlayRoute`, and the `.tab-panel` wrapper.
7. Delete `.tab-panel` and `.tab-panel.is-hidden` from `web/src/styles/base.css`.
8. Delete `web/src/features/play/hooks/usePlaySession.ts`, `web/src/features/play/model/gameState.ts`, and `web/src/features/play/model/gameState.test.ts`.
9. Reset `usePlayStore.getState().reset()` in `beforeEach` of `App.test.tsx` (and `PlayView.test.tsx`) so Play store state stays isolated between tests.

- [ ] **Step 4: Run full lint, typecheck, and Vitest suite**

Run: `cd web && pnpm format && pnpm lint && pnpm tsc -b && pnpm vitest run`
Expected: All test files pass, 0 lint warnings, 0 TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add web/src/
git commit -m "refactor(play): migrate PlayView to URL-driven routing and usePlayStore, removing tab-panel keep-alive"
```

---

### Task 5: Unify Direct Router Navigation Across All 7 Screens (Eliminate Callback Prop-Drilling)

**Files:**
- Modify: `web/src/app/App.tsx`
- Modify: `web/src/features/home/HomeView.tsx`
- Modify: `web/src/features/modes/ModesView.tsx`
- Modify: `web/src/features/archive/ArchiveView.tsx`
- Modify: `web/src/features/records/RecordsView.tsx`
- Modify: `web/src/features/academy/AcademyHubView.tsx`
- Modify: `web/src/features/academy/LessonDetailView.tsx`
- Modify: `web/src/features/home/HomeView.test.tsx`
- Modify: `web/src/features/modes/ModesView.test.tsx`
- Modify: `web/src/features/archive/ArchiveView.test.tsx`
- Modify: `web/src/features/records/RecordsView.test.tsx`
- Modify: `web/src/features/academy/AcademyView.test.tsx`
- Modify: `web/src/app/App.test.tsx`

**Interfaces:**
- Consumes: `ROUTES`, `useSmoothNavigate`, `useLaunchPlay` from `@/app/routes`; `useParams` from `react-router`.
- Produces (zero navigation callback props across screens):
  - `HomeView()`: no props; uses `useSmoothNavigate()` and `useLaunchPlay()`.
  - `ModesView()`: no props; uses `useSmoothNavigate()` and `useLaunchPlay()`.
  - `ArchiveView({ initialTab })`: drops `onBackHome` and `onLaunchPlay`; uses `useSmoothNavigate()` and `useLaunchPlay()`.
  - `RecordsView()`: no props; uses `useSmoothNavigate()`.
  - `AcademyHubView()`: no props; uses `useSmoothNavigate()`.
  - `LessonDetailView({ lessonId? })`: reads `useParams().lessonId` (with optional `lessonId` prop override for direct rendering); drops `onBackToHub` and `onNavigateLesson`; uses `useSmoothNavigate()`.
  - `App.tsx`: pure route table with zero wrapper boilerplate (except `<LessonDetailRoute />` or `key={lessonId}` inside `LessonDetailView` children so switching lessons resets player/drill state cleanly!).

- [ ] **Step 1: Update view tests (`HomeView.test.tsx`, `ModesView.test.tsx`, `ArchiveView.test.tsx`, `RecordsView.test.tsx`, `AcademyView.test.tsx`) to verify real `<MemoryRouter>` transitions**

Update the 5 view test files to render each screen inside `<MemoryRouter>` with a tiny `<LocationSpy />` route target for `/play` (displaying `location.pathname + location.search`) and destination routes (`/`, `/modes`, `/academy`, `/academy/:lessonId`, `/archive`, `/records`), asserting that clicking Start / Resume / Replay / Back / Open Academy / Lesson Card navigates to the exact expected route & Play query string (parsed via `parsePlaySearchParams`).

- [ ] **Step 2: Run the 5 view tests to verify they fail**

Run: `cd web && pnpm vitest run src/features/home/HomeView.test.tsx src/features/modes/ModesView.test.tsx src/features/archive/ArchiveView.test.tsx src/features/records/RecordsView.test.tsx src/features/academy/AcademyView.test.tsx`
Expected: FAIL (views still expect prop callbacks instead of navigating via router hooks).

- [ ] **Step 3: Remove navigation callback props from all 6 screens and simplify `App.tsx`**

1. Update `HomeView.tsx`, `ModesView.tsx`, `ArchiveView.tsx`, `RecordsView.tsx`, `AcademyHubView.tsx`, and `LessonDetailView.tsx` to call `useSmoothNavigate()` and `useLaunchPlay()` directly.
2. In `LessonDetailView.tsx`: read `const { lessonId: routeLessonId = '' } = useParams(); const activeId = lessonId ?? routeLessonId;` and keep `key={activeLesson.id}` on `<LessonPlayer>` and `<PracticeDrill>` (and reset `modeTab` when `activeLesson.id` changes, or keep `<LessonRouteWrapper>` keying `<LessonDetailView key={lessonId} />` in `App.tsx` so switching prev/next lesson resets `modeTab` to `'demo'` cleanly!). Keeping `function LessonRoute() { const { lessonId = '' } = useParams(); return <LessonDetailView key={lessonId} lessonId={lessonId} />; }` guarantees clean state reset on prev/next lesson navigation!
3. Simplify `web/src/app/App.tsx` to pure route bindings (zero `onBackHome`, `onLaunchPlay`, `onOpenAcademy`, `onSelectLesson` callbacks).

- [ ] **Step 4: Run full verification gate (`format`, `lint`, `format:check`, `test`, `build`)**

Run: `cd web && pnpm format && pnpm lint && pnpm format:check && pnpm test && pnpm build`
Expected:
- `oxlint`: 0 warnings, 0 errors
- `oxfmt --check`: clean
- `vitest run`: all tests pass (including `App.test.tsx` full 7-screen end-to-end flow!)
- `tsc -b && vite build`: clean build, exit 0.

- [ ] **Step 5: Commit**

```bash
git add web/src/
git commit -m "refactor(router): unify direct router navigation across all screens and remove prop-drilling"
```
