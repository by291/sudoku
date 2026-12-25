# Multi-Variant Sudoku Platform & Techniques Academy — Design Specification

**Date:** 2026-12-25
**Status:** Approved (2026-12-25)
**Repository:** `/Users/by291/devel/js/sudoku`

---

## 1. Vision & Core Intent

Build a modern Sudoku web platform powered by a high-performance **Rust core engine**, targeting WebAssembly in the browser first while remaining strictly platform-agnostic so a future **Android** client can reuse the exact same core via UniFFI or JNI.

The product is cleanly split into two decoupled workspaces:
1. **Play Workspace**: Multi-variant puzzle solving with calibrated difficulty tiers, strict unique-solution guarantees, responsive tactile controls, notes, hints, and local persistence.
2. **Techniques Academy**: A standalone, structured curriculum progressing from beginner to master techniques with interactive step-by-step board playback and single-step practice drills.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Cross-platform Rust core (`crates/sudoku-core`)**: Zero browser or Android dependencies (`no wasm-bindgen`, `no js-sys`, `no web-sys`, no wall-clock timeouts). Deterministic `u64`-seeded PRNG guarantees byte-identical puzzles across `wasm32` and future `aarch64-linux-android` builds.
- **Five 9×9 variants in v1**:
  1. Classic Sudoku
  2. Diagonal Sudoku (X-Sudoku)
  3. Killer Sudoku
  4. Jigsaw (Irregular) Sudoku
  5. Anti-Knight Sudoku
- **Calibrated 4-tier difficulty system**: Easy, Medium, Hard, and Expert across all 5 variants.
- **Polished gameplay UX**: Candidate notes, optional auto-cleaning of peer notes, undo/redo history, conflict/peer/same-digit highlighting, two-stage smart hints (direction first, reveal second), timer with pause, Daily Challenge deterministic seeds, seed sharing, and `localStorage` auto-save + statistics.
- **Standalone Interactive Techniques Academy**: 14 curated lessons across 4 tiers (Beginner → Intermediate → Advanced → Master), each featuring a 3–5 step interactive visual board walkthrough (region/cell highlights, candidate circles, SVG strong/weak links, red-cross eliminations) plus 1 solver-verified interactive practice drill.

### Non-Goals (v1)
- Building the Android UI/app in this phase (only preserving a clean Rust facade boundary in `sudoku-core`).
- Backend services, authentication, cloud sync, leaderboards, or multiplayer.
- Variant-specific expert human-technique tutoring during live gameplay (e.g., complex multi-cage Killer chain tutorials inside Play mode).
- Non-9×9 grid sizes (4×4, 6×6, 16×16).

### Anti-Goals
- Generating puzzles with zero or multiple solutions.
- Misleading difficulty labels (e.g., Easy requiring search/guessing, or Expert solvable with pure singles).
- Blocking the browser main thread during puzzle generation or solving.
- Overlapping visual overlays (e.g., Killer cage sum badges colliding with candidate pencil marks, or Jigsaw borders blending into regular grid lines).
- Static text-only technique articles or mathematically invalid tutorial examples.

---

## 3. Environment & Toolchain Constraints

- Local environment: `rustc 1.99.1`, `cargo`, `wasm32-unknown-unknown` target installed; `node v26`, `npm`, `pnpm` available.
- No external WASM bundler CLI (`wasm-pack` / `wasm-bindgen-cli`) is required: `crates/sudoku-wasm` compiles directly via `cargo build --target wasm32-unknown-unknown --release` using a minimal `extern "C"` UTF-8 JSON linear-memory ABI.
- Pure static SPA output (HTML/CSS/JS + `.wasm`), zero backend server required.

---

## 4. Difficulty Grading Approaches Considered

Three approaches were evaluated for grading difficulty across all 5 variants:

