# NineGrid Full Architectural Refactor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Execute a clean, full-stack architectural refactor across Rust (`sudoku-core`, `sudoku-wasm`) and Web (`web/src`), unifying wire contracts to `camelCase`, removing all legacy compatibility and dead code, consolidating shared libraries and UI primitives, migrating persistence to Zod-validated Zustand stores, and modularizing overgrown files.

**Architecture:** Rust Serde DTOs and WASM exports emit strict `camelCase`; `solver/logic` splits by deduction tier and shares Killer cage pruning with `exact.rs`; `fallback.rs` caches verified base puzzles in a 20-slot `OnceLock` table. On the Web, `app/` → `features/` → `ui/` → `stores/` + `services/` + `lib/` enforces strict unidirectional imports with zero cross-feature coupling, Zod `lib/schemas.ts` is the sole TS type source, and Zustand `persist` stores replace `storage.ts`.

**Tech Stack:** Rust 2024, `serde`, `wasm-bindgen`, `wasm-opt`, React 19, TypeScript 7, Vite 8, Vitest 5, `zustand`, `zod` v4, `@ark-ui/react` v5, `react-router` v8, `react-hotkeys-hook`, `lucide-react`, `clsx`, `oxlint`, `oxfmt`.

**Spec:** `docs/superpowers/specs/2026-12-26-full-refactor-design.md`

## Global Constraints

- Clean break (zero legacy `moge_sudoku_*` keys, zero `moge-sudoku:` prefix, zero optional/default legacy `MatchRecord` fields, zero migration shims).
- Shared pure logic stays in `web/src/lib/` (never `domain/`).
- 100% `camelCase` wire fields and WASM JS function names (`generatePuzzle`, `getHint`, `solvePuzzle`).
- Zero cross-feature imports under `web/src/features/`.
- Code style: logical blank lines separating phases/blocks and detailed doc comments explaining intent and invariants.
- Commits: granular, cohesive conventional commits (no `phase*` messages).
- Keep `HomeView`'s 35-line tilted decorative hero board bespoke (sharing only `SAMPLE_CLASSIC_BOARD`), while migrating `VariantBoardPreview` onto read-only `<SudokuBoard>`.

## Review Focus

1. Corrupted or outdated `localStorage` JSON (e.g., pre-refactor `moge_sudoku_*` or invalid v2 payloads) must never crash Zustand rehydration — `createValidatedStorage` must silently discard invalid data and restore clean defaults.
2. `PlayView` timer ticks must never trigger `localStorage` reads or writes; elapsed time must still flush accurately when pausing, navigating away (`isActive -> false`), or closing/hiding the tab (`pagehide` / `visibilitychange`).
3. Toggling a bookmark in `ArchiveView` while `PlayView` stays mounted in the DOM must immediately update the star state in `PlayView` with zero stale UI.
4. `HintKind` Serde serialization must keep `kind` tags as PascalCase (`MistakeFound`, `LogicalPlacement`, `RevealCell`, `AlreadySolved`) while serializing variant fields in `camelCase` (`wrongCells`, `primaryTechnique`, `targetCell`, etc.).
5. Shared `killer_pruning` helper must preserve exact contradiction detection (`false`) in `exact.rs` AND identical candidate eliminations in `logic/killer.rs` across both 2-cell and 3+-cell cages.

---

### Task 1: Rust Clippy Cleanliness, Shared Test Helper & Cached Fallback Pool

**Files:**
- Modify: `crates/sudoku-core/src/lib.rs`, `crates/sudoku-core/src/model/constraints.rs`, `crates/sudoku-core/src/analysis/hint.rs`, `crates/sudoku-core/src/analysis/grader.rs`, `crates/sudoku-core/src/solver/exact.rs`, `crates/sudoku-core/src/generator/fallback.rs`, `crates/sudoku-core/src/generator/mod.rs`, `crates/sudoku-core/src/generator/jigsaw.rs`, `crates/sudoku-core/src/generator/killer.rs`, `crates/sudoku-core/src/solver/logic.rs`

