# NineGrid Web Refactor (Batch 3 — Atomic UI Primitives & Ark UI Composites) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a `cva`-powered atomic UI primitive library and Ark UI composite wrappers in `web/src/ui/` on plain Vite CSS Modules, reuse `SudokuBoard` for `HomeView`'s hero board, fix Academy ARIA `Tabs` violations, and eliminate all global component classes from `base.css` as well as all `:global(...)` styling overrides.

**Architecture:** Keep standard Vite 8 CSS Modules with zero `@layer` boilerplate or build plugins: `tokens.css` holds shared layout coordinates and light/dark surface/shadow tokens, `base.css` holds only low-specificity element resets and `.app-shell`, `web/src/ui/` owns component skins (`cva`) and ARIA semantics (`@ark-ui/react`), and feature `*.module.css` files own page layout. Primitives expose explicit layout-safe variants (`Button` `align="between"`, display-agnostic `Card`) so pages compose them cleanly without specificity conflicts.

**Tech Stack:** React 19, TypeScript 7 (`strict`), Vite 8 / Rolldown + `babel-plugin-react-compiler` 1.0, CSS Modules, `class-variance-authority` (`cva`), `@ark-ui/react@5.40.3` (`popover`, `segment-group`, `progress`, `tabs`, `dialog`, `clipboard`), `clsx`, `lucide-react`, Vitest 5, Testing Library, Oxlint, Oxfmt.

**Spec:** `docs/superpowers/specs/2026-12-26-web-full-refactor-design.md` (§3, §4 Option A — simplified without CSS `@layer` per user review, §5.3, §6)

## Global Constraints

- **No Tailwind CSS, no CSS `@layer` boilerplate, and no new CSS build plugins** — plain Vite 8 CSS Modules + `class-variance-authority` only.
- **Approved new dependency for Batch 3:** `class-variance-authority` (~1 kB). Always install via `pnpm add class-variance-authority` using the host's pnpm store (never create a `.pnpm-store/` inside the repository).
- **Strict acyclic dependency direction:** `app/` → `features/` → `stores/` + `ui/` → `lib/` + `services/`. Components in `web/src/ui/` must not import from `features/` or `app/`.
- **React 19 & React Compiler purity:** Forward `ref` cleanly as a standard prop on primitive buttons (`Button`, `IconButton`) for Ark UI `asChild`, and keep all render paths pure.
- **Visual parity:** Preserve Paper & Ink craft aesthetics, spacing, and interactive hover/active feedback across both Light and Dark themes.
- **Code style & Git hygiene:** Include logical blank lines and detailed JSDoc/why-comments on new and refactored modules; commit cleanly by logical responsibility on `main` (no meaningless `batch3`/`phase3` commit messages).
- **Zero `:global(` overrides & zero global component classes:** After Task 4, `grep -rn ":global(" web/src/` returns 0 matches and `web/src/styles/base.css` contains only reset, base element defaults, view-transition rules, and `.app-shell`.
- **Verification gate:** `cd web && pnpm lint && pnpm format:check && pnpm test && pnpm build` must pass with 0 warnings/errors.

## Review Focus

1. **Ark UI `asChild` ref & prop forwarding on `Button` / `IconButton`:** When passed as the child of `<Popover.Trigger asChild>` or `<Dialog.CloseTrigger asChild>`, `Button` and `IconButton` must forward `ref`, `onClick`, `aria-*`, and `data-*` onto the native `<button>` and default `type="button"` only when omitted — otherwise Ark UI triggers fail to open, close, or anchor popovers/dialogs. (Pinned in Task 1 & Task 2 `ui.test.tsx`)
2. **`Progress` boundary clamping & ARIA attributes:** Passing `value < 0`, `value > max`, or `max <= 0` into `<Progress variant="linear" | "ring">` must clamp safely to valid finite `aria-valuenow` / `aria-valuemax` (`>= 1`) and never produce `NaN` widths or stroke offsets. (Pinned in Task 2 `ui.test.tsx`)
3. **`SegmentedControl` null-deselection guard & valid `radiogroup` semantics:** Ark UI `SegmentGroup` reports `details.value: string | null`; re-clicking the already selected item or receiving `null` must never fire `onChange` with `null` or clear selection, while clicking another option fires `onChange(nextValue)` with valid `radiogroup`/`radio` ARIA roles. (Pinned in Task 2 `ui.test.tsx`)
4. **`SudokuBoard` hero `hoverSelect` over inner digit `<span>`:** In `presentation="hero"` with `readOnly` and `hoverSelect`, pointer events must stay enabled on the frame (unlike static `readOnly` previews), and hovering over a cell's inner digit `<span>` must resolve `[data-cell]` via `.closest('[data-cell]')` and call `onSelectCell(cell)` while keeping `aria-hidden="true"` and omitting `role="grid"`/`role="gridcell"`. (Pinned in Task 3 `SudokuBoard.test.tsx`)
5. **Valid Academy ARIA roles (`SegmentedControl` + `Progress` in Hub, `Tabs.Content` panels in Detail):** `AcademyHubView` must expose a `radiogroup` tier filter (zero orphaned `tab` roles) and a `progressbar`; `LessonDetailView` must wrap both `Tabs.List` and `Tabs.Content` under one `Tabs.Root` so switching between `图解` and `练习` renders the matching `role="tabpanel"` and unmounts the inactive panel, resetting to `图解` on next-lesson navigation. (Pinned in Task 4 `AcademyView.test.tsx`)

