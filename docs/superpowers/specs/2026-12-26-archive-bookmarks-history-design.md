# Match Archive: Bookmarks & History Design (`对局档案`)

## 1. Intent & Why

NineGrid generates every puzzle deterministically from `(variant, difficulty, seed)` via the Rust WASM engine. Today, completed matches are truncated to 20 lightweight pace bars at the bottom of `RecordsView` without storing seeds, hints used, or abandoned runs, and there is no way to star favorite puzzles or replay past games.

Adding a dedicated **Match Archive (`对局档案`)** screen separates two distinct user intents cleanly:
- **Personal Records (`我的纪录`, `#/records`)** focuses purely on long-term achievements and statistics (mastery rings, 28-day daily challenge footprint, 5×4 conquest matrix).
- **Match Archive (`对局档案`, `#/archive`)** focuses on puzzle curation and replayability: starring memorable puzzles into a **Bookmarks (`收藏夹`)** collection and browsing/filtering/replaying a 100-entry **Match History (`历史记录`)**.

## 2. Approaches Considered

1. **Approach A — Seed-based Bookmarks + Completed & Abandoned History inside `RecordsView` (3 Tabs)**
   - Keeps the Home menu at 3 rows, but overloads `我的纪录` with both aggregate analytics and actionable puzzle lists.
2. **Approach B — Minimalist (Completed-only History, No Bookmark Notes)**
   - Simpler schema, but loses abandoned puzzles if a player accidentally restarts a great seed and gives no way to annotate why a puzzle was bookmarked.
3. **Approach C (Chosen) — Dedicated `#/archive` Screen (`对局档案`) + Seed-based Bookmarks with Optional Note + Completed & Abandoned History**
   - Keeps the Home menu balanced (4 clean rows) while giving `我的纪录` and `对局档案` crisp, single-purpose responsibilities.
   - Bookmarks store puzzle identity (`variant + difficulty + seed`) rather than 81-cell mid-game snapshots, avoiding conceptual overlap with the existing per-variant + Daily Challenge auto-save slots.

## 3. Goals & Non-Goals

**Goals:**
- Bookmark/unbookmark any puzzle in one click from three surfaces: `PlayView` top bar (`#seed` cluster), Victory modal, and History list.
- Support an optional short one-line note per bookmark (editable inline in `ArchiveView`) and automatically track personal `bestSeconds` for bookmarked seeds.
- Expand match history to 100 entries with `seed`, `outcome` (`won` | `abandoned`), `hintsUsed`, `mistakes`, `seconds`, `progressPct`, and `isDaily`.
- Record abandoned games automatically **only** when the player has made real progress (at least one filled non-given cell or candidate note) before overwriting/restarting; never pollute history with untouched empty boards.
- Provide instant replay (`开始挑战` / `重玩`) and seed copy from both Bookmarks and History, plus variant and status filters in History.
- Maintain 100% backward compatibility with existing `localStorage` data via Zod defaults/optionals.

**Non-Goals:**
- Multi-slot mid-game snapshot saving inside Bookmarks (auto-save slots already cover resuming unfinished runs per variant and Daily Challenge).
- Cloud sync or backend storage (client-side `localStorage` remains the source of truth).
- Splitting Bookmarks and History into two separate Home menu links.

## 4. Data Model & Storage (`web/src/features/play/model/`)

### 4.1 `MatchRecord` (`ninegrid_match_history`, cap: 100)
Stored newest-first and validated by `MatchRecordSchema`:
- `id: string` — unique identifier (defaults to `${date}-${variant}-${difficulty}-${seconds}` for legacy rows)
- `date: string` — `YYYY-MM-DD`
- `finishedAt?: number` — epoch milliseconds
- `variant: VariantKind`
- `difficulty: Difficulty`
- `seed?: number` — always populated for new records; optional only for legacy records created before this change
- `outcome: 'won' | 'abandoned'` — defaults to `'won'` for legacy rows
- `seconds: number`
- `mistakes: number`
- `hintsUsed: number` — defaults to `0` for legacy rows
- `progressPct?: number` — `0–100` integer for abandoned runs (`filledNonGivens / totalEmptyGivens`)
- `isDaily: boolean`

