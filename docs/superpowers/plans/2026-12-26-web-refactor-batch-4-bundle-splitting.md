# NineGrid Web Refactor (Batch 4 — Academy Lazy Tier Loaders, VictoryDialog Splitting & Motif Refactor) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate the 73.8 kB eager Academy lesson payload from `AcademyHubView` and `LessonDetailView` via per-tier lazy loaders with hover/focus preloading, lazy-load `VictoryDialog` (and `@ark-ui/react/dialog`) out of the initial `PlayView` chunk, and refactor the 466-line `TechniqueMotifIcon.tsx` conditional cascade into a compile-time-exhaustive `Record<LessonId, MotifRenderer>` registry.

**Architecture:** `catalog.ts` stays a pure ~2 kB static metadata module (`ACADEMY_CATALOG`, `LESSON_IDS`, lookup helpers) with zero dynamic imports so `HomeView`, `RecordsView`, and Zod schemas never pull chunk references. A dedicated `loader.ts` owns module-scoped per-tier dynamic imports (`beginner`, `intermediate`, `advanced`, `master`, `variants`), in-flight promise deduplication, rejection eviction for retryability, and a synchronous lesson cache so preloaded lessons render with zero flicker. `PlayView` mounts a `React.lazy` `VictoryDialog` strictly on `status === 'won'`, and `TechniqueMotifIcon` delegates rendering to typed classic/variant motif maps.

**Tech Stack:** React 19 (`lazy`, `Suspense`, `startTransition`), TypeScript 7 (`strict`), Vite 8 / Rolldown code-splitting, Vitest 5, Testing Library, Oxlint, Oxfmt.

**Spec:** `docs/superpowers/specs/2026-12-26-web-full-refactor-design.md` (§5.3.3 `TechniqueMotifIcon`, §5.4.2 Academy catalog/lazy splitting, §5.4.3 `VictoryDialog` lazy loading; note: §5.4.1 `zod/v4-mini` was explicitly skipped per user preference to retain standard `zod`).

## Global Constraints

- **Keep standard `zod`:** Do not migrate schemas to `zod/v4-mini` (explicit user decision from Batch 1).
- **Zero new dependencies:** Implement everything with existing React 19, Vite 8 dynamic `import()`, and TypeScript.
- **Cross-platform Academy contract preserved:** `web/src/features/academy/data/index.ts` remains the full aggregator for `web/scripts/export-academy-json.mjs` and `web/src/features/academy/data/lessons.validation.test.ts`; `shared/academy/lessons.json` parity must stay 100% green.
- **Strict acyclic dependency direction:** `app/` → `features/` → `stores/` + `ui/` → `lib/` + `services/`.
- **React Compiler purity:** All state transitions, caches, and async effects in `LessonDetailView` and `PlayView` stay pure during render (synchronous `useState(() => getCachedLesson(...))` initializer only reads the immutable lesson cache).
- **Code style & Git hygiene:** Include logical blank lines and detailed JSDoc/why-comments on all new and refactored modules; commit cleanly by logical responsibility on `main` (no meaningless `batch4`/`phase4` commit messages).
- **Verification gate:** `cd web && pnpm lint && pnpm format:check && pnpm test && pnpm build` must pass with 0 warnings/errors and measurable chunk reduction in `AcademyHubView` and `PlayView`.

## Review Focus

1. **Stale async resolution on rapid lesson switching (`LessonDetailView`):** If lesson A's `loadLessonById` resolves after the user navigates to lesson B (or unmounts), the cancelled effect must ignore the stale response and never overwrite lesson B's state. (Pinned in Task 2 `AcademyView.test.tsx`)
2. **Failed tier chunk load recovery (`loader.ts` & `LessonDetailView`):** If a tier dynamic import rejects (transient network error), `tierPromiseCache` must evict the rejected promise so a subsequent `loadLessonById` call or clicking the 「重试」 button in `LessonDetailView` re-fetches cleanly instead of returning a permanently cached rejection. (Pinned in Task 1 `loader.test.ts` & Task 2 `AcademyView.test.tsx`)
3. **Unknown `:lessonId` route fallback & zero-flash synchronous cache hit (`LessonDetailView`):** Navigating to `#/academy/non-existent-id` must fall back to `ACADEMY_CATALOG[0]` cleanly; opening an already-cached/preloaded lesson must render its `LessonPlayer` immediately on first paint with no loading state flash. (Pinned in Task 1 `loader.test.ts` & Task 2 `AcademyView.test.tsx`)
4. **Production chunk isolation (`AcademyHubView` & `PlayView`):** `AcademyHubView` and `LessonDetailView` must never import `./data` (`ACADEMY_LESSONS`) statically, and `PlayView` must not eagerly import `VictoryDialog` or `@ark-ui/react/dialog`; `vite build` must emit separate lazy chunks for the 5 Academy tiers and `VictoryDialog`. (Pinned by build & static import checks in Tasks 2 & 3)
5. **Compile-time & runtime exhaustiveness across all 23 `LESSON_IDS` (`TechniqueMotifIcon`):** `MOTIF_RENDERERS` must be typed `Record<LessonId, MotifRenderer>` (so any future lesson added to `LESSON_IDS` fails `tsc` until a motif is provided), and every one of the 23 IDs must render a non-empty `<g>` SVG element. (Pinned in Task 3 `TechniqueMotifIcon.test.tsx`)

