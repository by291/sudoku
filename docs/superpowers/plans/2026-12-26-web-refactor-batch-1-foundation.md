# Web Full Refactor — Batch 1: Foundation, v3 Data Contracts & Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Establish the long-term v3 Web architecture foundation — splitting utility modules, introducing a typed `EnginePort`, hardening Academy lesson contracts & `catalog.ts`, migrating schemas to `zod/v4-mini`, replacing legacy v2 stores with three cohesive v3 stores (`usePreferencesStore`, `useSessionStore`, `useRecordsStore`), consolidating theme DOM management with FOUC prevention, and purging dead clock/adapter code.

**Architecture:** Clean DAG with zero circular dependencies: pure utilities (`lib/date.ts`, `lib/format.ts`, `lib/dailySeed.ts`) and lightweight Academy catalog metadata (`features/academy/data/catalog.ts`) sit at the bottom; `lib/schemas.ts` builds `zod/v4-mini` wire + v3 persistence schemas on top while preserving exact compile-time parity with Rust `sudoku-wasm` `tsify` types; three domain-separated Zustand v3 stores (`usePreferencesStore`, `useSessionStore`, `useRecordsStore`) own all persisted state; `lib/theme.ts` + `index.html` inline pre-hydration own DOM theme mutations; `services/engine/types.ts` defines `EnginePort` for typed DI.

**Tech Stack:** TypeScript 7 (`strict`), React 19 + React Compiler 1.0, Vite 8 (Rolldown), Zustand 5, `zod/v4-mini`, Vitest 5, Testing Library, Oxlint, Oxfmt.

