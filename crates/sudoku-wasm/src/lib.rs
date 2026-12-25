//! `sudoku-wasm`：面向浏览器 Web Worker 的薄 WebAssembly 适配层。
//!
//! 采用极简线性内存 UTF-8 JSON ABI（`wasm_alloc` / `wasm_dealloc` + 打包 `(ptr << 32) | len` 返回值），
//! 仅用标准 `cargo build --target wasm32-unknown-unknown --release` 即可编译，
//! 无需额外安装 `wasm-pack` 或 `wasm-bindgen-cli`，也完全避免打包器插件兼容问题。

use std::alloc::{Layout, alloc, dealloc};
use std::slice;

use serde::{Deserialize, Serialize};
use sudoku_core::{
    Cage, ConstraintSet, Difficulty, Puzzle, VariantKind, count_solutions, generate_puzzle,
    get_hint, grade_puzzle, solve_with_stats, types::serde_board, types::serde_opt_board,
};

/// 统一 JSON 响应信封，便于前端 Worker 统一处理成功数据与错误信息。
#[derive(Serialize)]
struct ApiResponse<T: Serialize> {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    data: Option<T>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

/// 生成题目请求载荷。
#[derive(Deserialize)]
struct GenerateRequest {
    variant: VariantKind,
    difficulty: Difficulty,
    seed: u64,
}

/// 难度评定请求载荷。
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

/// 智能提示请求载荷。
#[derive(Deserialize)]
struct HintRequest {
    puzzle: Puzzle,
    #[serde(with = "serde_board")]
    current_board: [u8; 81],
}

/// 精确求解与唯一性验证请求载荷（供技巧学院 28 盘面自动化数学校验使用）。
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

/// 精确求解响应载荷，同时返回首个解和解个数上限（0 / 1 / 2）。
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

fn err_json(msg: impl Into<String>) -> String {
    serde_json::to_string(&ApiResponse::<()> {
        ok: false,
        data: None,
        error: Some(msg.into()),
    })
    .unwrap_or_else(|_| r#"{"ok":false,"error":"fatal json error"}"#.to_string())
}

/// 纯 Rust JSON 分发：生成唯一解题目。
pub fn handle_generate_json(input: &str) -> String {
    let req: GenerateRequest = match serde_json::from_str(input) {
        Ok(r) => r,
        Err(e) => return err_json(format!("invalid generate request: {e}")),
    };

    let puzzle = generate_puzzle(req.variant, req.difficulty, req.seed);
    ok_json(puzzle)
}

/// 纯 Rust JSON 分发：评定题目难度。
pub fn handle_grade_json(input: &str) -> String {
    let req: GradeRequest = match serde_json::from_str(input) {
        Ok(r) => r,
        Err(e) => return err_json(format!("invalid grade request: {e}")),
    };

    let report = grade_puzzle(req.variant, &req.givens, req.regions.as_ref(), &req.cages);
    ok_json(report)
}

/// 纯 Rust JSON 分发：生成无状态两段式智能提示。
pub fn handle_hint_json(input: &str) -> String {
    let req: HintRequest = match serde_json::from_str(input) {
        Ok(r) => r,
        Err(e) => return err_json(format!("invalid hint request: {e}")),
    };

    let hint = get_hint(&req.puzzle, &req.current_board);
    ok_json(hint)
}

/// 纯 Rust JSON 分发：求解盘面并验证解唯一性（`solutionCount ∈ {0, 1, 2}`）。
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

/// 将 UTF-8 字符串拷贝到 WASM 堆内存，并把 `(ptr, len)` 打包为一个 `u64` 返回给 JS 宿主。
fn write_response_to_wasm(json: String) -> u64 {
    let bytes = json.into_bytes();
    let len = bytes.len();
    let ptr = wasm_alloc(len);

    if ptr.is_null() {
        return 0;
    }

    // SAFETY: `wasm_alloc` 返回对齐的 `len` 字节缓冲区，与 `bytes` 不重叠。
    unsafe {
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), ptr, len);
    }

    ((ptr as usize as u64) << 32) | (len as u64)
}