---

## File Structure Overview

- **Create:**
  - `web/src/features/academy/data/loader.ts` — Per-tier lazy importer map, in-flight promise deduplication with rejection eviction, synchronous `lessonCache`, `loadLessonTier`, `getCachedLesson`, `loadLessonById`, `preloadLessonTier`, and test-only `resetLessonLoaderCache`
  - `web/src/features/academy/data/loader.test.ts` — Unit tests for tier lazy loading, cache deduplication, synchronous cache hits, unknown ID handling, and failure eviction + retry
  - `web/src/features/academy/components/motifs/classicMotifs.tsx` — Typed SVG `<g>` renderers for the 14 classic curriculum lessons
  - `web/src/features/academy/components/motifs/variantMotifs.tsx` — Typed SVG `<g>` renderers for the 9 variant curriculum lessons
  - `web/src/features/academy/components/TechniqueMotifIcon.test.tsx` — Exhaustive render test verifying all 23 `LESSON_IDS` render non-empty SVG motif groups
- **Modify:**
  - `web/src/features/academy/data/catalog.ts` — Add pure `findLessonSummary(id)` and `getAdjacentLessonSummaries(id)` helpers
  - `web/src/features/academy/AcademyHubView.tsx` — Import `ACADEMY_CATALOG` + `preloadLessonTier` + `preloadLessonDetailView` instead of `ACADEMY_LESSONS`
  - `web/src/features/academy/LessonDetailView.tsx` — Render header/tabs/footer synchronously from `ACADEMY_CATALOG`, load full `TechniqueLesson` via `getCachedLesson` + `loadLessonById` with cancellation guard, loading indicator, error retry button, and adjacent-tier preloading
  - `web/src/features/academy/AcademyView.module.css` — Add minimal loading/error state styles for lazy lesson body
  - `web/src/features/academy/AcademyView.test.tsx` — Await lazy lesson content and add cancellation, retry, cache-hit, and unknown-ID fallback tests
  - `web/src/features/academy/components/TechniqueMotifIcon.tsx` — Strictly type `lessonId: LessonId` and compose `CLASSIC_MOTIFS` + `VARIANT_MOTIFS` into exhaustive `Record<LessonId, MotifRenderer>`
  - `web/src/features/play/PlayView.tsx` — Lazy-load `VictoryDialog` via `React.lazy` + `Suspense`, mounting only when `status === 'won' && Boolean(puzzle)`

---

### Task 1: Academy Catalog Lookup Helpers & Per-Tier Lazy Loader

**Files:**
- Modify: `web/src/features/academy/data/catalog.ts`
- Create: `web/src/features/academy/data/loader.ts`
- Test: `web/src/features/academy/data/loader.test.ts`

**Interfaces:**
- Consumes: `ACADEMY_CATALOG`, `LessonId`, `LessonSummary` from `catalog.ts`; `LessonTier`, `TechniqueLesson` from `types.ts`; the 5 tier modules (`./beginner`, `./intermediate`, `./advanced`, `./master`, `./variants`).
- Produces:
  - In `web/src/features/academy/data/catalog.ts`:
    - `export function findLessonSummary(id: string): LessonSummary | null`
    - `export function getAdjacentLessonSummaries(id: LessonId): { prev: LessonSummary | null; next: LessonSummary | null }`
  - In `web/src/features/academy/data/loader.ts`:
    - `export type TierImporterMap = Record<LessonTier, () => Promise<readonly TechniqueLesson[]>>`
    - `export function getCachedLesson(id: LessonId): TechniqueLesson | null`
    - `export function loadLessonTier(tier: LessonTier, importers?: TierImporterMap): Promise<readonly TechniqueLesson[]>`
    - `export function loadLessonById(id: string, importers?: TierImporterMap): Promise<TechniqueLesson | null>`
    - `export function preloadLessonTier(tier: LessonTier): void`
    - `export function resetLessonLoaderCache(): void`

