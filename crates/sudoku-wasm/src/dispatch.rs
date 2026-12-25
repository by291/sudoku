//! Pure-Rust JSON request/response dispatchers bridging the Web Worker to `sudoku-core`.
//!
//! Contains zero `unsafe` code so all request validation and serialization round-trips can be
//! verified natively with `cargo test -p sudoku-wasm`.

use serde::{Deserialize, Serialize};
use sudoku_core::{
    Cage, ConstraintSet, Difficulty, Puzzle, VariantKind, count_solutions, generate_puzzle,
    get_hint, grade_puzzle, serde_board, serde_opt_board, solve_with_stats,
};

/// Uniform JSON response envelope consumed by the TypeScript WASM bridge.
#[derive(Serialize)]
struct ApiResponse<T: Serialize> {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    data: Option<T>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Deserialize)]
struct GenerateRequest {
    variant: VariantKind,
    difficulty: Difficulty,
    seed: u64,
}

#[derive(Deserialize)]
struct GradeRequest {
    variant: VariantKind,
    #[serde(with = "serde_board")]
    givens: [u8; 81],
    #[serde(default, with = "serde_opt_board")]
    regions: Option<[u8; 81]>,
    #[serde(default)]
    cages: Vec<Cage>,
}

#[derive(Deserialize)]
struct HintRequest {
    puzzle: Puzzle,
    #[serde(with = "serde_board")]
    current_board: [u8; 81],
}

#[derive(Deserialize)]
struct SolveRequest {
    variant: VariantKind,
    #[serde(with = "serde_board")]
    board: [u8; 81],
    #[serde(default, with = "serde_opt_board")]
    regions: Option<[u8; 81]>,
    #[serde(default)]
    cages: Vec<Cage>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SolveResponse {
    solution: Option<Vec<u8>>,
    solution_count: usize,
}

fn ok_json<T: Serialize>(data: T) -> String {
    serde_json::to_string(&ApiResponse {
        ok: true,
        data: Some(data),
        error: None,
    })
    .unwrap_or_else(|e| err_json(format!("serialization error: {e}")))
}

pub(crate) fn err_json(msg: impl Into<String>) -> String {
    serde_json::to_string(&ApiResponse::<()> {
        ok: false,
        data: None,
        error: Some(msg.into()),
    })
    .unwrap_or_else(|_| r#"{"ok":false,"error":"fatal json error"}"#.to_string())
}

/// Dispatches a JSON puzzle generation request.
pub fn handle_generate_json(input: &str) -> String {
    let req: GenerateRequest = match serde_json::from_str(input) {
        Ok(r) => r,
        Err(e) => return err_json(format!("invalid generate request: {e}")),
    };

    ok_json(generate_puzzle(req.variant, req.difficulty, req.seed))
}

/// Dispatches a JSON difficulty grading request.
pub fn handle_grade_json(input: &str) -> String {
    let req: GradeRequest = match serde_json::from_str(input) {
        Ok(r) => r,
        Err(e) => return err_json(format!("invalid grade request: {e}")),
    };

    ok_json(grade_puzzle(
        req.variant,
        &req.givens,
        req.regions.as_ref(),
        &req.cages,
    ))
}

/// Dispatches a JSON stateless hint request.
pub fn handle_hint_json(input: &str) -> String {
    let req: HintRequest = match serde_json::from_str(input) {
        Ok(r) => r,
        Err(e) => return err_json(format!("invalid hint request: {e}")),
    };

    ok_json(get_hint(&req.puzzle, &req.current_board))
}

/// Dispatches a JSON exact solve & uniqueness check request (`solutionCount` in `{0, 1, 2}`).
pub fn handle_solve_json(input: &str) -> String {
    let req: SolveRequest = match serde_json::from_str(input) {
        Ok(r) => r,
        Err(e) => return err_json(format!("invalid solve request: {e}")),
    };

    let cs = ConstraintSet::from_variant(req.variant, req.regions.as_ref(), &req.cages);
    let solution_count = count_solutions(&req.board, &cs, 2);
    let solution = if solution_count > 0 {
        solve_with_stats(&req.board, &cs).map(|(sol, _)| sol.to_vec())
    } else {
        None
    };

    ok_json(SolveResponse {
        solution,
        solution_count,
    })
}

#[cfg(test)]
mod tests {
    use super::{handle_generate_json, handle_grade_json, handle_hint_json, handle_solve_json};
    use serde_json::Value;

    #[test]
    fn test_json_abi_round_trip_and_errors() {
        let gen_out = handle_generate_json(
            r#"{"variant":"Killer","difficulty":"Medium","seed":20261225}"#,
        );
        let gen_val: Value = serde_json::from_str(&gen_out).expect("valid json");
        assert_eq!(gen_val["ok"], true);
        assert_eq!(gen_val["data"]["variant"], "Killer");
        assert_eq!(gen_val["data"]["difficulty"], "Medium");
        assert_eq!(gen_val["data"]["report"]["tier"], "Medium");

        let hint_req = serde_json::json!({
            "puzzle": gen_val["data"],
            "current_board": gen_val["data"]["givens"]
        });
        let hint_out = handle_hint_json(&hint_req.to_string());
        let hint_val: Value = serde_json::from_str(&hint_out).expect("valid json");
        assert_eq!(hint_val["ok"], true);
        assert!(hint_val["data"]["detail"]["kind"].is_string());

        let solve_req = serde_json::json!({
            "variant": "Killer",
            "board": gen_val["data"]["givens"],
            "cages": gen_val["data"]["cages"]
        });
        let solve_out = handle_solve_json(&solve_req.to_string());
        let solve_val: Value = serde_json::from_str(&solve_out).expect("valid json");
        assert_eq!(solve_val["ok"], true);
        assert_eq!(solve_val["data"]["solutionCount"], 1);
        assert_eq!(solve_val["data"]["solution"], gen_val["data"]["solution"]);

        let grade_req = serde_json::json!({
            "variant": "Killer",
            "givens": gen_val["data"]["givens"],
            "cages": gen_val["data"]["cages"]
        });
        let grade_out = handle_grade_json(&grade_req.to_string());
        let grade_val: Value = serde_json::from_str(&grade_out).expect("valid json");
        assert_eq!(grade_val["ok"], true);
        assert_eq!(grade_val["data"]["tier"], "Medium");

        let bad_out = handle_generate_json("{broken");
        let bad_val: Value = serde_json::from_str(&bad_out).expect("valid error json");
        assert_eq!(bad_val["ok"], false);
        assert!(bad_val["error"].is_string());
    }
}
