# 多变体数独游戏与技巧学院 — 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a client-side multi-variant Sudoku web application (5 variants × 4 calibrated difficulty tiers + standalone 14-lesson interactive Techniques Academy) powered by a zero-platform-dependency Rust core engine compiled to WebAssembly and executed in a Web Worker.

**Architecture:** A Cargo workspace separates `crates/sudoku-core` (pure Rust constraint model, bitmask MRV solver, L1–L3 hybrid grader, stateless placement-oriented hint engine, deterministic seeded generators with verified fallback bank — ready for future Android UniFFI/JNI reuse) from `crates/sudoku-wasm` (thin `extern "C"` UTF-8 JSON ABI built to `wasm32-unknown-unknown` with zero extra CLI dependencies). The `web/` React + TypeScript + Vite SPA runs all WASM generation/grading/hints in a cancellable Web Worker with idle prefetching, renders boards using a DOM 9×9 grid paired with an SVG overlay, and decouples Play Mode from the 14-lesson interactive Techniques Academy.

**Tech Stack:** Rust 1.99 (`wasm32-unknown-unknown`), `serde`/`serde_json`, React 19, TypeScript, Vite, Vitest + React Testing Library.

**Spec:** [2026-12-25-sudoku-platform-design.md](file:///Users/by291/devel/js/sudoku/docs/superpowers/specs/2026-12-25-sudoku-platform-design.md)

## Global Constraints

- `crates/sudoku-core` MUST have zero browser/Android platform dependencies (`no wasm-bindgen`, `no js-sys`, `no web-sys`, no wall-clock calls) and MUST use deterministic `u64`-seeded PRNG so `wasm32` and future `aarch64-linux-android` emit byte-identical puzzles for the same `(variant, difficulty, seed)`.
- Every generated puzzle across all 5 variants (`Classic`, `Diagonal`, `Killer`, `Jigsaw`, `AntiKnight`) and 4 difficulties (`Easy`, `Medium`, `Hard`, `Expert`) MUST be 9×9, have strictly `count_solutions(2) == 1`, and strictly match its requested `Difficulty` tier (no silent tier mismatch).
- No wall-clock timeout inside `sudoku-core`; generation uses fixed deterministic attempt budgets plus a pre-validated deterministic fallback seed bank with difficulty-preserving symmetry/relabeling transforms (target median < 300ms, cap ≤ 2s).
- `get_hint(puzzle, current_board)` MUST be stateless and placement-oriented: detect wrong user digits first (`MistakeFound`), otherwise chain L1–L3 rules internally until a concrete placement `(target_cell, value)` is unlocked (`LogicalPlacement`), or return `RevealCell`.
- All WASM heavy work MUST run inside a Web Worker; rapid switching MUST cancel/terminate stale generation; idle prefetching caches next puzzles; keystroke conflict detection runs synchronously in TypeScript (< 0.1ms).
- Killer cage top-left sum badges MUST NOT overlap cell candidate pencil marks.
- All 14 Techniques Academy demos and 14 practice drills MUST be mathematically verified against the real solver (valid unique 9×9 board, valid candidates, eliminations never remove the true solution, placed answers equal the unique solution).

## Review Focus

1. **Killer partial sum overflow & cage duplicates:** Entering digits in a Killer cage whose partial sum already exceeds `cage.sum`, or filling the last cell with a mismatched sum, or repeating a digit in a cage must be flagged immediately by `computeConflicts` (pinned in Task 4) and sum badges must occupy a dedicated top-left zone clear of candidates (pinned in Task 5).
2. **Hint called on a corrupted board or already-solved board:** `get_hint` must detect wrong entries as `MistakeFound` instead of giving misleading logic, and return `AlreadySolved` without panicking on a completed valid board (pinned in Task 2).
3. **Rapid variant/difficulty switching:** Switching modes mid-generation must terminate the in-flight Worker and drop stale responses so the UI never displays a puzzle for the wrong variant/difficulty (pinned in Task 4).
4. **Corrupted `localStorage` payload:** Malformed JSON or outdated schema in `localStorage` must fall back cleanly to default state without throwing on startup (pinned in Task 6).
5. **Mathematically bogus Academy lesson or drill:** Any hand-authored lesson snapshot with an invalid elimination, wrong solution digit, or non-unique board must fail automated tests (pinned in Task 7).

---

### Task 1: Rust Workspace & `sudoku-core` Constraint Model + Exact Solver

**Files:**
- Create: `Cargo.toml`
- Create: `crates/sudoku-core/Cargo.toml`
- Create: `crates/sudoku-core/src/lib.rs`
- Create: `crates/sudoku-core/src/rng.rs`
- Create: `crates/sudoku-core/src/types.rs`
- Create: `crates/sudoku-core/src/constraints.rs`
- Create: `crates/sudoku-core/src/solver.rs`

**Interfaces:**
- Produces:
  - `pub struct SeededRng` (`new(seed: u64) -> Self`, `next_u64(&mut self) -> u64`, `gen_range(&mut self, upper: usize) -> usize`, `shuffle<T>(&mut self, slice: &mut [T])`)
  - `pub enum VariantKind { Classic, Diagonal, Killer, Jigsaw, AntiKnight }`
  - `pub enum Difficulty { Easy, Medium, Hard, Expert }`
  - `pub struct Cage { pub cells: Vec<usize>, pub sum: u8 }`
  - `pub struct DifficultyReport { pub tier: Difficulty, pub score: u32, pub max_logic_tier: u8, pub requires_search: bool, pub backtracks: u32, pub search_nodes: u32 }`
  - `pub struct Puzzle { pub variant: VariantKind, pub difficulty: Difficulty, pub seed: u64, pub givens: [u8; 81], pub solution: [u8; 81], pub regions: Option<[u8; 81]>, pub cages: Vec<Cage>, pub report: DifficultyReport }`
  - `pub struct ConstraintSet` (`from_variant(variant: VariantKind, regions: Option<&[u8; 81]>, cages: &[Cage]) -> Self`, `houses(&self) -> &[Vec<usize>]`, `peers(&self, cell: usize) -> u128`, `cages(&self) -> &[Cage]`, `cell_cage(&self, cell: usize) -> Option<usize>`, `cage_combos(len: usize, sum: u8) -> &'static [u16]`)
  - `pub struct SolveStats { pub backtracks: u32, pub search_nodes: u32, pub max_depth: u32 }`
  - `pub fn solve_with_stats(board: &[u8; 81], constraints: &ConstraintSet) -> Option<([u8; 81], SolveStats)>`
  - `pub fn count_solutions(board: &[u8; 81], constraints: &ConstraintSet, limit: usize) -> usize`
  - `pub fn compute_candidates(board: &[u8; 81], constraints: &ConstraintSet) -> Option<[u16; 81]>`

- [ ] **Step 1: Scaffold Cargo workspace and `sudoku-core` crate with failing tests**

Create root `Cargo.toml` (workspace members `crates/sudoku-core`) and `crates/sudoku-core/Cargo.toml` (only optional/standard `serde = { version = "1", features = ["derive"] }` so `Puzzle` & reports serialize cleanly). Add unit tests in `crates/sudoku-core/src/solver.rs` and `constraints.rs`:
- `test_rng_deterministic`: two `SeededRng::new(42)` instances produce identical sequences.
- `test_constraint_house_and_peer_counts`:
  - `Classic`: 27 houses, every cell has 20 peers.
  - `Diagonal`: 29 houses, center cell (40) has 32 peers (20 standard + 12 additional diagonal cells outside box/row/col).
  - `AntiKnight`: 27 houses, center cell (40) has 28 peers (20 standard + 8 knight peers).
  - `Jigsaw`: 27 houses built from custom `regions: [u8; 81]`.
- `test_killer_cage_combos_lookup`: `cage_combos(2, 3)` is `[0b11]` (`{1,2}`), `cage_combos(2, 17)` is `[0b110000000]` (`{8,9}`), `cage_combos(3, 6)` is `[0b111]` (`{1,2,3}`).
- `test_exact_solver_and_uniqueness`: solves a known Classic puzzle to its exact solution with `count_solutions(..., 2) == 1`; removing extra clues yields `count_solutions(..., 2) == 2`; solves a 0-given valid Killer puzzle uniquely; rejects an Anti-Knight violation on an otherwise valid Classic grid.

- [ ] **Step 2: Run tests to verify compilation fails before implementation**

Run: `cargo test -p sudoku-core`
Expected: FAIL (unimplemented modules/functions).

- [ ] **Step 3: Implement `rng.rs`, `types.rs`, `constraints.rs`, `solver.rs`**

- `rng.rs`: Pure Rust `SplitMix64` seeding `Xoshiro256PlusPlus`, zero external RNG crates.
- `types.rs`: Define `VariantKind`, `Difficulty`, `Cage`, `DifficultyReport`, `Puzzle`, `Hint`, `HintKind` with `#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]` (use `serde` custom array helper or `Vec<u8>`? Keep `[u8; 81]` in Rust and serialize as `Vec<u8>` via a tiny `serde_board` module so serde works cleanly for 81-element arrays).
- `constraints.rs`: Build `houses`, `[u128; 81]` peer bitmasks (including knight offsets `(±1, ±2)`, `(±2, ±1)` for `AntiKnight` and both diagonals for `Diagonal`), cell-to-cage index map, and `OnceLock`-cached static lookup table `cage_combos(len, sum)` for `len` in `1..=9`, `sum` in `1..=45`.
- `solver.rs`: Bitmask `u16` candidates (`bits 0..9` for digits `1..=9`), iterative constraint propagation (peer elimination + Killer cage feasible combination intersection + naked singles + hidden singles across all houses), MRV cell selection, and backtracking for `solve_with_stats` and `count_solutions`.

- [ ] **Step 4: Run tests to verify all pass**

Run: `cargo test -p sudoku-core`
Expected: PASS (all unit tests green).

- [ ] **Step 5: Commit**

```bash
git add Cargo.toml crates/sudoku-core
git commit -m "feat(core): add unified 5-variant constraint model and bitmask MRV solver"
```

---

### Task 2: `sudoku-core` Hybrid Logical Solver, Difficulty Grader & Smart Hint Engine

**Files:**
- Create: `crates/sudoku-core/src/logic.rs`
- Create: `crates/sudoku-core/src/grader.rs`
- Create: `crates/sudoku-core/src/hint.rs`
- Modify: `crates/sudoku-core/src/lib.rs`

**Interfaces:**
- Consumes: `ConstraintSet`, `Puzzle`, `Difficulty`, `DifficultyReport`, `solve_with_stats`, `compute_candidates` from Task 1.
- Produces:
  - `pub enum TechniqueId { NakedSingle, HiddenSingle, KillerCageSingle, KillerCagePruning, PointingClaiming, NakedPair, HiddenPair, KillerRuleOf45, NakedTriple, HiddenTriple, XWing, XYWing }`
  - `pub struct LogicStep { pub technique: TechniqueId, pub tier: u8, pub focus_cells: Vec<usize>, pub placement: Option<(usize, u8)>, pub eliminations: Vec<(usize, u8)> }`
  - `pub fn find_next_logic_step(board: &[u8; 81], candidates: &[u16; 81], constraints: &ConstraintSet) -> Option<LogicStep>`
  - `pub fn grade_puzzle(variant: VariantKind, givens: &[u8; 81], regions: Option<&[u8; 81]>, cages: &[Cage]) -> DifficultyReport`
  - `pub enum HintKind { MistakeFound { wrong_cells: Vec<usize> }, AlreadySolved, LogicalPlacement { primary_technique: TechniqueId, prerequisite_techniques: Vec<TechniqueId>, summary: String, focus_cells: Vec<usize>, target_cell: usize, value: u8 }, RevealCell { target_cell: usize, value: u8 } }`
  - `pub fn get_hint(puzzle: &Puzzle, current_board: &[u8; 81]) -> Hint`

- [ ] **Step 1: Write failing tests in `logic.rs`, `grader.rs`, and `hint.rs`**

Tests to write:
- `test_l1_naked_and_hidden_singles`: verifies `find_next_logic_step` detects NakedSingle, HiddenSingle (including Diagonal/Jigsaw house), and KillerCageSingle.
- `test_l2_pointing_pairs_and_killer_45`: constructs minimal grids triggering Pointing/Claiming, NakedPair, HiddenPair, and Killer Rule-of-45 (a row where 8 cells belong to fully-contained cages summing to 40, forcing the 9th outie cell to `5`).
- `test_l3_triples_xwing_xywing`: constructs grids triggering NakedTriple, X-Wing, and XY-Wing (using general `peers`, verifying Anti-Knight wing compatibility).
- `test_grader_separates_all_four_tiers`: grades four reference Classic puzzles (pure-L1 Easy, L2-only Medium, L3/low-search Hard, deep Expert) and asserts `report.tier` equals `Easy`, `Medium`, `Hard`, `Expert` respectively with `Easy` having `max_logic_tier == 1 && !requires_search`.
- `test_hint_detects_mistakes_first` *(Review Focus #2)*: putting one wrong digit on `current_board` makes `get_hint` return `HintKind::MistakeFound { wrong_cells }` containing that exact cell.
- `test_hint_already_solved` *(Review Focus #2)*: passing `puzzle.solution` as `current_board` returns `HintKind::AlreadySolved`.
- `test_hint_chains_eliminations_to_placement`: on a board requiring an L2 elimination (e.g. Pointing or NakedPair) before a single unlocks, `get_hint` returns `HintKind::LogicalPlacement` with non-empty `prerequisite_techniques`, a valid `(target_cell, value)` matching `puzzle.solution[target_cell]`, and applying that placement lets the next `get_hint` advance cleanly.

- [ ] **Step 2: Run tests to verify failure**

Run: `cargo test -p sudoku-core`
Expected: FAIL (modules/functions missing).

- [ ] **Step 3: Implement `logic.rs`, `grader.rs`, and `hint.rs`**

- `logic.rs`: Ordered L1 → L2 → L3 rule checks (`tier` 1, 2, 3). Keep each rule as a small, focused helper function returning `Option<LogicStep>`.
- `grader.rs`: Start from `givens`, maintain candidate masks, repeatedly apply `find_next_logic_step` recording `max_logic_tier` and weighted `score` (e.g. L1=1, L2=8, L3=25). If unsolved when logic exhausts, call `solve_with_stats` on the reduced board to capture `backtracks` and `search_nodes`. Map `(max_logic_tier, score, requires_search, backtracks, search_nodes)` to `Difficulty` using explicit per-variant threshold constants (`Easy`: pure L1, 0 search; `Medium`: L2, 0 search; `Hard`: L3 or low backtracks; `Expert`: high L3/search score).
- `hint.rs`: Check mismatches against `puzzle.solution` first; if all 81 filled and valid return `AlreadySolved`; otherwise clone candidates, run `find_next_logic_step` in a loop collecting `prerequisite_techniques` and `focus_cells` until a `LogicStep` produces `placement = Some((cell, val))` → return `LogicalPlacement` with crisp Chinese `summary`; if logic exhausts before placement, pick the lowest-candidate unsolved cell and return `RevealCell`.

- [ ] **Step 4: Run tests to verify all pass**

Run: `cargo test -p sudoku-core`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add crates/sudoku-core/src
git commit -m "feat(core): add L1-L3 logical solver, hybrid grader, and stateless hint engine"
```

---

### Task 3: `sudoku-core` Deterministic 5-Variant Generators & Verified Fallback Bank

**Files:**
- Create: `crates/sudoku-core/src/jigsaw.rs`
- Create: `crates/sudoku-core/src/killer.rs`
- Create: `crates/sudoku-core/src/transform.rs`
- Create: `crates/sudoku-core/src/fallback.rs`
- Create: `crates/sudoku-core/src/generator.rs`
- Modify: `crates/sudoku-core/src/lib.rs`

**Interfaces:**
- Consumes: `SeededRng`, `VariantKind`, `Difficulty`, `Cage`, `Puzzle`, `ConstraintSet`, `count_solutions`, `grade_puzzle` from Tasks 1–2.
- Produces:
  - `pub fn generate_jigsaw_regions(rng: &mut SeededRng) -> [u8; 81]`
  - `pub fn generate_killer_cages(solution: &[u8; 81], difficulty: Difficulty, rng: &mut SeededRng) -> Vec<Cage>`
  - `pub fn apply_isomorphism(puzzle: &Puzzle, seed: u64) -> Puzzle`
  - `pub fn generate_puzzle(variant: VariantKind, difficulty: Difficulty, seed: u64) -> Puzzle`

- [ ] **Step 1: Write failing tests in `generator.rs`, `jigsaw.rs`, `killer.rs`, `transform.rs`**

Tests to write:
- `test_jigsaw_regions_valid_and_irregular`: generates 20 Jigsaw region maps; asserts each has 9 regions of exactly 9 orthogonally connected cells, and at least 2 regions differ from standard 3×3 boxes.
- `test_killer_cages_partition_and_unique_digits`: generates cages for all 4 difficulties; asserts cages partition `0..81` with no overlap/gaps, every cage has distinct digits summing to `cage.sum`, and sizes obey difficulty bounds (Easy 1–3, Medium–Expert 2–5).
- `test_isomorphism_preserves_uniqueness_and_tier`: transforms a puzzle of each variant with multiple seeds; asserts `count_solutions == 1`, `report.tier` is unchanged, solution matches transformed givens/regions/cages, and Killer sums remain intact (only 8 dihedral symmetries applied to Killer; dihedral + digit permutation for the other 4 variants).
- `test_generate_all_20_variant_difficulty_slots`: iterates all 5 `VariantKind` × 4 `Difficulty` (20 combinations) with deterministic seeds; for every puzzle asserts:
  1. `count_solutions(2) == 1`
  2. `puzzle.report.tier == requested_difficulty` (strict tier match!)
  3. `puzzle.variant == requested_variant`
  4. Re-running `generate_puzzle(v, d, seed)` returns an identical `Puzzle`
  5. For Killer `Medium/Hard/Expert`, `givens.iter().all(|&v| v == 0)` (0 given digits!).

- [ ] **Step 2: Run tests to verify failure**

Run: `cargo test -p sudoku-core`
Expected: FAIL.

- [ ] **Step 3: Implement `jigsaw.rs`, `killer.rs`, `transform.rs`, `generator.rs`, `fallback.rs`**

- `jigsaw.rs`: Start from 3×3 boxes and apply randomized connectivity-preserving cell swaps (boundary cells exchanged between adjacent regions while keeping both regions connected via BFS) + quick solvability check; fast (< 1ms) and guaranteed valid connected irregular regions.
- `killer.rs`: Random DFS/BFS cage growth on a solved board preventing duplicate digits inside a cage, sized by difficulty; if `count_solutions(2) > 1`, iteratively split a cage containing a cell where two solutions differ until unique.
- `transform.rs`: 8 dihedral symmetries (`D4`: 4 rotations × optional mirror) transforming cell coordinates, `regions`, and `cages`; plus `1..=9` digit permutation for non-Killer variants.
- `generator.rs`: Full-solution randomized MRV generator per variant; clue digging (symmetric/random) with uniqueness check and `grade_puzzle` targeting exact tier under a fixed per-variant iteration budget (tuned so release WASM stays well under 2s).
- `fallback.rs`: Pre-verified compact puzzle templates/seeds covering all 20 `(variant, difficulty)` slots (generated and verified by `sudoku-core` itself), transformed via `apply_isomorphism(..., seed)` when a rare seed exhausts the primary iteration budget.

- [ ] **Step 4: Run tests (including release timing check) to verify all pass**

Run: `cargo test -p sudoku-core --release`
Expected: PASS — all 20 variant × difficulty combinations pass strict tier + uniqueness + determinism assertions quickly.

- [ ] **Step 5: Commit**

```bash
git add crates/sudoku-core/src
git commit -m "feat(core): add deterministic 5-variant generators and verified fallback bank"
```

---

### Task 4: `crates/sudoku-wasm` Bridge & Web Project Scaffold + Worker RPC + Conflict Engine

**Files:**
- Modify: `Cargo.toml` (add `crates/sudoku-wasm`)
- Create: `crates/sudoku-wasm/Cargo.toml`
- Create: `crates/sudoku-wasm/src/lib.rs`
- Create: `web/package.json`
- Create: `web/vite.config.ts`
- Create: `web/tsconfig.json`
- Create: `web/index.html`
- Create: `web/src/engine/types.ts`
- Create: `web/src/engine/wasmLoader.ts`
- Create: `web/src/engine/engine.worker.ts`
- Create: `web/src/engine/engineClient.ts`
- Create: `web/src/engine/conflicts.ts`
- Create: `web/src/engine/conflicts.test.ts`
- Create: `web/src/engine/engineClient.test.ts`

**Interfaces:**
- Consumes: `sudoku_core::{generate_puzzle, grade_puzzle, get_hint, solve_with_stats, ConstraintSet, Puzzle, VariantKind, Difficulty, Hint}` from Tasks 1–3.
- Produces:
  - WASM exports in `crates/sudoku-wasm`: `wasm_alloc(len: usize) -> *mut u8`, `wasm_dealloc(ptr: *mut u8, len: usize)`, `wasm_generate_puzzle(ptr: *const u8, len: usize) -> u64` (packed `(ptr << 32) | len` pointing to UTF-8 JSON response), `wasm_grade_puzzle(...) -> u64`, `wasm_get_hint(...) -> u64`, `wasm_solve_puzzle(...) -> u64`.
  - TypeScript types in `web/src/engine/types.ts` mirroring `VariantKind`, `Difficulty`, `Cage`, `DifficultyReport`, `Puzzle`, `Hint`, `HintKind`, `TechniqueId`.
  - `EngineClient` (`generatePuzzle(variant, difficulty, seed?): Promise<Puzzle>`, `getHint(puzzle, currentBoard): Promise<Hint>`, `solvePuzzle(puzzle, board): Promise<{ solution: number[] | null; solutionCount: number }>`, `prefetch(variant, difficulty): void`, `cancelPendingGeneration(): void`, `dispose(): void`).
  - `computeConflicts(puzzle: Puzzle, board: number[]): Set<number>` (synchronous < 0.1ms conflict detector for all 5 variants).

- [ ] **Step 1: Implement `crates/sudoku-wasm` with JSON ABI tests and verify WASM target compiles**

Create `crates/sudoku-wasm` (`crate-type = ["cdylib", "rlib"]`) depending on `sudoku-core` and `serde_json`. Write unit tests for JSON request/response dispatch (`handle_generate_json`, `handle_hint_json`, `handle_grade_json`, `handle_solve_json`) including malformed JSON error handling.

Run: `cargo test -p sudoku-wasm && cargo build -p sudoku-wasm --target wasm32-unknown-unknown --release`
Expected: PASS and produces `target/wasm32-unknown-unknown/release/sudoku_wasm.wasm`.

- [ ] **Step 2: Scaffold `web/` (React 19 + TypeScript + Vite + Vitest) with `build:wasm` npm script**

Add `web/package.json` with scripts:
- `build:wasm`: builds `sudoku-wasm` for `wasm32-unknown-unknown --release` and copies `.wasm` to `web/public/sudoku_wasm.wasm`.
- `dev`, `build`, `test` (`vitest run`).
Install dependencies (`react`, `react-dom`, `lucide-react`, `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`).

- [ ] **Step 3: Write failing Vitest tests for `conflicts.ts` and `engineClient.ts`**

- `conflicts.test.ts` *(Review Focus #1)*:
  - Classic: row, col, 3×3 box duplicates flagged.
  - Diagonal: main & anti-diagonal duplicates flagged.
  - Jigsaw: same irregular `region_id` duplicate flagged even when in different 3×3 boxes.
  - AntiKnight: knight-move duplicate (`(4,4)` and `(2,3)`) flagged.
  - Killer: duplicate inside cage flagged; partial cage sum exceeding `cage.sum` (e.g., `[8, 7]` in a 3-cell cage with sum 12) flagged immediately; completed cage whose sum != `cage.sum` flagged.
- `engineClient.test.ts` *(Review Focus #3)*:
  - Uses a controllable mock Worker factory to simulate slow generation: calling `generatePuzzle('Killer', 'Expert')` then immediately calling `generatePuzzle('Classic', 'Easy')` terminates the first worker, rejects/supersedes the stale request, and resolves only the Classic Easy puzzle.
  - Verifies `prefetch('Classic', 'Medium')` caches a puzzle so the subsequent `generatePuzzle('Classic', 'Medium')` resolves immediately from cache without spawning a new generation call (while explicit custom `seed` bypasses cache).

- [ ] **Step 4: Run Vitest to verify tests fail**

Run: `cd web && pnpm test`
Expected: FAIL.

- [ ] **Step 5: Implement `types.ts`, `wasmLoader.ts`, `engine.worker.ts`, `engineClient.ts`, and `conflicts.ts`**

- `wasmLoader.ts`: Loads `/sudoku_wasm.wasm` via `WebAssembly.instantiateStreaming` (with `arrayBuffer` fallback), handles UTF-8 `TextEncoder`/`TextDecoder` across `wasm_alloc`/`wasm_dealloc` and unpacks `(ptr, len)` from `BigInt`.
- `engine.worker.ts`: Initializes WASM once, dispatches `{ id, op, payload }` messages, posts `{ id, ok, data | error }`.
- `engineClient.ts`: Tracks active generation `requestId`, terminates and respawns Worker if a new generation supersedes an in-flight one, and schedules low-priority idle prefetching (`requestIdleCallback` / `setTimeout`) into a bounded in-memory `Map<string, Puzzle>`.
- `conflicts.ts`: Pure synchronous TypeScript checker covering all 5 variant rules cleanly.

- [ ] **Step 6: Build WASM artifact and run all Vitest tests**

Run: `cd web && pnpm run build:wasm && pnpm test`
Expected: PASS (`web/public/sudoku_wasm.wasm` exists and all Vitest tests green).

- [ ] **Step 7: Commit**

```bash
git add Cargo.toml crates/sudoku-wasm web
git commit -m "feat(wasm+web): add WASM JSON bridge, cancellable Worker client, and sync conflict engine"
```

---

### Task 5: Paper & Ink Theme + Reusable Interactive `SudokuBoard` (DOM + SVG Overlays)

**Files:**
- Create: `web/src/styles/tokens.css`
- Create: `web/src/styles/global.css`
- Create: `web/src/components/SudokuBoard.tsx`
- Create: `web/src/components/BoardSvgOverlay.tsx`
- Create: `web/src/components/SudokuBoard.test.tsx`

**Interfaces:**
- Consumes: `VariantKind`, `Cage` from `web/src/engine/types.ts`.
- Produces:
  - `export interface BoardOverlaySpec` (supports both Play variant overlays AND Academy visual annotations: `highlightRegions?: number[]`, `highlightCells?: Record<number, 'primary' | 'secondary' | 'target' | 'focus'>`, `highlightCandidates?: Array<{ cell: number; digit: number; tone: 'focus' | 'strong' | 'eliminate' | 'answer' }>`, `links?: Array<{ fromCell: number; fromDigit?: number; toCell: number; toDigit?: number; style: 'strong' | 'weak' | 'box' }>`)
  - `export function SudokuBoard(props: SudokuBoardProps)` — renders 9×9 grid, handles cell selection, optional interactive candidate clicking (for Academy drills), keyboard navigation, and renders `BoardSvgOverlay`.

- [ ] **Step 1: Write failing component tests in `SudokuBoard.test.tsx`**

Tests to write:
- `renders_killer_cages_and_separates_sum_from_candidates` *(Review Focus #1)*: renders a Killer board with cages + candidates in the cage's top-left cell; asserts SVG `<path data-testid="killer-cage-0">` and `<text data-testid="killer-sum-0">` render, and the cell's candidate grid carries the dedicated Killer offset class (`cell-notes--killer`) keeping top-left clear.
- `renders_jigsaw_custom_borders_and_diagonal_overlay`: renders Jigsaw with custom `regions` and asserts SVG boundary segments render; renders Diagonal and asserts diagonal axis overlay renders.
- `highlights_anti_knight_peers_on_selection`: renders Anti-Knight with selected cell `40` (row 4, col 4); asserts knight peer cells (e.g., `21` at `(2,3)` and `23` at `(2,5)`) receive `data-knight-peer="true"`.
- `renders_academy_links_and_candidate_clicks`: passes `links` and `highlightCandidates` with `onCandidateClick`; asserts SVG link lines render and clicking a candidate invokes `onCandidateClick(cell, digit)`.

- [ ] **Step 2: Run Vitest to verify failure**

Run: `cd web && pnpm test`
Expected: FAIL.

- [ ] **Step 3: Implement `tokens.css`, `global.css`, `BoardSvgOverlay.tsx`, and `SudokuBoard.tsx`**

- `tokens.css`: Warm Paper Light (`--bg-canvas: #f7f3eb`, `--bg-board: #fffdf9`, `--ink-primary: #1f2428`, `--ink-user: #2457a7`, `--accent-crimson: #c73e3a`, `--accent-gold: #b8860b`) and Eye-Care Dark (`[data-theme="dark"]` with warm charcoal `#16181c` / `#1e2127` and soft cream ink `#e8e3d9`).
- `BoardSvgOverlay.tsx`: `viewBox="0 0 900 900"` (`100` units per cell):
  - Diagonal: translucent highlight squares + delicate dashed diagonal lines.
  - Killer: computes exact inset perimeter edges for each cage (offset `7` units inside cell boundaries, bridging straight/corner connections seamlessly) + masked white/dark pill in the cage's top-most left-most cell showing `cage.sum`.
  - Jigsaw: soft 9-color pastel fills + crisp `strokeWidth="4"` segments strictly on edges where `regions[a] !== regions[b]`.
  - Academy overlay: SVG lines/arrows between cell or sub-candidate coordinates (`strong` = solid accent line, `weak` = dashed line).
- `SudokuBoard.tsx`: Accessible `grid` of 81 cells with `data-*` state attributes, dedicated candidate grid layout with extra top padding in Killer mode (`cell-notes--killer`) so digit `1` never touches the cage sum badge.

- [ ] **Step 4: Run Vitest to verify all pass**

Run: `cd web && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/styles web/src/components
git commit -m "feat(web): add Paper & Ink theme and DOM+SVG multi-variant SudokuBoard"
```

---

### Task 6: Play Mode Workspace (State, Controls, Hints, Daily/Seed & Local Persistence)

**Files:**
- Create: `web/src/game/dailySeed.ts`
- Create: `web/src/game/storage.ts`
- Create: `web/src/game/gameState.ts`
- Create: `web/src/game/VariantSelector.tsx`
- Create: `web/src/game/ControlPanel.tsx`
- Create: `web/src/game/PlayView.tsx`
- Create: `web/src/game/gameState.test.ts`

**Interfaces:**
- Consumes: `EngineClient`, `computeConflicts`, `Puzzle`, `Hint`, `VariantKind`, `Difficulty` (Task 4), `SudokuBoard` (Task 5).
- Produces:
  - `computeDailySeed(dateStr: string, variant: VariantKind, difficulty: Difficulty): number` (deterministic 53-bit positive integer seed from `YYYY-MM-DD + variant + difficulty`)
  - `gameReducer(state: GameState, action: GameAction): GameState`
  - `PlayView` component (complete Play workspace with selector, board, number pad, notes, undo/redo, two-stage hint banner, timer, Daily Challenge, custom seed modal/input, and victory summary).

- [ ] **Step 1: Write failing tests in `gameState.test.ts`**

Tests to write:
- `test_input_notes_and_auto_clean_peers`: entering a digit removes that digit from peer notes (including Diagonal/AntiKnight/Jigsaw peers) when `autoCleanNotes` is enabled; undo restores both the board and the removed notes.
- `test_undo_and_redo_stack`: sequence of input → erase → undo → undo → redo restores exact snapshots; new edit clears redo stack.
- `test_two_stage_hint_flow`: receiving a `LogicalPlacement` hint enters `stage: 'direction'` (does not mutate board yet); dispatching `REVEAL_HINT` applies `(target_cell, value)` to board and clears active hint; receiving `MistakeFound` highlights wrong cells without modifying board.
- `test_victory_detection`: filling the final correct digit sets `status: 'won'` and stops timer progression.
- `test_daily_seed_deterministic`: same date + variant + difficulty returns identical seed; different date or variant returns different seed.
- `test_storage_recovers_from_corrupted_json` *(Review Focus #4)*: writing `"{not-valid-json"` and `{ "version": 999, "bad": true }` to `localStorage` causes `loadSavedGame()` and `loadStats()` to return clean defaults without throwing.

- [ ] **Step 2: Run Vitest to verify failure**

Run: `cd web && pnpm test`
Expected: FAIL.

- [ ] **Step 3: Implement `dailySeed.ts`, `storage.ts`, `gameState.ts`, `VariantSelector.tsx`, `ControlPanel.tsx`, and `PlayView.tsx`**

- `dailySeed.ts`: FNV-1a 64-bit hash folded to safe JS positive integer (`<= 2^50`) so JS↔Rust `u64` round-trips losslessly.
- `storage.ts`: Versioned `localStorage` schema (`v1`) with runtime shape guards + `try/catch` fallback; stores active session per `VariantKind` and stats (`completedCount`, `bestSeconds`) per `variant:difficulty`.
- `gameState.ts`: Pure reducer with bounded undo/redo history (up to 200 entries), remaining digit counts, auto-fill candidates action, and two-stage hint state.
- `PlayView.tsx`, `VariantSelector.tsx`, `ControlPanel.tsx`:
  - Variant cards showing Chinese name, icon, and 1-line rule explanation (plus collapsible full rule sheet).
  - Difficulty segmented control (`入门 / 进阶 / 困难 / 专家`) + Daily Challenge button + Seed display/copy/custom seed input.
  - Full keyboard shortcuts: Arrows / `WASD`, `1–9`, `Shift+1–9` or `N` for notes, `Backspace`/`Delete`, `Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z`, `H` for hint.
  - Smooth loading overlay only when generation misses the prefetch cache; triggers background `engineClient.prefetch(variant, difficulty)` after a puzzle loads.

- [ ] **Step 4: Run Vitest to verify all pass**

Run: `cd web && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/game
git commit -m "feat(web): add Play workspace with undo/redo, two-stage hints, daily seeds, and persistence"
```

---

### Task 7: Standalone Techniques Academy (14 Validated Lessons + Interactive Stepper & Drills)

**Files:**
- Create: `web/src/academy/types.ts`
- Create: `web/src/academy/lessons/beginner.ts` (Lessons 1–3)
- Create: `web/src/academy/lessons/intermediate.ts` (Lessons 4–8)
- Create: `web/src/academy/lessons/advanced.ts` (Lessons 9–12)
- Create: `web/src/academy/lessons/master.ts` (Lessons 13–14)
- Create: `web/src/academy/lessons/index.ts`
- Create: `web/src/academy/LessonPlayer.tsx`
- Create: `web/src/academy/PracticeDrill.tsx`
- Create: `web/src/academy/AcademyView.tsx`
- Create: `web/src/academy/lessons.validation.test.ts`
- Create: `web/src/academy/AcademyView.test.tsx`

**Interfaces:**
- Consumes: `SudokuBoard`, `BoardOverlaySpec` (Task 5); `web/public/sudoku_wasm.wasm` (for automated mathematical validation in tests!).
- Produces:
  - `export const ACADEMY_LESSONS: TechniqueLesson[]` (exactly 14 lessons across 4 tiers: Beginner 3, Intermediate 5, Advanced 4, Master 2).
  - `AcademyView` component (sidebar/grid curriculum grouped by 4 tiers with completion badges persisted to `localStorage`, interactive 3–5 step `LessonPlayer`, and interactive single-step `PracticeDrill`).

- [ ] **Step 1: Write failing validation & UI tests in `lessons.validation.test.ts` and `AcademyView.test.tsx`**

- `lessons.validation.test.ts` *(Review Focus #5)*:
  - Loads the real compiled `web/public/sudoku_wasm.wasm` directly in Node (`fs.readFileSync` + `WebAssembly.instantiate`) and validates ALL 14 lessons (14 demo boards + 14 practice drill boards = 28 snapshots):
    1. `ACADEMY_LESSONS.length === 14`, with exact tier counts `[3, 5, 4, 2]`.
    2. Each lesson has 3–5 steps, non-empty `coreIdea`, `whenToUse`, `mnemonic`.
    3. Every demo board and every drill board has a valid unique 9×9 solution verified by `wasm_solve_puzzle` (`solutionCount === 1`, `solution !== null`, and no peer conflicts among givens).
    4. Every `eliminations` target `(cell, digit)` in a lesson step or practice drill satisfies: cell is empty (`board[cell] === 0`), `digit` is not already blocked by placed peers, AND `digit !== uniqueSolution[cell]` (never falsely eliminates the true answer!).
    5. Every `placement` target `(cell, digit)` in a lesson step or practice drill satisfies `digit === uniqueSolution[cell]`.
- `AcademyView.test.tsx`:
  - Renders all 14 lessons grouped under 入门 / 进阶 / 高手 / 大师.
  - Clicking "下一步" advances step explanation and updates SVG/candidate highlights; clicking "重置" returns to step 0.
  - In `PracticeDrill`, clicking a wrong candidate shows constructive error feedback; clicking the target candidate/digit marks the drill solved and persists completion to `localStorage`.

- [ ] **Step 2: Run Vitest to verify failure**

Run: `cd web && pnpm test`
Expected: FAIL.

- [ ] **Step 3: Author the 14 mathematically verified lessons and build Academy UI**

Curriculum (exact 14 lessons from spec Section 6.4):
- **入门 (3)**: 1. 宫内排除法 (`hidden-single-box`), 2. 行列排除法 (`hidden-single-line`), 3. 唯一余数法 (`naked-single`).
- **进阶 (5)**: 4. 区块摒除：宫指向行列 (`pointing`), 5. 区块摒除：行列锁定宫 (`claiming`), 6. 显性数对 (`naked-pair`), 7. 隐性数对 (`hidden-pair`), 8. 显性三数组 (`naked-triple`).
- **高手 (4)**: 9. X-Wing (`x-wing`), 10. XY-Wing (`xy-wing`), 11. Swordfish (`swordfish`), 12. 唯一矩形 Type 1 (`unique-rectangle`).
- **大师 (2)**: 13. 摩天楼 (`skyscraper`), 14. XY-Chain (`xy-chain`).

For each lesson, derive real uniquely-solvable 9×9 puzzle snapshots (verified with our Rust solver!) so the exact pattern holds cleanly with visible candidate marks, step-by-step highlights/links, and an interactive single-step practice drill (either "点击需要划掉的候选数" for elimination techniques or "选择目标格填入正确数字" for placement techniques).

- [ ] **Step 4: Run Vitest to verify all 28 snapshots pass mathematical validation and UI tests pass**

Run: `cd web && pnpm test`
Expected: PASS (all 14 lessons × 2 boards strictly verified against real Rust WASM solver!).

- [ ] **Step 5: Commit**

```bash
git add web/src/academy
git commit -m "feat(web): add 14-lesson interactive Techniques Academy with solver-verified drills"
```

---

### Task 8: App Shell Integration, Theme Toggle, Responsive Layout & End-to-End Verification

**Files:**
- Create: `web/src/components/TopNav.tsx`
- Create: `web/src/App.tsx`
- Create: `web/src/main.tsx`
- Create: `web/src/App.test.tsx`
- Create: `README.md`

**Interfaces:**
- Consumes: `PlayView` (Task 6), `AcademyView` (Task 7), `EngineClient` (Task 4).
- Produces: Complete runnable SPA with tab persistence (switching between Play and Academy preserves active Play game state without losing progress), light/dark theme toggle persisted in `localStorage`, and `README.md` documenting Rust/WASM/Web build commands and future Android `sudoku-core` reuse boundary.

- [ ] **Step 1: Write failing integration test in `App.test.tsx`**

- Renders `App`, verifies "开始做题" and "技巧学院" navigation tabs work, switching from Play to Academy and back preserves in-progress board state, and toggling theme updates `document.documentElement.dataset.theme` and persists to `localStorage`.

- [ ] **Step 2: Run Vitest to verify failure**

Run: `cd web && pnpm test`
Expected: FAIL.

- [ ] **Step 3: Implement `TopNav.tsx`, `App.tsx`, `main.tsx`, and `README.md`**

- Keep `PlayView` mounted (or lift active game state / CSS hide inactive view) when visiting `AcademyView` so players can inspect a technique mid-game and jump straight back without resetting their board or timer (auto-pause timer when leaving Play tab!).
- Polish desktop + mobile responsive CSS breakpoints.
- Write concise `README.md` covering architecture (`sudoku-core` for Web + future Android), dev/build/test commands.

- [ ] **Step 4: Run full verification suite (Rust + WASM + Vitest + Vite production build)**

Run:
```bash
cargo test --workspace --release
cd web && pnpm run build:wasm && pnpm test && pnpm run build
```
Expected: All Rust tests PASS, WASM builds cleanly, all Vitest tests (including 28-snapshot mathematical validation) PASS, and `vite build` succeeds with zero TypeScript or bundle errors.

- [ ] **Step 5: Live browser verification**

Start dev/preview server and verify in browser:
- All 5 variants render properly (Classic, Diagonal axes, Killer dashed cages + non-overlapping sum badges + candidate notes, Jigsaw custom thick borders, Anti-Knight live knight-peer highlights).
- Difficulty switching works smoothly with zero UI freeze; two-stage hint highlights direction then reveals answer.
- Techniques Academy opens, steps through interactive demos (including SVG links & red-cross eliminations), and validates interactive practice drills.
- Light/dark theme switch works cleanly on both views.

- [ ] **Step 6: Commit**

```bash
git add web/src README.md
git commit -m "feat: integrate App shell, theme toggle, responsive layout, and README"
```
