//! `sudoku-core`: platform-agnostic multi-variant Sudoku engine.
//!
//! This crate intentionally avoids any browser or Android platform bindings
//! (`wasm-bindgen`, `js-sys`, `web-sys`, wall-clock timers, or OS randomness) so
//! the exact same solver, hybrid difficulty grader, hint engine, and deterministic
//! generators can power both WebAssembly (`sudoku-wasm`) and future Android native
//! integrations via UniFFI or JNI.

pub mod analysis;
pub mod generator;
pub mod model;
pub mod solver;

// Curated top-level facade for downstream FFI and application crates.
pub use analysis::{get_hint, grade_puzzle, grade_puzzle_with_constraints};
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
