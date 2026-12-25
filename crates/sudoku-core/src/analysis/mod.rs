//! Puzzle analysis modules: hybrid difficulty grading and stateless placement hints.

pub mod grader;
pub mod hint;

pub use grader::grade_puzzle;
pub use hint::get_hint;