**Spec:** [docs/superpowers/specs/2026-12-26-web-full-refactor-design.md](file:///Users/by291/devel/js/sudoku/docs/superpowers/specs/2026-12-26-web-full-refactor-design.md)

## Global Constraints

- Vite 8 (`^8.4.6`) + Rolldown Babel (`babel-plugin-react-compiler` 1.0) + React 19 + TypeScript 7 (`strict: true`, `noUnusedLocals`, `noUnusedParameters`).
- **No Tailwind CSS**; no new dependencies added in Batch 1 (uses existing `zod/v4-mini`, `zustand`, `@ark-ui/react`).
- **No v2 localStorage compatibility shims** — clean v3 storage keys (`ninegrid_prefs_v3`, `ninegrid_sessions_v3`, `ninegrid_records_v3`) with Zustand `persist` `version: 3`.
- Compile-time WASM `AssertExact` checks in `web/src/services/engine/wasmContract.test.ts` and mathematical 46-board verification in `web/src/features/academy/data/lessons.validation.test.ts` must remain intact and green.
- Regenerating `shared/academy/lessons.json` via `pnpm export:academy` is the sole allowed change outside `web/`.
- Verification gate at batch completion: `cd web && pnpm lint && pnpm format:check && pnpm test && pnpm build` with 0 warnings/errors.

## Review Focus

1. **Corrupted or version-mismatched localStorage & unknown lesson IDs on hydration:** `ninegrid_records_v3` containing an unknown lesson ID (`"deleted-lesson"`) or wrong envelope version (`version: 2`) must be rejected by `createValidatedStorage` and fall back cleanly to initial state without crashing or corrupting mastery counts (pinned in Task 3 & Task 4 tests).
2. **Stale yesterday's Daily Challenge session in `daily` slot:** A saved daily session with `date: '2026-12-25'` must NOT be returned by `selectDailySession(daily, '2026-12-26')` or promoted by `selectPrimarySession(..., '2026-12-26')` (pinned in Task 4 tests).
3. **Same-seed bookmarks across distinct `(variant, difficulty)` pairs:** Bookmarking `Classic/Easy/#42` and `Killer/Easy/#42` must remain completely isolated across `isBookmarked`, `toggleBookmark`, `updateBookmarkNote`, `removeBookmark`, and `recordCompletion` best-time updates (pinned in Task 4 tests).
4. **Cross-platform Academy `showAllCandidates` parity & `WeakMap` cache preservation:** All 11 intermediate/advanced/master lessons must export `showAllCandidates: true` into `shared/academy/lessons.json` (and all 23 must declare explicit `variant` and `showAllCandidates`), while `LessonPlayer`/`PracticeDrill` pass original `regions`/`cages` references straight into `computeCandidateMasks` without cloning (pinned in Task 2 tests).
5. **Dark-mode FOUC prevention & theme transition cleanup:** `index.html` pre-hydration script must safely handle missing/corrupted/dark `ninegrid_prefs_v3`; `lib/theme.ts` must cleanly clear `data-theme-switching` and `data-theme-transition` on both `prefers-reduced-motion: reduce` and repeated rapid View Transition clicks (pinned in Task 5 tests).

---

## File Structure

- **Utilities & Engine Boundary (Task 1)**
  - Create: `web/src/lib/date.ts` — pure local calendar date helpers (`formatLocalDate`, `todayDateString`, `formatShortDate`, `recentDateStrings`)
  - Create: `web/src/lib/format.ts` — display formatters (`formatClock`)
  - Modify: `web/src/lib/dailySeed.ts` — keep strictly deterministic daily variant rotation & 50-bit FNV-1a seed math
  - Create: `web/src/lib/date.test.ts` — unit tests for `date.ts`, `format.ts`, and `dailySeed.ts`
  - Create: `web/src/services/engine/types.ts` — `EnginePort` interface
  - Modify: `web/src/services/engine/engineClient.ts`, `web/src/services/engine/index.ts` — implement & export `EnginePort`
  - Modify: callers of `formatClock`/`todayDateString`/`formatShortDate`/`recentDateStrings` and `EngineClient` prop types (`App.tsx`, `PlayView.tsx`, `usePlaySession.ts`, `HomeView.tsx`, `ModesView.tsx`, `ArchiveView.tsx`, `RecordsView.tsx`, `PlayHeader.tsx`, `VictoryDialog.tsx`, `useSessionStore.ts`, `useRecordsStore.ts`, and test files)
- **Academy Contract Strictness & Catalog Metadata (Task 2)**
  - Create: `web/src/features/academy/data/catalog.ts` — `LessonId`, `LESSON_IDS`, `LessonSummary`, `ACADEMY_CATALOG`, `ACADEMY_LESSON_COUNT`
  - Modify: `web/src/features/academy/data/types.ts` — make `variant` & `showAllCandidates` required on `TechniqueLesson`; remove `computeLessonCandidateMasks` & `LessonBoardGeometry`
  - Modify: `web/src/features/academy/data/beginner.ts`, `intermediate.ts`, `advanced.ts`, `master.ts` — add explicit `variant: 'Classic'` and `showAllCandidates`
  - Modify: `web/src/features/academy/components/LessonPlayer.tsx`, `PracticeDrill.tsx` — use `computeCandidateMasks` directly and read `lesson.variant` / `lesson.showAllCandidates` without fallbacks
  - Modify: `web/scripts/export-academy-json.mjs`, `web/src/features/academy/data/lessons.validation.test.ts` — export & verify exact `ACADEMY_LESSONS` + `ACADEMY_CATALOG` parity
  - Regenerate: `shared/academy/lessons.json`
  - Delete: `web/src/lib/constants.ts` (update `HomeView.tsx`, `RecordsView.tsx`, `lessons.validation.test.ts` to import `ACADEMY_LESSON_COUNT` from `@/features/academy/data/catalog`)
- **`zod/v4-mini` Wire & v3 Persistence Schemas (Task 3)**
  - Modify: `web/src/lib/schemas.ts` — migrate to `zod/v4-mini`; define `LessonIdSchema`, `PuzzleRefSchema`, `SavedBoardSessionSchema`, `DailySavedSessionSchema`, `VariantStatsMapSchema`, updated `BookmarkedPuzzleSchema`
  - Modify: `web/src/lib/types.ts` — re-export updated v3 derived types (`LessonId`, `PuzzleRef`, `SavedBoardSession`, `DailySavedSession`, `VariantStatsMap`)
  - Modify: `web/src/stores/zodStorage.ts` — accept `z.ZodMiniType<T>` and enforce `expectedVersion` envelope matching
  - Create: `web/src/stores/zodStorage.test.ts` — unit tests for valid hydration, version mismatch rejection, malformed JSON, and invalid lesson ID rejection
- **Clean v3 Persisted Stores (Task 4)**
  - Create: `web/src/stores/usePreferencesStore.ts` — `PREFERENCES_STORE_KEY = 'ninegrid_prefs_v3'`, `{ theme, toggleTheme, setTheme, reset }`
  - Modify: `web/src/stores/useSessionStore.ts` — `SESSION_STORE_KEY = 'ninegrid_sessions_v3'`, `saveNormalSession`, `saveDailySession`, `selectDailySession(daily, today)`, `selectPrimarySession(sessions, dailyCompletedDates, today)` returning `PrimarySessionResult | null`
  - Modify: `web/src/stores/useRecordsStore.ts` — `RECORDS_STORE_KEY = 'ninegrid_records_v3'`, nested `VariantStatsMap` + `getStatBucket`, `completedLessons` + `markLessonCompleted`, `PuzzleRef`-based bookmark helpers (`isBookmarked`, `toggleBookmark`, `updateBookmarkNote`, `removeBookmark`)
  - Delete: `web/src/stores/useAppStore.ts`
  - Modify: `web/src/stores/index.ts`, `web/src/stores/stores.test.ts`
  - Modify: all store consumers (`App.tsx`, `HomeView.tsx`, `ModesView.tsx`, `ArchiveView.tsx`, `RecordsView.tsx`, `AcademyHubView.tsx`, `LessonDetailView.tsx`, `usePlaySession.ts`, `ThemeToggleButton.tsx`) and their tests (`App.test.tsx`, `HomeView.test.tsx`, `ModesView.test.tsx`, `ArchiveView.test.tsx`, `RecordsView.test.tsx`, `PlayView.test.tsx`, `ThemeToggleButton.test.tsx`, `ui.test.tsx`)
- **Theme Consolidation, FOUC Prevention & Hygiene Cleanup (Task 5)**
  - Create: `web/src/lib/theme.ts` — single DOM theme owner (`applyThemeInstant`, `toggleThemeWithTransition`, `initThemeSync`)
  - Create: `web/src/lib/theme.test.ts` — tests for instant sync, reduced-motion toggle, View Transition attribute cleanup, and store subscription sync
  - Modify: `web/index.html` — add inline dark-theme pre-hydration `<script>` reading `ninegrid_prefs_v3`
  - Modify: `web/src/main.tsx` — invoke `initThemeSync()` before mounting React root
  - Modify: `web/src/ui/ThemeToggleButton.tsx`, `web/src/ui/ThemeToggleButton.test.tsx` — delegate click logic to `toggleThemeWithTransition`
  - Modify: `web/src/app/App.tsx` — delete competing theme `useEffect`
  - Modify: `web/src/features/play/model/gameState.ts`, `web/src/features/play/model/gameState.test.ts`, `web/src/features/play/hooks/usePlaySession.ts` — remove dead `elapsedSeconds` & `TICK`
  - Modify: `web/src/ui/SudokuBoard/BoardSvgOverlay.tsx` — replace `Math.min(...cage.cells)` with `cage.cells[0]`
  - Modify: `web/src/features/academy/AcademyHubView.tsx`, `web/src/ui/VariantArtwork.tsx` — fix stale JSDoc comments

---

### Task 1: Split Pure Utilities (`date.ts`, `format.ts`, `dailySeed.ts`) & Introduce Typed `EnginePort`

**Files:**
- Create: `web/src/lib/date.ts`
- Create: `web/src/lib/format.ts`
- Create: `web/src/lib/date.test.ts`
- Modify: `web/src/lib/dailySeed.ts:1-83`
- Create: `web/src/services/engine/types.ts`
- Modify: `web/src/services/engine/engineClient.ts:95-110`
- Modify: `web/src/services/engine/index.ts:1-2`
- Modify: `web/src/app/App.tsx`, `web/src/app/App.test.tsx`, `web/src/features/play/PlayView.tsx`, `web/src/features/play/PlayView.test.tsx`, `web/src/features/play/hooks/usePlaySession.ts`, `web/src/features/play/components/PlayHeader.tsx`, `web/src/features/play/components/VictoryDialog.tsx`, `web/src/features/home/HomeView.tsx`, `web/src/features/home/HomeView.test.tsx`, `web/src/features/modes/ModesView.tsx`, `web/src/features/archive/ArchiveView.tsx`, `web/src/features/records/RecordsView.tsx`, `web/src/features/records/RecordsView.test.tsx`, `web/src/stores/useSessionStore.ts`, `web/src/stores/useRecordsStore.ts`, `web/src/stores/stores.test.ts`

**Interfaces:**
- Consumes: `@/lib/types` (`Difficulty`, `Hint`, `Puzzle`, `VariantKind`), `@/lib/variants` (`VARIANT_LIST`, `VariantMeta`).
- Produces:
  - `web/src/lib/date.ts`: `formatLocalDate(date: Date): string`, `todayDateString(): string`, `formatShortDate(dateStr: string): string`, `recentDateStrings(days: number, anchorDate?: Date): string[]`
  - `web/src/lib/format.ts`: `formatClock(totalSeconds: number): string`
  - `web/src/lib/dailySeed.ts`: `getDailyFeaturedVariant(dateStr: string): { variant: VariantMeta; difficulty: Difficulty }`, `computeDailySeed(dateStr: string, variant: VariantKind, difficulty: Difficulty): number`
  - `web/src/services/engine/types.ts` (re-exported via `@/services/engine`):
    ```ts
    export interface EnginePort {
      warmup(): void;
      generatePuzzle(variant: VariantKind, difficulty: Difficulty, seed?: number): Promise<Puzzle>;
      getHint(puzzle: Puzzle, currentBoard: number[]): Promise<Hint>;
      prefetch(variant: VariantKind, difficulty: Difficulty): void;
      cancelPendingGeneration(): void;
      dispose(): void;
    }
    ```

- [ ] **Step 1: Write failing unit tests for split utility modules**

Create `web/src/lib/date.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { formatLocalDate, formatShortDate, recentDateStrings } from './date';
import { formatClock } from './format';

describe('date and clock format utilities', () => {
  it('formats local dates, compact short dates, and ordered trailing date windows', () => {
    const anchor = new Date(2026, 11, 26); // 2026-12-26 local
    expect(formatLocalDate(anchor)).toBe('2026-12-26');
    expect(formatShortDate('2026-12-26')).toBe('12.26');
    expect(formatShortDate('invalid')).toBe('invalid');
    expect(recentDateStrings(3, anchor)).toEqual(['2026-12-24', '2026-12-25', '2026-12-26']);
  });

  it('formats elapsed seconds as zero-padded MM:SS', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(65)).toBe('01:05');
    expect(formatClock(3661)).toBe('61:01');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && pnpm vitest run src/lib/date.test.ts`
Expected: FAIL because `./date` and `./format` do not exist yet.

- [ ] **Step 3: Create `date.ts`, `format.ts`, slim `dailySeed.ts`, and add `EnginePort`**

1. Move `formatLocalDate`, `todayDateString`, `formatShortDate`, `recentDateStrings` from `web/src/lib/dailySeed.ts` into `web/src/lib/date.ts`.
2. Move `formatClock` from `web/src/lib/dailySeed.ts` into `web/src/lib/format.ts` (clamp negative or fractional values with `Math.max(0, Math.floor(totalSeconds))`).
3. Leave only `getDailyFeaturedVariant` and `computeDailySeed` in `web/src/lib/dailySeed.ts`.
4. Create `web/src/services/engine/types.ts` declaring `EnginePort`, update `EngineClient` in `web/src/services/engine/engineClient.ts` to `implements EnginePort`, and export `type EnginePort` from `web/src/services/engine/index.ts`.
5. Update all imports across `web/src/` from `@/lib/dailySeed` to `@/lib/date` / `@/lib/format` as appropriate, change `AppProps.engine`, `PlayViewProps.engine`, and `UsePlaySessionOptions.engine` from `EngineClient` to `EnginePort`, and remove `as unknown as EngineClient` casts in `App.test.tsx` and `PlayView.test.tsx` (supplying `warmup: vi.fn()` on mock `EnginePort` objects).

- [ ] **Step 4: Run tests and typecheck to verify Task 1 passes**

Run: `cd web && pnpm vitest run && pnpm tsc -b`
Expected: All test files pass, 0 TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/date.ts web/src/lib/format.ts web/src/lib/date.test.ts web/src/lib/dailySeed.ts web/src/services/engine/types.ts web/src/services/engine/engineClient.ts web/src/services/engine/index.ts web/src/app/ web/src/features/ web/src/stores/
git commit -m "refactor(web-lib): split date/format utilities and add typed EnginePort"
```

---

### Task 2: Harden Academy Curriculum (`catalog.ts`, Required Fields, Direct `computeCandidateMasks`, Fix JSON Export)

**Files:**
- Create: `web/src/features/academy/data/catalog.ts`
- Delete: `web/src/lib/constants.ts`
- Modify: `web/src/features/academy/data/types.ts:62-138`
- Modify: `web/src/features/academy/data/beginner.ts`
- Modify: `web/src/features/academy/data/intermediate.ts`
- Modify: `web/src/features/academy/data/advanced.ts`
- Modify: `web/src/features/academy/data/master.ts`
- Modify: `web/src/features/academy/components/LessonPlayer.tsx:10-60`
- Modify: `web/src/features/academy/components/PracticeDrill.tsx:10-48`
- Modify: `web/src/features/home/HomeView.tsx:20-24`
- Modify: `web/src/features/records/RecordsView.tsx:8-12`
- Modify: `web/scripts/export-academy-json.mjs:25-36`
- Modify: `web/src/features/academy/data/lessons.validation.test.ts:14-142`
- Regenerate: `shared/academy/lessons.json`

**Interfaces:**
- Consumes: `computeCandidateMasks` from `@/lib/conflicts`, `VariantKind` from `@/lib/types`, `LessonTier` from `./types`.
- Produces:
  - `web/src/features/academy/data/catalog.ts`:
    - `export const LESSON_IDS = [/* all 23 ordered lesson IDs */] as const;`
    - `export type LessonId = (typeof LESSON_IDS)[number];`
    - `export interface LessonSummary { readonly id: LessonId; readonly order: number; readonly tier: LessonTier; readonly variant: VariantKind; readonly name: string; readonly englishName: string; }`
    - `export const ACADEMY_CATALOG: readonly LessonSummary[];`
    - `export const ACADEMY_LESSON_COUNT: number;` (equals `ACADEMY_CATALOG.length`, i.e., `23`)
  - `web/src/features/academy/data/types.ts`:
    - `TechniqueLesson` requires `id: LessonId`, `variant: VariantKind`, `showAllCandidates: boolean` (no optional `?`).
    - `computeLessonCandidateMasks` and `LessonBoardGeometry` deleted.

- [ ] **Step 1: Add failing assertions in `lessons.validation.test.ts` for explicit `variant`, `showAllCandidates`, `ACADEMY_CATALOG` parity, and `shared/academy/lessons.json` accuracy**

Update `web/src/features/academy/data/lessons.validation.test.ts`:
- Import `ACADEMY_CATALOG`, `ACADEMY_LESSON_COUNT`, `LESSON_IDS` from `./catalog`.
- Assert `ACADEMY_CATALOG` matches `ACADEMY_LESSONS.map(({ id, order, tier, variant, name, englishName }) => ({ id, order, tier, variant, name, englishName }))` and `LESSON_IDS` matches `ACADEMY_LESSONS.map((l) => l.id)`.
- Assert every intermediate, advanced, and master lesson has `showAllCandidates === true` and every beginner lesson has `showAllCandidates === false`.
- Assert `shared/academy/lessons.json` equals `ACADEMY_LESSONS` verbatim (without `lesson.variant ?? 'Classic'` or `lesson.showAllCandidates ?? false`).

- [ ] **Step 2: Run validation test to verify it fails**

Run: `cd web && pnpm vitest run src/features/academy/data/lessons.validation.test.ts`
Expected: FAIL (`./catalog` missing and `shared/academy/lessons.json` currently has `showAllCandidates: false` for lessons #4–#14).

- [ ] **Step 3: Implement `catalog.ts`, required lesson fields, direct `computeCandidateMasks`, and regenerate `shared/academy/lessons.json`**

1. Create `web/src/features/academy/data/catalog.ts` containing all 23 ordered `LESSON_IDS` (`'hidden-single-box'` through `'antiknight-xy-wing'`), `LessonId`, `LessonSummary`, `ACADEMY_CATALOG`, and `ACADEMY_LESSON_COUNT = ACADEMY_CATALOG.length`. Ensure `catalog.ts` imports ONLY `type { VariantKind }` and `type { LessonTier }` (zero heavy board imports, zero dependency on `schemas.ts` or `stores/`).
2. Update `web/src/features/academy/data/types.ts`: make `id: LessonId`, `variant: VariantKind`, and `showAllCandidates: boolean` required on `TechniqueLesson`; remove `computeLessonCandidateMasks`, `LessonBoardGeometry`, and unused `computeCandidateMasks` import.
3. Add `variant: 'Classic'` and `showAllCandidates: false` to all 3 lessons in `beginner.ts`; add `variant: 'Classic'` and `showAllCandidates: true` to all lessons in `intermediate.ts` (5), `advanced.ts` (4), and `master.ts` (2).
4. In `LessonPlayer.tsx` and `PracticeDrill.tsx`: import `computeCandidateMasks` from `@/lib/conflicts`; pass `{ variant: lesson.variant, regions, cages }` directly (no array cloning, preserving `WeakMap` cache hits); read `lesson.variant` and `lesson.showAllCandidates` directly without `??` fallbacks.
5. Delete `web/src/lib/constants.ts`; update `HomeView.tsx` and `RecordsView.tsx` to import `ACADEMY_LESSON_COUNT` from `@/features/academy/data/catalog`.
6. Update `web/scripts/export-academy-json.mjs` to serialize `ACADEMY_LESSONS` directly without `?? 'Classic'` / `?? false` fallbacks, then run `cd web && pnpm export:academy` to regenerate `shared/academy/lessons.json`.

- [ ] **Step 4: Run validation tests and full test suite**

Run: `cd web && pnpm vitest run src/features/academy/data/lessons.validation.test.ts && pnpm tsc -b`
Expected: PASS (46/46 boards unique, 23/23 catalog parity, `shared/academy/lessons.json` matches with `showAllCandidates: true` for all 11 intermediate/advanced/master lessons).

- [ ] **Step 5: Commit**

```bash
git add shared/academy/lessons.json web/scripts/export-academy-json.mjs web/src/features/academy/ web/src/features/home/HomeView.tsx web/src/features/records/RecordsView.tsx web/src/lib/constants.ts
git commit -m "refactor(academy): require explicit lesson variant/candidates, add catalog metadata, and fix JSON export"
```

---

### Task 3: Migrate Schemas to `zod/v4-mini` & Harden `zodStorage` Version Envelope

**Files:**
- Modify: `web/src/lib/schemas.ts:1-193`
- Modify: `web/src/lib/types.ts:1-43`
- Modify: `web/src/stores/zodStorage.ts:1-58`
- Create: `web/src/stores/zodStorage.test.ts`

**Interfaces:**
- Consumes: `LESSON_IDS` from `@/features/academy/data/catalog` (`zod/v4-mini` `z.enum(LESSON_IDS)`).
- Produces:
  - `web/src/lib/schemas.ts` (all built with `import * as z from 'zod/v4-mini'`):
    - Wire schemas (compile-time `AssertExact` with `sudoku_wasm.d.ts`): `VariantKindSchema`, `DifficultySchema`, `CageSchema`, `DifficultyReportSchema`, `PuzzleSchema`, `TechniqueIdSchema`, `HintEliminationSchema`, `HintLinkSchema`, `HintKindSchema`, `HintSchema`
    - v3 persistence schemas:
      - `DateStringSchema` (`/^\d{4}-\d{2}-\d{2}$/`)
      - `ThemeModeSchema` (`'light' | 'dark'`)
      - `LessonIdSchema` (`z.enum(LESSON_IDS)`)
      - `PuzzleRefSchema` (`{ variant, difficulty, seed }`)
      - `SavedBoardSessionSchema` (`{ puzzle, values, notes, elapsedSeconds, mistakes, hintsUsed, savedAt }` — no `version`, no `isDaily`)
      - `DailySavedSessionSchema` (`SavedBoardSessionSchema` extended with `date: DateStringSchema`)
      - `StatBucketSchema` (`{ completedCount, bestSeconds }`)
      - `DifficultyStatsMapSchema` (`z.partialRecord(DifficultySchema, StatBucketSchema)`)
      - `VariantStatsMapSchema` (`z.partialRecord(VariantKindSchema, DifficultyStatsMapSchema)`)
      - `MatchRecordSchema` (discriminated union `'won' | 'abandoned'`)
      - `BookmarkedPuzzleSchema` (`{ variant, difficulty, seed, note, createdAt, bestSeconds }` — drops redundant persisted `key` string!)
  - `web/src/lib/types.ts`: re-exports all derived types (`LessonId`, `PuzzleRef`, `SavedBoardSession`, `DailySavedSession`, `VariantStatsMap`, etc.)
  - `web/src/stores/zodStorage.ts`: `createValidatedStorage<T>(stateSchema: z.ZodMiniType<T>, expectedVersion: number): PersistStorage<T>` — returns `null` when envelope `version !== expectedVersion` or schema fails.

- [ ] **Step 1: Write failing unit tests in `web/src/stores/zodStorage.test.ts`**

Create `web/src/stores/zodStorage.test.ts` testing:
1. Valid `version: 3` envelope hydrates and returns `{ state, version: 3 }`.
2. Envelope with mismatched version (`version: 2` or missing `version`) returns `null` (drops legacy payloads cleanly).
3. Malformed JSON string returns `null` without throwing.
4. Payload containing an unknown lesson ID (`completedLessons: ['deleted-lesson']`) against `z.object({ completedLessons: z.array(LessonIdSchema) })` returns `null`.
5. `SavedBoardSessionSchema` rejects non-81 `values` and accepts valid sessions without `version` or `isDaily`; `DailySavedSessionSchema` requires `date` in `YYYY-MM-DD`.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && pnpm vitest run src/stores/zodStorage.test.ts`
Expected: FAIL (`LessonIdSchema`, `SavedBoardSessionSchema`, `DailySavedSessionSchema`, and `expectedVersion` parameter do not exist yet).

- [ ] **Step 3: Migrate `schemas.ts`, `types.ts`, and `zodStorage.ts` to `zod/v4-mini`**

1. Rewrite `web/src/lib/schemas.ts` using `import * as z from 'zod/v4-mini'` with `.check(z.minimum(...), z.maximum(...))`, `.check(z.length(81))`, `.check(z.minLength(1))`, `.check(z.maxLength(80))`, `.check(z.regex(...))`, and `.check(z.refine(...))`.
   - Keep `PuzzleSchema` Jigsaw region invariant refinement.
   - Note: `z.object({ ...SavedBoardSessionSchema.shape, date: DateStringSchema })` cleanly builds `DailySavedSessionSchema` in `zod/v4-mini` (verify `.shape` or shared base field map).
   - Export `SavedBoardSession`, `DailySavedSession`, `PuzzleRef`, `LessonId`, `VariantStatsMap`, `DifficultyStatsMap` types via `z.infer`.
   - Keep temporary `SavedSessionSchema` / `StatsMapSchema` ONLY if needed? **NO** — check Task 4: if Task 3 removes `SavedSessionSchema` / `StatsMapSchema` before Task 4 updates the stores, `tsc -b` would fail between Task 3 and Task 4! To keep every commit green, either:
     - Keep `schemas.ts` clean by migrating `schemas.ts` + `zodStorage.ts` while leaving `useSessionStore` / `useRecordsStore` updated in Task 4? **Wait**: Task 3 and Task 4 are tightly coupled on the removed v2 schema names (`SavedSessionSchema`, `StatsMapSchema`, `BookmarkedPuzzleSchema.key`). Instead, in Task 3 define the new v3 schemas in `schemas.ts` alongside `zod/v4-mini` migration of existing wire schemas (converting the 3 existing store files' `zod` import to `zod/v4-mini` if needed, or keeping `createValidatedStorage` `expectedVersion = 0` default until Task 4 flips to `version: 3` and deletes the old `SavedSessionSchema` / `StatsMapSchema`!).
   - Concrete clean split:
     - In Task 3: migrate ALL of `web/src/lib/schemas.ts`, `web/src/stores/zodStorage.ts`, and the 3 stores' `zod` imports to `zod/v4-mini`; add the new v3 schemas (`LessonIdSchema`, `PuzzleRefSchema`, `SavedBoardSessionSchema`, `DailySavedSessionSchema`, `VariantStatsMapSchema`) and `expectedVersion?: number` on `createValidatedStorage` (when `expectedVersion !== undefined`, reject mismatched `envelope.version`). Every test and `tsc -b` stays 100% green at the end of Task 3!
     - In Task 4: switch all 3 stores to v3 schemas + `expectedVersion: 3` and delete the superseded v2 `SavedSessionSchema`, `StatsMapSchema`, and `BookmarkedPuzzleSchema.key`.

- [ ] **Step 4: Run `zodStorage.test.ts`, `wasmContract.test.ts`, and `tsc -b`**

Run: `cd web && pnpm vitest run src/stores/zodStorage.test.ts src/services/engine/wasmContract.test.ts && pnpm tsc -b`
Expected: PASS — `wasmContractSatisfied` compile-time `AssertExact` checks pass 100% with `zod/v4-mini`, and all `zodStorage` tests pass.

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/schemas.ts web/src/lib/types.ts web/src/stores/zodStorage.ts web/src/stores/zodStorage.test.ts web/src/stores/useAppStore.ts web/src/stores/useSessionStore.ts web/src/stores/useRecordsStore.ts
git commit -m "refactor(schemas): migrate wire and persistence schemas to zod/v4-mini and enforce storage envelope version"
```

---

### Task 4: Redesign Persisted Stores into Clean v3 Domains (`usePreferencesStore`, `useSessionStore`, `useRecordsStore`)

**Files:**
- Create: `web/src/stores/usePreferencesStore.ts`
- Delete: `web/src/stores/useAppStore.ts`
- Modify: `web/src/stores/useSessionStore.ts:1-150`
- Modify: `web/src/stores/useRecordsStore.ts:1-316`
- Modify: `web/src/stores/index.ts:1-20`
- Modify: `web/src/stores/stores.test.ts:1-213`
- Modify: `web/src/lib/schemas.ts` (delete superseded v2 `SavedSessionSchema`, `StatsMapSchema`, `BookmarkedPuzzleSchema.key`)
- Modify: `web/src/lib/types.ts` (remove `SavedSession`, `StatsMap` exports)
- Modify: `web/src/app/App.tsx`, `web/src/ui/ThemeToggleButton.tsx`, `web/src/features/home/HomeView.tsx`, `web/src/features/modes/ModesView.tsx`, `web/src/features/archive/ArchiveView.tsx`, `web/src/features/records/RecordsView.tsx`, `web/src/features/academy/AcademyHubView.tsx`, `web/src/features/academy/LessonDetailView.tsx`, `web/src/features/play/hooks/usePlaySession.ts`
- Modify: `web/src/app/App.test.tsx`, `web/src/features/home/HomeView.test.tsx`, `web/src/features/modes/ModesView.test.tsx`, `web/src/features/archive/ArchiveView.test.tsx`, `web/src/features/records/RecordsView.test.tsx`, `web/src/features/play/PlayView.test.tsx`, `web/src/ui/ThemeToggleButton.test.tsx`, `web/src/ui/ui.test.tsx`

**Interfaces:**
- Consumes: `zod/v4-mini` schemas from `@/lib/schemas`, `createValidatedStorage` from `./zodStorage`, `todayDateString` from `@/lib/date`.
- Produces (exported from `web/src/stores/index.ts`):
  - `PREFERENCES_STORE_KEY = 'ninegrid_prefs_v3'`, `usePreferencesStore` (`{ theme, toggleTheme, setTheme, reset }`, `version: 3`)
  - `SESSION_STORE_KEY = 'ninegrid_sessions_v3'`, `useSessionStore`:
    - State: `{ byVariant: Partial<Record<VariantKind, SavedBoardSession>>, daily: DailySavedSession | null }` (`version: 3`)
    - Actions: `saveNormalSession(input: SaveBoardSessionInput)`, `saveDailySession(date: string, input: SaveBoardSessionInput)`, `clearVariantSession(variant: VariantKind)`, `clearDailySession()`, `reset()`
    - Selectors:
      - `selectDailySession(daily: DailySavedSession | null, today?: string): DailySavedSession | null` (matches `daily.date === today`)
      - `export type PrimarySession = { isDaily: false; session: SavedBoardSession } | { isDaily: true; session: DailySavedSession };`
      - `selectPrimarySession(sessions: PersistedSessionsState, dailyCompletedDates: readonly string[], today?: string): PrimarySession | null`
  - `RECORDS_STORE_KEY = 'ninegrid_records_v3'`, `useRecordsStore`:
    - State: `{ stats: VariantStatsMap, completedLessons: LessonId[], history: MatchRecord[], bookmarks: BookmarkedPuzzle[], dailyCompletedDates: string[] }` (`version: 3`)
    - Actions: `recordCompletion(...)`, `recordAbandonedGame(...)`, `markLessonCompleted(lessonId: LessonId)`, `toggleBookmark(ref: PuzzleRef): boolean`, `updateBookmarkNote(ref: PuzzleRef, note: string)`, `removeBookmark(ref: PuzzleRef)`, `reset()`
    - Helpers: `getStatBucket(stats: VariantStatsMap, variant: VariantKind, difficulty: Difficulty): StatBucket | undefined`, `isSamePuzzleRef(a: PuzzleRef, b: PuzzleRef): boolean`, `hasSessionProgress(...)`, `computeProgressPct(...)`

- [ ] **Step 1: Rewrite `web/src/stores/stores.test.ts` with failing tests for the v3 store contracts and Review Focus cases**

Update `web/src/stores/stores.test.ts` to cover:
1. Recovery from malformed JSON, wrong envelope version (`version: 2`), and invalid `completedLessons: ['deleted-lesson']` across `PREFERENCES_STORE_KEY`, `SESSION_STORE_KEY`, and `RECORDS_STORE_KEY`.
2. Nested `stats` (`getStatBucket(stats, 'Classic', 'Medium')`), `markLessonCompleted('xy-chain')` idempotency, 100-entry history cap, and bookmark `bestSeconds` tightening.
3. **Review Focus #3**: Same seed `#42` bookmarked on both `{ variant: 'Classic', difficulty: 'Easy', seed: 42 }` and `{ variant: 'Killer', difficulty: 'Easy', seed: 42 }` — updating note, winning, or removing one leaves the other completely intact.
4. **Review Focus #2**: `daily` session saved for `'2026-12-25'` is ignored by `selectDailySession(state.daily, '2026-12-26')` and `selectPrimarySession(state, [], '2026-12-26')` (falls back to normal `byVariant` session or `null`).
5. `selectPrimarySession` picks today's uncompleted daily when its `savedAt` is newer, falls back to normal session once today is in `dailyCompletedDates`, and rehydrates partial `byVariant` with `version: 3`.
6. `recordAbandonedGame` ignores untouched boards and logs progressed boards with `progressPct > 0`.

- [ ] **Step 2: Run store tests to verify they fail**

Run: `cd web && pnpm vitest run src/stores/stores.test.ts`
Expected: FAIL (v3 stores and helpers do not exist yet).

- [ ] **Step 3: Implement the three v3 stores, delete `useAppStore.ts`, clean up v2 schemas, and update all callers & tests**

1. Remove superseded v2 `SavedSessionSchema`, `StatsMapSchema`, and `BookmarkedPuzzleSchema.key` from `web/src/lib/schemas.ts` and `web/src/lib/types.ts`.
2. Create `web/src/stores/usePreferencesStore.ts` (`PREFERENCES_STORE_KEY = 'ninegrid_prefs_v3'`, `version: 3`, `createValidatedStorage(PersistedPreferencesSchema, 3)`).
3. Update `web/src/stores/useSessionStore.ts` (`SESSION_STORE_KEY = 'ninegrid_sessions_v3'`, `version: 3`, `saveNormalSession`, `saveDailySession`, date-based `selectDailySession`, `PrimarySession` union returned by `selectPrimarySession`). Note: `useSessionStore.ts` no longer imports `dailySeed.ts` at all!
4. Update `web/src/stores/useRecordsStore.ts` (`RECORDS_STORE_KEY = 'ninegrid_records_v3'`, `version: 3`, nested `VariantStatsMap`, `getStatBucket`, `completedLessons` + `markLessonCompleted`, `PuzzleRef`-based bookmark actions using `isSamePuzzleRef`).
5. Delete `web/src/stores/useAppStore.ts` and update `web/src/stores/index.ts`.
6. Update all consuming components (`App.tsx`, `ThemeToggleButton.tsx`, `HomeView.tsx`, `ModesView.tsx`, `ArchiveView.tsx`, `RecordsView.tsx`, `AcademyHubView.tsx`, `LessonDetailView.tsx`, `usePlaySession.ts`) and test files (`App.test.tsx`, `HomeView.test.tsx`, `ModesView.test.tsx`, `ArchiveView.test.tsx`, `RecordsView.test.tsx`, `PlayView.test.tsx`, `ThemeToggleButton.test.tsx`, `ui.test.tsx`) to use the v3 stores and helpers. (Note: `ArchiveView` `BookmarkCard` key uses `${item.variant}:${item.difficulty}:${item.seed}` as React list `key` while passing `{ variant: item.variant, difficulty: item.difficulty, seed: item.seed }` as `PuzzleRef` to callbacks.)

- [ ] **Step 4: Run full Vitest suite and TypeScript build check**

Run: `cd web && pnpm vitest run && pnpm tsc -b`
Expected: All 17+ test files pass, 0 TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add web/src/
git commit -m "refactor(stores): replace v2 stores with cohesive v3 preferences, session, and records stores"
```

---

### Task 5: Consolidate Theme Management (FOUC Fix) & Purge Dead Clock / Adapter / Comment Hygiene

**Files:**
- Create: `web/src/lib/theme.ts`
- Create: `web/src/lib/theme.test.ts`
- Modify: `web/index.html:1-15`
- Modify: `web/src/main.tsx:1-15`
- Modify: `web/src/ui/ThemeToggleButton.tsx:1-115`
- Modify: `web/src/ui/ThemeToggleButton.test.tsx:1-99`
- Modify: `web/src/app/App.tsx:60-95`
- Modify: `web/src/features/play/model/gameState.ts:20-75,130-155,355-370`
- Modify: `web/src/features/play/model/gameState.test.ts:115-140`
- Modify: `web/src/features/play/hooks/usePlaySession.ts:235-250`
- Modify: `web/src/ui/SudokuBoard/BoardSvgOverlay.tsx:150-162`
- Modify: `web/src/features/academy/AcademyHubView.tsx:1-10`
- Modify: `web/src/ui/VariantArtwork.tsx:1-8`

**Interfaces:**
- Consumes: `usePreferencesStore` from `@/stores`, `ThemeMode` from `@/lib/types`.
- Produces:
  - `web/src/lib/theme.ts`:
    - `applyThemeInstant(theme: ThemeMode): void` — sets `document.documentElement.dataset.theme = theme` with single-frame `data-theme-switching` freeze (cleaned up on next `requestAnimationFrame`).
    - `initThemeSync(): () => void` — immediately applies `usePreferencesStore.getState().theme` to `document.documentElement.dataset.theme` (no flash) and subscribes to `usePreferencesStore` for non-transition external theme updates (returning unsubscribe fn).
    - `toggleThemeWithTransition(originEl: HTMLElement | null): void` — toggles `usePreferencesStore` via View Transitions API circular reveal when available and `prefers-reduced-motion` is not active, otherwise calls `usePreferencesStore.getState().toggleTheme()` + `applyThemeInstant(next)`.

- [ ] **Step 1: Write failing tests in `web/src/lib/theme.test.ts`**

Create `web/src/lib/theme.test.ts` covering:
1. `initThemeSync()` immediately writes `data-theme="dark"` when store starts in dark mode, and reacts to `usePreferencesStore.getState().setTheme('light')`.
2. `toggleThemeWithTransition(button)` falls back to instant toggle without invoking `startViewTransition` when `prefers-reduced-motion: reduce` matches, and leaves no stale `data-theme-switching` / `data-theme-transition` attributes after animation frame.
3. Rapid consecutive `toggleThemeWithTransition(button)` calls with mocked `startViewTransition` ensure an aborted earlier transition's `finished` callback never wipes `data-theme-transition` owned by the newer transition.

- [ ] **Step 2: Run theme test to verify it fails**

Run: `cd web && pnpm vitest run src/lib/theme.test.ts`
Expected: FAIL (`./theme` does not exist yet).

- [ ] **Step 3: Implement `lib/theme.ts`, FOUC script in `index.html`, simplify `App.tsx`/`ThemeToggleButton.tsx`, and purge dead `TICK`/`elapsedSeconds` + hygiene**

1. Create `web/src/lib/theme.ts` as the single DOM owner for `data-theme`, `data-theme-switching`, and `data-theme-transition` (moving View Transition animation logic out of `ThemeToggleButton.tsx`, guarding with `activeTransition` token so `initThemeSync`'s store listener skips duplicate DOM writes while a View Transition callback is actively flipping `data-theme`).
2. Add synchronous pre-hydration `<script>` inside `<head>` of `web/index.html`:
   ```html
   <script>
     try {
       const raw = localStorage.getItem('ninegrid_prefs_v3');
       if (raw && JSON.parse(raw)?.state?.theme === 'dark') {
         document.documentElement.dataset.theme = 'dark';
       }
     } catch {}
   </script>
   ```
3. Call `initThemeSync()` in `web/src/main.tsx` before `createRoot(...)`.
4. Simplify `web/src/ui/ThemeToggleButton.tsx` to read `theme` from `usePreferencesStore` and call `toggleThemeWithTransition(ev.currentTarget)` on click.
5. Delete the theme `useEffect` and `usePreferencesStore` import from `web/src/app/App.tsx`. (Ensure `App.test.tsx` calls `initThemeSync()` or `ThemeToggleButton` still sets `document.documentElement.dataset.theme` directly during click so `App.test.tsx` passes without needing `main.tsx`!)
6. Delete dead `elapsedSeconds` field, `RESTORE_SESSION.elapsedSeconds`, and `TICK` action/case from `web/src/features/play/model/gameState.ts`; update `usePlaySession.ts` (`RESTORE_SESSION` dispatch) and `gameState.test.ts`.
7. In `web/src/ui/SudokuBoard/BoardSvgOverlay.tsx`: replace `Math.min(...cage.cells)` with `cage.cells[0]` (guarded by `if (cage.cells.length === 0) return null`).
8. Fix stale JSDoc comments in `AcademyHubView.tsx` (23 lessons) and `VariantArtwork.tsx` (shared across Play, Archive, and Records).

- [ ] **Step 4: Run full verification gate (`lint`, `format:check`, `test`, `build`)**

Run: `cd web && pnpm format && pnpm lint && pnpm format:check && pnpm test && pnpm build`
Expected:
- `oxlint`: 0 warnings, 0 errors
- `oxfmt --check`: clean
- `vitest run`: all tests pass (including `theme.test.ts`, `ThemeToggleButton.test.tsx`, `App.test.tsx`, `gameState.test.ts`, `stores.test.ts`, `wasmContract.test.ts`, `lessons.validation.test.ts`)
- `tsc -b && vite build`: clean build; record new `index-*.js` gzip size vs baseline (`389.12 kB / 122.84 kB gzip`) to verify `zod/v4-mini` savings.

- [ ] **Step 5: Commit**

```bash
git add web/index.html web/src/
git commit -m "refactor(web-foundation): consolidate theme sync with FOUC fix and remove dead Play clock state"
```
