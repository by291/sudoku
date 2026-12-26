//! `sudoku-jni`: thin panic-safe Android JNI bridge exposing `sudoku-core`.
//!
//! Every JNI entrypoint delegates to a pure-Rust JSON-in / JSON-out handler wrapped in
//! `std::panic::catch_unwind` and returns a uniform envelope:
//! - Success: `{"ok": <payload>}`
//! - Failure: `{"err": "<message>"}`
//!
//! Android release builds MUST use `--profile release-android` (`panic = "unwind"`) so
//! `catch_unwind` remains active across the FFI boundary.

use std::panic::{AssertUnwindSafe, catch_unwind};

use jni::JNIEnv;
use jni::objects::{JClass, JString};
use jni::sys::jstring;
use serde::Serialize;
use sudoku_core::{
    GenerateRequest, HintRequest, SolveRequest, compute_daily_info, dispatch_generate,
    dispatch_hint, dispatch_solve,
};

/// Uniform JSON result envelope decoded on the Kotlin side by `RustSudokuEngine`.
#[derive(Debug, Serialize)]
#[serde(untagged)]
enum JniEnvelope<T: Serialize> {
    Ok { ok: T },
    Err { err: String },
}

/// Encodes a successful payload into `{"ok": ...}` JSON, falling back to an error envelope
/// if serialization ever fails.
fn encode_ok<T: Serialize>(value: T) -> String {
    serde_json::to_string(&JniEnvelope::Ok { ok: value })
        .unwrap_or_else(|e| encode_err(format!("serialization error: {e}")))
}

/// Encodes an error message into `{"err": "..."}` JSON.
fn encode_err(message: impl Into<String>) -> String {
    serde_json::to_string(&JniEnvelope::<()>::Err {
        err: message.into(),
    })
    .unwrap_or_else(|_| "{\"err\":\"internal JSON encoding failure\"}".to_string())
}

/// Executes a handler inside `catch_unwind` so no Rust panic can ever cross JNI into ART.
fn run_guarded<F>(handler: F) -> String
where
    F: FnOnce() -> Result<String, String>,
{
    match catch_unwind(AssertUnwindSafe(handler)) {
        Ok(Ok(json)) => json,
        Ok(Err(message)) => encode_err(message),
        Err(payload) => {
            let reason = if let Some(msg) = payload.downcast_ref::<&str>() {
                (*msg).to_string()
            } else if let Some(msg) = payload.downcast_ref::<String>() {
                msg.clone()
            } else {
                "unexpected Rust panic inside sudoku-jni".to_string()
            };

            encode_err(format!("native panic: {reason}"))
        }
    }
}

/// Pure-Rust JSON handler for puzzle generation (`GenerateRequest` -> `{"ok": Puzzle}`).
pub fn handle_generate_json(request_json: &str) -> String {
    run_guarded(|| {
        let req: GenerateRequest = serde_json::from_str(request_json)
            .map_err(|e| format!("invalid generate request: {e}"))?;
        let puzzle = dispatch_generate(req);
        Ok(encode_ok(puzzle))
    })
}

/// Pure-Rust JSON handler for stateless logical hints (`HintRequest` -> `{"ok": Hint}`).
pub fn handle_hint_json(request_json: &str) -> String {
    run_guarded(|| {
        let req: HintRequest = serde_json::from_str(request_json)
            .map_err(|e| format!("invalid hint request: {e}"))?;
        let hint = dispatch_hint(req)?;
        Ok(encode_ok(hint))
    })
}

/// Pure-Rust JSON handler for exact solving (`SolveRequest` -> `{"ok": SolveResponse}`).
pub fn handle_solve_json(request_json: &str) -> String {
    run_guarded(|| {
        let req: SolveRequest = serde_json::from_str(request_json)
            .map_err(|e| format!("invalid solve request: {e}"))?;
        let solved = dispatch_solve(req)?;
        Ok(encode_ok(solved))
    })
}

/// Pure-Rust handler for daily challenge metadata (`YYYY-MM-DD` -> `{"ok": DailyChallengeInfo}`).
pub fn handle_daily_info_json(date_str: &str) -> String {
    run_guarded(|| {
        let trimmed = date_str.trim();
        if trimmed.len() != 10
            || trimmed.as_bytes()[4] != b'-'
            || trimmed.as_bytes()[7] != b'-'
        {
            return Err(format!("invalid date format (expected YYYY-MM-DD): {trimmed}"));
        }

        let info = compute_daily_info(trimmed);
        Ok(encode_ok(info))
    })
}

/// Shared JNI helper converting an incoming `JString` to Rust UTF-8, executing `f`, and
/// returning the resulting JSON string as a JNI `jstring`.
fn invoke_jni_json<F>(mut env: JNIEnv<'_>, input: JString<'_>, f: F) -> jstring
where
    F: FnOnce(&str) -> String,
{
    let response_json = match env.get_string(&input) {
        Ok(java_str) => f(&java_str.to_string_lossy()),
        Err(e) => encode_err(format!("failed to read JNI UTF-8 string: {e}")),
    };

    match env.new_string(response_json) {
        Ok(output) => output.into_raw(),
        Err(_) => std::ptr::null_mut(),
    }
}

