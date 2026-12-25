# NineGrid · 九格 — Multi-Variant Sudoku & Techniques Academy

A client-side multi-variant Sudoku platform powered by a reusable, platform-agnostic **Rust** core engine compiled to **WebAssembly** (`wasm-bindgen` + `Comlink` Web Worker) and paired with a 6-screen **React 19 (React Compiler 1.0) + TypeScript 7 + Vite 8 (Rolldown)** frontend built with `@ark-ui/react`, `react-router`, `zod`, `zustand`, CSS Modules, and **OXC (`oxlint` + `oxfmt`)**.

## Highlights

- **Cross-Platform Rust Core (`crates/sudoku-core`)**: Platform-agnostic solver, L1–L3 logical engine, hybrid difficulty grader, stateless placement-oriented hint engine, and deterministic `u64`-seeded generators powered by `rand` (`default-features = false`) + `rand_xoshiro`. Designed so a future Android client can link the exact same crate via UniFFI or JNI with byte-identical puzzles per `(variant, difficulty, seed)`.
- **5 Playable 9×9 Variants × 4 Calibrated Difficulty Tiers**:
  - **Classic** · **Diagonal (X-Sudoku)** · **Killer** (0-given Medium/Hard/Expert) · **Jigsaw (Irregular)** · **Anti-Knight**
  - **Easy / Medium / Hard / Expert** calibrated via hybrid L1–L3 logic tiers + deterministic MRV search metrics, with strict unique-solution (`count_solutions(2) == 1`) enforcement and a pre-verified deterministic fallback bank.
- **Zero-`unsafe` WASM + Comlink Worker (`crates/sudoku-wasm` + `web/src/services/engine`)**:
  - Compiled via `wasm-bindgen` + `serde-wasm-bindgen` (zero `unsafe` blocks across the entire Rust workspace).
  - Dedicated Comlink Web Worker with rapid-switch worker termination and an 8-slot idle prefetch cache for instant "New Game" starts.
  - Zero-latency (< 0.1ms) synchronous TypeScript conflict highlights across all 5 variants.
- **6-Screen Paper & Ink Frontend (`web/src/`)**:
  - **Home (`#/`)**: Full-bleed main menu paired with a 2D-rotated interactive 9×9 board.
  - **Mode Selector (`#/modes`)**: 5-variant vertical menu, live 9×9 variant board preview, `@ark-ui/react` RadioGroup difficulties, and custom-seed launch.
  - **Zen Play (`#/play`)**: Distraction-free board, tactile 3×3 keypad, `react-hotkeys-hook` keyboard shortcuts, and `@ark-ui/react` Dialog modals.
  - **Techniques Academy (`#/academy`, `#/academy/:lessonId`)**: 14 solver-verified lessons with geometric motif cards, `@ark-ui/react` Tabs & Collapsible drawers, interactive walkthroughs, and practice drills.
  - **Personal Records (`#/records`)**: Visual dual mastery rings, 28-day daily challenge ink-stamp grid, 5×4 conquest tiles, and recent pace bars validated via `zod` + `zustand`.

## Architecture

```text
sudoku/
├── crates/
│   ├── sudoku-core/src/
│   │   ├── lib.rs              # Curated cross-platform facade (Web WASM & future Android)
│   │   ├── model/              # types.rs, rng.rs (rand_xoshiro), constraints.rs
│   │   ├── solver/             # exact.rs (bitmask MRV solver), logic.rs (L1–L3 rules)
│   │   ├── analysis/           # grader.rs (hybrid 4-tier classifier), hint.rs (stateless hints)
│   │   └── generator/          # mod.rs, jigsaw.rs, killer.rs, transform.rs, fallback.rs
│   └── sudoku-wasm/src/
│       ├── lib.rs              # Zero-unsafe #[wasm_bindgen] + serde-wasm-bindgen exports
│       └── dispatch.rs         # Pure-Rust validated request/response dispatch & native unit tests
└── web/src/
    ├── styles/                 # Global tokens.css & base.css
    ├── app/                    # App.tsx (react-router HashRouter + lazy routes), store.ts (Zustand persist)
    ├── lib/                    # Pure Sudoku DTO types, variant metadata, and sync conflict rules
    ├── ui/                     # Cross-feature UI primitives (SudokuBoard, ThemeToggleButton, VariantArtwork)
    ├── services/engine/        # Generated wasm-bindgen pkg/, Comlink worker, cancellable EngineClient
    └── features/
        ├── home/               # Full-bleed HomeView + CSS Module
        ├── modes/              # ModesView (Ark UI RadioGroup) + VariantBoardPreview + CSS Module
        ├── play/               # PlayView (react-hotkeys-hook + Ark UI Dialog), ModalDialog, hintFormatter, Zod storage
        ├── academy/            # AcademyHubView & LessonDetailView (Ark UI Tabs & Collapsible), 14 validated lessons
        └── records/            # Visual RecordsView (rings, 28-day stamp grid, 5×4 conquest tiles, pace bars)
```

## Development & Verification

### Prerequisites
- Rust toolchain with `wasm32-unknown-unknown` target (`rustup target add wasm32-unknown-unknown`)
- `wasm-bindgen` CLI matching `crates/sudoku-wasm/Cargo.toml` (e.g. `brew install wasm-bindgen`)
- Node.js 22+ and `pnpm`

### Build & Test Commands

```bash
# 1. Run all Rust core & WASM dispatch tests (including all 20 variant×difficulty slots)
cargo test --workspace --release

# 2. Build WebAssembly bindings into web/src/services/engine/pkg/
cd web && pnpm run build:wasm

# 3. Lint and verify formatting with OXC (oxlint + oxfmt)
pnpm run lint && pnpm run format:check

# 4. Run all TypeScript, UI, and 28-board WASM mathematical validation tests (Vitest 5)
pnpm test

# 5. Type-check with TypeScript 7 and build production bundle with Vite 8 (Rolldown)
pnpm run build

# 6. Start local development server
pnpm run dev
```

## Documentation

- [Design Specification](docs/superpowers/specs/2026-12-25-sudoku-platform-design.md)
- [Implementation Plan](docs/superpowers/plans/2026-12-25-sudoku-platform.md)