---

## File Structure Overview

- **Create:**
  - `web/src/ui/Button.tsx` + `web/src/ui/Button.module.css` — `cva`-typed button primitive (`primary | secondary | subtle | ghost | link`, `xs | sm | md | lg`, `align: center | between`, `pill`, `fullWidth`)
  - `web/src/ui/IconButton.tsx` + `web/src/ui/IconButton.module.css` — `cva`-typed icon-only button (`round | square`, `xs | sm | md`, `neutral | subtle | ghost | primary | gold | danger`, `active`)
  - `web/src/ui/Card.tsx` + `web/src/ui/Card.module.css` — `cva`-typed display-agnostic Paper & Ink surface container (`padding: none | sm | md | lg`, `interactive`) + exported `cardVariants`
  - `web/src/ui/EmptyState.tsx` + `web/src/ui/EmptyState.module.css` — Standardized empty-state card composing `Card`
  - `web/src/ui/SubpageLayout.module.css` — Scoped styles for `SubpageLayout` using shared layout tokens from `tokens.css`
  - `web/src/ui/Popover.tsx` + `web/src/ui/Popover.module.css` — Reusable `@ark-ui/react/popover` wrapper (`Popover`, `PopoverTitle`, `PopoverDescription`)
  - `web/src/ui/SegmentedControl.tsx` + `web/src/ui/SegmentedControl.module.css` — Reusable `@ark-ui/react/segment-group` wrapper (`pill | surface`)
  - `web/src/ui/Progress.tsx` + `web/src/ui/Progress.module.css` — Reusable `@ark-ui/react/progress` wrapper (`linear | ring`)
- **Modify:**
  - `web/package.json` + `web/pnpm-lock.yaml` — Add `class-variance-authority`
  - `web/src/styles/tokens.css` — Add shared layout & dark surface/shadow tokens
  - `web/src/styles/base.css` — Delete all legacy component classes in Task 4
  - `web/src/ui/Badge.tsx`, `Badge.module.css`, `BookmarkButton.tsx`, `BookmarkButton.module.css`, `CopySeedButton.tsx`, `CopySeedButton.module.css`, `ModalDialog.tsx`, `ModalDialog.module.css`, `SubpageLayout.tsx`, `ThemeToggleButton.tsx`, `VariantArtwork.tsx`
  - `web/src/ui/SudokuBoard/SudokuBoard.tsx`, `SudokuBoard.module.css`, `SudokuBoard.test.tsx`
  - `web/src/ui/ui.test.tsx`
  - `web/src/features/home/HomeView.tsx`, `HomeView.module.css`
  - `web/src/features/modes/ModesView.tsx`, `ModesView.module.css`, `components/VariantBoardPreview.tsx`
  - `web/src/features/play/PlayView.tsx`, `PlayView.module.css`, `components/PlayHeader.tsx`, `components/HintHud.tsx`, `components/VictoryDialog.tsx`
  - `web/src/features/archive/ArchiveView.tsx`, `ArchiveView.module.css`
  - `web/src/features/records/RecordsView.tsx`, `RecordsView.module.css`
  - `web/src/features/academy/AcademyHubView.tsx`, `LessonDetailView.tsx`, `AcademyView.module.css`, `AcademyView.test.tsx`, `components/LessonPlayer.tsx`, `components/PracticeDrill.tsx`

---

### Task 1: Shared Tokens, `cva`, Core Atomic UI Primitives & `src/ui/` Composition

**Files:**
- Modify: `web/package.json`, `web/pnpm-lock.yaml`
- Modify: `web/src/styles/tokens.css`
- Create: `web/src/ui/Button.tsx`, `web/src/ui/Button.module.css`
- Create: `web/src/ui/IconButton.tsx`, `web/src/ui/IconButton.module.css`
- Create: `web/src/ui/Card.tsx`, `web/src/ui/Card.module.css`
- Create: `web/src/ui/EmptyState.tsx`, `web/src/ui/EmptyState.module.css`
- Create: `web/src/ui/SubpageLayout.module.css`
- Modify: `web/src/ui/Badge.tsx`, `web/src/ui/Badge.module.css`
- Modify: `web/src/ui/VariantArtwork.tsx`
- Modify: `web/src/ui/SubpageLayout.tsx`
- Modify: `web/src/ui/ThemeToggleButton.tsx`
- Modify: `web/src/ui/BookmarkButton.tsx`, `web/src/ui/BookmarkButton.module.css`
- Modify: `web/src/ui/CopySeedButton.tsx`, `web/src/ui/CopySeedButton.module.css`
- Modify: `web/src/ui/ModalDialog.tsx`, `web/src/ui/ModalDialog.module.css`
- Test: `web/src/ui/ui.test.tsx`

