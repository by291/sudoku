# Rust Core Engine, WebAssembly & Android UniFFI

The Rust workspace (`edition = "2024"`) lives under [`crates/`](../crates/) and powers puzzle generation, exact solving, hybrid difficulty grading, stateless hints, and daily challenge scheduling for both Web and Android. For in-depth algorithmic details, formulas, and heuristics, see [Core Algorithms](algorithms.md).

---

## Workspace Structure & Cargo Profiles

```text
crates/
├── sudoku-core/src/
│   ├── lib.rs                 # Curated cross-platform public facade
│   ├── daily.rs               # Deterministic Daily Challenge variant rotation & 50-bit seed
│   ├── dispatch.rs            # Validated request/response orchestration shared by WASM & FFI
│   ├── model/
│   │   ├── types.rs           # VariantKind, Difficulty, Puzzle, Cage, Hint, camelCase Serde DTOs
│   │   ├── rng.rs             # Deterministic SeededRng (SplitMix64 + Xoshiro256++)
│   │   └── constraints.rs     # ConstraintSet: generic houses, [u128; 81] peers, OnceLock cage_combos
│   ├── solver/
│   │   ├── exact.rs           # Bitmask MRV backtracking solver & solution counter
│   │   ├── killer_pruning.rs  # Single shared Killer cage pruning engine (exact + logic)
│   │   └── logic/
│   │       ├── mod.rs         # LogicStep, find_next_logic_step, shared elimination helpers
│   │       ├── basic.rs       # L1: Naked Single, Hidden Single
│   │       ├── intermediate.rs# L2: Pointing/Claiming, Naked Pair, Hidden Pair
│   │       ├── advanced.rs    # L3: Triples, X-Wing, XY-Wing, Swordfish, Skyscraper, UR, XY-Chain
│   │       └── killer.rs      # Killer Cage Single, Killer Cage Pruning, Killer Rule of 45
│   ├── analysis/
│   │   ├── grader.rs          # Hybrid L1–L3 logic + MRV search 4-tier difficulty classifier
│   │   └── hint.rs            # Stateless placement-oriented hint engine
│   └── generator/
│       ├── mod.rs             # Adaptive clue-digging pipeline per variant & tier
│       ├── jigsaw.rs          # Connected 9-cell irregular region generator
│       ├── killer.rs          # Connected cage growth & ambiguity-targeted cage splitting
│       ├── transform.rs       # Difficulty-preserving D4 symmetries & 1..=9 digit relabeling
│       └── fallback.rs        # Process-wide OnceLock-cached 20-slot verified fallback pool
├── sudoku-wasm/src/
│   ├── lib.rs                 # Zero-unsafe #[wasm_bindgen] exports with tsify::Ts<T>
│   ├── types.rs               # Concrete camelCase TS-exported WASM wrappers
│   └── dispatch.rs            # Re-exports & WASM-level contract tests
└── sudoku-ffi/
    ├── uniffi.toml            # Kotlin package & binding config
    └── src/
        ├── lib.rs             # #[uniffi::export] functions, Ffi* records/enums, FfiError
        └── bin/uniffi_bindgen.rs # Host CLI generating Kotlin UniFFI bindings
```

### Cargo Release Profiles ([`Cargo.toml`](../Cargo.toml))
- `[profile.release]`: `opt-level = 3`, `lto = true`, `codegen-units = 1`, **`panic = "abort"`** — minimizes `sudoku-wasm` binary size.
- `[profile.release-android]`: inherits `release` with **`panic = "unwind"`** — required so UniFFI's Rust scaffolding safely catches any unexpected panic and translates it into a Kotlin `InternalException` instead of aborting the Android process with `SIGABRT`.

---

## Unified Constraint Model (`sudoku-core::model`)

All five 9×9 variants compile into a single `ConstraintSet` representation:
- **Board & candidates**: 81-cell linear array (`0..81`), `u16` 9-bit candidate bitmasks (`1 << (digit - 1)`).
- **Generic 9-cell houses (`houses`)**:
  - 9 rows + 9 columns + 9 boxes (standard 3×3 or connected 9-cell Jigsaw regions).
  - +2 main diagonals (`r == c` and `r + c == 8`) for `Diagonal`.
- **Direct peer bitsets (`peers: [u128; 81]`)**:
  - Automatically unifies house peers, knight-move offsets `(±1, ±2)` / `(±2, ±1)` for `AntiKnight`, and intra-cage distinct-digit peers for `Killer`.
- **Killer cages (`cages`)**:
  - Each `Cage` holds sorted cell indices (`cells`) and target arithmetic `sum`.
  - A `OnceLock`-cached static lookup table (`cage_combos(len, sum)`) precomputes all 511 non-empty subsets of `1..=9`, enabling constant-time candidate compatibility checks.

---

## Solver & Logical Deduction Engine (`sudoku-core::solver`)

### Exact MRV Solver (`exact.rs`)
- Bitmask Minimum Remaining Values (MRV) backtracking solver with `count_solutions(limit = 2)` to verify uniqueness (`0` = invalid, `1` = unique, `2` = ambiguous) and `solve_with_stats` recording `backtracks`, `search_nodes`, and `max_depth`.
- Calls the shared `solver/killer_pruning.rs` module during Killer search so exact search and logical grading follow identical pruning semantics (exact 2-cell asymmetric pair matching + sound 3+-cell union filtering).

### Staged Logical Deduction (`solver/logic/`)
Logic rules execute in strictly ordered tiers, returning a `LogicStep` (placement or candidate eliminations, focus cells, and optional strong/weak chain links):