- [ ] **Step 1: Write failing unit tests in `web/src/features/academy/data/loader.test.ts`**

Add tests verifying:
1. `findLessonSummary` resolves known IDs and returns `null` for unknown IDs; `getAdjacentLessonSummaries` returns `{ prev: null, next: second }` for the first lesson, `{ prev: penultimate, next: null }` for the last lesson, and both neighbors for a middle lesson.
2. `loadLessonById` loads only the target lesson's tier (verified with a stub `TierImporterMap` spy) and populates `getCachedLesson` synchronously for every lesson in that tier; concurrent calls for lessons in the same tier invoke the tier importer only once.
3. `loadLessonById` with an unknown ID returns `null` without invoking any tier importer.
4. When a tier importer rejects, `loadLessonById` rejects AND evicts the failed promise from `tierPromiseCache` so a subsequent call retries and succeeds cleanly (Review Focus #2).
5. Using the real default importers, `loadLessonById` resolves lessons from each of the 5 tiers (`hidden-single-box`, `pointing`, `x-wing`, `skyscraper`, `killer-rule-of-45`) with intact `steps` and `drill`.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && pnpm test src/features/academy/data/loader.test.ts`
Expected: FAIL because `loader.ts` and the new `catalog.ts` helpers do not exist yet.

- [ ] **Step 3: Implement helpers in `catalog.ts` and per-tier lazy loader in `loader.ts`**

- In `catalog.ts`: build a module-level `Map<string, number>` index over `ACADEMY_CATALOG` for O(1) `findLessonSummary` and `getAdjacentLessonSummaries`. Keep `catalog.ts` 100% free of dynamic imports.
- In `loader.ts`:
  - Define static `DEFAULT_TIER_IMPORTERS: TierImporterMap` pointing to `./beginner`, `./intermediate`, `./advanced`, `./master`, `./variants` so Vite/Rolldown statically analyzes and splits 5 lazy chunks.
  - Maintain `tierPromiseCache: Map<LessonTier, Promise<readonly TechniqueLesson[]>>` and `lessonCache: Map<LessonId, TechniqueLesson>` (using a separate cache key or bypassing shared cache only when custom `importers`? No — `resetLessonLoaderCache()` runs in `beforeEach` in tests so the real cache logic is directly exercised by injected stub importers!).
  - On rejection inside `loadLessonTier`, delete `tier` from `tierPromiseCache` in `.catch` before rethrowing so failed loads are never sticky.
  - `preloadLessonTier(tier)` calls `void loadLessonTier(tier).catch(() => {})`.

- [ ] **Step 4: Run tests, lint, and format check**

Run: `cd web && pnpm test src/features/academy/data/ && pnpm lint && pnpm format:check`
Expected: Both `loader.test.ts` and `lessons.validation.test.ts` pass, 0 lint/format issues.

- [ ] **Step 5: Commit**

```bash
git add web/src/features/academy/data/catalog.ts web/src/features/academy/data/loader.ts web/src/features/academy/data/loader.test.ts
git commit -m "feat(web): add per-tier lazy Academy lesson loader with caching and retry"
```

---

### Task 2: Migrate `AcademyHubView` & `LessonDetailView` to Catalog + Lazy Loader

**Files:**
- Modify: `web/src/features/academy/AcademyHubView.tsx`
- Modify: `web/src/features/academy/LessonDetailView.tsx`
- Modify: `web/src/features/academy/AcademyView.module.css`
- Test: `web/src/features/academy/AcademyView.test.tsx`

**Interfaces:**
- Consumes: `ACADEMY_CATALOG`, `ACADEMY_LESSON_COUNT`, `findLessonSummary`, `getAdjacentLessonSummaries` from `./data/catalog`; `getCachedLesson`, `loadLessonById`, `preloadLessonTier`, `resetLessonLoaderCache` from `./data/loader`; `preloadLessonDetailView` from `@/app/routes`; `Button` from `@/ui/Button`.
- Produces:
  - `AcademyHubView` importing zero full lesson payloads (`ACADEMY_CATALOG` only) and preloading `LessonDetailView` + target tier on card `onPointerEnter` / `onFocus`.
  - `LessonDetailView` accepting optional `loadLesson?: (id: LessonId) => Promise<TechniqueLesson | null>` (defaults to `loadLessonById` for deterministic testing of cancellation and retry without mocking Vite dynamic imports) and rendering header, `Tabs.List`, and prev/next footer synchronously from `ACADEMY_CATALOG`.

- [ ] **Step 1: Write failing tests in `web/src/features/academy/AcademyView.test.tsx`**

Update existing `LessonDetailView` assertions to await lazy-loaded lesson content (`findByTestId`, `findByText`) and add tests asserting:
1. Unknown `:lessonId` route (`#/academy/unknown-technique`) falls back cleanly to `ACADEMY_CATALOG[0]` (`宫内排除法`) and renders its steps (Review Focus #3).
2. Already-cached lesson renders synchronously on mount without showing `课程加载中` (Review Focus #3).
3. Rapid navigation from lesson A (slow unresolved promise) to lesson B ignores lesson A's late resolution and displays only lesson B (Review Focus #1).
4. When `loadLesson` rejects, `LessonDetailView` displays an error state with a 「重试」 button; clicking 「重试」 reloads and renders the lesson cleanly (Review Focus #2).

- [ ] **Step 2: Run `AcademyView.test.tsx` to verify the new tests fail**

Run: `cd web && pnpm test src/features/academy/AcademyView.test.tsx`
Expected: FAIL because `LessonDetailView` still imports `ACADEMY_LESSONS` synchronously and does not support `loadLesson` / loading / retry states.

- [ ] **Step 3: Migrate `AcademyHubView.tsx`**

- Replace `import { ACADEMY_LESSONS } from './data'` with `import { ACADEMY_CATALOG, ACADEMY_LESSON_COUNT } from './data/catalog'` and `import { preloadLessonTier } from './data/loader'`.
- Import `preloadLessonDetailView` from `@/app/routes`.
- Attach `onPointerEnter` and `onFocus` on each lesson card calling:
  ```ts
  void preloadLessonDetailView();
  preloadLessonTier(lesson.tier);
  ```

- [ ] **Step 4: Migrate `LessonDetailView.tsx` and `AcademyView.module.css`**

- Remove `import { ACADEMY_LESSONS } from './data'`; resolve `summary = findLessonSummary(targetId) ?? ACADEMY_CATALOG[0]` and `{ prev: prevLesson, next: nextLesson } = getAdjacentLessonSummaries(summary.id)` synchronously.
- Key `<LessonDetailContent key={summary.id} summary={summary} loadLesson={loadLesson} />` by `summary.id`.
- Inside `LessonDetailContent`:
  - Initialize `lesson` synchronously via `useState<TechniqueLesson | null>(() => (loadLesson === loadLessonById ? getCachedLesson(summary.id) : null))`, `loadError` via `useState(false)`, and `retryNonce` via `useState(0)`.
  - In `useEffect` (running when `lesson === null`): set `cancelled = false`, call `loadLesson(summary.id)`, guard `if (!cancelled)` before setting `lesson` or `loadError = true`, and return `() => { cancelled = true; }`.
  - Render header badges/heading/`Tabs.List` and prev/next footer immediately (preloading `prevLesson.tier` / `nextLesson.tier` on `onPointerEnter` / `onFocus`).
  - Inside `<Tabs.Content value="demo">` and `<Tabs.Content value="drill">`: render `<LessonPlayer>` / `<PracticeDrill>` when `lesson` is ready; otherwise render a clean centered loading `<output className={styles.lessonStatus}>课程加载中…</output>` or error block with `<Button variant="secondary" onClick={handleRetry}>重试</Button>`.
- Add `.lessonStatus` styles to `AcademyView.module.css`.

- [ ] **Step 5: Verify no runtime Academy UI imports `./data` index, then run tests, lint, format, and build**

Run:
1. `! grep -rn "from './data'" web/src/features/academy/AcademyHubView.tsx web/src/features/academy/LessonDetailView.tsx`
2. `cd web && pnpm test && pnpm lint && pnpm format:check && pnpm build`
Expected: All tests pass (including `App.test.tsx`, `AcademyView.test.tsx`, `lessons.validation.test.ts`), 0 lint/format issues, and `vite build` outputs separate lazy tier chunks (`beginner`, `intermediate`, `advanced`, `master`, `variants`) while shrinking `AcademyView.module` / `AcademyHubView` chunks by ~70 kB!

- [ ] **Step 6: Commit**

```bash
git add web/src/features/academy/AcademyHubView.tsx web/src/features/academy/LessonDetailView.tsx web/src/features/academy/AcademyView.module.css web/src/features/academy/AcademyView.test.tsx
git commit -m "perf(web): split Academy curriculum catalog from lazy tier lesson chunks"
```

---

### Task 3: Lazy-Load `VictoryDialog` in `PlayView` & Refactor `TechniqueMotifIcon`

**Files:**
- Modify: `web/src/features/play/PlayView.tsx`
- Create: `web/src/features/academy/components/motifs/classicMotifs.tsx`
- Create: `web/src/features/academy/components/motifs/variantMotifs.tsx`
- Modify: `web/src/features/academy/components/TechniqueMotifIcon.tsx`
- Test: `web/src/features/academy/components/TechniqueMotifIcon.test.tsx`

**Interfaces:**
- Consumes: `LESSON_IDS`, `LessonId` from `../data/catalog`; `VictoryDialog` from `./components/VictoryDialog`.
- Produces:
  - `TechniqueMotifIconProps` (`web/src/features/academy/components/TechniqueMotifIcon.tsx`): `{ lessonId: LessonId }` backed by exhaustive `Record<LessonId, MotifRenderer>`.
  - `PlayView.tsx`: `VictoryDialog` loaded lazily via `React.lazy` + `Suspense`, rendered only when `status === 'won' && Boolean(puzzle)`.

- [ ] **Step 1: Write failing exhaustive test in `web/src/features/academy/components/TechniqueMotifIcon.test.tsx`**

Assert (Review Focus #5):
- Iterating over all 23 `LESSON_IDS`, rendering `<TechniqueMotifIcon lessonId={id} />` outputs an `<svg class="lesson-motif-svg" aria-hidden="true">` containing a non-empty `<g>` element with at least one geometric SVG child (`rect`, `circle`, `line`, `polyline`, `path`, or `text`).

- [ ] **Step 2: Run `TechniqueMotifIcon.test.tsx` to check baseline behavior, then refactor `TechniqueMotifIcon` into typed exhaustive motif maps**

(Note: `TechniqueMotifIcon` already exists so the runtime test passes on existing IDs; the compile-time exhaustiveness guarantee is enforced by `Record<LessonId, MotifRenderer>` and verified via `tsc -b`!)
- Create `web/src/features/academy/components/motifs/classicMotifs.tsx` exporting `CLASSIC_MOTIFS: Record<ClassicLessonId, () => ReactElement>` (with shared family helpers `pointingMotif`, `pairMotif`, `fishMotif`, `chainMotif` cleanly reused rather than duplicated).
- Create `web/src/features/academy/components/motifs/variantMotifs.tsx` exporting `VARIANT_MOTIFS: Record<VariantLessonId, () => ReactElement>`.
- Rewrite `web/src/features/academy/components/TechniqueMotifIcon.tsx` (~35 lines) composing `const MOTIF_RENDERERS: Record<LessonId, MotifRenderer> = { ...CLASSIC_MOTIFS, ...VARIANT_MOTIFS };` and tightening `lessonId: LessonId`.

- [ ] **Step 3: Lazy-load `VictoryDialog` in `web/src/features/play/PlayView.tsx`**

- Replace static `import { VictoryDialog } from './components/VictoryDialog';` with:
  ```ts
  const LazyVictoryDialog = lazy(() =>
    import('./components/VictoryDialog').then((m) => ({ default: m.VictoryDialog })),
  );
  ```
- Render inside `<Suspense fallback={null}>` strictly when `status === 'won' && Boolean(puzzle)`:
  ```tsx
  {status === 'won' && puzzle && (
    <Suspense fallback={null}>
      <LazyVictoryDialog open ... />
    </Suspense>
  )}
  ```
  (Note: `PlayView.test.tsx` already awaits `await screen.findByRole('dialog', { name: /通关/ })`, verifying the lazy VictoryDialog flow end-to-end.)

- [ ] **Step 4: Run full verification gate (`lint`, `format:check`, `test`, `build`) and inspect emitted chunk sizes**

Run: `cd web && pnpm format && pnpm lint && pnpm format:check && pnpm test && pnpm build`
Expected:
- `oxlint`: 0 warnings, 0 errors.
- `oxfmt --check .`: clean.
- `vitest run`: all test files pass (including `TechniqueMotifIcon.test.tsx`, `loader.test.ts`, `AcademyView.test.tsx`, `PlayView.test.tsx`, `lessons.validation.test.ts`).
- `tsc -b && vite build`: exit 0; `VictoryDialog` emitted as a separate lazy chunk and `PlayView` chunk visibly smaller (no eager `@ark-ui/react/dialog`).

- [ ] **Step 5: Commit**

```bash
git add web/src/features/play/PlayView.tsx web/src/features/academy/components/
git commit -m "refactor(web): lazy-load VictoryDialog and split TechniqueMotifIcon into typed motif maps"
```
