# Product Features, Variants & Techniques Academy

NineGrid provides identical gameplay rules, calibrated difficulty tiers, Daily Challenge schedules, match archiving, personal records, and interactive technique lessons across Web and Android.

---

## Five 9×9 Sudoku Variants

| Variant | Rules Beyond Standard 9×9 | Visual Rendering Cues |
|---|---|---|
| **Classic** (`Classic`) | Standard rows, columns, and 3×3 boxes each contain `1–9` once | Crisp thin/thick Paper & Ink grid |
| **Diagonal** (`Diagonal`) | Both main diagonals (`r == c` and `r + c == 8`) must also contain `1–9` once | Subtle warm-gold shading along both main diagonals |
| **Killer** (`Killer`) | Dashed arithmetic cages: digits inside each cage are distinct and sum to the top-left badge. **Medium / Hard / Expert strictly have 0 given digits** | Inset dashed cage polygons, masked top-left sum badges, dedicated candidate spacing to prevent overlap, vermilion warning on cage overflow/duplicate |
| **Jigsaw** (`Jigsaw`) | Nine connected irregular 9-cell regions replace standard 3×3 boxes | 9 low-saturation pastel region fills paired with thick perimeter strokes along region borders |
| **Anti-Knight** (`AntiKnight`) | Cells separated by a chess knight's move `(±1, ±2)` / `(±2, ±1)` cannot share the same digit | Live violet highlights on all knight peers of the selected cell |

### Four Calibrated Difficulty Tiers
All 20 `(variant, difficulty)` combinations enforce `count_solutions(2) == 1` and are graded by `sudoku-core`'s hybrid logic + MRV search classifier:
- **Easy**: Pure L1 logic (singles & trivial Killer remainders), zero search.
- **Medium**: L2 logic (pointing/claiming, pairs, Rule of 45, multi-cell cage pruning), zero search.
- **Hard**: L3 logic (triples, X-Wing, XY-Wing, chains) or shallow search after L2.
- **Expert**: Deep L3 combinations and/or bounded search (rejecting brute-force outliers).

---

## Core Gameplay Capabilities

- **Candidate Notes & Helpers**:
  - Toggleable pencil-mark notes per cell with automatic peer-note cleanup upon placing a digit.
  - One-tap **Toggle All Candidates** computes and fills/clears all legal candidates across empty cells under the active variant's full peer set.
- **Undo / Redo**: Bounded **200-step** history stack tracking board values and candidate notes, cleanly cleared on puzzle switch.
- **Real-Time Conflict Highlighting**: Instant (`< 0.1ms`) detection of row, column, box/region, diagonal, knight-peer, and Killer cage violations.
- **Two-Stage Smart Hints**:
  - Stage 1 highlights `focusCells`, `targetCell`, candidate `eliminations`, and directed strong/weak chain `links`, displaying a non-obstructive explanation without revealing the digit.
  - Stage 2 applies the placement (or highlights wrong user entries first via `MistakeFound`).
- **Input Ergonomics**:
  - **Web**: Mouse/touch input plus full keyboard navigation and shortcuts via `react-hotkeys-hook`.
  - **Android**: One-handed bottom thumb keypad (52dp+ touch targets), optional **long-press digit lock** for rapid sequential filling, hardware keyboard navigation with focus ring, and tiered haptic feedback (Tick / Click / Reject / Confirm).
- **Daily Challenge & Offline Seed Sharing**:
  - Deterministic daily rotation across all 5 variants at `Medium` difficulty, byte-identical across Web and Android.
  - Every puzzle exposes its `#seed` for one-tap copy (and native Android ShareSheet text like `NineGrid · 杀手数独（进阶）#123456789`) and direct custom-seed replay.

---

## Match Archive & Personal Records

### Match Archive (`对局档案`)
Separates puzzle curation and replayability from aggregate statistics:
- **Bookmarks (`收藏夹`)**:
  - One-click star toggle from the Play header, Victory sheet/dialog, and History list.
  - Keyed by `(variant, difficulty, seed)` rather than mid-game snapshots (keeping bookmarks decoupled from active auto-save slots).
  - Supports an optional trimmed **80-character personal note** and automatically tracks/tightens personal `bestSeconds` whenever that seed is completed faster.
- **Match History (`历史记录`)**:
  - Retains the **100 most recent** matches (`won` and `abandoned`), filterable by both **Variant** and **Status** (`All / Won / Abandoned / Daily`).
  - Records `seed`, `seconds`, `mistakes`, `hintsUsed`, `isDaily`, and `progressPct` (for abandoned runs).
  - **Progress guard**: Abandoned runs are archived only when the player has made real progress (at least one filled non-given digit or candidate note); untouched empty boards never pollute history.

