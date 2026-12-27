# System Architecture & Cross-Platform Contracts

NineGrid (`九格`) is an offline-first, multi-variant Sudoku platform and interactive Techniques Academy spanning three layers inside a single monorepo:

1. **Shared Rust Engine (`crates/`)**: Platform-agnostic solver, hybrid difficulty grader, stateless hint engine, deterministic generators, and daily challenge scheduler compiled to **WebAssembly** (`sudoku-wasm`) and **Android Native via UniFFI** (`sudoku-ffi`).
2. **Web Client (`web/`)**: Static single-page application built with React 19, TypeScript 7, Vite 8, Zustand, Zod, Ark UI, and a Comlink Web Worker.
3. **Android Client (`android/`)**: Native Jetpack Compose application built with Material 3, Navigation 3, Hilt, Room, DataStore, and a custom Canvas board renderer.
4. **Shared Academy Curriculum (`shared/academy/lessons.json`)**: Deterministic JSON asset exported from solver-verified TypeScript lesson definitions and packaged into Android APK assets at build time.

---

## High-Level System Topology

```mermaid
flowchart LR
    subgraph Rust["Rust Workspace (crates/)"]
        Core["sudoku-core\n(Model, Solver, Grader,\nHints, Generator, Daily)"]
        Wasm["sudoku-wasm\n(wasm-bindgen + tsify)"]
        Ffi["sudoku-ffi\n(Mozilla UniFFI)"]
        Core --> Wasm
        Core --> Ffi
    end

    subgraph Shared["Shared Curriculum (shared/)"]
        Json["shared/academy/lessons.json\n(23 verified lessons / 46 boards)"]
    end

    subgraph Web["Web Client (web/)"]
        Worker["Comlink Web Worker\n(EngineClient + 8-slot prefetch)"]
        WebUI["React 19 + Zustand v3\n+ Ark UI + CSS Modules"]
        Wasm --> Worker --> WebUI
        WebUI -. "export:academy" .-> Json
    end

    subgraph Android["Android Client (android/)"]
        EngineMod[":core:engine\n(RustSudokuEngine + UniFFI)"]
        DataMod[":core:data\n(Room v2 + DataStore)"]
        AppUI[":app + :core:ui\n(Compose + Nav3 + Canvas Board)"]
        Ffi --> EngineMod --> AppUI
        DataMod --> AppUI
        Json -. "SyncAcademyAssetsTask" .-> AppUI
    end
```

---

## Core Architectural Principles

### Strict Platform Separation
- `crates/sudoku-core` contains **zero** browser, Android, wall-clock, or OS-randomness dependencies (`no wasm-bindgen`, `no js-sys`, `no web-sys`, no `Instant::now()`).
- Neither Web nor Android re-implements puzzle generation, uniqueness checking, or difficulty grading in TypeScript or Kotlin. Only synchronous, sub-millisecond UI helpers (peer lookup, conflict detection, candidate mask calculation, and hint copy formatting) live in client libraries (`web/src/lib/` and `:core:model`).

### Offline-First & Zero Telemetry
- Both clients run 100% locally with no backend API, user accounts, cloud sync, analytics, or network permissions.
- Puzzles are identified and shared purely by `(variant, difficulty, seed)` tuples, enabling offline challenge sharing and exact cross-platform replay.

### Anti-Goals
- Never ship puzzles with zero or multiple solutions (`count_solutions(2) == 1` is strictly enforced).
- Never block the Web main thread or Android UI thread during generation, solving, or persistence I/O.
- Never override the handcrafted Paper & Ink palette with Android Material You Dynamic Color, which degrades semantic ink contrast (indigo user entries, vermilion conflicts, jade targets, gold daily highlights).
- Never duplicate legacy compatibility shims once a clean schema revision is adopted.

---

## Cross-Platform Determinism Contracts

### 1. Deterministic `u64` Puzzle Generation
Every puzzle is generated purely from `(variant: VariantKind, difficulty: Difficulty, seed: u64)` using `SplitMix64` seeding into `Xoshiro256++` (`rand_xoshiro`) with fixed deterministic attempt budgets and no wall-clock timeouts. Given the same `(variant, difficulty, seed)`, Web (`wasm32-unknown-unknown`) and Android (`arm64-v8a`, `armeabi-v7a`, `x86_64`) produce byte-identical givens, solutions, Jigsaw regions, Killer cages, and difficulty reports.

To stay lossless across JavaScript IEEE-754 `number`, Rust `u64`, and Kotlin `Long`, user-facing random and daily seeds are constrained to **50-bit positive integers** (`1 ..= 1_125_899_906_842_623`, i.e., `1 ..= 2^50 - 1`).

