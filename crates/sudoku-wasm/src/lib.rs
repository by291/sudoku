//! `sudoku-wasm`: thin WebAssembly adapter exposing `sudoku-core` over linear-memory JSON ABI.
//!
//! Separated cleanly into:
//! - `dispatch`: pure-Rust JSON request/response handlers (natively unit tested, zero `unsafe`);
//! - `abi`: isolated `unsafe` memory allocation and `extern "C"` WASM export entrypoints.

pub mod abi;
pub mod dispatch;

pub use abi::{
    wasm_alloc, wasm_dealloc, wasm_generate_puzzle, wasm_get_hint, wasm_grade_puzzle,
    wasm_solve_puzzle,
};
pub use dispatch::{
    handle_generate_json, handle_grade_json, handle_hint_json, handle_solve_json,
};
