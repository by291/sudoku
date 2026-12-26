//! `sudoku-wasm`: zero-`unsafe` WebAssembly adapter exposing `sudoku-core` via `wasm-bindgen`.
//!
//! All exported JS function names and Serde JSON wire payloads strictly use `camelCase`.

use serde::Serialize;
use wasm_bindgen::prelude::*;

pub mod dispatch;

use dispatch::{
    GenerateRequest, HintRequest, SolveRequest, dispatch_generate, dispatch_hint, dispatch_solve,
};

/// Serializes Rust outputs to plain JS values using JSON-compatible conventions
/// (`Option::None` -> `null`, `u64` -> JS number).
fn to_js<T: Serialize>(value: &T) -> Result<JsValue, JsValue> {
    let serializer = serde_wasm_bindgen::Serializer::json_compatible();
    value
        .serialize(&serializer)
        .map_err(|e| JsValue::from_str(&format!("serialization error: {e}")))
}

/// Generates a uniquely solvable puzzle matching the requested variant, difficulty, and seed.
#[wasm_bindgen(js_name = generatePuzzle)]
pub fn generate_puzzle(request: JsValue) -> Result<JsValue, JsValue> {
    let req: GenerateRequest = serde_wasm_bindgen::from_value(request)
        .map_err(|e| JsValue::from_str(&format!("invalid generate request: {e}")))?;
    to_js(&dispatch_generate(req))
}

/// Returns a stateless placement-oriented logical hint for the current board state.
#[wasm_bindgen(js_name = getHint)]
pub fn get_hint(request: JsValue) -> Result<JsValue, JsValue> {
    let req: HintRequest = serde_wasm_bindgen::from_value(request)
        .map_err(|e| JsValue::from_str(&format!("invalid hint request: {e}")))?;
    let hint = dispatch_hint(req).map_err(|e| JsValue::from_str(&e))?;
    to_js(&hint)
}

/// Solves a puzzle board and reports solution count in `{0, 1, 2}`.
#[wasm_bindgen(js_name = solvePuzzle)]
pub fn solve_puzzle(request: JsValue) -> Result<JsValue, JsValue> {
    let req: SolveRequest = serde_wasm_bindgen::from_value(request)
        .map_err(|e| JsValue::from_str(&format!("invalid solve request: {e}")))?;
    let solved = dispatch_solve(req).map_err(|e| JsValue::from_str(&e))?;
    to_js(&solved)
}