### 2. Daily Challenge Parity (`daily.rs` ↔ `dailySeed.ts` ↔ `DailySeed.kt`)
Both platforms schedule the exact same Daily Challenge for any ISO calendar date `YYYY-MM-DD`:
- **Featured variant rotation**: 32-bit polynomial hash over the date string characters (`hash = hash.wrapping_mul(31).wrapping_add(ch)`), indexed modulo `DAILY_VARIANT_ORDER = [Classic, Diagonal, Killer, Jigsaw, AntiKnight]`. Daily difficulty is fixed at `Medium`.
- **Deterministic 50-bit seed**: 64-bit FNV-1a hash (`offset = 0xcbf29ce484222325`, `prime = 0x100000001b3`) over `"ninegrid:{YYYY-MM-DD}:{VariantKind}:{Difficulty}"`, masked to 50 bits (`& 0x3_ffff_ffff_ffff`), clamping `0` to `1`.
- **Golden test vectors** verify identical outputs across Rust (`sudoku-core`, `sudoku-ffi`), TypeScript (`web`), and Kotlin (`:core:model`). For example, `"2026-12-26"` always resolves to `(AntiKnight, Medium, 448607352125436)`.

### 3. Wire & Binding Contracts
- **Rust ↔ Web (`sudoku-wasm`)**: All structs and exported functions use strict `camelCase` (`generatePuzzle`, `getHint`, `solvePuzzle`, `computeDailyInfo`) with `tsify::Ts<T>` generating exact TypeScript definitions into `web/src/services/engine/pkg/sudoku_wasm.d.ts`. Compile-time `AssertExact` checks in `web/src/services/engine/wasmContract.test.ts` ensure Zod schemas (`web/src/lib/schemas.ts`) never drift from generated WASM types.
- **Rust ↔ Android (`sudoku-ffi`)**: Strongly typed Mozilla UniFFI records, enums, and `FfiError` variants transfer over UniFFI's binary `RustBuffer` ABI into generated Kotlin bindings (`android/core/engine/src/main/kotlin/uniffi/sudoku_ffi/sudoku_ffi.kt`), eliminating runtime JSON serialization across JNI.

### 4. Single Source of Truth for Techniques Academy
- All 23 Academy lessons (46 demo + drill boards) are authored in TypeScript under `web/src/features/academy/data/` with explicit `variant` and `showAllCandidates` fields (no runtime fallbacks).
- Automated Vitest tests (`lessons.validation.test.ts`) run every single board through real compiled `sudoku_wasm_bg.wasm` (`solvePuzzle`) to verify unique solvability and sound eliminations.
- `pnpm run export:academy` serializes `ACADEMY_LESSONS` deterministically into [`shared/academy/lessons.json`](../shared/academy/lessons.json).
- Android's Gradle `SyncAcademyAssetsTask` copies `shared/academy/lessons.json` into generated APK assets (`academy_lessons.json`), and Android JVM tests verify full deserialization (23 lessons, 5 tiers, 81-cell boards).

---

## Paper & Ink Craft Visual System

Both Web ([`web/src/styles/tokens.css`](../web/src/styles/tokens.css)) and Android ([`PaperInkColors.kt`](../android/core/ui/src/main/kotlin/dev/ninegrid/sudoku/core/ui/theme/PaperInkColors.kt)) share a unified warm-paper Light theme and eye-care deep-ink Dark theme:

| Semantic Token | Light (Warm Paper) | Dark (Eye-Care Ink) | Role |
|---|---|---|---|
| Canvas background | `#F5F0E6` | `#14161A` | Root screen backdrop |
| Elevated surface / Alt | `#FDFAF3` / `#F0E9DB` | `#1C1F25` / `#242830` | Cards, sheets, secondary panels |
| Board paper | `#FFFDF8` | `#191C22` | 9×9 Sudoku grid surface |
| Primary / Secondary ink | `#1E2329` / `#5A6069` | `#EAE4D8` / `#A5ABB6` | Given digits, titles, body copy |
| Indigo (`accentPrimary`) | `#2254A3` | `#6EA8FE` | User digits, focus selection, primary CTAs |
| Gold (`accentGold`) | `#A67416` (Web) / `#7F540A` (Android AA) | `#E0B04F` | Daily Challenge, same-digit highlight, diagonals |
| Crimson (`accentCrimson`) | `#C73E3A` (Web) / `#B02F2C` (Android AA) | `#EF6C68` / `#F38A86` | Conflicts, mistake hints, candidate eliminations |
| Jade (`accentJade`) | `#237A57` (Web) / `#1E6B4C` (Android AA) | `#4EC28F` | Victory stamps, personal bests, hint targets |
| Violet (`accentViolet`) | `#6B48A8` | `#B18EF2` | Anti-Knight peer highlights, weak chain accents |
| Jigsaw palette (9 hues) | 9 low-saturation pastels (~14–15% alpha) | Matching dark-mode pastels (16% alpha) | Irregular Jigsaw region tints |

### Accessibility & Contrast
- Android maintains automated WCAG AA contrast checks in `PaperInkContrastTest` covering light/dark primary, secondary, muted, accent, and container pairs.
- Both platforms use tabular numerals (`font-variant-numeric: tabular-nums` on Web; `TextStyle.tabularMono()` with `fontFeatureSettings = "tnum"` on Android) for timers, scores, and `#seed` labels to prevent layout jitter.
- Both Web ([`web/public/favicon.svg`](../web/public/favicon.svg)) and Android (`ic_launcher_*` adaptive + monochrome drawables) share the identical deep-ink `#1E2329` 3×3 rounded-tile emblem (`#F5F0E6`, `#3B434E`, `#E0A33A`, `#4D7FD1`).
