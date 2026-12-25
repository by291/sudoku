//! Hybrid difficulty grader combining L1–L3 logical step tiers with MRV search metrics.
//!
//! Grading proceeds without consulting the solution:
//! 1. Apply L1 -> L2 -> L3 logical rules iteratively while tracking the highest tier used.
//! 2. If logic stalls before solving all 81 cells, run deterministic MRV backtracking to record
//!    `backtracks` and `search_nodes`.
//! 3. Map the combined signals into four calibrated tiers (`Easy`, `Medium`, `Hard`, `Expert`).

use crate::model::{Cage, ConstraintSet, Difficulty, DifficultyReport, VariantKind, digit_bit};
use crate::solver::{compute_candidates, find_next_logic_step, solve_with_stats};

/// Applies a concrete placement to `board` and clears the digit from all direct peer candidates.
fn apply_placement(
    board: &mut [u8; 81],
    candidates: &mut [u16; 81],
    cell: usize,
    digit: u8,
    constraints: &ConstraintSet,
) {
    let bit = digit_bit(digit);
    board[cell] = digit;
    candidates[cell] = bit;

    let mut peers = constraints.peers(cell);
    while peers != 0 {
        let peer = peers.trailing_zeros() as usize;
        peers &= peers - 1;
        candidates[peer] &= !bit;
    }
}

/// Grades a puzzle using an already-built `ConstraintSet` to avoid redundant topology construction
/// inside iterative clue-digging and rollback loops.
pub fn grade_puzzle_with_constraints(
    constraints: &ConstraintSet,
    givens: &[u8; 81],
) -> DifficultyReport {
    let variant = constraints.variant();
    let mut board = *givens;

    let Some(mut candidates) = compute_candidates(&board, constraints) else {
        return DifficultyReport {
            tier: Difficulty::Expert,
            score: 9999,
            max_logic_tier: 3,
            requires_search: true,
            backtracks: 999,
            search_nodes: 9999,
        };
    };

    let mut max_logic_tier = 1u8;
    let mut l1_steps = 0u32;
    let mut l2_steps = 0u32;
    let mut l3_steps = 0u32;

    // 1. Staged human-logic pass.
    while board.contains(&0) {
        let Some(step) = find_next_logic_step(&board, &candidates, constraints) else {
            break;
        };

        if step.tier > max_logic_tier {
            max_logic_tier = step.tier;
        }

        match step.tier {
            1 => l1_steps += 1,
            2 => l2_steps += 1,
            _ => l3_steps += 1,
        }

        if let Some((cell, digit)) = step.placement {
            apply_placement(&mut board, &mut candidates, cell, digit, constraints);
        } else {
            for (cell, digit) in step.eliminations {
                candidates[cell] &= !digit_bit(digit);
            }
        }
    }

    // 2. Deterministic MRV search complexity measurement if logic did not finish the board.
    let remaining_empty = board.iter().filter(|&&v| v == 0).count() as u32;
    let mut requires_search = false;
    let mut backtracks = 0u32;
    let mut search_nodes = 0u32;

    if remaining_empty > 0 {
        requires_search = true;
        if let Some((_, stats)) = solve_with_stats(&board, constraints) {
            backtracks = stats.backtracks;
            search_nodes = stats.search_nodes;
        }
    }

    // 3. Composite score and calibrated four-tier classification.
    let logic_score = l1_steps + l2_steps * 12 + l3_steps * 35;
    let search_score = if requires_search {
        60 + remaining_empty * 2 + backtracks * 15 + search_nodes * 4
    } else {
        0
    };
    let score = logic_score + search_score;

    let tier = classify_tier(
        variant,
        max_logic_tier,
        l2_steps,
        l3_steps,
        requires_search,
        backtracks,
        search_nodes,
        remaining_empty,
    );

    DifficultyReport {
        tier,
        score,
        max_logic_tier,
        requires_search,
        backtracks,
        search_nodes,
    }
}

