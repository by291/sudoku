# NineGrid · 九格

An offline-first, cross-platform multi-variant Sudoku platform and interactive Techniques Academy powered by a shared **Rust** core engine (`sudoku-core`), shipping as both a **Web** SPA (`WebAssembly`) and a native **Android** app (`Jetpack Compose` + `UniFFI`).

## Highlights

- **Shared Rust Engine (`crates/`)**: Platform-agnostic solver, L1–L3 logical deduction engine, hybrid difficulty grader, stateless two-stage hint engine, deterministic `u64` generators, and Daily Challenge scheduler — byte-identical puzzles per `(variant, difficulty, seed)` across Web and Android.
- **5 Variants × 4 Calibrated Tiers**: Classic, Diagonal (X-Sudoku), Killer (0-given Medium/Hard/Expert), Jigsaw (Irregular), and Anti-Knight across Easy, Medium, Hard, and Expert with strict unique-solution (`count_solutions(2) == 1`) enforcement.
- **Web Client (`web/`)**: React 19 (React Compiler), TypeScript 7, Vite 8 (Rolldown), React Router 8, Zustand + Zundo, Zod, Ark UI, CSS Modules + CVA, and a non-blocking Comlink WASM Web Worker.
- **Android Client (`android/`)**: Native Kotlin + Jetpack Compose (Material 3, Navigation 3 with Predictive Back, Hilt, Room v2, DataStore, custom Canvas board renderer) linked to `sudoku-ffi` via Mozilla UniFFI.
- **23-Lesson Techniques Academy (`shared/academy/lessons.json`)**: Interactive step-by-step walkthroughs and practice drills spanning Beginner → Master + Variant Specialization, mathematically verified against the compiled Rust solver.

## Repository Layout

```text
sudoku/
├── crates/
│   ├── sudoku-core/      # Platform-agnostic Sudoku engine (solver, grader, hints, generator, daily)
│   ├── sudoku-wasm/      # Zero-unsafe wasm-bindgen + tsify WebAssembly adapter
│   └── sudoku-ffi/       # Strongly-typed Mozilla UniFFI native bridge for Android
├── shared/
│   └── academy/          # Exported 23-lesson JSON curriculum shared by Web and Android
├── web/                  # React 19 + TypeScript 7 + Vite 8 static SPA
├── android/              # 6-module Jetpack Compose Android client (:app + :core:*)
└── docs/                 # Detailed architecture, platform, feature, and development guides
```

## Quick Start

```bash
# Rust engine tests & lint
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace --release

# Web client (requires pnpm, wasm-bindgen, wasm-opt)
cd web
pnpm install
pnpm run build:wasm
pnpm run dev

# Android client (requires JDK 17+, Android SDK/NDK, cargo-ndk)
./android/scripts/build-rust-ffi.sh
cd android
./gradlew spotlessCheck lintDebug :core:model:test testDebugUnitTest :app:assembleDebug --console=plain
```

## Documentation

| Document | Description |
|---|---|
| [System Architecture](docs/architecture.md) | Monorepo topology, cross-platform determinism contracts, Daily Challenge parity, and Paper & Ink design tokens |
| [Rust Engine, WASM & UniFFI](docs/rust-engine.md) | Crate layout, Cargo profiles, constraint model summary, and WASM / UniFFI platform adapters |
| [Core Algorithms](docs/algorithms.md) | Bitmask MRV solver, L1–L3 deduction rules, hybrid difficulty grading, stateless hints, and deterministic generators |
| [Web Client](docs/web-client.md) | 4-layer architecture, URL-driven Play routing, Zustand v3 persistence, Comlink worker, UI primitives, and bundle splitting |
| [Android Client](docs/android-client.md) | 6-module Gradle setup, UniFFI concurrency, Room v2 & DataStore, Zen Play architecture, and custom Canvas `SudokuBoard` |
| [Features & Techniques Academy](docs/features-and-academy.md) | Variant rules, gameplay features, Match Archive, Personal Records, and the 23-lesson Academy curriculum |
| [Development & Verification](docs/development.md) | Prerequisites, build scripts, native cross-compilation, and quality gates |
