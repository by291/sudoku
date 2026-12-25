//! `sudoku-wasm`: zero-`unsafe` WebAssembly adapter exposing `sudoku-core` via `wasm-bindgen`.

use serde::Serialize;
use wasm_bindgen::prelude::*;

pub mod dispatch;

use dispatch::{
    GenerateRequest, GradeRequest, HintRequest, SolveRequest, dispatch_generate, dispatch_grade,
    dispatch_hint, dispatch_solve,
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
#[wasm_bindgen]
pub fn generate_puzzle(request: JsValue) -> Result<JsValue, JsValue> {
    let req: GenerateRequest = serde_wasm_bindgen::from_value(request)
        .map_err(|e| JsValue::from_str(&format!("invalid generate request: {e}")))?;
    to_js(&dispatch_generate(req))
}

/// Grades a puzzle board using the hybrid logic-tier + search-effort grader.
#[wasm_bindgen]
pub fn grade_puzzle(request: JsValue) -> Result<JsValue, JsValue> {
    let req: GradeRequest = serde_wasm_bindgen::from_value(request)
        .map_err(|e| JsValue::from_str(&format!("invalid grade request: {e}")))?;
    let report = dispatch_grade(req).map_err(|e| JsValue::from_str(&e))?;
    to_js(&report)
}

/// Returns a stateless placement-oriented logical hint for the current board state.
#[wasm_bindgen]
pub fn get_hint(request: JsValue) -> Result<JsValue, JsValue> {
    let req: HintRequest = serde_wasm_bindgen::from_value(request)
        .map_err(|e| JsValue::from_str(&format!("invalid hint request: {e}")))?;
    let hint = dispatch_hint(req).map_err(|e| JsValue::from_str(&e))?;
    to_js(&hint)
}

/// Solves a puzzle board and reports solution count in `{0, 1, 2}`.
#[wasm_bindgen]
pub fn solve_puzzle(request: JsValue) -> Result<JsValue, JsValue> {
    let req: SolveRequest = serde_wasm_bindgen::from_value(request)
        .map_err(|e| JsValue::from_str(&format!("invalid solve request: {e}")))?;
    let solved = dispatch_solve(req).map_err(|e| JsValue::from_str(&e))?;
    to_js(&solved)
}
