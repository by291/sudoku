# NineGrid · 九格 — Multi-Variant Sudoku & Techniques Academy

A client-side multi-variant Sudoku platform powered by a reusable, zero-platform-dependency **Rust** core engine compiled to **WebAssembly** (running off-thread in a Web Worker) and paired with a multi-screen **React + TypeScript + Vite** consumer frontend.

## Highlights

- **Cross-Platform Rust Core (`crates/sudoku-core`)**: Platform-agnostic solver, L1–L3 logical engine, hybrid difficulty grader, stateless placement-oriented hint engine, and deterministic `u64`-seeded generators. Designed so a future Android app can link the exact same crate via UniFFI or JNI with byte-identical puzzles per `(variant, difficulty, seed)`.
- **5 Playable 9×9 Variants × 4 Calibrated Difficulty Tiers**:
  - **Classic** · **Diagonal (X-Sudoku)** · **Killer** (0-given Medium/Hard/Expert) · **Jigsaw (Irregular)** · **Anti-Knight**
  - **Easy / Medium / Hard / Expert** calibrated via hybrid L1–L3 logic tiers + deterministic MRV search metrics, with strict unique-solution (`count_solutions(2) == 1`) enforcement and a pre-verified deterministic fallback bank.
- **Non-Blocking Web Architecture (`crates/sudoku-wasm` + `web/src/services/engine`)**:
  - Compiles directly with `cargo build --target wasm32-unknown-unknown --release` (no external `wasm-pack` / `wasm-bindgen-cli` required).
  - Dedicated Web Worker with rapid-switch cancellation (`worker.terminate()`) and idle prefetch caching for 0ms "New Game" responsiveness.
  - Zero-latency (< 0.1ms) synchronous TypeScript conflict highlights across all 5 variants.
- **Standalone Interactive Techniques Academy (`web/src/features/academy`)**:
  - 14 curated lessons progressing across 4 tiers (Beginner → Intermediate → Advanced → Master), each featuring a 3–5 step interactive visual board walkthrough and a single-step interactive practice drill.
  - All 28 demo & drill boards are mathematically verified against the real compiled `sudoku_wasm.wasm` binary in automated tests.

## Architecture

```text
sudoku/
├── crates/
│   ├── sudoku-core/src/
│   │   ├── lib.rs              # Curated cross-platform facade (Web WASM & future Android)
│   │   ├── model/              # types.rs, rng.rs (SplitMix64 + Xoshiro256++), constraints.rs
│   │   ├── solver/             # exact.rs (bitmask MRV solver), logic.rs (L1–L3 rules)
│   │   ├── analysis/           # grader.rs (hybrid 4-tier classifier), hint.rs (stateless hints)
│   │   └── generator/          # mod.rs, jigsaw.rs, killer.rs, transform.rs, fallback.rs
│   └── sudoku-wasm/src/
│       ├── lib.rs              # WASM crate entrypoint
│       ├── abi.rs              # Isolated unsafe linear-memory alloc/dealloc & C exports
│       └── dispatch.rs         # Pure-Rust JSON request/response dispatch & unit tests
└── web/src/
    ├── app/                    # App shell, TopNav, theme persistence
    ├── shared/                 # Domain DTOs, variant metadata, sync conflict rules, SudokuBoard, tokens/base CSS
    ├── services/engine/        # WASM loader, Web Worker, cancellable prefetching EngineClient
    └── features/
        ├── play/               # PlayView, VariantSelector, ControlPanel, reducer, Daily seed, localStorage
        └── academy/            # AcademyView, LessonPlayer, PracticeDrill, 14 validated lessons
```

## Development & Verification

### Prerequisites
- Rust toolchain with `wasm32-unknown-unknown` target (`rustup target add wasm32-unknown-unknown`)
- Node.js 20+ and `pnpm`

### Build & Test Commands

```bash
# 1. Run all Rust core & WASM dispatch tests (including all 20 variant×difficulty slots)
cargo test --workspace --release

# 2. Build WebAssembly binary into web/public/sudoku_wasm.wasm
cd web && pnpm run build:wasm

# 3. Run all TypeScript, UI, and 28-board WASM mathematical validation tests
pnpm test

# 4. Type-check and build production static bundle
pnpm run build

# 5. Start local development server
pnpm run dev
```

## Documentation

- [Design Specification](docs/superpowers/specs/2026-12-25-sudoku-platform-design.md)
- [Implementation Plan](docs/superpowers/plans/2026-12-25-sudoku-platform.md)
