//! Exact bitmask MRV solver, shared Killer cage pruning, and staged L1–L3 logical deduction solver.

pub mod exact;
pub(crate) mod killer_pruning;
pub mod logic;

pub use exact::{
    SolveStats, compute_candidates, count_solutions, find_solutions, solve_with_stats,
};
pub use logic::{LogicStep, find_next_logic_step};
