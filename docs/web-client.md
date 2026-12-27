# Web Client Architecture (`web/`)

The NineGrid web client is a purely client-side SPA built with **React 19** (compiled with **React Compiler 1.0**), **TypeScript 7**, **Vite 8** (Rolldown), **React Router 8**, **Zustand 5** + **Zundo**, **Zod 4**, **Ark UI 5**, **CVA + CSS Modules**, **Comlink**, **Vitest 5**, and **OXC (`oxlint` + `oxfmt`)**.

---

## Strict 4-Layer Unidirectional Structure

```text
web/src/
├── main.tsx                     # Root mount, global tokens/base CSS imports
├── styles/
│   ├── tokens.css               # Paper & Ink Light/Dark design tokens & shared layout coords
│   └── base.css                 # Minimal reset, View Transition theme animation, .app-shell
├── app/
│   ├── App.tsx                  # HashRouter, 7 routes, ErrorBoundary, theme DOM subscription
│   └── routes.ts                # Canonical paths, URL play-intent encoder/parser, route preloaders
├── features/                    # Screen features (ZERO cross-feature imports)
│   ├── home/                    # Full-bleed HomeView + interactive hero SudokuBoard
│   ├── modes/                   # ModesView (5-variant RadioGroup, live board preview, seed launch)
│   ├── play/                    # PlayView, PlayHeader, ControlPanel, HintHud, lazy VictoryDialog,
│   │                            # usePlayLifecycle, usePlayHotkeys, hintFormatter
│   ├── archive/                 # ArchiveView (Bookmarks with inline notes + 100-entry filterable History)
│   ├── records/                 # RecordsView (mastery rings, 28-day footprint, 5×4 conquest tiles)
│   └── academy/                 # AcademyHubView, LessonDetailView, LessonPlayer, PracticeDrill,
│                                # data/catalog.ts (lazy per-tier loader) + 5 tier data modules
├── ui/                          # Atomic CVA + CSS Modules primitives (no feature coupling)
│   ├── SudokuBoard/             # Shared DOM 9×9 grid + SVG overlay (play / compact / hero modes)
│   ├── Button.tsx, IconButton.tsx, Card.tsx, Badge.tsx, EmptyState.tsx, ErrorBoundary.tsx
│   ├── Popover.tsx, ModalDialog.tsx, SegmentedControl.tsx, Progress.tsx
│   ├── SubpageLayout.tsx, BookmarkButton.tsx, CopySeedButton.tsx, ThemeToggleButton.tsx
│   └── VariantArtwork.tsx
├── stores/                      # Reactive Zustand v3 persistence & live Play stores
│   ├── zodStorage.ts            # Schema-validated localStorage PersistStorage adapter
│   ├── usePreferencesStore.ts   # ninegrid_prefs_v3 (theme)
│   ├── useSessionStore.ts       # ninegrid_sessions_v3 (per-variant + dated daily saves)
│   ├── useRecordsStore.ts       # ninegrid_records_v3 (stats, history, bookmarks, daily, lessons)
│   ├── usePlayStore.ts          # Live game state + zundo temporal undo/redo (200-step limit)
│   └── usePlayClockStore.ts     # Wall-clock delta timer isolated from board re-renders
├── services/engine/
│   ├── types.ts                 # EnginePort interface (clean DI for tests)
│   ├── engine.worker.ts         # Dedicated Comlink + WASM Web Worker
│   ├── engineClient.ts          # Cached WebAssembly.Module, preemption, 8-slot prefetch pool
│   └── pkg/                     # Generated wasm-bindgen + tsify outputs
└── lib/                         # Pure framework-agnostic utilities (zero React/DOM/storage)
    ├── schemas.ts               # Zod v4 schemas — single source of truth for TS types (z.infer)
    ├── types.ts                 # Re-exported z.infer types + PlayLaunchIntent
    ├── variants.ts              # VARIANT_LIST, VARIANT_MAP, DIFFICULTY_*, sample preview boards
    ├── conflicts.ts             # Peer bitsets, <0.1ms sync conflicts, computeCandidateMasks
    ├── boardOperations.ts       # Pure cell edit, note cleanup, and progress helpers
    ├── dailySeed.ts             # Deterministic Daily Challenge math matching Rust daily.rs
    ├── date.ts, format.ts       # Local YYYY-MM-DD formatting, 28-day windows, clock formatting
    └── theme.ts                 # Single owner of documentElement theme & View Transition reveal
```

**Layering rule**: Dependencies flow strictly downward (`app/` → `features/` → `ui/` → `stores/` + `services/` + `lib/`). Peer directories under `features/` never import from one another.

---

## Routing & Launch Intent Flow

All 7 screens run as standard lazy-loaded `HashRouter` routes inside `App.tsx` (no hidden keep-alive tab panels):

| Route | Screen | Highlights |
|---|---|---|
| `#/` | `HomeView` | Editorial brand wordmark, Resume/Start CTA, Daily Challenge, 4-row menu, tilted interactive `SudokuBoard` |
| `#/modes` | `ModesView` | 5-variant & 4-difficulty Ark UI RadioGroups, live read-only `SudokuBoard` preview, custom `#seed` input |
| `#/play` | `PlayView` | Distraction-free board, 3×3 keypad, keyboard shortcuts, inline `HintHud`, lazy `VictoryDialog` |
| `#/archive` | `ArchiveView` | Ark UI Tabs separating Bookmarks (inline 80-char notes) & filterable 100-entry History |
| `#/records` | `RecordsView` | Ark UI circular mastery rings (`x/20`, `x/23`), 28-day daily stamp grid, 5×4 conquest matrix |
| `#/academy` | `AcademyHubView` | Lightweight catalog (`catalog.ts`), tier `SegmentedControl` filter, linear mastery bar |
| `#/academy/:lessonId` | `LessonDetailView` | Lazy per-tier lesson load, Ark UI `Tabs` (`demo` walkthrough + `drill` practice) |

