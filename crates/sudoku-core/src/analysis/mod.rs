//! Puzzle analysis modules: hybrid difficulty grading and stateless placement hints.

pub mod grader;
pub mod hint;

pub use grader::{grade_puzzle, grade_puzzle_with_constraints};
pub use hint::get_hint;