### 4.2 `BookmarkedPuzzle` (`ninegrid_bookmarks`)
Stored newest-first and validated by `BookmarkedPuzzleSchema`:
- `key: string` — canonical deduplication key `${variant}:${difficulty}:${seed}`
- `variant: VariantKind`
- `difficulty: Difficulty`
- `seed: number`
- `note: string` — trimmed user note (max 80 chars, default `''`)
- `createdAt: number` — epoch milliseconds
- `bestSeconds: number | null` — seeded from existing `won` history on creation and automatically tightened inside `recordCompletion()` whenever that exact seed is solved faster

### 4.3 Storage Helpers (`storage.ts`)
- `bookmarkKey(variant, difficulty, seed)`
- `loadBookmarks(): BookmarkedPuzzle[]`
- `isPuzzleBookmarked(variant, difficulty, seed): boolean`
- `toggleBookmark(puzzle: { variant; difficulty; seed }): boolean` (returns new bookmarked state)
- `updateBookmarkNote(key: string, note: string): BookmarkedPuzzle[]`
- `removeBookmark(key: string): BookmarkedPuzzle[]`
- `recordCompletion(...)` — extended to accept `seed` and `hintsUsed`, store `outcome: 'won'`, and sync bookmark `bestSeconds`
- `recordAbandonedGame(...)` — records `outcome: 'abandoned'` with `progressPct` when a progressed session is explicitly discarded
- `hasSessionProgress(givens, values, notes): boolean` — pure helper ensuring empty boards are never logged as abandoned

## 5. UI & Navigation Architecture

### 5.1 Home Entry (`web/src/features/home/HomeView.tsx`)
- Add a 4th hairline menu row **`对局档案`** directly above `我的纪录`.
- Right-side metadata displays `{count} 收藏` when bookmarks exist, otherwise a subtle `ArrowRight`.
- Hover/focus preloads the lazy `ArchiveView` chunk (`preloadArchiveView`) for zero-flicker `startTransition` navigation.

### 5.2 Dedicated Screen: `ArchiveView` (`web/src/features/archive/ArchiveView.tsx`, `#/archive`)
- Uses the unified `1140px` `subpage-shell` / `subpage-header` / `subpage-main` layout with `← 首页`, `对局档案`, and `ThemeToggleButton`.
- Powered by `@ark-ui/react/tabs` with two tabs:
  1. **`收藏夹` (`bookmarks`)** — shows count badge, responsive card/row list with `VariantArtwork`, variant + difficulty chip, `#seed` mono pill, personal best badge, inline editable note input (click to edit, Enter/blur to save), and actions (`复制`, `开始挑战`, `取消收藏`).
  2. **`历史记录` (`history`)** — shows count badge, two compact filter strips (Variant: All + 5 variants; Status: All / 已通关 / 未完成 / 每日), and scannable match rows with `VariantArtwork`, badges, `#seed`, time/mistakes/hints or progress %, date, and actions (`★/☆`, `复制`, `重玩`). Legacy rows without a `seed` disable/omit replay and bookmark actions gracefully.

### 5.3 PlayView Integration (`web/src/features/play/PlayView.tsx`)
- **Header left cluster**: Add a circular `☆ / ★` (`Star`) button right next to the `#seed` copy chip. Active state uses amber-gold (`var(--accent-gold)`) with in-hue hover feedback.
- **Victory modal**: Add a compact `☆ 收藏此题` / `★ 已收藏` toggle button so players can bookmark a puzzle right upon completion.
- **Abandonment capture**: When confirming `新开一局` or overwriting a progressed saved normal session with a new/seeded game, call `recordAbandonedGame` before replacing the board.

### 5.4 RecordsView Cleanup (`web/src/features/records/RecordsView.tsx`)
- Remove the old truncated 8-item `近期对局节奏` section so `我的纪录` remains a clean visual stats and conquest ledger.

## 6. Verification Plan
- Unit tests in `storage.test.ts` for bookmark CRUD, deduplication, note trimming, `bestSeconds` auto-sync, 100-entry history cap, abandoned-game progress guard, and legacy schema backward compatibility.
- Component tests in `ArchiveView.test.tsx` for tab switching, inline note editing, history variant/status filtering, bookmark toggling, and replay launch intent.
- Updated tests in `HomeView.test.tsx`, `PlayView.test.tsx`, `RecordsView.test.tsx`, and `App.test.tsx` covering the `#/archive` route and `PlayView` star toggle + abandoned recording.
- Full verification pass: `oxfmt --check`, `oxlint --deny-warnings`, `tsc -b`, `vite build`, and `vitest run`.