/// JNI entrypoint for `NativeSudokuBridge.nativeGeneratePuzzle(requestJson: String): String`.
#[unsafe(no_mangle)]
pub extern "system" fn Java_dev_ninegrid_sudoku_core_engine_NativeSudokuBridge_nativeGeneratePuzzle(
    env: JNIEnv<'_>,
    _class: JClass<'_>,
    request_json: JString<'_>,
) -> jstring {
    invoke_jni_json(env, request_json, handle_generate_json)
}

/// JNI entrypoint for `NativeSudokuBridge.nativeGetHint(requestJson: String): String`.
#[unsafe(no_mangle)]
pub extern "system" fn Java_dev_ninegrid_sudoku_core_engine_NativeSudokuBridge_nativeGetHint(
    env: JNIEnv<'_>,
    _class: JClass<'_>,
    request_json: JString<'_>,
) -> jstring {
    invoke_jni_json(env, request_json, handle_hint_json)
}

/// JNI entrypoint for `NativeSudokuBridge.nativeSolvePuzzle(requestJson: String): String`.
#[unsafe(no_mangle)]
pub extern "system" fn Java_dev_ninegrid_sudoku_core_engine_NativeSudokuBridge_nativeSolvePuzzle(
    env: JNIEnv<'_>,
    _class: JClass<'_>,
    request_json: JString<'_>,
) -> jstring {
    invoke_jni_json(env, request_json, handle_solve_json)
}

/// JNI entrypoint for `NativeSudokuBridge.nativeComputeDailyInfo(dateStr: String): String`.
#[unsafe(no_mangle)]
pub extern "system" fn Java_dev_ninegrid_sudoku_core_engine_NativeSudokuBridge_nativeComputeDailyInfo(
    env: JNIEnv<'_>,
    _class: JClass<'_>,
    date_str: JString<'_>,
) -> jstring {
    invoke_jni_json(env, date_str, handle_daily_info_json)
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use super::{
        handle_daily_info_json, handle_generate_json, handle_hint_json, handle_solve_json,
        run_guarded,
    };

    #[test]
    fn test_jni_generate_hint_and_solve_round_trip() {
        let gen_raw = handle_generate_json(
            r#"{"variant":"Diagonal","difficulty":"Easy","seed":20261226}"#,
        );
        let gen_val: Value = serde_json::from_str(&gen_raw).expect("valid generate json");
        let puzzle = &gen_val["ok"];
        assert_eq!(puzzle["variant"], "Diagonal");
        assert_eq!(puzzle["difficulty"], "Easy");
        assert_eq!(puzzle["seed"], 20261226);

        let hint_req = serde_json::json!({
            "puzzle": puzzle,
            "currentBoard": puzzle["givens"],
        });
        let hint_raw = handle_hint_json(&hint_req.to_string());
        let hint_val: Value = serde_json::from_str(&hint_raw).expect("valid hint json");
        assert!(hint_val["ok"]["detail"]["kind"].is_string());

        let solve_req = serde_json::json!({
            "variant": "Diagonal",
            "board": puzzle["givens"],
        });
        let solve_raw = handle_solve_json(&solve_req.to_string());
        let solve_val: Value = serde_json::from_str(&solve_raw).expect("valid solve json");
        assert_eq!(solve_val["ok"]["solutionCount"], 1);
        assert_eq!(solve_val["ok"]["solution"], puzzle["solution"]);
    }

    #[test]
    fn test_jni_daily_info_and_error_envelopes() {
        let daily_raw = handle_daily_info_json("2026-12-26");
        let daily_val: Value = serde_json::from_str(&daily_raw).expect("valid daily json");
        assert_eq!(daily_val["ok"]["variant"], "AntiKnight");
        assert_eq!(daily_val["ok"]["difficulty"], "Medium");
        assert_eq!(daily_val["ok"]["seed"], 448_607_352_125_436u64);

        let bad_date_raw = handle_daily_info_json("20261226");
        let bad_date: Value = serde_json::from_str(&bad_date_raw).expect("valid err json");
        assert!(bad_date["err"].as_str().unwrap_or_default().contains("invalid date"));

        let bad_json_raw = handle_generate_json("{broken");
        let bad_json: Value = serde_json::from_str(&bad_json_raw).expect("valid err json");
        assert!(bad_json["err"].as_str().unwrap_or_default().contains("invalid generate request"));
    }

    #[test]
    fn test_run_guarded_catches_unexpected_panic() {
        let raw = run_guarded(|| -> Result<String, String> {
            panic!("synthetic panic for FFI guard verification");
        });
        let parsed: Value = serde_json::from_str(&raw).expect("valid panic envelope");
        assert!(
            parsed["err"]
                .as_str()
                .unwrap_or_default()
                .contains("synthetic panic")
        );
    }
}
