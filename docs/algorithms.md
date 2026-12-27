# Core Algorithms & Mathematical Foundations

This document details the core algorithms implemented inside [`crates/sudoku-core`](../crates/sudoku-core/src/) that power puzzle solving, logical deduction, difficulty grading, stateless hinting, and deterministic multi-variant puzzle generation across WebAssembly and Android native targets.

---

## 1. Bitmask Representation & Unified Constraint Graph

Source: [`crates/sudoku-core/src/model/constraints.rs`](../crates/sudoku-core/src/model/constraints.rs)

All five 9×9 Sudoku variants compile into a single zero-heap-allocation topology (`ConstraintSet`):

- **Cell indexing**: Linear `0..81` where `cell = row * 9 + col`.
- **9-bit candidate masks (`u16`)**: Digit `d ∈ 1..=9` maps to `digit_bit(d) = 1u16 << (d - 1)`. All nine digits are represented by `ALL_DIGITS_MASK = 0b1_1111_1111`. Iterating set bits uses hardware bit-scan primitives (`trailing_zeros()`, `isolate_lowest_one()`, and Kernighan's bit-clear `x &= x - 1`).
- **Fixed-size 9-cell houses (`[[usize; 9]; 29]`)**:
  - 9 rows + 9 columns + 9 boxes (standard 3×3 boxes, or 9 irregular connected regions for `Jigsaw`).
  - +2 main diagonals (`r == c` and `r + c == 8`) for `Diagonal`, bringing the maximum house count to `29` and maximum houses per cell to `5` (center cell `40` on `Diagonal`).
- **Direct peer bitsets (`[u128; 81]`)**:
  - Each cell stores all directly conflicting cells (excluding itself) in a single 128-bit integer (`81` bits used), enabling constant-time peer elimination and `O(1)` common-peer intersection (`peers(a) & peers(b)`).
  - Unifies house peers (20 for Classic), diagonal peers (up to 32 at cell `40`), chess knight-move offsets `(±1, ±2)` / `(±2, ±1)` for `AntiKnight` (up to 28 at cell `40`), and intra-cage distinct-digit exclusions for `Killer`.
- **Static topology caching**: `Classic`, `Diagonal`, and `AntiKnight` topologies are initialized once process-wide via `OnceLock`.
- **Precomputed Killer combination table**: A `OnceLock`-cached table `cage_combos(len, sum)` buckets all `2^9 - 1 = 511` non-empty subsets of `{1..=9}` by `(len ∈ 0..=9, sum ∈ 0..=45)`, turning valid digit-set queries into `O(1)` slice lookups.

---

## 2. Exact Bitmask MRV Solver

Source: [`crates/sudoku-core/src/solver/exact.rs`](../crates/sudoku-core/src/solver/exact.rs)

The exact solver verifies puzzle uniqueness (`count_solutions(limit = 2) == 1`), generates randomized completed grids, finds pairs of distinct solutions for Killer ambiguity repair, and measures backtracking complexity for the hybrid grader.

### Fixed-Point Constraint Propagation
Before every search branch, `SolverState::propagate()` loops until no further progress occurs:
1. **Naked Singles**: Any empty cell with `cands[cell].count_ones() == 1` is immediately assigned, clearing its bit from every peer in `peers[cell]`.
2. **Hidden Singles (Bitwise Single-Pass Counting)**: For each 9-cell house, three 9-bit masks (`placed`, `once`, `twice`) scan all 9 cells in one pass:
   ```text
   twice |= once & mask
   once  |= mask
   ```
   - Immediate contradiction check: `(placed | once) != ALL_DIGITS_MASK` means at least one digit has no legal placement left in the house.
   - Hidden single mask: `singles = once & !twice & !placed`. Every cell matching a single bit in `singles` is assigned immediately.
3. **Killer Cage Pruning**: When cages are present, runs `evaluate_cage_pruning` across all cages and triggers another propagation pass if any candidate bit is cleared.

### Minimum Remaining Values (MRV) & Search Budgets
- **Branching heuristic**: `pick_mrv_cell()` selects the empty cell with the smallest `cands[cell].count_ones()`, short-circuiting immediately upon finding a bivalue cell (`count == 2`).
- **Deterministic vs. randomized DFS**:
  - Solving / uniqueness / grading visits candidate digits in ascending bit order.
  - Full-grid generation shuffles the candidate slice with `SeededRng` and enforces a deterministic `node_budget` (`2,000` nodes for Jigsaw to fail fast on pathological irregular topologies; `20,000` for other variants).

---

## 3. Shared Killer Cage Combination Pruning

Source: [`crates/sudoku-core/src/solver/killer_pruning.rs`](../crates/sudoku-core/src/solver/killer_pruning.rs)

Both `solver::exact` and `solver::logic::killer` invoke the exact same zero-allocation `evaluate_cage_pruning(board, candidates, cage)` function so exact propagation and logical hints stay strictly consistent:

1. **Partition & sanity check**: Splits cage cells into already-placed digits (checking uniqueness and `placed_sum <= cage.sum`) and empty cells. Computes `rem_sum = cage.sum - placed_sum` and fetches `combos = ConstraintSet::cage_combos(empty_count, rem_sum)`.
2. **Exact asymmetric ordered pairing (`empty_count == 2`)**:
   - For each valid 2-digit subset `{low, high}` disjoint from `placed_mask`, independently tests both ordered assignments:
     - `(c0 = low, c1 = high)` if `low ∈ cands[c0]` and `high ∈ cands[c1]`
     - `(c0 = high, c1 = low)` if `high ∈ cands[c0]` and `low ∈ cands[c1]`
   - Accumulates cell-specific allowed masks `(allow0, allow1)` rather than a shared union, capturing asymmetric deductions (e.g., sum `5` with `c0 ∈ {1,2}` and `c1 ∈ {4,9}` narrows `c0 → {1}` and `c1 → {4}`).
3. **Sound union filtering (`empty_count == 1` or `>= 3`)**:
   - Retains every combo disjoint from `placed_mask` whose digits are covered by `union_cands` and intersect every empty cell's candidate mask, then intersects each empty cell against `allowed_union`.

---

## 4. Staged Human-Style Logical Deduction Engine

Source: [`crates/sudoku-core/src/solver/logic/`](../crates/sudoku-core/src/solver/logic/)

`find_next_logic_step()` evaluates rules in strict **L1 → L2 → L3** priority order, returning the first applicable `LogicStep` (with `focus_cells`, either `placement` or `eliminations`, and optional directed strong/weak `HintLink` arrows for UI overlays):

### L1 — Basic Deductions (`basic.rs`, `killer.rs`)
1. **Naked Single**: Cell with 1 candidate bit.
2. **Hidden Single**: Digit appearing in only 1 cell of any 9-cell house (rows, columns, boxes/Jigsaw regions, or diagonals).
3. **Killer Cage Single**: Cage with 1 empty cell remaining → exact remainder `cage.sum - placed_sum`.
4. **2-Cell Killer Cage Pruning**: `evaluate_cage_pruning` on cages with exactly 2 empty cells.

### L2 — Intermediate Deductions (`intermediate.rs`, `killer.rs`)
5. **Killer Rule of 45 (Single Innie / Single Outie)**: For every 9-cell house (`house_mask: u128`, sum = `45`):
   - **Single Innie**: Collect all cages completely contained within `house_mask` (`(cmask & !house_mask) == 0`). If `house_mask & !contained_cells` leaves exactly 1 empty cell, its digit is `45 - contained_sum - extra_placed_sum`.
   - **Single Outie**: Collect all cages intersecting `house_mask`. When `touching_cells` covers all 9 cells of the house and `touching_cells & !house_mask` leaves exactly 1 empty cell outside the house, its digit is `touching_sum - 45 - out_placed_sum`.
6. **Multi-Cell Killer Cage Pruning**: `evaluate_cage_pruning` on cages with `2..=9` empty cells.
7. **Generalized Pointing & Claiming**: For any house `H1` and digit `d`, if all empty cells holding `d` in `H1` also belong to another intersecting house `H2`, eliminate `d` from `H2 \ H1`. Because `ConstraintSet::houses()` generalizes boxes, Jigsaw regions, and diagonals, this single routine naturally covers classic Pointing, Box-Line Reduction, Diagonal Locked Candidates, and Jigsaw Locked Candidates.
8. **Naked Pair / Hidden Pair**: Two cells sharing a 2-bit candidate union (or two digits restricted to the same 2 positions) within any house.

### L3 — Advanced Deductions (`advanced.rs`)
9. **Naked Triple / Hidden Triple**: 3-cell / 3-digit subsets (each member carrying 2–3 bits, union cardinality 3) within any house.
10. **X-Wing**: Row-based and column-based 2×2 fish (two rows sharing identical 2-column bitmasks for digit `d`, eliminating `d` from other rows in those two columns, and symmetric column-based form). Emits 2 strong + 2 weak `HintLink`s.
11. **Generalized XY-Wing**: Iterates bivalue pivot cells `{X, Y}` and finds bivalue wings `{X, Z}` and `{Y, Z}` inside `constraints.peers(pivot)`. Eliminates `Z` from `peers(wing1) & peers(wing2)`. Because it operates over `[u128; 81]` peer bitsets rather than row/col/box coordinates, it natively discovers **Diagonal** and **Anti-Knight XY-Wings**.
12. **Skyscraper & Generalized 2-String Kite**:
    - Parallel **Skyscraper**: Two row (or column) conjugate pairs for digit `d` aligned on one base column (or row) with unaligned roofs; eliminates `d` from `peers(roof1) & peers(roof2)`.
    - **2-String Kite**: One row conjugate pair and one column conjugate pair whose base endpoints see each other in `constraints.peers(...)`; eliminates `d` from `peers(roof_r) & peers(roof_c)`.
    - Emits a 3-link `strong → weak → strong` chain overlay.
13. **Swordfish**: Row-based and column-based 3×3 fish (three rows with 2–3 candidate columns whose bitmask union has cardinality 3).
14. **Unique Rectangle (Type 1)**: Detects a 2-row × 2-column rectangle spanning exactly two 3×3 boxes (`(r1 / 3 == r2 / 3) != (c1 / 3 == c2 / 3)`) where three floor corners share an identical bivalue mask `{A, B}` and the fourth roof corner contains `{A, B}` plus extra candidates; eliminates `{A, B}` from the roof.
    - **Variant soundness guard**: Explicitly restricted to `VariantKind::Classic` because extra constraints (diagonals, knight moves, irregular regions, or Killer cage sums) can legitimately prevent the deadly swap.
15. **Bounded XY-Chain**: Depth-first search over bivalue cells (`count_ones() == 2`) with `MAX_CHAIN_LEN = 6`, `MAX_EXPANSIONS = 2,000`, and a `u128` visited-cell mask. Chains of length `4..=6` whose start and end expose the same elimination digit `Z` eliminate `Z` from `peers(start) & peers(end)`.

---

## 5. Hybrid Difficulty Grader

Source: [`crates/sudoku-core/src/analysis/grader.rs`](../crates/sudoku-core/src/analysis/grader.rs)

`grade_puzzle_with_constraints()` evaluates every puzzle without inspecting its solution:

1. Runs `find_next_logic_step()` iteratively until solved or stalled, counting `l1_steps`, `l2_steps`, `l3_steps`, and `max_logic_tier`.
2. If `remaining_empty > 0`, invokes `solve_with_stats()` to measure `backtracks` and `search_nodes`.
3. Computes a composite difficulty score:
   - `logic_score = l1_steps + 12 * l2_steps + 35 * l3_steps`
   - `search_score = 60 + 2 * remaining_empty + 15 * backtracks + 4 * search_nodes` (when `requires_search` is true, else `0`)
   - `score = logic_score + search_score`
4. Maps signals to the four calibrated tiers:

| Condition | Variant | Assigned Tier |
|---|---|---|
| Pure logic (`!requires_search`), `max_logic_tier == 1` | All | **Easy** |
| Pure logic, `max_logic_tier == 2` | Non-Killer, or Killer with `l2_steps < 20` | **Medium** |
| Pure logic, `max_logic_tier == 2`, `l2_steps >= 20` | Killer | **Hard** |
| Pure logic, `max_logic_tier == 3`, `l3_steps < 4` | All | **Hard** |
| Pure logic, `max_logic_tier == 3`, `l3_steps >= 4` | All | **Expert** |
| Requires search, `backtracks < 4 && search_nodes < 12 && remaining_empty < 38` | Non-Killer | **Hard** |
| Requires search, `backtracks >= 4 \|\| search_nodes >= 12 \|\| remaining_empty >= 38` | Non-Killer | **Expert** |
| Requires search, `backtracks < 6 && search_nodes < 18 && remaining_empty < 42` | Killer | **Hard** |
| Requires search, `backtracks >= 6 \|\| search_nodes >= 18 \|\| remaining_empty >= 42` | Killer | **Expert** |

---

## 6. Stateless Placement-Oriented Hint Engine

Source: [`crates/sudoku-core/src/analysis/hint.rs`](../crates/sudoku-core/src/analysis/hint.rs)

`get_hint(puzzle, current_board)` needs no persistent candidate cache between calls and returns language-neutral structured variants:

```mermaid
flowchart TD
    Start["get_hint(puzzle, current_board)"] --> CheckWrong{"Any filled cell != solution?"}
    CheckWrong -- Yes --> Mistake["MistakeFound { wrong_cells }"]
    CheckWrong -- No --> CheckFull{"All 81 cells filled?"}
    CheckFull -- Yes --> Solved["AlreadySolved"]
    CheckFull -- No --> Loop["Chain up to 32 L1–L3 steps"]
    Loop --> FoundPlacement{"Unlocked concrete placement?"}
    FoundPlacement -- Yes --> Logical["LogicalPlacement\n(primary + prerequisites +\nhighest-tier eliminations & links)"]
    FoundPlacement -- No --> Reveal["RevealCell\n(minimum-candidate empty cell)"]
```

- When multiple prerequisite elimination steps precede a placement, the engine retains visual `eliminations` and `links` from the **highest-tier** prerequisite step (breaking ties in favor of steps that include directed inference links) so the board overlay stays focused and readable.

---

## 7. Deterministic Multi-Variant Generators & Isomorphisms

Sources: [`crates/sudoku-core/src/generator/`](../crates/sudoku-core/src/generator/)

All generation runs under fixed deterministic attempt budgets (`10–18` primary attempts depending on `(variant, difficulty)`) driven exclusively by `SeededRng` (`rand_xoshiro::Xoshiro256PlusPlus` seeded via `seed_from_u64`, with `rand` `default-features = false`).

### 7.1 Jigsaw Irregular Region Partitioning (`jigsaw.rs`)
1. Initializes the 9 regions as standard 3×3 boxes (guaranteeing 9 cells per region by construction).
2. Performs up to `420` random attempts (stopping after `28` accepted swaps):
   - Picks a random `cell_a` (region `rid_a`) adjacent to at least one neighboring region `rid_b`.
   - Picks a random boundary `cell_b` in `rid_b` touching `rid_a`.
   - Tentatively swaps their region IDs and runs a stack-based DFS `is_region_connected()` on both `rid_a` and `rid_b`; rolls back immediately if either region disconnects.
3. Paired with a fail-fast `2,000`-node solve budget across up to `24` candidate topologies so unsolvable or slow irregular geometries are rejected in microseconds.

### 7.2 Adaptive Clue Digging & Binary-Search Tier Calibration (`generator/mod.rs`)
Used for `Classic`, `Diagonal`, `Jigsaw`, and `AntiKnight`:
- **Solution amortization**: Reuses one solved `(solution, regions, ConstraintSet)` across `3` randomized digging orders for `Jigsaw` and `2` for other variants.
- **180° rotational symmetry**: For `Classic`, `Diagonal`, and `AntiKnight`, pairs each cell `c` with `80 - c` (40 symmetric pairs + center cell `40`), preserving 180° visual symmetry; `Jigsaw` digs single cells.
- **Variant-aware clue floors**: Stops digging at variant/tier-specific `min_clues` (e.g., `AntiKnight` allows down to `15` givens on Expert vs `19` on other variants).
- **Uniqueness enforcement**: Every dig group removal is checked with `count_solutions(&givens, cs, 2) == 1` and reverted if ambiguous.
- **`O(log N)` binary-search calibration**: If digging for `Medium` or `Hard` overshoots the target tier, binary-searches the prefix length of `removed_groups` instead of rolling back linearly one group at a time — advancing `lo = mid + 1` on tier match to prefer fewer givens.
- **Outlier rejection**: Discards brute-force outliers with `report.search_nodes > 800`.

### 7.3 Killer Cage Partitioning & Ambiguity-Targeted Splitting (`killer.rs`)
1. **Connected cage growth**: Solves a randomized Classic grid, shuffles all 81 cells, and grows connected orthogonal cages from each unassigned seed cell without repeating digits. Target cage size is sampled from a difficulty-skewed distribution (`Easy`: 1–3 cells; `Medium`: 2–4; `Hard`/`Expert`: 2–5).
2. **Given policy**: `Easy` reveals 14 starter digits (adding more only if needed to reach `Easy`); `Medium`, `Hard`, and `Expert` strictly keep **0 given digits**.
3. **Ambiguity-targeted uniqueness repair (`ensure_unique_killer_cages`, max 24 splits)**:
   - Calls `find_solutions(givens, cs, 2)`. If two distinct solutions `sols[0]` and `sols[1]` exist, computes `diff_cells = { c | sols[0][c] != sols[1][c] }`.
   - Selects the **largest** multi-cell cage containing a `diff_cell` whose removal leaves the remaining cage orthogonally connected (`remains_connected_without`), and peels that cell into a 1-cell cage — directly breaking the ambiguity.
4. **Difficulty step-down (`split_largest_cage`, max 10 splits)**: If `Medium` or `Hard` overshoots its tier, peels one connectivity-preserving cell from the largest `len >= 3` cage until `report.tier <= difficulty`. Rejects outliers with `search_nodes > 1200`.

### 7.4 Difficulty-Preserving Isomorphisms & 20-Slot Cached Fallback (`transform.rs`, `fallback.rs`)
- **D4 dihedral group (`8` symmetries)**: Combining horizontal reflection (`c' = 8 - c`) with `0..=3` quarter-turns (`(r', c') = (c, 8 - r)`) preserves rows, columns, 3×3 boxes, both main diagonals, chess knight offsets, Jigsaw connectivity, and Killer cage sums.
- **Digit relabeling (`9! = 362,880`)**: Applied to all non-Killer variants (skipped for Killer because cage sums are not permutation-invariant).
- **20-slot `OnceLock` fallback bank**: If a rare seed exhausts the primary attempt budget, `fallback_puzzle(variant, difficulty, seed)` resolves one verified base puzzle per `(variant, difficulty)` slot from a deterministic golden-ratio salted probe sequence, caches it process-wide in `[OnceLock<Puzzle>; 20]`, and returns `apply_isomorphism(base, seed)` (which re-grades non-identity symmetries first to guarantee exact tier fidelity).

---

## 8. Cross-Platform Daily Challenge Hashing

Source: [`crates/sudoku-core/src/daily.rs`](../crates/sudoku-core/src/daily.rs)

Both Web (`dailySeed.ts`) and Android (`DailySeed.kt`) mirror `daily.rs` bit-for-bit using UTF-16 code units:

1. **ISO date validation (`try_compute_daily_info`)**: Enforces `YYYY-MM-DD` format and real Gregorian calendar bounds including leap-year February (`year % 4 == 0 && year % 100 != 0 || year % 400 == 0`).
2. **Featured variant rotation (`daily_featured_variant`)**:
   - Accumulates `hash = hash.wrapping_mul(31).wrapping_add(utf16_unit)` in `u32` over `YYYY-MM-DD`.
   - Indexes `DAILY_VARIANT_ORDER = [Classic, Diagonal, Killer, Jigsaw, AntiKnight]` by `hash % 5`; daily difficulty is fixed to `Medium`.
3. **50-bit deterministic seed (`compute_daily_seed`)**:
   - Computes 64-bit FNV-1a (`offset = 0xcbf29ce484222325`, `prime = 0x100000001b3`) over `"ninegrid:{YYYY-MM-DD}:{VariantKind}:{Difficulty}"`.
   - Masks to `50` bits (`hash & ((1 << 50) - 1)`, clamping `0 → 1`) so every seed fits losslessly in JavaScript IEEE-754 `Number`, Rust `u64`, and Kotlin `Long`.
