#!/usr/bin/env bash
# Cross-compiles `crates/sudoku-ffi` into Android `.so` binaries across arm64-v8a,
# armeabi-v7a, and x86_64 via `cargo-ndk` (using `--profile release-android`) AND
# regenerates strongly-typed Kotlin UniFFI bindings into `:core:engine`.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
JNI_OUT_DIR="${REPO_ROOT}/android/core/engine/src/main/jniLibs"
KT_OUT_DIR="${REPO_ROOT}/android/core/engine/src/main/kotlin"

# Resolve ANDROID_NDK_HOME automatically from standard macOS/Linux SDK locations when unset.
if [[ -z "${ANDROID_NDK_HOME:-}" ]]; then
  SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
  if [[ -d "${SDK_ROOT}/ndk" ]]; then
    LATEST_NDK="$(ls -1 "${SDK_ROOT}/ndk" | sort -V | tail -n 1)"
    if [[ -n "${LATEST_NDK}" ]]; then
      export ANDROID_NDK_HOME="${SDK_ROOT}/ndk/${LATEST_NDK}"
    fi
  fi
fi

if [[ -z "${ANDROID_NDK_HOME:-}" || ! -d "${ANDROID_NDK_HOME}" ]]; then
  echo "Error: ANDROID_NDK_HOME is not set and could not be auto-detected." >&2
  exit 1
fi

mkdir -p "${JNI_OUT_DIR}" "${KT_OUT_DIR}"

cd "${REPO_ROOT}"

echo "1/3 Building host sudoku-ffi library for UniFFI metadata extraction..."
cargo build -p sudoku-ffi

if [[ "$(uname -s)" == "Darwin" ]]; then
  HOST_LIB="${REPO_ROOT}/target/debug/libsudoku_ffi.dylib"
else
  HOST_LIB="${REPO_ROOT}/target/debug/libsudoku_ffi.so"
fi

echo "2/3 Generating strongly-typed Kotlin UniFFI bindings..."
cargo run -p sudoku-ffi --features bindgen-cli --bin uniffi-bindgen -- \
  generate \
  --library "${HOST_LIB}" \
  --language kotlin \
  --no-format \
  --out-dir "${KT_OUT_DIR}"

echo "3/3 Cross-compiling libsudoku_ffi.so for arm64-v8a, armeabi-v7a, x86_64 using NDK: ${ANDROID_NDK_HOME}"
cargo ndk \
  --platform 26 \
  -t arm64-v8a \
  -t armeabi-v7a \
  -t x86_64 \
  -o "${JNI_OUT_DIR}" \
  build --profile release-android -p sudoku-ffi

echo "UniFFI Kotlin bindings & native libraries generated cleanly."