/// 从 WASM 线性内存中解码调用方传入的 UTF-8 请求字符串。
fn read_request_from_wasm(ptr: *const u8, len: usize) -> Result<String, String> {
    if ptr.is_null() && len > 0 {
        return Err("null request pointer".to_string());
    }

    // SAFETY: 宿主通过 `wasm_alloc` 分配并写入 `len` 字节。
    let bytes = unsafe { slice::from_raw_parts(ptr, len) };
    std::str::from_utf8(bytes)
        .map(|s| s.to_owned())
        .map_err(|e| format!("invalid utf-8 input: {e}"))
}

/// 供 JS 宿主在 WASM 线性内存中申请 `len` 字节缓冲区。
#[unsafe(no_mangle)]
pub extern "C" fn wasm_alloc(len: usize) -> *mut u8 {
    let size = len.max(1);
    let Ok(layout) = Layout::from_size_align(size, 1) else {
        return std::ptr::null_mut();
    };
    // SAFETY: `size >= 1` 且对齐为 1。
    unsafe { alloc(layout) }
}

/// 供 JS 宿主释放由 `wasm_alloc` 分配的缓冲区。
#[unsafe(no_mangle)]
pub extern "C" fn wasm_dealloc(ptr: *mut u8, len: usize) {
    if ptr.is_null() {
        return;
    }
    let size = len.max(1);
    if let Ok(layout) = Layout::from_size_align(size, 1) {
        // SAFETY: 与 `wasm_alloc` 使用完全相同的 `Layout`。
        unsafe { dealloc(ptr, layout) };
    }
}

/// WASM 导出入口：生成题目。
#[unsafe(no_mangle)]
pub extern "C" fn wasm_generate_puzzle(ptr: *const u8, len: usize) -> u64 {
    let out = match read_request_from_wasm(ptr, len) {
        Ok(json) => handle_generate_json(&json),
        Err(e) => err_json(e),
    };
    write_response_to_wasm(out)
}

/// WASM 导出入口：难度评级。
#[unsafe(no_mangle)]
pub extern "C" fn wasm_grade_puzzle(ptr: *const u8, len: usize) -> u64 {
    let out = match read_request_from_wasm(ptr, len) {
        Ok(json) => handle_grade_json(&json),
        Err(e) => err_json(e),
    };
    write_response_to_wasm(out)
}

/// WASM 导出入口：智能提示。
#[unsafe(no_mangle)]
pub extern "C" fn wasm_get_hint(ptr: *const u8, len: usize) -> u64 {
    let out = match read_request_from_wasm(ptr, len) {
        Ok(json) => handle_hint_json(&json),
        Err(e) => err_json(e),
    };
    write_response_to_wasm(out)
}

/// WASM 导出入口：求解与唯一解校验。
#[unsafe(no_mangle)]
pub extern "C" fn wasm_solve_puzzle(ptr: *const u8, len: usize) -> u64 {
    let out = match read_request_from_wasm(ptr, len) {
        Ok(json) => handle_solve_json(&json),
        Err(e) => err_json(e),
    };
    write_response_to_wasm(out)
}

#[cfg(test)]
mod tests {
    use super::{handle_generate_json, handle_grade_json, handle_hint_json, handle_solve_json};
    use serde_json::Value;

    #[test]
    fn test_json_abi_round_trip_and_errors() {
        // 1. 生成一道 Killer Medium 题目并校验 JSON 结构完整。
        let gen_out = handle_generate_json(
            r#"{"variant":"Killer","difficulty":"Medium","seed":20261225}"#,
        );
        let gen_val: Value = serde_json::from_str(&gen_out).expect("valid json");
        assert_eq!(gen_val["ok"], true);
        assert_eq!(gen_val["data"]["variant"], "Killer");
        assert_eq!(gen_val["data"]["difficulty"], "Medium");
        assert_eq!(gen_val["data"]["report"]["tier"], "Medium");

        // 2. 使用生成的题目直接调用提示接口。
        let hint_req = serde_json::json!({
            "puzzle": gen_val["data"],
            "current_board": gen_val["data"]["givens"]
        });
        let hint_out = handle_hint_json(&hint_req.to_string());
        let hint_val: Value = serde_json::from_str(&hint_out).expect("valid json");
        assert_eq!(hint_val["ok"], true);
        assert!(hint_val["data"]["detail"]["kind"].is_string());

        // 3. 调用求解接口校验唯一解（solutionCount === 1）。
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

        // 4. 调用评级接口并测试非法 JSON 错误处理。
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
