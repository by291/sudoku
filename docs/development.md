# Development, Build & Verification Guide

This guide covers prerequisites, cross-compilation workflows, and full verification gates across the Rust workspace, Web client, and Android client.

---

## Prerequisites

### Common (Rust Engine)
- **Rust toolchain** (Edition 2024 support, e.g. `rustc 1.85+` / latest stable)

### Web Client (`web/`)
- **Node.js 22+** and **pnpm**
- Rust WASM target: `rustup target add wasm32-unknown-unknown`
- **`wasm-bindgen` CLI** matching `crates/sudoku-wasm/Cargo.toml`
- **`wasm-opt`** (from Binaryen, e.g. `brew install binaryen`) for `-Oz` size optimization

### Android Client (`android/`)
- **JDK 17+**
- **Android SDK** (`compileSdk 37.1` / `targetSdk 35`) & **Android NDK** (`ANDROID_NDK_HOME` or standard SDK `ndk/` auto-detected by `build-rust-ffi.sh`)
- **`cargo-ndk`** (`cargo install cargo-ndk`)
- Rust Android targets:
  ```bash
  rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
  ```

---

## 1. Rust Workspace Commands

Run from the repository root:

```bash
# Run strict Clippy lint gate across all crates and test targets
cargo clippy --workspace --all-targets -- -D warnings

# Run all Rust unit tests (fast debug build)
cargo test --workspace

# Run full release verification (recommended for all 20 variant×difficulty generator slots)
cargo test --workspace --release
```

---

## 2. Web Client Commands (`web/`)

Run inside `web/` (after installing dependencies with `pnpm install`):

```bash
# Rebuild WebAssembly bindings & optimize binary into src/services/engine/pkg/
pnpm run build:wasm

# Export the 23 Academy lessons into ../shared/academy/lessons.json
pnpm run export:academy

# Start Vite dev server
pnpm run dev

# Lint and check formatting via OXC (oxlint + oxfmt)
pnpm run lint
pnpm run format:check

# Auto-fix formatting when needed
pnpm run format

# Run all Vitest unit, component, WASM contract, and 46-board Academy tests
pnpm test

# Full TypeScript check + production Vite 8 (Rolldown) bundle
pnpm run build
```

---

## 3. Android Client Commands (`android/`)

### Rebuild Rust UniFFI Bindings & Native `.so` Libraries
Whenever `crates/sudoku-core` or `crates/sudoku-ffi` changes, regenerate Kotlin UniFFI bindings and cross-compile `libsudoku_ffi.so` for `arm64-v8a`, `armeabi-v7a`, and `x86_64`:

```bash
./android/scripts/build-rust-ffi.sh
```

This script writes:
- Generated Kotlin bindings → `android/core/engine/src/main/kotlin/uniffi/sudoku_ffi/sudoku_ffi.kt`
- Compiled `.so` binaries → `android/core/engine/src/main/jniLibs/{arm64-v8a,armeabi-v7a,x86_64}/libsudoku_ffi.so`

### Gradle Formatting, Lint, Testing & Build
Run inside `android/`:

```bash
# Apply and verify Spotless (ktlint + Compose Rules) formatting
./gradlew spotlessApply spotlessCheck --console=plain

# Full verification gate: Spotless, Android Lint, JVM model & unit tests, Debug APK assembly
./gradlew spotlessCheck lintDebug :core:model:test testDebugUnitTest :app:assembleDebug --console=plain

# Install Debug APK onto a connected device or running AVD emulator
./gradlew :app:installDebug --console=plain
```

> **Note**: `SyncAcademyAssetsTask` runs automatically during `:app` resource/asset builds and copies `shared/academy/lessons.json` into generated APK assets (`academy_lessons.json`). No manual file copy is required after running `pnpm run export:academy`.

---

## Quality Gates Summary

| Layer | Formatting & Lint | Automated Tests | Build Artifact |
|---|---|---|---|
| **Rust** | `cargo clippy --workspace --all-targets -- -D warnings` | `cargo test --workspace --release` (core, WASM dispatch, UniFFI round-trips, daily golden vectors) | `sudoku_wasm_bg.wasm` + `libsudoku_ffi.so` |
| **Web** | `oxlint` + `oxfmt --check .` + `tsc -b` | `vitest run` (stores, Play reducer/clock, UI components, `wasmContract.test.ts`, 46-board `lessons.validation.test.ts`) | `web/dist/` static SPA |
| **Android** | `spotlessCheck` (`ktlint` + Compose Rules) + `lintDebug` (`abortOnError = true`) | `:core:model:test` + `testDebugUnitTest` (geometry, daily golden vectors, Room/FakeDao repositories, `GameReducer`, ViewModels, `PaperInkContrastTest`, Academy JSON integrity) | `android/app/build/outputs/apk/debug/app-debug.apk` |
