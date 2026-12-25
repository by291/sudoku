//! Isolated `unsafe` WebAssembly linear-memory ABI (`wasm_alloc`, `wasm_dealloc`, and C exports).
//!
//! Each exported entrypoint reads a UTF-8 JSON buffer allocated by the JS host, delegates to the
//! pure-Rust `dispatch` module, writes the JSON response to a newly allocated buffer, and returns
//! a packed `u64` handle `((out_ptr << 32) | out_len)` that the host frees via `wasm_dealloc`.

use std::alloc::{Layout, alloc, dealloc};
use std::slice;

use crate::dispatch::{
    err_json, handle_generate_json, handle_grade_json, handle_hint_json, handle_solve_json,
};

/// Copies a UTF-8 JSON response into WASM heap memory and packs `(ptr, len)` into one `u64`.
fn write_response_to_wasm(json: String) -> u64 {
    let bytes = json.into_bytes();
    let len = bytes.len();
    let ptr = wasm_alloc(len);

    if ptr.is_null() {
        return 0;
    }

    // SAFETY: `wasm_alloc` returns a freshly allocated, non-overlapping buffer of at least `len` bytes.
    unsafe {
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), ptr, len);
    }

    ((ptr as usize as u64) << 32) | (len as u64)
}

/// Decodes a UTF-8 JSON request written by the JS host into WASM linear memory.
fn read_request_from_wasm(ptr: *const u8, len: usize) -> Result<String, String> {
    if len == 0 {
        return Ok(String::new());
    }
    if ptr.is_null() {
        return Err("null request pointer".to_string());
    }

    // SAFETY: `len > 0` and `ptr` is non-null; the JS host allocated `len` bytes via `wasm_alloc`.
    let bytes = unsafe { slice::from_raw_parts(ptr, len) };
    std::str::from_utf8(bytes)
        .map(|s| s.to_owned())
        .map_err(|e| format!("invalid utf-8 input: {e}"))
}

/// Allocates `len` bytes (minimum 1) in WASM linear memory for host-to-guest transfers.
#[unsafe(no_mangle)]
pub extern "C" fn wasm_alloc(len: usize) -> *mut u8 {
    let size = len.max(1);
    let Ok(layout) = Layout::from_size_align(size, 1) else {
        return std::ptr::null_mut();
    };

    // SAFETY: `size >= 1` and alignment 1 is always valid.
    unsafe { alloc(layout) }
}

/// Frees a buffer previously allocated via `wasm_alloc`.
#[unsafe(no_mangle)]
pub extern "C" fn wasm_dealloc(ptr: *mut u8, len: usize) {
    if ptr.is_null() {
        return;
    }
    let size = len.max(1);
    if let Ok(layout) = Layout::from_size_align(size, 1) {
        // SAFETY: Matches the exact `Layout` used by `wasm_alloc`.
        unsafe { dealloc(ptr, layout) };
    }
}

/// WASM export: generates a unique-solution puzzle.
#[unsafe(no_mangle)]
pub extern "C" fn wasm_generate_puzzle(ptr: *const u8, len: usize) -> u64 {
    let out = match read_request_from_wasm(ptr, len) {
        Ok(json) => handle_generate_json(&json),
        Err(e) => err_json(e),
    };
    write_response_to_wasm(out)
}

/// WASM export: grades puzzle difficulty.
#[unsafe(no_mangle)]
pub extern "C" fn wasm_grade_puzzle(ptr: *const u8, len: usize) -> u64 {
    let out = match read_request_from_wasm(ptr, len) {
        Ok(json) => handle_grade_json(&json),
        Err(e) => err_json(e),
    };
    write_response_to_wasm(out)
}

/// WASM export: computes a stateless placement-oriented hint.
#[unsafe(no_mangle)]
pub extern "C" fn wasm_get_hint(ptr: *const u8, len: usize) -> u64 {
    let out = match read_request_from_wasm(ptr, len) {
        Ok(json) => handle_hint_json(&json),
        Err(e) => err_json(e),
    };
    write_response_to_wasm(out)
}

/// WASM export: solves a board and reports solution count up to 2.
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
    use super::read_request_from_wasm;

    #[test]
    fn test_null_zero_length_request_safe() {
        let res = read_request_from_wasm(std::ptr::null(), 0);
        assert_eq!(res, Ok(String::new()));

        let err = read_request_from_wasm(std::ptr::null(), 4);
        assert!(err.is_err());
    }
}