- [ ] Add `#[cfg(test)] pub(crate) fn parse_board(s: &str) -> [u8; 81]` in `crates/sudoku-core/src/lib.rs` and reuse in `hint.rs` and `grader.rs`.
- [ ] Replace manual `x & x.wrapping_neg()` with `.isolate_lowest_one()` and fix all `cargo clippy --workspace --all-targets -- -D warnings` issues.
- [ ] Add 20-slot `[OnceLock<Puzzle>; 20]` base puzzle cache to `crates/sudoku-core/src/generator/fallback.rs` plus a determinism & repeated-call test.
- [ ] Verify: `cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace`.
- [ ] Commit: `refactor(core): fix clippy warnings, share test board parser, and cache fallback base puzzles`.

### Task 2: Split Rust `solver/logic.rs` & Deduplicate Killer Cage Pruning

**Files:**
- Create: `crates/sudoku-core/src/solver/killer_pruning.rs`
- Create: `crates/sudoku-core/src/solver/logic/mod.rs`, `basic.rs`, `intermediate.rs`, `advanced.rs`, `killer.rs`
- Delete: `crates/sudoku-core/src/solver/logic.rs`
- Modify: `crates/sudoku-core/src/solver/mod.rs`, `crates/sudoku-core/src/solver/exact.rs`

- [ ] Extract `killer_pruning.rs` (`evaluate_cage_pruning`) supporting both 2-cell exact pair matching and 3+-cell union filtering, with unit tests for contradictions and eliminations.
- [ ] Migrate `SolverState::prune_killer_cages` in `exact.rs` to consume `evaluate_cage_pruning`.
- [ ] Split `solver/logic.rs` into `solver/logic/{mod,basic,intermediate,advanced,killer}.rs`, migrating `find_killer_cage_pruning` to consume `evaluate_cage_pruning`.
- [ ] Verify: `cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace`.
- [ ] Commit: `refactor(core): split solver logic into tier modules and unify Killer cage pruning`.

### Task 3: Unify Rust Serde & WASM Bridge to `camelCase`

**Files:**
- Modify: `crates/sudoku-core/src/model/types.rs`
- Modify: `crates/sudoku-wasm/src/dispatch.rs`, `crates/sudoku-wasm/src/lib.rs`
- Regenerate: `web/src/services/engine/pkg/*`

- [ ] Add `#[serde(rename_all = "camelCase")]` to DTO structs in `model/types.rs` and `#[serde(tag = "kind", rename_all_fields = "camelCase")]` to `HintKind`.
- [ ] Add `#[serde(rename_all = "camelCase")]` to `GenerateRequest`, `HintRequest`, `SolveRequest` in `dispatch.rs`; remove unused `GradeRequest`, `dispatch_grade`, and `grade_puzzle` WASM export; export `generatePuzzle`, `getHint`, `solvePuzzle` via `#[wasm_bindgen(js_name = ...)]`.
- [ ] Add Rust JSON contract tests pinning PascalCase `kind` tags and `camelCase` fields (`maxLogicTier`, `targetCell`, `wrongCells`, `primaryTechnique`, `fromCell`, `currentBoard`, `solutionCount`).
- [ ] Run `cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace` and `cd web && pnpm build:wasm`.
- [ ] Commit: `refactor(wasm): unify Serde wire contract and WASM exports to camelCase`.

### Task 4: Consolidate `web/src/lib/` & Clean Engine Client

**Files:**
- Modify: `web/package.json` (add `clsx`)
- Create: `web/src/lib/schemas.ts`, `web/src/lib/dailySeed.ts`
- Modify: `web/src/lib/types.ts`, `web/src/lib/variants.ts`, `web/src/lib/conflicts.ts`, `web/src/lib/conflicts.test.ts`
- Modify: `web/src/services/engine/engine.worker.ts`, `web/src/services/engine/engineClient.ts`, `web/src/services/engine/engineClient.test.ts`

