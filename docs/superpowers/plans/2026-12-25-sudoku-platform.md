# Multi-Variant Sudoku Platform & Techniques Academy — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a client-side multi-variant Sudoku web application (5 variants × 4 calibrated difficulty tiers + standalone 14-lesson interactive Techniques Academy) powered by a zero-platform-dependency Rust core engine compiled to WebAssembly and executed in a Web Worker.

**Architecture:** A Cargo workspace separates `crates/sudoku-core` (layered into `model/`, `solver/`, `analysis/`, and `generator/` with zero platform dependencies for future Android reuse) from `crates/sudoku-wasm` (layered into `abi.rs` and `dispatch.rs`, compiled to `wasm32-unknown-unknown` with zero extra CLI dependencies). The `web/` React + TypeScript + Vite SPA follows a modular feature-based structure (`app/`, `shared/`, `services/engine/`, `features/play/`, `features/academy/`) using `@/` path aliases and co-located module stylesheets.

**Tech Stack:** Rust 1.99 (`wasm32-unknown-unknown`), `serde`/`serde_json`, React 19, TypeScript, Vite, Vitest + React Testing Library.

**Spec:** [2026-12-25-sudoku-platform-design.md](file:///Users/by291/devel/js/sudoku/docs/superpowers/specs/2026-12-25-sudoku-platform-design.md)

## Global Constraints

- All engineering documentation (`docs/`, `README.md`) and all Rust/TypeScript/CSS code comments MUST be written in clear, detailed English with logical blank lines separating distinct steps. User-facing UI copy and lesson explanations remain in Chinese.
- `crates/sudoku-core` MUST have zero browser or Android platform dependencies and MUST use deterministic `u64`-seeded PRNG so `wasm32` and future `aarch64-linux-android` produce byte-identical puzzles for the same `(variant, difficulty, seed)`.
- Every generated puzzle across all 20 `(5 variants × 4 difficulties)` slots MUST be 9×9, strictly unique (`count_solutions(2) == 1`), and strictly match its requested `Difficulty` tier.
- No wall-clock timeouts in `sudoku-core`; generation uses fixed deterministic attempt budgets plus a verified deterministic fallback pool with difficulty-preserving isomorphisms.
- `get_hint(puzzle, current_board)` MUST be stateless and placement-oriented: detect wrong entries first (`MistakeFound`), handle solved boards (`AlreadySolved`), otherwise chain L1–L3 eliminations until unlocking a placement (`LogicalPlacement`) or return `RevealCell`.
- All WASM heavy operations run inside a cancellable Web Worker with idle prefetching; keystroke conflicts compute synchronously in TypeScript (< 0.1ms).
- Killer top-left sum badges MUST NOT overlap cell candidate pencil marks.
- All 14 Techniques Academy demos and 14 practice drills (28 boards) MUST be mathematically verified against the real compiled `sudoku_wasm.wasm` binary in automated tests.

## Review Focus

1. **Killer partial sum overflow & cage duplicates:** Entering digits whose partial sum already meets/exceeds `cage.sum`, completing a cage with the wrong sum, or duplicating a digit inside a cage must flag conflicts immediately in `computeConflicts`, and Killer sum badges must occupy a dedicated top-left zone clear of candidate notes.
2. **Hint called on a corrupted or already-solved board:** `get_hint` must return `MistakeFound` on any wrong user entry and `AlreadySolved` on a completed valid board without panicking.
3. **Rapid variant/difficulty switching:** Switching modes mid-generation must terminate the in-flight Worker and drop stale responses so the UI never displays a puzzle for the wrong variant/difficulty.
4. **Corrupted `localStorage` payloads:** Malformed JSON or schema-mismatched saved sessions/stats/academy progress must fall back cleanly to defaults without throwing.
5. **Mathematically invalid Academy lesson or drill:** Any lesson snapshot with a non-unique grid, invalid candidate elimination, or wrong placement must fail `lessons.validation.test.ts` against `sudoku_wasm.wasm`.

---

### Task 1: Rust Core Model & Exact Solver (`crates/sudoku-core/src/model`, `solver/exact.rs`)
- **Files:** `Cargo.toml`, `crates/sudoku-core/Cargo.toml`, `crates/sudoku-core/src/lib.rs`, `model/{mod,types,rng,constraints}.rs`, `solver/{mod,exact}.rs`
- **Deliverables:** Pure-Rust domain types, `SeededRng` (SplitMix64 + Xoshiro256++), unified `ConstraintSet` (`houses`, `[u128; 81]` peers, precomputed Killer combo table), bitmask MRV `solve_with_stats`, `count_solutions`, `compute_candidates`.
- **Verification:** `cargo test -p sudoku-core --offline` (PRNG determinism, 5-variant house/peer counts, Killer combo lookup, exact solving and multi-solution detection).

### Task 2: Logical Solver, Hybrid Grader & Stateless Hint Engine (`solver/logic.rs`, `analysis/`)
- **Files:** `crates/sudoku-core/src/solver/logic.rs`, `analysis/{mod,grader,hint}.rs`
- **Deliverables:** L1–L3 staged `find_next_logic_step`, hybrid `grade_puzzle` classifying all 4 tiers, stateless placement-oriented `get_hint`.
- **Verification:** `cargo test -p sudoku-core --offline` (L1/L2/L3 rules including Killer Rule-of-45 & Anti-Knight XY-Wing, 4-tier separation, mistake detection, solved handling, chained elimination→placement hints).

### Task 3: Deterministic 5-Variant Generators & Verified Fallback (`generator/`)
- **Files:** `crates/sudoku-core/src/generator/{mod,jigsaw,killer,transform,fallback}.rs`
- **Deliverables:** Connected irregular Jigsaw generator, Killer connected cage generator + ambiguity splitter, D4 + digit-relabeling isomorphism, deterministic `generate_puzzle` with fixed attempt budgets and verified fallback bank.
- **Verification:** `cargo test -p sudoku-core --release --offline` (all 20 primary slots + all 20 fallback slots pass uniqueness, exact tier match, determinism, and 0-given Killer Medium/Hard/Expert).

### Task 4: WASM JSON Bridge & Modular Web Foundation (`crates/sudoku-wasm`, `web/src/shared`, `web/src/services/engine`)
- **Files:** `crates/sudoku-wasm/src/{lib,abi,dispatch}.rs`, `web/{package.json,vite.config.ts,tsconfig.json,index.html}`, `web/src/test/setup.ts`, `web/src/shared/{types/sudoku.ts,constants/variants.ts,rules/conflicts.ts}`, `web/src/services/engine/{wasmLoader,engine.worker,engineClient,index}.ts`
- **Deliverables:** Zero-CLI `sudoku_wasm.wasm` build (`abi.rs` isolating `unsafe` FFI, `dispatch.rs` natively tested), `@/` path alias, cancellable prefetching `EngineClient`, synchronous 5-variant `computeConflicts`.
- **Verification:** `cargo test --workspace --offline`, `pnpm --dir web run build:wasm`, Vitest `conflicts.test.ts` & `engineClient.test.ts`.

### Task 5: Paper & Ink Theme + Reusable `SudokuBoard` (`web/src/shared/styles`, `web/src/shared/components/SudokuBoard`)
- **Files:** `web/src/shared/styles/{tokens,base}.css`, `web/src/shared/components/SudokuBoard/{SudokuBoard.tsx,BoardSvgOverlay.tsx,SudokuBoard.css,SudokuBoard.test.tsx,index.ts}`
- **Deliverables:** Light/Dark tokens, base styles, and reusable DOM+SVG 9×9 board with variant overlays (Diagonal axes, Killer inset dashed cages + non-overlapping sum badges, Jigsaw pastel fills + thick borders, Anti-Knight live knight peers) and Academy chain/candidate overlays.
- **Verification:** Vitest `SudokuBoard.test.tsx`.

### Task 6: Play Feature (`web/src/features/play/`)
- **Files:** `web/src/features/play/{PlayView.tsx,PlayView.css,index.ts}`, `components/{VariantSelector,ControlPanel}.tsx`, `model/{gameState.ts,gameState.test.ts,dailySeed.ts,storage.ts}`
- **Deliverables:** Pure undo/redo reducer, auto-clean peer notes, two-stage hint banner, timer with pause, Daily Challenge deterministic seeds, custom seed loader, resilient `localStorage` sessions & stats.
- **Verification:** Vitest `gameState.test.ts`.

### Task 7: Standalone 14-Lesson Techniques Academy (`web/src/features/academy/`)
- **Files:** `web/src/features/academy/{AcademyView.tsx,AcademyView.css,AcademyView.test.tsx,index.ts}`, `components/{LessonPlayer,PracticeDrill}.tsx`, `model/progressStorage.ts`, `data/{types,beginner,intermediate,advanced,master,index,lessons.validation.test}.ts`
- **Deliverables:** 14 lessons across 4 tiers (`[3, 5, 4, 2]`) with 3–5 step visual playback and interactive single-step practice drills + `localStorage` mastery tracking.
- **Verification:** Vitest `lessons.validation.test.ts` (all 28 boards verified against real `sudoku_wasm.wasm`) & `AcademyView.test.tsx`.

### Task 8: App Shell Integration, Polish, Full Verification & Live Browser Check
- **Files:** `web/src/app/{App.tsx,TopNav.tsx,App.test.tsx}`, `web/src/main.tsx`, `README.md`
- **Deliverables:** Persistent Play/Academy navigation (auto-pausing Play timer when browsing Academy), persisted Light/Dark theme toggle, responsive verification, complete English `README.md`.
- **Verification:** `cargo test --workspace --release --offline`, `pnpm --dir web run build:wasm`, `pnpm --dir web test`, `pnpm --dir web run build`, live browser inspection, and final whole-branch code review.