| Approach | Summary | Trade-offs |
|---|---|---|
| **A: Pure search-metric grading** | Run a bitmask backtracking solver on all 5 variants and bucket strictly by node count / backtracks. | Lightweight and uniform, but subjective feel can drift when backtracking guesses luckily, and hints cannot explain logical direction. |
| **B: Hybrid Logic-Tier + Search-Effort Engine (Selected)** | Model all 5 variants uniformly via generic 9-cell houses + `[u128; 81]` peer bitsets + Killer cage combinations; run staged L1–L3 logical deduction first, then measure MRV search complexity when logic stalls. | **Accurate player feel across all 5 variants, powers directional gameplay hints, and cleanly reuses one engine on Web and Android**; heavier computation runs off-thread in a Web Worker. |
| **C: Full variant-specific human rule solvers** | Write complete custom advanced human rule engines per variant. | Multiplies implementation complexity unnecessarily given that Play and Techniques Academy are separate modules. |

**Decision:** Approach **B** (approved by user).

---

## 5. System Architecture

### 5.1 Rust Workspace Layout

```text
crates/
├── sudoku-core/src/
│   ├── lib.rs              # Curated public facade for Web WASM and future Android UniFFI/JNI
│   ├── model/              # types.rs, rng.rs (SplitMix64 + Xoshiro256++), constraints.rs
│   ├── solver/             # exact.rs (bitmask MRV solver), logic.rs (L1–L3 deduction rules)
│   ├── analysis/           # grader.rs (hybrid 4-tier classifier), hint.rs (stateless hint engine)
│   └── generator/          # mod.rs, jigsaw.rs, killer.rs, transform.rs (D4 + relabeling), fallback.rs
└── sudoku-wasm/src/
    ├── lib.rs              # Crate entrypoint
    ├── abi.rs              # Isolated unsafe linear-memory alloc/dealloc and extern "C" exports
    └── dispatch.rs         # Pure-Rust JSON request/response handlers (natively unit tested)
```

### 5.2 Unified Constraint Model (`sudoku-core::model`)
- 81-cell grid (`0..81`) with `u16` 9-bit candidate masks (`1 << (d - 1)`).
- `houses`: 9 rows, 9 columns, 9 boxes (standard 3×3 or connected 9-cell Jigsaw regions), plus 2 main diagonals for `Diagonal`.
- `peers: [u128; 81]`: Direct exclusion bitset per cell, automatically incorporating `houses`, knight-move offsets `(±1, ±2)` / `(±2, ±1)` for `AntiKnight`, and intra-cage uniqueness for `Killer`.
- `cages`: Arithmetic sum cages with a `OnceLock`-cached static lookup table `cage_combos(len, sum)` covering all 511 non-empty subsets of `1..=9`.

### 5.3 Hybrid Difficulty Grader (`sudoku-core::analysis::grader`)
- **L1 (Basic)**: Naked Single, Hidden Single (any house), Killer single-cell remainder, 2-cell Killer cage pruning.
- **L2 (Intermediate)**: Killer Rule-of-45 (single innie/outie), multi-cell Killer cage pruning, generalized Pointing/Claiming between any intersecting houses, Naked Pair, Hidden Pair.
- **L3 (Advanced)**: Naked Triple, Hidden Triple, X-Wing (rows & columns), XY-Wing (over generic `peers`, naturally supporting Anti-Knight and Diagonal).
- **Search Metrics**: When logic exhausts, deterministic MRV backtracking records `backtracks`, `search_nodes`, and `max_depth`.
- **Tier Mapping**:
  - `Easy`: Pure L1, zero search.
  - `Medium`: Uses L2, zero search.
  - `Hard`: Uses L3 (zero search) or shallow search after L2.
  - `Expert`: Heavy L3 combinations or deeper search (bounded to reject brute-force puzzles); Killer Medium/Hard/Expert strictly have 0 given digits.

