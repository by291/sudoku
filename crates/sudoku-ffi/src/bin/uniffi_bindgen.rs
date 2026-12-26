//! Host-side UniFFI bindgen CLI binary locked to the exact `uniffi` crate version used by
//! `sudoku-ffi`, generating strongly-typed Kotlin bindings directly from the compiled library.

fn main() {
    uniffi::uniffi_bindgen_main();
}
