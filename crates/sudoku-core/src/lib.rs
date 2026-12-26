//! `sudoku-core`: platform-agnostic multi-variant Sudoku engine.
//!
//! This crate intentionally avoids any browser or Android platform bindings
//! (`wasm-bindgen`, `js-sys`, `web-sys`, wall-clock timers, or OS randomness) so
//! the exact same solver, hybrid difficulty grader, hint engine, and deterministic
//! generators can power both WebAssembly (`sudoku-wasm`) and future Android native
//! integrations via UniFFI or JNI.

pub mod analysis;
pub mod daily;
pub mod dispatch;
pub mod generator;
pub mod model;
pub mod solver;

// Curated top-level facade for downstream FFI and application crates.
pub use analysis::{get_hint, grade_puzzle, grade_puzzle_with_constraints};
pub use daily::{
    DAILY_VARIANT_ORDER, DailyChallengeInfo, compute_daily_info, compute_daily_seed,
    daily_featured_variant,
};
pub use dispatch::{
    GenerateRequest, HintRequest, SolveRequest, SolveResponse, dispatch_generate, dispatch_hint,
    dispatch_solve, validate_variant_constraints,
};
pub use generator::{
    apply_isomorphism, generate_jigsaw_regions, generate_killer_cages, generate_puzzle,
};
pub use model::{
    Cage, ConstraintSet, Difficulty, DifficultyReport, Hint, HintElimination, HintKind, HintLink,
    Puzzle, SeededRng, TechniqueId, VariantKind, serde_board, serde_opt_board,
};
pub use solver::{
    LogicStep, SolveStats, compute_candidates, count_solutions, find_next_logic_step,
    find_solutions, solve_with_stats,
};

/// Shared unit-test helper parsing an 81-character Sudoku string (`0` or `.` for empty cells).
#[cfg(test)]
pub(crate) fn parse_board(raw: &str) -> [u8; 81] {
    let digits: Vec<u8> = raw
        .bytes()
        .filter(|b| b.is_ascii_digit() || *b == b'.')
        .map(|b| if b == b'.' { 0 } else { b - b'0' })
        .collect();

    digits
        .try_into()
        .expect("board string must contain exactly 81 cells")
}