**Interfaces:**
- Produces:
  - Shared layout CSS tokens in `tokens.css`: `--page-max-width`, `--page-gutter`, `--header-pad-top`, `--header-height`.
  - Dark-aware surface/shadow CSS tokens in `tokens.css`: `--bg-veil`, `--shadow-hero-board`, `--shadow-hero-board-hover`, `--shadow-hint-hud`.
  - `Button` (`web/src/ui/Button.tsx`):
    - `export const buttonVariants = cva(...)`
    - `export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> { ref?: Ref<HTMLButtonElement>; }`
    - Variants: `variant: 'primary' | 'secondary' | 'subtle' | 'ghost' | 'link'` (default `'secondary'`), `size: 'xs' | 'sm' | 'md' | 'lg'` (default `'md'`), `align: 'center' | 'between'` (default `'center'`), `pill: boolean` (default `false`), `fullWidth: boolean` (default `false`). Default `type="button"`.
  - `IconButton` (`web/src/ui/IconButton.tsx`):
    - `export const iconButtonVariants = cva(...)`
    - `export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof iconButtonVariants> { ref?: Ref<HTMLButtonElement>; }`
    - Variants: `shape: 'round' | 'square'` (default `'round'`), `size: 'xs' | 'sm' | 'md'` (default `'md'`: `28px | 32px | 36px`), `tone: 'neutral' | 'subtle' | 'ghost' | 'primary' | 'gold' | 'danger'` (default `'neutral'`), `active: boolean` (default `false`, with `compoundVariants` for `tone: 'primary'` solid blue and `tone: 'gold'` soft gold highlight). Default `type="button"`.
  - `Card` (`web/src/ui/Card.tsx`):
    - `export const cardVariants = cva(...)` (surface/border/radius/shadow/padding only — no `display` opinion so callers freely apply `flex`/`grid`)
    - `export type CardElement = 'div' | 'section' | 'article';`
    - `export interface CardProps extends HTMLAttributes<HTMLElement>, VariantProps<typeof cardVariants> { as?: CardElement; }`
    - Variants: `padding: 'none' | 'sm' | 'md' | 'lg'` (default `'md'`), `interactive: boolean` (default `false`).
  - `EmptyState` (`web/src/ui/EmptyState.tsx`):
    - `export interface EmptyStateProps { icon: ReactNode; title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string; }`
  - `VariantArtwork` (`web/src/ui/VariantArtwork.tsx`):
    - `export interface VariantArtworkProps { variant: VariantKind; size?: number; className?: string; }` (default `size = 40`, no hardcoded `.variant-artwork` class).
  - `Badge`, `SubpageLayout`, `ThemeToggleButton`, `BookmarkButton`, `CopySeedButton`, `ModalDialog`: unchanged public prop APIs, zero global component classes.

- [ ] **Step 1: Install `class-variance-authority` cleanly using host pnpm store**

Run (outside sandbox so pnpm uses the host store and never creates a `.pnpm-store/` in the repo):
`cd web && pnpm add class-variance-authority`
Verify: `test ! -e .pnpm-store && test ! -e web/.pnpm-store` passes and `web/package.json` lists `"class-variance-authority"`.

- [ ] **Step 2: Add shared layout & dark-aware surface/shadow tokens to `web/src/styles/tokens.css`**

Add to `:root`:
- Layout tokens:
  - `--page-max-width: 1140px;`
  - `--page-gutter: clamp(20px, 3.5vw, 40px);`
  - `--header-pad-top: clamp(20px, 3vh, 32px);`
  - `--header-height: calc(var(--header-pad-top) + 52px);`
- Light surface/shadow tokens:
  - `--bg-veil: rgba(245, 240, 230, 0.82);`
  - `--shadow-hero-board: 14px 24px 58px rgba(20, 18, 14, 0.13);`
  - `--shadow-hero-board-hover: 10px 18px 46px rgba(20, 18, 14, 0.16);`
  - `--shadow-hint-hud: 0 12px 32px rgba(24, 28, 34, 0.14), 0 2px 6px rgba(24, 28, 34, 0.06);`

Add to `[data-theme='dark']`:
- `--bg-veil: rgba(20, 22, 26, 0.82);`
- `--shadow-hero-board: 16px 28px 68px rgba(0, 0, 0, 0.52);`
- `--shadow-hero-board-hover: 14px 22px 58px rgba(0, 0, 0, 0.6);`
- `--shadow-hint-hud: 0 14px 36px rgba(0, 0, 0, 0.52), 0 2px 8px rgba(0, 0, 0, 0.35);`

- [ ] **Step 3: Write failing unit tests for `Button`, `IconButton`, `Card`, `EmptyState`, `VariantArtwork`, and `ModalDialog` `asChild` close trigger in `web/src/ui/ui.test.tsx`**

