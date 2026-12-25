//! `sudoku-core`：跨平台多变体数独核心引擎。
//!
//! 本 crate 保持零平台依赖（不引入 `wasm-bindgen`、`js-sys`、`web-sys` 或系统时钟），
//! 既可通过 `sudoku-wasm` 编译到浏览器 WebAssembly，也可在后续 Android 端通过 UniFFI / JNI 直接复用。

pub mod constraints;
pub mod grader;
pub mod hint;
pub mod logic;
pub mod rng;
pub mod solver;
pub mod types;

pub use constraints::ConstraintSet;
pub use grader::grade_puzzle;
pub use hint::get_hint;
pub use logic::{LogicStep, find_next_logic_step};
pub use rng::SeededRng;
pub use solver::{SolveStats, compute_candidates, count_solutions, solve_with_stats};
pub use types::{
    Cage, Difficulty, DifficultyReport, Hint, HintKind, Puzzle, TechniqueId, VariantKind,
};
