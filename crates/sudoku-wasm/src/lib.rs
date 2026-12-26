//! `sudoku-wasm`: zero-`unsafe`, strongly-typed WebAssembly adapter exposing `sudoku-core`
//! via `wasm-bindgen` + `tsify::Ts<T>`.
//!
//! All exported JS functions carry concrete generated TypeScript declarations in
//! `pkg/sudoku_wasm.d.ts` (zero `any` / `JsValue` payloads) and strictly use `camelCase`.

use sudoku_core::compute_daily_info as core_compute_daily_info;
use tsify::{Ts, Tsify};
use wasm_bindgen::prelude::*;

pub mod dispatch;
pub mod types;

use dispatch::{dispatch_generate, dispatch_hint, dispatch_solve};
use types::{
    WasmDailyChallengeInfo, WasmGenerateRequest, WasmHint, WasmHintRequest, WasmPuzzle,
    WasmSolveRequest, WasmSolveResponse,
};

/// Generates a uniquely solvable puzzle matching the requested variant, difficulty, and seed.
#[wasm_bindgen(js_name = generatePuzzle)]
pub fn generate_puzzle(request: Ts<WasmGenerateRequest>) -> Result<Ts<WasmPuzzle>, JsError> {
    let req = request.to_rust()?;
    let puzzle: WasmPuzzle = dispatch_generate(req.into()).into();
    Ok(puzzle.into_ts()?)
}

/// Returns a stateless placement-oriented logical hint for the current board state.
#[wasm_bindgen(js_name = getHint)]
pub fn get_hint(request: Ts<WasmHintRequest>) -> Result<Ts<WasmHint>, JsError> {
    let req = request.to_rust()?;
    let core_req = req.try_into().map_err(|e: String| JsError::new(&e))?;
    let hint: WasmHint = dispatch_hint(core_req)
        .map_err(|e| JsError::new(&e))?
        .into();
    Ok(hint.into_ts()?)
}

/// Solves a puzzle board and reports solution count in `{0, 1, 2}`.
#[wasm_bindgen(js_name = solvePuzzle)]
pub fn solve_puzzle(request: Ts<WasmSolveRequest>) -> Result<Ts<WasmSolveResponse>, JsError> {
    let req = request.to_rust()?;
    let core_req = req.try_into().map_err(|e: String| JsError::new(&e))?;
    let solved: WasmSolveResponse = dispatch_solve(core_req)
        .map_err(|e| JsError::new(&e))?
        .into();
    Ok(solved.into_ts()?)
}

/// Computes deterministic Daily Challenge metadata (`variant`, `difficulty`, `seed`) for `dateStr`.
#[wasm_bindgen(js_name = computeDailyInfo)]
pub fn compute_daily_info(date_str: String) -> Result<Ts<WasmDailyChallengeInfo>, JsError> {
    let trimmed = date_str.trim();
    let bytes = trimmed.as_bytes();
    let valid = bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes[0..4].iter().all(u8::is_ascii_digit)
        && bytes[5..7].iter().all(u8::is_ascii_digit)
        && bytes[8..10].iter().all(u8::is_ascii_digit);

    if !valid {
        return Err(JsError::new(&format!(
            "invalid date format (expected YYYY-MM-DD): {trimmed}"
        )));
    }

    let info: WasmDailyChallengeInfo = core_compute_daily_info(trimmed).into();
    Ok(info.into_ts()?)
}