| Tier | Rules Implemented |
|---|---|
| **L1 (Basic)** | `NakedSingle`, `HiddenSingle` (any house, including diagonals & irregular boxes), `KillerCageSingle` (single-cell remainder), 2-cell `KillerCagePruning` |
| **L2 (Intermediate)** | `KillerRuleOf45` (single innie/outie), multi-cell `KillerCagePruning`, generalized `PointingClaiming` across any intersecting houses, `NakedPair`, `HiddenPair` |
| **L3 (Advanced)** | `NakedTriple`, `HiddenTriple`, `XWing`, `XYWing` (over generic `peers`, naturally covering Diagonal & Anti-Knight), `Swordfish`, `Skyscraper`, `UniqueRectangle`, `XYChain` |

---

## Hybrid Difficulty Grader (`sudoku-core::analysis::grader`)

Rather than grading solely by brute-force search nodes (which drifts from human feel) or building five separate variant-only human solvers, `sudoku-core` grades every puzzle with a **hybrid L1–L3 logic + MRV search** pipeline:

1. Repeatedly applies the lowest available L1–L3 logic step until solved or stalled, tracking `max_logic_tier` and technique weights.
2. If logic stalls, invokes deterministic MRV backtracking (`solve_with_stats`) to record `requires_search`, `backtracks`, and `search_nodes`.
3. Maps the resulting profile to calibrated 4-tier labels:
   - **Easy**: Pure L1 logic, zero search.
   - **Medium**: Requires L2 logic, zero search.
   - **Hard**: Requires L3 logic (zero search) or shallow search after L2.
   - **Expert**: Combines advanced L3 techniques and/or bounded deeper search (rejecting unenjoyable brute-force outliers).
   - **Killer invariant**: Killer Medium, Hard, and Expert puzzles strictly have **0 given digits** (`givens` all zero; clues come purely from cages).

---

## Deterministic Generators & Cached Fallback (`sudoku-core::generator`)

- **Standard / Diagonal / Jigsaw / Anti-Knight**: Generates a valid solved grid under variant constraints (for Jigsaw, `jigsaw.rs` grows 9 connected 9-cell regions first), then performs adaptive clue digging while verifying `count_solutions(2) == 1` and matching the target `Difficulty`.
- **Killer (`killer.rs`)**: Partitions the solved grid into connected cages of bounded sizes and resolves ambiguity by splitting cages around conflicting solutions until uniquely solvable at the target tier.
- **Cached Verified Fallback (`fallback.rs`)**: If a rare seed exhausts the fixed deterministic attempt budget, `fallback.rs` resolves a verified base puzzle for that `(VariantKind, Difficulty)` slot — cached process-wide in a 20-slot `OnceLock` table (`[OnceLock<Puzzle>; 20]`) — and applies difficulty-preserving isomorphisms via `transform.rs` (D4 dihedral reflections/rotations for all variants, plus `1..=9` digit relabeling for non-Killer variants). This guarantees 100% tier fidelity, bounded latency, and cross-platform determinism.

---

## Stateless Placement-Oriented Hint Engine (`sudoku-core::analysis::hint`)

`get_hint(puzzle, current_board)` requires zero persisted candidate state between calls:
1. Checks user entries against `puzzle.solution` first — if any filled cell disagrees, returns `HintKind::MistakeFound { wrong_cells }`.
2. If all 81 cells match the solution, returns `HintKind::AlreadySolved`.
3. Computes fresh legal candidates and internally chains L1–L3 eliminations until a concrete digit placement unlocks, returning `HintKind::LogicalPlacement` with `primary_technique`, `prerequisite_techniques`, `focus_cells`, `target_cell`, `value`, `eliminations`, and `links` (strong/weak directed chain edges).
4. On deep Expert states beyond L3 logic, falls back to `HintKind::RevealCell { target_cell, value }`.

Both clients render hints in **two stages**: Stage 1 highlights focus cells, eliminations, and chain arrows with a human-readable explanation without spoiling the placement; Stage 2 commits the digit on user confirmation.

---

## Platform Adapters

### WebAssembly (`crates/sudoku-wasm`)
- **Zero `unsafe` blocks** across the entire Rust workspace.
- Uses `wasm-bindgen` + `tsify::Ts<T>` so every export (`generatePuzzle`, `getHint`, `solvePuzzle`, `computeDailyInfo`) emits exact TypeScript signatures in `web/src/services/engine/pkg/sudoku_wasm.d.ts` (zero `any` / `JsValue`).
- Post-processed with `wasm-opt -Oz` via `cd web && pnpm run build:wasm`.

### Android Native (`crates/sudoku-ffi`)
- Uses Mozilla **UniFFI** (`#[uniffi::export]`, `#[derive(uniffi::Record)]`, `#[derive(uniffi::Enum)]`, `#[derive(uniffi::Error)]`) exposing `generate_puzzle`, `get_hint`, `solve_puzzle`, and `compute_daily_info`.
- Compiled by [`android/scripts/build-rust-ffi.sh`](../android/scripts/build-rust-ffi.sh), which:
  1. Builds the host library to extract UniFFI metadata;
  2. Runs `uniffi-bindgen` to regenerate Kotlin bindings into `android/core/engine/src/main/kotlin/uniffi/sudoku_ffi/sudoku_ffi.kt`;
  3. Cross-compiles `libsudoku_ffi.so` via `cargo ndk --platform 26` for `arm64-v8a`, `armeabi-v7a`, and `x86_64` using `--profile release-android`.