Add tests asserting:
1. `Button` defaults `type="button"`, allows `type="submit"` override, forwards `ref`, `aria-expanded`, `data-state`, and `onClick` (Review Focus #1).
2. `IconButton` forwards `ref`, `aria-pressed`, `onClick`, supports `active` + `tone="primary" | "gold"`, and defaults `type="button"` (Review Focus #1).
3. `Card` renders semantic `as="section"` / `as="article"` elements with custom `className` preserved.
4. `EmptyState` renders icon, title, description, and optional action button.
5. `VariantArtwork` applies explicit `width`/`height` from `size` (default `40`) and does NOT emit the legacy `.variant-artwork` global class.
6. `ModalDialog` closes via its `<Dialog.CloseTrigger asChild><IconButton /></Dialog.CloseTrigger>` button when clicked (`onOpenChange(false)` called).

- [ ] **Step 4: Run test to verify it fails**

Run: `cd web && pnpm test src/ui/ui.test.tsx`
Expected: FAIL because `Button`, `IconButton`, `Card`, `EmptyState` do not exist yet and `VariantArtwork` still emits `.variant-artwork`.

- [ ] **Step 5: Implement `Button`, `IconButton`, `Card`, and `EmptyState`**

- `Button.tsx` + `Button.module.css`: implement `buttonVariants` with `cva` matching Paper & Ink tokens for all 5 variants (`primary`, `secondary`, `subtle`, `ghost`, `link`), 4 sizes (`xs`, `sm`, `md`, `lg`), `align` (`center`, `between`), `pill`, `fullWidth`, and disabled/hover/active transitions.
- `IconButton.tsx` + `IconButton.module.css`: implement `iconButtonVariants` with `cva` (`shape`, `size`, `tone`, `active`, plus `compoundVariants` for active `primary` and active `gold` states).
- `Card.tsx` + `Card.module.css`: implement display-agnostic `cardVariants` (`padding: none | sm | md | lg`, `interactive`) and polymorphic `div | section | article` rendering.
- `EmptyState.tsx` + `EmptyState.module.css`: compose `<Card>` with centered icon tile, title, description, and optional action slot.

- [ ] **Step 6: Migrate `Badge`, `VariantArtwork`, `SubpageLayout`, `ThemeToggleButton`, `BookmarkButton`, `CopySeedButton`, and `ModalDialog`**

- `Badge.tsx` + `Badge.module.css`: switch to `cva`.
- `VariantArtwork.tsx`: add `size = 40` and `className`, set `width={size} height={size}` and `style={{ display: 'block', flexShrink: 0 }}`, remove `className="variant-artwork"`.
- `SubpageLayout.tsx` + `SubpageLayout.module.css`: move `.subpage-*` rules into `SubpageLayout.module.css` consuming `--page-max-width`, `--page-gutter`, `--header-pad-top`, `--header-height` from `tokens.css`; replace back button with `<Button variant="secondary" size="sm" onClick={onBack}>`.
- `ThemeToggleButton.tsx`: replace `<button className="round-icon-btn">` with `<IconButton shape="round" size="md" tone="neutral" ... />`.
- `BookmarkButton.tsx` + `BookmarkButton.module.css`: compose `<IconButton shape="round" size="md" tone="gold" active={bookmarked} />` for `'round'`, `<IconButton shape="square" size="sm" tone={bookmarked ? 'gold' : 'subtle'} active={bookmarked} />` for `'square'`, and `<Button variant="subtle" size="md" fullWidth className={clsx(styles.wide, bookmarked && styles.wideActive)} />` for `'wide'`.
- `CopySeedButton.tsx` + `CopySeedButton.module.css`: use `cva` for `appearance: 'chip' | 'subtle' | 'icon'` and `copied: boolean`.
- `ModalDialog.tsx` + `ModalDialog.module.css`: replace `<Dialog.CloseTrigger className="icon-btn ...">` with `<Dialog.CloseTrigger asChild><IconButton shape="square" size="sm" tone="neutral" aria-label="关闭"><X size={16} /></IconButton></Dialog.CloseTrigger>`.

- [ ] **Step 7: Run tests, lint, and format check**

Run: `cd web && pnpm test src/ui/ && pnpm lint && pnpm format:check`
Expected: All `src/ui/` tests pass (including `ui.test.tsx` and `ThemeToggleButton.test.tsx`), 0 lint/format issues.

- [ ] **Step 8: Commit**

```bash
git add web/package.json web/pnpm-lock.yaml web/src/styles/tokens.css web/src/ui/
git commit -m "feat(web): add shared tokens, cva atomic UI primitives, and compose ui components"
```

---

### Task 2: Ark UI Composite Primitives (`Popover`, `SegmentedControl`, `Progress`)

**Files:**
- Create: `web/src/ui/Popover.tsx`, `web/src/ui/Popover.module.css`
- Create: `web/src/ui/SegmentedControl.tsx`, `web/src/ui/SegmentedControl.module.css`
- Create: `web/src/ui/Progress.tsx`, `web/src/ui/Progress.module.css`
- Test: `web/src/ui/ui.test.tsx`

**Interfaces:**
- Consumes: `cva`, `@ark-ui/react/popover`, `@ark-ui/react/portal`, `@ark-ui/react/segment-group`, `@ark-ui/react/progress`, `Button`/`IconButton` (tested as `asChild` triggers).
- Produces:
  - `Popover`, `PopoverTitle`, `PopoverDescription` (`web/src/ui/Popover.tsx`):
    ```ts
    export type PopoverPlacement = 'bottom-start' | 'bottom-end' | 'bottom' | 'top';
    export interface PopoverProps {
      open: boolean;
      onOpenChange: (open: boolean) => void;
      trigger: ReactElement;
      ariaLabel: string;
      placement?: PopoverPlacement;
      gutter?: number;
      contentClassName?: string;
      children: ReactNode;
    }
    ```
    Wraps `ArkPopover.Root` (`lazyMount unmountOnExit`), `ArkPopover.Trigger asChild`, `Portal`, `ArkPopover.Positioner`, `ArkPopover.Content`, `ArkPopover.Arrow`, `ArkPopover.ArrowTip`. Re-exports `ArkPopover.Title` as `PopoverTitle` and `ArkPopover.Description` as `PopoverDescription`.
  - `SegmentedControl` (`web/src/ui/SegmentedControl.tsx`):
    ```ts
    export interface SegmentedOption<T extends string> {
      value: T;
      label: ReactNode;
    }
    export interface SegmentedControlProps<T extends string> {
      options: readonly SegmentedOption<T>[];
      value: T;
      onChange: (value: T) => void;
      ariaLabel: string;
      appearance?: 'pill' | 'surface';
      className?: string;
    }
    ```
    Wraps `SegmentGroup.Root` (`role="radiogroup"`), `SegmentGroup.Item`, `SegmentGroup.ItemHiddenInput`, `SegmentGroup.ItemText`. Guards `onValueChange` so `null` or unchanged values never invoke `onChange`.
  - `Progress` (`web/src/ui/Progress.tsx`):
    ```ts
    export type ProgressTone = 'primary' | 'jade' | 'gold';
    export interface ProgressProps {
      variant: 'linear' | 'ring';
      value: number;
      max?: number;
      tone?: ProgressTone;
      size?: number;
      thickness?: number;
      ariaLabel: string;
      className?: string;
    }
    ```
    Clamps `safeMax = Math.max(1, max)` and `safeValue = Math.max(0, Math.min(safeMax, value))`. Renders `ArkProgress.Track` + `ArkProgress.Range` (`variant="linear"`) or `ArkProgress.Circle` + `ArkProgress.CircleTrack` + `ArkProgress.CircleRange` (`variant="ring"`, passing `--size` and `--thickness` CSS variables) with explicit `aria-label={ariaLabel}` on the `role="progressbar"` element.

- [ ] **Step 1: Write failing tests for `Popover`, `SegmentedControl`, and `Progress` in `web/src/ui/ui.test.tsx`**

Add tests asserting:
1. `Popover` opens/closes via `<IconButton>` passed as `trigger` (proving `asChild` ref/handler forwarding, Review Focus #1), renders `PopoverTitle` and `PopoverDescription` inside the portal, and unmounts content when `open` becomes `false`.
2. `SegmentedControl` exposes `role="radiogroup"` with `ariaLabel`, marks active radio checked, calls `onChange` with the clicked inactive option, and does NOT call `onChange` when re-clicking the already-selected option (Review Focus #3).
3. `Progress` (`variant="linear"` and `variant="ring"`) exposes `role="progressbar"` with `aria-label={ariaLabel}`, accurate `aria-valuenow` and `aria-valuemax`, and clamps out-of-range inputs (`value: -5`, `value: 999`, `max: 0`) cleanly to finite bounds without `NaN` (Review Focus #2).

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && pnpm test src/ui/ui.test.tsx`
Expected: FAIL with missing module imports for `Popover`, `SegmentedControl`, and `Progress`.

- [ ] **Step 3: Implement `Popover`, `SegmentedControl`, and `Progress`**

- `Popover.tsx` + `Popover.module.css`: positioned Paper & Ink popover shell with subtle enter animation, arrow styling (`--arrow-size: 9px; --arrow-background: var(--bg-surface)`), and `z-index: 45`.
- `SegmentedControl.tsx` + `SegmentedControl.module.css`: `cva` item variants for `'pill'` (Archive filter pills) and `'surface'` (Academy tier filter pills) with `[data-state='checked']` active highlight.
- `Progress.tsx` + `Progress.module.css`: `cva` tone variants (`primary`, `jade`, `gold`) for linear range fill and circular stroke (`stroke-linecap: round`).

- [ ] **Step 4: Run tests, lint, and format check**

Run: `cd web && pnpm test src/ui/ && pnpm lint && pnpm format:check`
Expected: All `src/ui/` tests pass, 0 lint/format issues.

- [ ] **Step 5: Commit**

```bash
git add web/src/ui/Popover.tsx web/src/ui/Popover.module.css web/src/ui/SegmentedControl.tsx web/src/ui/SegmentedControl.module.css web/src/ui/Progress.tsx web/src/ui/Progress.module.css web/src/ui/ui.test.tsx
git commit -m "feat(web): add Ark UI Popover, SegmentedControl, and Progress primitives"
```

---

### Task 3: `SudokuBoard` Hero/Hover Mode & Migrate `HomeView`, `ModesView`, and `Play`

**Files:**
- Modify: `web/src/ui/SudokuBoard/SudokuBoard.tsx`, `web/src/ui/SudokuBoard/SudokuBoard.module.css`
- Test: `web/src/ui/SudokuBoard/SudokuBoard.test.tsx`
- Modify: `web/src/features/home/HomeView.tsx`, `web/src/features/home/HomeView.module.css`
- Modify: `web/src/features/modes/components/VariantBoardPreview.tsx`, `web/src/features/modes/ModesView.tsx`, `web/src/features/modes/ModesView.module.css`
- Modify: `web/src/features/play/PlayView.tsx`, `web/src/features/play/components/PlayHeader.tsx`, `web/src/features/play/components/HintHud.tsx`, `web/src/features/play/components/VictoryDialog.tsx`, `web/src/features/play/PlayView.module.css`

**Interfaces:**
- Consumes: `Button`, `IconButton`, `Popover`, `PopoverTitle`, `PopoverDescription`, `VariantArtwork` (`size`), tokens (`--page-*`, `--header-pad-top`, `--bg-veil`, `--shadow-hero-board*`, `--shadow-hint-hud`).
- Produces:
  - `SudokuBoardProps` (`web/src/ui/SudokuBoard/SudokuBoard.tsx`):
    - Replaces boolean `compact?: boolean` with `presentation?: 'play' | 'compact' | 'hero'` (default `'play'`).
    - Adds `hoverSelect?: boolean` (default `false`): enables single delegated `onPointerOver` via `.closest('[data-cell]')` on the frame and keeps pointer events active even when `readOnly` is true.
  - `VariantBoardPreviewProps` (`web/src/features/modes/components/VariantBoardPreview.tsx`): `{ variant: VariantKind; className?: string; }`, using `presentation="compact"` and no hardcoded global class.
  - `HomeView.module.css`, `ModesView.module.css`, `PlayView.module.css`: zero `:global(...)` selectors and zero legacy global component classes.

- [ ] **Step 1: Write failing test for `SudokuBoard` `presentation="hero"` + `hoverSelect` in `web/src/ui/SudokuBoard/SudokuBoard.test.tsx`**

Update existing `compact` test to `presentation="compact"` and add a test verifying (Review Focus #4):
- Rendering `<SudokuBoard presentation="hero" readOnly hoverSelect selectedCell={40} onSelectCell={onSelectCell} ... />` omits `role="grid"` / `role="gridcell"` and sets `aria-hidden="true"`.
- Dispatching `fireEvent.pointerOver` on an inner digit `<span>` inside cell `12` calls `onSelectCell(12)`, and hovering the already-selected cell `40` does NOT redundantly call `onSelectCell`.

- [ ] **Step 2: Run `SudokuBoard.test.tsx` to verify it fails**

Run: `cd web && pnpm test src/ui/SudokuBoard/SudokuBoard.test.tsx`
Expected: FAIL because `presentation` / `hoverSelect` props and `data-cell` attribute do not exist yet.

- [ ] **Step 3: Enhance `SudokuBoard.tsx` and `SudokuBoard.module.css`**

- Replace `compact?: boolean` with `presentation?: 'play' | 'compact' | 'hero'` (default `'play'`) and add `hoverSelect?: boolean` (default `false`).
- Add `data-cell={cell}` on both `readOnly` and interactive `<BoardCell>` root elements.
- When `readOnly && !hoverSelect`, apply `styles.boardFrameReadOnly` (`pointer-events: none`); when `hoverSelect && onSelectCell`, attach a single delegated `onPointerOver` handler on the board frame using `(ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-cell]')`.
- Add `.boardFrameHero` styling in `SudokuBoard.module.css` (width `clamp(320px, 31vw, 430px)` and `min(320px, 84vw)` under `@media (max-width: 820px)`, tilt `-4.5deg`, hover `-1.5deg`, `--shadow-hero-board` / `--shadow-hero-board-hover`, hero cell palette: active `--ink-primary`/`--bg-board`, same-digit `--accent-gold-soft`/`--accent-gold`, peer `--accent-primary-soft`, font size `clamp(15px, 1.35vw, 20px)`).

- [ ] **Step 4: Migrate `HomeView` to reuse `SudokuBoard` hero mode, `Button`, and shared tokens**

- In `HomeView.tsx`:
  - Replace the hand-rolled 9×9 `HeroBoard` DOM with `<SudokuBoard variant="Classic" givens={HERO_GIVENS} values={SAMPLE_CLASSIC_BOARD} notes={EMPTY_HERO_NOTES} selectedCell={activeCell} readOnly hoverSelect presentation="hero" onSelectCell={setActiveCell} />` (where `HERO_GIVENS` zeroes indices `2, 11, 40, 56` so `SudokuBoard` natively renders them in `--ink-user`).
  - Replace primary/secondary CTA `<button>`s with `<Button variant="primary" | "secondary" size="lg" align="between" fullWidth>`.
- In `HomeView.module.css`:
  - Delete duplicated `--page-max-width`, `--page-gutter`, `--header-pad-top` declarations, delete `.heroBoard`/`.heroCell`/`.boxR`/`.boxB`/`.lastC`/`.lastR`/`.userCell`/`.peerCell`/`.sameCell`/`.activeCell`, delete `:global([data-theme='dark']) .heroBoard`, and delete `.btnPrimary`/`.btnSecondary`.

- [ ] **Step 5: Migrate `ModesView` and `VariantBoardPreview`**

- `VariantBoardPreview.tsx`: accept `className?: string`, pass `presentation="compact"` and `className={className}` (remove hardcoded `"variant-board-preview"`).
- `ModesView.tsx`: pass `className={styles.previewBoard}` to `<VariantBoardPreview />`; replace `.primary-btn` with `<Button variant="primary" size="lg" fullWidth>`, `.text-link-btn` with `<Button variant="link">`, and `.seedClearBtn` with `<IconButton shape="square" size="xs" tone="ghost">`.
- `ModesView.module.css`: replace both `:global(.variant-board-preview)` rules with `.previewBoard`, remove replaced button styles.

- [ ] **Step 6: Migrate `PlayView`, `PlayHeader`, `HintHud`, `VictoryDialog`, and `PlayView.module.css`**

- `PlayHeader.tsx`:
  - Replace both inline Ark UI Popovers (Rules & Confirm New Game) with `<Popover>` + `PopoverTitle` / `PopoverDescription`.
  - Replace all `.round-icon-btn` buttons with `<IconButton shape="round" size="md" ...>` (candidate toggle uses `tone="primary" active={allNotesFilled}`).
  - Replace confirm buttons with `<Button variant="ghost" size="xs">` and `<Button variant="primary" size="xs">`.
  - Pass `size={38}` directly to `<VariantArtwork variant={variantMeta.kind} size={38} />`.
- `HintHud.tsx`: replace `.hintApplyBtn` with `<Button variant="primary" size="sm" pill>` and `.hintCloseBtn` with `<IconButton shape="round" size="xs" tone="ghost">`.
- `PlayView.tsx`: replace pause overlay `<button className="primary-btn">` with `<Button variant="primary">`.
- `VictoryDialog.tsx`: replace `.primary-btn` and `.secondary-btn` with `<Button variant="primary">` and `<Button variant="secondary">`.
- `PlayView.module.css`: switch `.loadingVeil` to `background: var(--bg-veil)` and `.hintHud` to `box-shadow: var(--shadow-hint-hud)`; delete all moved popover/button rules and all `:global(...)` selectors.

- [ ] **Step 7: Run tests, lint, and format check**

Run: `cd web && pnpm test src/ui/SudokuBoard/ src/features/home/ src/features/modes/ src/features/play/ && pnpm lint && pnpm format:check`
Expected: All tests pass, 0 lint/format errors.

- [ ] **Step 8: Commit**

```bash
git add web/src/ui/SudokuBoard/ web/src/features/home/ web/src/features/modes/ web/src/features/play/
git commit -m "refactor(web): reuse SudokuBoard in HomeView and adopt UI primitives in Modes and Play"
```

---

### Task 4: Migrate `ArchiveView`, `RecordsView`, `Academy` (Fix ARIA `Tabs`) & Purge `base.css` Component Classes

**Files:**
- Modify: `web/src/features/archive/ArchiveView.tsx`, `web/src/features/archive/ArchiveView.module.css`
- Modify: `web/src/features/records/RecordsView.tsx`, `web/src/features/records/RecordsView.module.css`
- Modify: `web/src/features/academy/AcademyHubView.tsx`, `web/src/features/academy/LessonDetailView.tsx`, `web/src/features/academy/components/LessonPlayer.tsx`, `web/src/features/academy/components/PracticeDrill.tsx`, `web/src/features/academy/AcademyView.module.css`
- Test: `web/src/features/academy/AcademyView.test.tsx`
- Modify: `web/src/styles/base.css`

**Interfaces:**
- Consumes: `Button`, `IconButton`, `Card`, `cardVariants`, `EmptyState`, `SegmentedControl`, `Progress`, `VariantArtwork` (`size`).
- Produces:
  - Clean `web/src/styles/base.css` containing ONLY reset, theme-switching guard, `::view-transition*` rules, `html/body`, form font inheritance, `button { cursor: pointer; }`, and `.app-shell`.
  - Zero `:global(` occurrences across `web/src/`.
  - Valid WAI-ARIA `radiogroup`/`progressbar` in `AcademyHubView` and `tablist`/`tab`/`tabpanel` in `LessonDetailView`.

- [ ] **Step 1: Write failing ARIA assertions in `web/src/features/academy/AcademyView.test.tsx`**

Extend `AcademyView.test.tsx` to assert (Review Focus #5):
1. In `AcademyHubView`: `screen.getByRole('radiogroup', { name: '按阶段筛选' })` exists, `screen.queryAllByRole('tab')` has length `0`, clicking a tier option (e.g. `变体`) filters visible sections cleanly, and `screen.getByRole('progressbar', { name: /已完成/ })` exists with `aria-valuemax` equal to `ACADEMY_LESSONS.length`.
2. In `LessonDetailView`: initial render exposes `screen.getByRole('tabpanel', { name: /图解/ })`; clicking `screen.getByRole('tab', { name: /练习/ })` switches to `screen.getByRole('tabpanel', { name: /练习/ })` and unmounts the demo tabpanel; navigating to the next lesson resets back to `screen.getByRole('tabpanel', { name: /图解/ })`.

- [ ] **Step 2: Run `AcademyView.test.tsx` to verify the new ARIA assertions fail**

Run: `cd web && pnpm test src/features/academy/AcademyView.test.tsx`
Expected: FAIL because `AcademyHubView` still renders `Tabs` without `Tabs.Content` and `LessonDetailView` has no `role="tabpanel"`.

- [ ] **Step 3: Migrate `ArchiveView` and `ArchiveView.module.css`**

- `ArchiveView.tsx`:
  - Replace both `RadioGroup` filter bars in `HistoryTab` with `<SegmentedControl appearance="pill" ... />`.
  - Replace both `.emptyCard` blocks with `<EmptyState ... />` (passing `<Button variant="secondary">` for the reset filter action).
  - Replace `.bookmarkCard`, `.filterBar`, and `.historyList` containers with `<Card as="article">`, `<Card padding="sm">`, and `<Card padding="none">`.
  - Replace `.removeBtn` with `<IconButton shape="square" size="sm" tone="danger" ... />`, `.playActionBtn` with `<Button variant="primary" size="sm">`, and `.replayBtn` with `<Button variant="subtle" size="sm">`.
  - Pass `size={44}` / `size={38}` to `<VariantArtwork />`.
- `ArchiveView.module.css`: delete duplicated card, empty state, filter pill, remove/replay button, and `:global(.variant-artwork)` rules.

- [ ] **Step 4: Migrate `RecordsView` and `RecordsView.module.css`**

- `RecordsView.tsx`:
  - Delete hand-rolled `ProgressRing` function; render `<Progress variant="ring" value={conqueredSlots} max={20} tone="primary" ariaLabel={`模式征服 ${conqueredSlots} / 20`} />` and `<Progress variant="ring" value={masteredLessons} max={ACADEMY_LESSON_COUNT} tone="jade" ariaLabel={`技巧掌握 ${masteredLessons} / ${ACADEMY_LESSON_COUNT}`} />`.
  - Use `<Card>` for KPI/stamp/matrix cards and `clsx(cardVariants({ padding: 'md', interactive: true }), styles.ringCard, styles.interactiveCard)` for the clickable Academy mastery `<button>`.
  - Pass `size={40}` to `<VariantArtwork variant={v.kind} size={40} />`.
- `RecordsView.module.css`: delete duplicated `.card`, `.ring`, and `:global(.variant-artwork)` rules.

- [ ] **Step 5: Migrate `AcademyHubView`, `LessonDetailView`, `LessonPlayer`, `PracticeDrill`, and `AcademyView.module.css`**

- `AcademyHubView.tsx`:
  - Replace `Tabs` tier filter with `<SegmentedControl appearance="surface" ariaLabel="按阶段筛选" value={filterTier} onChange={setFilterTier} options={tierOptions} />`.
  - Replace hand-rolled `.progressTrack`/`.progressFill` with `<Progress variant="linear" value={completedSet.size} max={ACADEMY_LESSONS.length} tone="jade" ariaLabel={`已完成 ${completedSet.size} / ${ACADEMY_LESSONS.length}`} />`.
  - Use `cardVariants({ padding: 'none', interactive: true })` on `.lessonCard` buttons.
- `LessonDetailView.tsx`:
  - Move `<Tabs.Root value={modeTab} lazyMount unmountOnExit activationMode="manual" className={styles.lessonTabsRoot} onValueChange={...}>` to wrap `<SubpageLayout>`, placing `<Tabs.List>` inside `headerRight` and `<Card padding="lg">` containing `<Tabs.Content value="demo" className={styles.tabPanel}>` (`<LessonPlayer />`) and `<Tabs.Content value="drill" className={styles.tabPanel}>` (`<PracticeDrill />`) inside `<SubpageLayout>` children.
  - Replace prev/next `<button className="secondary-btn" | "primary-btn">` with `<Button variant="secondary">` / `<Button variant="primary">`.
- `LessonPlayer.tsx` & `PracticeDrill.tsx`:
  - Replace `.secondary-btn`, `.primary-btn`, `.icon-btn` with `<Button variant="secondary">`, `<Button variant="primary">`, `<IconButton shape="square" size="sm" tone="neutral">`.
- `AcademyView.module.css`: delete replaced `.progressTrack`/`.progressFill`/`.filterList`/`.filterTrigger` styles; add `.lessonTabsRoot { display: contents; }` and `.tabPanel { outline: none; }`.

- [ ] **Step 6: Purge all legacy component classes from `web/src/styles/base.css`**

Delete `.subpage-shell`, `.subpage-header`, `.subpage-header-left`, `.subpage-header-right`, `.subpage-title`, `.subpage-main`, `.subpage-main--centered`, `.icon-btn`, `.round-icon-btn`, `.text-link-btn`, `.panel-card`, `.primary-btn`, and `.secondary-btn` from `web/src/styles/base.css`, leaving only reset, theme-switching guard, `::view-transition*` rules, `html/body`, form font inheritance, `button { cursor: pointer; }`, and `.app-shell`.

- [ ] **Step 7: Run full verification gate & zero-`:global` / zero-legacy-class audit**

Run:
1. `! grep -rn ":global(" web/src/` — must exit 0 (0 matches).
2. `! grep -rn -E "primary-btn|secondary-btn|icon-btn|round-icon-btn|text-link-btn|panel-card|subpage-" web/src/` — must exit 0 (0 matches).
3. `cd web && pnpm lint && pnpm format:check && pnpm test && pnpm build` — 0 warnings/errors, all tests pass, clean production build.

- [ ] **Step 8: Commit**

```bash
git add web/src/features/archive/ web/src/features/records/ web/src/features/academy/ web/src/styles/base.css
git commit -m "refactor(web): adopt UI primitives in Archive, Records, Academy and purge base.css components"
```