- [ ] Install `clsx` (`cd web && pnpm add clsx`).
- [ ] Create `web/src/lib/schemas.ts` (strict camelCase Zod v4 schemas, zero legacy optionals/defaults, discriminated `MatchRecordSchema`) and slim `web/src/lib/types.ts` to re-export `z.infer` types + `PlayLaunchIntent` + `SolveResult`.
- [ ] Enhance `web/src/lib/variants.ts` with `shortName`, `VARIANT_MAP`, `getVariantMeta`, and canonical `SAMPLE_CLASSIC_BOARD` / `PREVIEW_JIGSAW_REGIONS` / `PREVIEW_KILLER_CAGES`.
- [ ] Add `computeCandidateMasks` to `web/src/lib/conflicts.ts` with unit tests.
- [ ] Create `web/src/lib/dailySeed.ts` using `ninegrid:` seed prefix.
- [ ] Update `engine.worker.ts` and `engineClient.ts` to call `generatePuzzle` / `getHint` with `{ puzzle, currentBoard }`, removing unused `solvePuzzle`.
- [ ] Verify: `cd web && pnpm test src/lib/conflicts.test.ts src/services/engine/engineClient.test.ts`.
- [ ] Commit: `refactor(lib): centralize Zod schemas, variant metadata, candidate math, and camelCase engine client`.

### Task 5: Build Zod-Validated Zustand Stores

**Files:**
- Create: `web/src/stores/zodStorage.ts`, `web/src/stores/useAppStore.ts`, `web/src/stores/useRecordsStore.ts`, `web/src/stores/useSessionStore.ts`, `web/src/stores/index.ts`, `web/src/stores/stores.test.ts`

- [ ] Implement `createValidatedStorage(stateSchema)` handling invalid/corrupt `localStorage` payloads gracefully.
- [ ] Implement `useAppStore` (`ninegrid_app_v2`), `useRecordsStore` (`ninegrid_records_v2` with `crypto.randomUUID()` IDs and 100-entry history cap), and `useSessionStore` (`ninegrid_sessions_v2`).
- [ ] Write comprehensive tests covering persistence round-trips, corrupt payload recovery, bookmark best-time syncing, abandoned-game progress guard, and primary session selection.
- [ ] Verify: `cd web && pnpm test src/stores/stores.test.ts`.
- [ ] Commit: `refactor(stores): add Zod-validated Zustand stores for app, records, and sessions`.

### Task 6: Extract Shared UI Primitives & SudokuBoard Preview Mode

**Files:**
- Create: `web/src/ui/SubpageLayout/SubpageLayout.tsx`, `SubpageLayout.module.css`, `index.ts`
- Create: `web/src/ui/Badge/Badge.tsx`, `Badge.module.css`, `index.ts`
- Create: `web/src/ui/BookmarkButton.tsx`, `web/src/ui/BookmarkButton.module.css`
- Create: `web/src/ui/CopySeedButton.tsx`, `web/src/ui/CopySeedButton.module.css`
- Move/Modify: `web/src/ui/ModalDialog/` (from `features/play/components/ModalDialog`, removing `leadingVisual`)
- Modify: `web/src/ui/ThemeToggleButton.tsx`, `web/src/ui/ThemeToggleButton.test.tsx`
- Modify: `web/src/ui/SudokuBoard/SudokuBoard.tsx`, `SudokuBoard.module.css`, `SudokuBoard.test.tsx`
- Modify: `web/src/styles/base.css`

- [ ] Update `ThemeToggleButton` to read `useAppStore` directly (zero required props).
- [ ] Create `SubpageLayout`, `Badge`, `BookmarkButton`, and `CopySeedButton` (backed by `@ark-ui/react/clipboard`).
- [ ] Move `ModalDialog` into `web/src/ui/ModalDialog/` and drop unused `leadingVisual`.
- [ ] Add `readOnly` / `compact` props to `SudokuBoard` for static mode previews.
- [ ] Clean unused `.section-label` and move `.progress-track`/`.progress-fill` out of `base.css`.
- [ ] Verify: `cd web && pnpm test src/ui/`.
- [ ] Commit: `refactor(ui): extract SubpageLayout, Badge, BookmarkButton, CopySeedButton, and board preview mode`.