### Personal Records (`我的纪录`)
- **Dual Mastery Rings**: Mode conquest (`x / 20` variant×difficulty slots) and Academy mastery (`x / 23` completed lessons).
- **Headline Metrics**: Total completed puzzles and fastest solve time.
- **28-Day Daily Footprint**: Visual 7×4 stamp calendar showing daily challenge completion history.
- **5×4 Conquest Matrix**: Per-variant grid showing best time and solve count for every difficulty tier.

---

## Techniques Academy (23 Solver-Verified Lessons)

The Techniques Academy is a standalone interactive curriculum spanning **5 tiers** and **23 lessons** (14 Classic lessons + 9 Variant Specialization lessons).

| Order | Lesson ID | Tier | Variant | English Name | Drill Mode |
|---:|---|---|---|---|---|
| 1 | `hidden-single-box` | Beginner | Classic | Hidden Single in Box | `place` |
| 2 | `hidden-single-line` | Beginner | Classic | Hidden Single in Row / Col | `place` |
| 3 | `naked-single` | Beginner | Classic | Naked Single | `place` |
| 4 | `pointing` | Intermediate | Classic | Pointing Pair / Triple | `eliminate` |
| 5 | `claiming` | Intermediate | Classic | Box-Line Reduction / Claiming | `eliminate` |
| 6 | `naked-pair` | Intermediate | Classic | Naked Pair | `eliminate` |
| 7 | `hidden-pair` | Intermediate | Classic | Hidden Pair | `eliminate` |
| 8 | `naked-triple` | Intermediate | Classic | Naked Triple | `eliminate` |
| 9 | `x-wing` | Advanced | Classic | X-Wing | `eliminate` |
| 10 | `xy-wing` | Advanced | Classic | XY-Wing / Y-Wing | `eliminate` |
| 11 | `swordfish` | Advanced | Classic | Swordfish | `eliminate` |
| 12 | `unique-rectangle` | Advanced | Classic | Unique Rectangle Type 1 | `eliminate` |
| 13 | `skyscraper` | Master | Classic | Skyscraper | `eliminate` |
| 14 | `xy-chain` | Master | Classic | XY-Chain | `eliminate` |
| 15 | `diagonal-hidden-single` | Variant | Diagonal | Diagonal Hidden Single | `place` |
| 16 | `diagonal-locked` | Variant | Diagonal | Diagonal Box-Line Reduction | `eliminate` |
| 17 | `killer-cage-combos` | Variant | Killer | Killer Cage Combinations | `eliminate` |
| 18 | `killer-rule-of-45` | Variant | Killer | Killer Rule of 45 | `place` |
| 19 | `killer-virtual-cage` | Variant | Killer | Multi-Cell 45 & Virtual Cage | `eliminate` |
| 20 | `jigsaw-locked` | Variant | Jigsaw | Jigsaw Locked Candidates | `eliminate` |
| 21 | `jigsaw-law-of-leftovers` | Variant | Jigsaw | Law of Leftovers | `place` |
| 22 | `antiknight-exclusion` | Variant | AntiKnight | Anti-Knight Exclusion | `eliminate` |
| 23 | `antiknight-xy-wing` | Variant | AntiKnight | Anti-Knight XY-Wing | `eliminate` |

### Lesson & Drill Contract
- **Interactive Walkthrough (`demo`)**: 3–5 animated visual steps highlighting houses, focus cells, target cells, candidate eliminations, and strong/weak inference chains (`ChainLinkLegend`), paired with mental model, trigger condition, and takeaway notes.
- **Practice Drill (`drill`)**: Single-step interactive board challenge (`place` or `eliminate`). Hitting any valid target in `drill.targets` marks the lesson mastered in persistence (`useRecordsStore` on Web, `lesson_progress` Room table on Android) and reveals `successExplanation`.
- **Mathematical Verification Pipeline**:
  1. `web/src/features/academy/data/lessons.validation.test.ts` runs all **46 boards** (23 demos + 23 drills) through compiled `sudoku_wasm_bg.wasm` (`solvePuzzle`) with their true `(variant, regions, cages)`, asserting `solutionCount === 1`, exact placement validity, sound eliminations, and 1:1 parity with `catalog.ts` and `shared/academy/lessons.json`.
  2. When editing any lesson under `web/src/features/academy/data/`, run `cd web && pnpm run export:academy` to regenerate [`shared/academy/lessons.json`](../shared/academy/lessons.json), then run both Web and Android test suites to verify cross-platform sync.