### 5.4 Deterministic Generation & Verified Fallback (`sudoku-core::generator`)
- Driven purely by `seed: u64` with fixed deterministic attempt budgets (no wall-clock timers).
- Uses adaptive clue digging (Classic/Diagonal/Jigsaw/AntiKnight) and connected cage growth + ambiguity-targeted cage splitting (Killer).
- If a rare seed exhausts the primary attempt budget, `fallback.rs` deterministically resolves a verified template for `(variant, difficulty)` and applies difficulty-preserving isomorphisms (`D4` dihedral symmetries for all variants + `1..=9` digit permutation for non-Killer variants), guaranteeing 100% tier accuracy, cross-platform determinism, and bounded latency.

### 5.5 Stateless Placement-Oriented Hint Engine (`sudoku-core::analysis::hint`)
- `get_hint(puzzle, current_board)` requires no hidden candidate state across platforms:
  1. Detects wrong user digits first (`MistakeFound`).
  2. Returns `AlreadySolved` on completed valid boards.
  3. Internally chains L1–L3 eliminations until unlocking a concrete placement (`LogicalPlacement` with `prerequisite_techniques`, `focus_cells`, `target_cell`, `value`), or falls back to `RevealCell` on deep Expert states.
- Frontend displays hints in two stages: Stage 1 highlights focus cells and explains the direction without spoiling the digit; Stage 2 reveals/places the answer.

### 5.6 Non-Blocking Web Worker Architecture (`web/src/services/engine/`)
- All WASM heavy calls run exclusively inside `engine.worker.ts`; the browser main thread never blocks.
- Monotonic `requestId` discards stale responses; rapid variant/difficulty switching calls `worker.terminate()` and spawns a fresh worker (reusing browser WASM compilation cache) to eliminate queued backlog.
- Idle prefetching pre-generates upcoming `(variant, difficulty)` puzzles into a bounded in-memory pool for instant 0ms "New Game" transitions.
- Immediate keystroke conflict highlights run synchronously in TypeScript (`web/src/shared/rules/conflicts.ts`, < 0.1ms).

---

## 6. Frontend Architecture & Experience Design

### 6.1 Modular Feature-Based Layout (`web/src/`)

```text
web/src/
├── app/                      # App shell, TopNav, theme persistence
├── shared/
│   ├── types/sudoku.ts       # Pure domain DTOs mirroring sudoku-core
│   ├── constants/variants.ts # UI metadata and Chinese labels
│   ├── rules/                # Synchronous conflict & peer calculations + tests
│   ├── components/SudokuBoard/ # Reusable DOM+SVG board, styles, and tests
│   └── styles/               # Paper & Ink design tokens (Light/Dark) + base styles
├── services/engine/          # WASM loader, Web Worker, cancellable EngineClient + tests
├── features/
│   ├── play/                 # PlayView, PlayView.css, components/, model/ (state, storage, dailySeed)
│   └── academy/              # AcademyView, AcademyView.css, components/, model/, data/ (14 lessons + WASM validation)
├── test/setup.ts
└── main.tsx
```

### 6.2 Visual Craft & Board Rendering
- **Paper & Ink Craft** palette with Warm Paper Light and Eye-Care Dark themes persisted to `localStorage`.
- **DOM 9×9 Grid + SVG Overlay**:
  - Diagonal shaded axes, Killer inset dashed polygons + masked top-left sum badges (candidate grids use dedicated top padding `.cell-notes--killer` to prevent overlap), Jigsaw 9-hue pastel regions + thick custom boundary strokes, and Anti-Knight live knight-peer markers on cell selection.

### 6.3 Techniques Academy Curriculum (14 Validated Lessons)
- **Beginner (3)**: Hidden Single in Box, Hidden Single in Row/Col, Naked Single.
- **Intermediate (5)**: Pointing Pair/Triple, Box-Line Reduction (Claiming), Naked Pair, Hidden Pair, Naked Triple.
- **Advanced (4)**: X-Wing, XY-Wing, Swordfish, Unique Rectangle Type 1.
- **Master (2)**: Skyscraper, XY-Chain.
- Every lesson includes a concise mental model, a 3–5 step interactive visual walkthrough, and 1 interactive practice drill. All 28 demo/drill boards are mathematically verified against `sudoku_wasm.wasm` in automated tests.