/// Grades a puzzle using the hybrid logic-tier + search-effort engine.
pub fn grade_puzzle(
    variant: VariantKind,
    givens: &[u8; 81],
    regions: Option<&[u8; 81]>,
    cages: &[Cage],
) -> DifficultyReport {
    if let Some(cached) = ConstraintSet::cached_static(variant) {
        return grade_puzzle_with_constraints(cached, givens);
    }

    let constraints = ConstraintSet::from_variant(variant, regions, cages);
    grade_puzzle_with_constraints(&constraints, givens)
}

/// Maps hybrid logic and search metrics into one of the four calibrated tiers.
#[allow(clippy::too_many_arguments)]
fn classify_tier(
    variant: VariantKind,
    max_logic_tier: u8,
    l2_steps: u32,
    l3_steps: u32,
    requires_search: bool,
    backtracks: u32,
    search_nodes: u32,
    remaining_empty: u32,
) -> Difficulty {
    if !requires_search {
        return match max_logic_tier {
            1 => Difficulty::Easy,
            2 => {
                if variant == VariantKind::Killer && l2_steps >= 20 {
                    Difficulty::Hard
                } else {
                    Difficulty::Medium
                }
            }
            _ => {
                if l3_steps >= 4 {
                    Difficulty::Expert
                } else {
                    Difficulty::Hard
                }
            }
        };
    }

    let is_expert = match variant {
        VariantKind::Killer => backtracks >= 6 || search_nodes >= 18 || remaining_empty >= 42,
        _ => backtracks >= 4 || search_nodes >= 12 || remaining_empty >= 38,
    };

    if is_expert {
        Difficulty::Expert
    } else {
        Difficulty::Hard
    }
}

#[cfg(test)]
mod tests {
    use super::grade_puzzle;
    use crate::model::{Difficulty, VariantKind};

    fn parse_board(s: &str) -> [u8; 81] {
        let digits: Vec<u8> = s
            .bytes()
            .filter(|b| b.is_ascii_digit() || *b == b'.')
            .map(|b| if b == b'.' { 0 } else { b - b'0' })
            .collect();
        digits.try_into().expect("board string must have 81 cells")
    }

    #[test]
    fn test_grader_separates_all_four_tiers() {
        let easy = parse_board(
            "530070000\
             600195000\
             098000060\
             800060003\
             400803001\
             700020006\
             060000280\
             000419005\
             000080079",
        );
        let easy_report = grade_puzzle(VariantKind::Classic, &easy, None, &[]);
        assert_eq!(easy_report.tier, Difficulty::Easy);
        assert_eq!(easy_report.max_logic_tier, 1);
        assert!(!easy_report.requires_search);

        let medium = parse_board(
            "300200000\
             000107000\
             706030500\
             070009080\
             900020004\
             010800050\
             009040301\
             000702000\
             000008006",
        );
        let medium_report = grade_puzzle(VariantKind::Classic, &medium, None, &[]);
        assert_eq!(medium_report.tier, Difficulty::Medium);
        assert_eq!(medium_report.max_logic_tier, 2);
        assert!(!medium_report.requires_search);
        assert!(medium_report.score > easy_report.score);

        let hard = parse_board(
            "100000569\
             492056108\
             056109240\
             009640801\
             064010000\
             218035604\
             040500016\
             905061402\
             621000005",
        );
        let hard_report = grade_puzzle(VariantKind::Classic, &hard, None, &[]);
        assert_eq!(hard_report.tier, Difficulty::Hard);

        let expert = parse_board(
            "800000000\
             003600000\
             070090200\
             050007000\
             000045700\
             000100030\
             001000068\
             008500010\
             090000400",
        );
        let expert_report = grade_puzzle(VariantKind::Classic, &expert, None, &[]);
        assert_eq!(expert_report.tier, Difficulty::Expert);
        assert!(expert_report.requires_search);
        assert!(expert_report.score > medium_report.score);
    }
}