### URL-Driven Play Launch
- Launching a game from Home, Modes, or Archive encodes `variant`, `difficulty`, `mode` (`new` | `resume`), optional `seed`, and optional `daily=1` into `/play` search params via `buildPlayRoute()`.
- `PlayView` parses the params via `parsePlaySearchParams()`, invokes `usePlayStore.getState().launchFromIntent(intent, engine)`, and immediately calls `navigate(ROUTES.play, { replace: true })`.
- Refreshing `#/play` therefore restores the active saved session instead of re-generating a new puzzle, while navigating away and back within the same tab preserves in-memory `usePlayStore` state and full undo/redo history.

---

## State Management & v3 Persistence

### Persisted Stores (`localStorage` + Zod v4 Validation)
Every persisted store uses `createValidatedStorage()` (`zodStorage.ts`), which validates hydrated JSON against Zod schemas and gracefully resets corrupted or quota-blocked entries without throwing:

| Store | Storage Key | Responsibility |
|---|---|---|
| `usePreferencesStore` | `ninegrid_prefs_v3` | `{ theme: 'light' \| 'dark' }` (~40-byte payload read synchronously by an inline `<script>` in `web/index.html` before first paint to eliminate dark-mode FOUC) |
| `useSessionStore` | `ninegrid_sessions_v3` | `byVariant` (independent active save per variant) + `daily` (explicit `{ date: YYYY-MM-DD }` matching, avoiding hash recomputation) |
| `useRecordsStore` | `ninegrid_records_v3` | Strongly-typed nested `stats[variant][difficulty]`, `history` (capped at 100, discriminated union `'won' \| 'abandoned'`), `bookmarks`, `dailyCompletedDates`, and `completedLessons` (validated against the 23 canonical `LESSON_IDS`) |

### Live Play State & Clock Isolation
- **`usePlayStore` (`zustand` + `zundo`)**:
  - Tracks `{ values, notes }` in `zundo`'s `temporal` middleware (`limit: 200`, array-equality deduplication) so non-mutating UI actions never pollute undo history and switching puzzles cleanly resets temporal stacks.
  - Manages sequence guards (`reqSeq`, `hintSeq`), win deduplication (`recordedWinKey`), debounced `450ms` session saves, and immediate flush on puzzle load, pause, unmount, `visibilitychange (hidden)`, and `pagehide`.
  - Automatically archives any progressed session (`hasSessionProgress`) as `'abandoned'` before overwriting or restarting; untouched empty boards are never logged.
- **`usePlayClockStore`**:
  - Tracks `baseSeconds`, `startedAtMs`, and reactive `displaySeconds` using wall-clock deltas so timer accuracy survives background tab throttling.
  - Subscribed exclusively by the header clock readout and `VictoryDialog` — ticking every second triggers **zero** board re-renders and **zero** `localStorage` writes.

---

## Non-Blocking WASM Worker (`web/src/services/engine/`)

- **`EngineClient`** (implementing `EnginePort`) runs all `sudoku-wasm` calls inside `engine.worker.ts` via Comlink.
- **Single-compile WASM sharing**: Compiles `sudoku_wasm_bg.wasm` once via `WebAssembly.compileStreaming` on the main thread and passes the compiled `WebAssembly.Module` to the worker; terminating and respawning a worker on rapid variant/difficulty switches costs `< 1ms`.
- **Foreground preemption & idle prefetch**: User-triggered `generatePuzzle` or `getHint` requests immediately preempt obsolete background prefetch jobs; idle prefetch fills a bounded **8-slot** in-memory pool for instant New Game transitions.
- **Synchronous board feedback**: Keystroke conflicts and candidate recalculations run synchronously in TypeScript (`web/src/lib/conflicts.ts`, `< 0.1ms`) with `WeakMap`-cached peer tables.

---

## Styling, Atomic UI Primitives & Bundle Splitting

- **CSS Modules + CVA (No Tailwind)**: `base.css` holds only minimal reset and View Transition theme reveal rules; all component skins live in co-located `src/ui/*.module.css` using `class-variance-authority` (`cva`) and `clsx`, while feature modules handle page layout only.
- **Theme switching**: `web/src/lib/theme.ts` coordinates instant theme updates and GPU-composited circular View Transition reveals expanding into dark mode and collapsing back into light mode.
- **Unified `SudokuBoard`**: One DOM + SVG component renders all 5 variants across 3 presentation modes (`play`, `compact` read-only preview, and `hero` interactive tilted Home board with delegated hover selection).
- **Bundle splitting**:
  - `AcademyHubView`, `HomeView`, `RecordsView`, and persistence schemas import only the ~2 kB `data/catalog.ts` metadata module (`ACADEMY_CATALOG`), keeping all 23 lesson board payloads out of the initial and Hub chunks.
  - `LessonDetailView` dynamically imports only the required tier module (`beginner`, `intermediate`, `advanced`, `master`, or `variants`) with hover/focus preloading.
  - `VictoryDialog` is lazily loaded via `React.lazy` only when `status === 'won'`.