### Task 7: Decompose PlayView & Remove Legacy Play Persistence

**Files:**
- Create: `web/src/features/play/hooks/usePlaySession.ts`, `usePlayHotkeys.ts`
- Create: `web/src/features/play/components/PlayHeader.tsx`, `HintHud.tsx`, `VictoryDialog.tsx`
- Modify: `web/src/features/play/PlayView.tsx`, `PlayView.module.css`, `PlayView.test.tsx`
- Modify: `web/src/features/play/components/ControlPanel.tsx`
- Modify: `web/src/features/play/model/gameState.ts`, `gameState.test.ts`, `hintFormatter.ts`
- Delete: `web/src/features/play/model/storage.ts`, `storage.test.ts`, `schemas.ts`, `dailySeed.ts`

- [ ] Remove dead `AUTO_FILL_NOTES` and `ActiveHint.stage` from `gameState.ts`; reuse `computeCandidateMasks`; switch hint fields to `camelCase`.
- [ ] Update `hintFormatter.ts` to `camelCase`.
- [ ] Implement `usePlaySession` (flushing session on board/note/mistake/hint/pause changes, `isActive -> false`, and `pagehide`/`visibilitychange`, NEVER on 1-second `TICK`; reactive Zustand bookmarks/records) and `usePlayHotkeys`.
- [ ] Implement `PlayHeader`, `HintHud`, `VictoryDialog`, and slim `PlayView.tsx` using `SubpageLayout`.
- [ ] Remove obsolete `features/play/model/{storage,storage.test,schemas,dailySeed}.ts` and update `gameState.test.ts` & `PlayView.test.tsx` (including explicit test verifying `TICK` does not write to `localStorage`).
- [ ] Verify: `cd web && pnpm test src/features/play/`.
- [ ] Commit: `refactor(play): decompose PlayView into hooks and components backed by Zustand stores`.

### Task 8: Migrate Remaining Features, App Router & Run Full Verification

**Files:**
- Create: `web/src/app/routes.ts`
- Modify: `web/src/app/App.tsx`, `web/src/app/App.test.tsx`
- Delete: `web/src/app/store.ts`
- Modify: `web/src/features/home/HomeView.tsx`, `HomeView.test.tsx`, `index.ts`
- Modify: `web/src/features/modes/ModesView.tsx`, `ModesView.module.css`, `ModesView.test.tsx`, `components/VariantBoardPreview.tsx`
- Modify: `web/src/features/archive/ArchiveView.tsx`, `ArchiveView.module.css`, `ArchiveView.test.tsx`
- Modify: `web/src/features/records/RecordsView.tsx`, `RecordsView.module.css`, `RecordsView.test.tsx`
- Modify: `web/src/features/academy/AcademyHubView.tsx`, `LessonDetailView.tsx`, `AcademyView.module.css`, `AcademyView.test.tsx`, `data/types.ts`, `data/lessons.validation.test.ts`

- [ ] Create `web/src/app/routes.ts` with route paths, preloaders, and `useSmoothNavigate()`; simplify `App.tsx` and delete `web/src/app/store.ts`.
- [ ] Rewrite `VariantBoardPreview.tsx` using read-only `<SudokuBoard>` + shared sample data (~60 lines replacing 491 lines).
- [ ] Migrate `ModesView` (Ark `RadioGroup` for variants, `SubpageLayout`, Zustand stores), `ArchiveView` (Ark `RadioGroup` filters, `SubpageLayout`, `Badge`, `BookmarkButton`, `CopySeedButton`, zero legacy guards), `RecordsView`, `HomeView`, and `Academy*` views.
- [ ] Update `academy/data/types.ts` to delegate candidate math to `lib/conflicts.ts` and `lessons.validation.test.ts` to call `solvePuzzle`.
- [ ] Run full verification suite: `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`, `cd web && pnpm lint && pnpm format:check && npx tsc -b --noEmit && pnpm test && pnpm build`, plus `rg` audit for zero legacy remnants or cross-feature imports.
- [ ] Commit: `refactor(web): migrate remaining features and router to shared UI, lib, and stores`.
