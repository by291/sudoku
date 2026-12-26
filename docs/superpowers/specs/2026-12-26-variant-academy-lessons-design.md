# Techniques Academy: Variant Specialization Curriculum (`变体专项`)

## 1. Intent & Why

Currently, NineGrid's Techniques Academy contains 14 lessons across 4 tiers (`beginner`, `intermediate`, `advanced`, `master`), all hardcoded to `Classic` Sudoku. Meanwhile, the game offers four rich variants (`Diagonal`, `Killer`, `Jigsaw`, `AntiKnight`) whose core solving methods differ fundamentally from standard Sudoku.

Adding a dedicated 5th tier — **变体专项 (`variant`)** — with **9 solver-verified lessons** brings the curriculum to **23 lessons** and teaches both foundational and high-level techniques across every variant.

## 2. Curriculum (9 Lessons, Orders 15–23)

| Order | ID | Variant | Name | English Name | Drill Mode |
|---|---|---|---|---|---|
| 15 | `diagonal-hidden-single` | Diagonal | 对角线排除法 | Diagonal Hidden Single | `place` |
| 16 | `diagonal-locked` | Diagonal | 对角线区块摒除 | Diagonal Box-Line Reduction | `eliminate` |
| 17 | `killer-cage-combos` | Killer | 杀手笼唯一组合 | Killer Cage Combinations | `eliminate` |
| 18 | `killer-rule-of-45` | Killer | 杀手 45 法则 | Killer Rule of 45 | `place` |
| 19 | `killer-virtual-cage` | Killer | 多格 45 与虚拟笼 | Multi-Cell 45 & Virtual Cage | `eliminate` |
| 20 | `jigsaw-locked` | Jigsaw | 锯齿不规则区块 | Jigsaw Locked Candidates | `eliminate` |
| 21 | `jigsaw-law-of-leftovers` | Jigsaw | 余数等价法则 | Law of Leftovers | `place` |
| 22 | `antiknight-exclusion` | AntiKnight | 马步联动排除 | Anti-Knight Exclusion | `eliminate` |
| 23 | `antiknight-xy-wing` | AntiKnight | 马步 XY-Wing | Anti-Knight XY-Wing | `eliminate` |

## 3. Architecture & UI Changes

- **Data Model (`web/src/features/academy/data/types.ts`)**:
  - Extend `LessonTier` with `'variant'` (`label: '变体专项'`, `shortLabel: '变体'`, `subtitle: '四变体专属核心与高阶杀招'`).
  - Add optional `variant?: VariantKind` (defaults to `'Classic'`), `showAllCandidates?: boolean`, `demoRegions?: readonly number[]`, `demoCages?: readonly Cage[]` to `TechniqueLesson`.
  - Add optional `regions?: readonly number[]`, `cages?: readonly Cage[]` to `PracticeDrillSpec`.
  - Generalize `computeLessonCandidateMasks(geometry, board, overrides)` delegating to `computeCandidateMasks` in `@/lib/conflicts`.
- **Interactive Player & Drill (`LessonPlayer.tsx`, `PracticeDrill.tsx`)**:
  - Pass `variant`, `regions`, and `cages` directly to `<SudokuBoard>` and `computeLessonCandidateMasks`.
  - Use `lesson.showAllCandidates ?? (lesson.tier !== 'beginner')` so placement-oriented variant lessons (e.g. Diagonal Hidden Single, Rule of 45, Law of Leftovers) stay visually crisp while elimination lessons display candidate pencil marks.
- **Hub, Detail & Motifs (`AcademyHubView.tsx`, `LessonDetailView.tsx`, `TechniqueMotifIcon.tsx`)**:
  - Display the variant `shortName` via `<Badge>` on non-classic lesson cards and detail headers.
  - Add 9 bespoke geometric SVG motifs in `TechniqueMotifIcon.tsx`.
  - Update `ACADEMY_LESSON_COUNT` in `web/src/lib/constants.ts` from `14` to `23`.
- **Automated Verification (`lessons.validation.test.ts`)**:
  - Verify `ACADEMY_LESSONS.length === 23` and tier counts `{ beginner: 3, intermediate: 5, advanced: 4, master: 2, variant: 9 }`.
  - Verify every single demo and drill board (46 boards total) against real `sudoku_wasm_bg.wasm` `solvePuzzle` using its true `(variant, regions, cages)` — proving `solutionCount === 1`, exact placement accuracy, and sound candidate eliminations.
