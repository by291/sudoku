//! Core domain types, deterministic PRNG, and unified multi-variant constraint graph.

pub mod constraints;
pub mod rng;
pub mod types;

pub use constraints::{ALL_DIGITS_MASK, ConstraintSet, bit_to_digit, digit_bit};
pub use rng::SeededRng;
pub use types::{
    Cage, Difficulty, DifficultyReport, Hint, HintElimination, HintKind, HintLink, Puzzle,
    TechniqueId, VariantKind, serde_board, serde_opt_board,
};
