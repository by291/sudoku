//! Shared Killer Sudoku arithmetic cage combination pruning.
//!
//! Used by both the exact MRV solver (`solver::exact`) for fixed-point propagation and the
//! human-style logical solver (`solver::logic::killer`) for L1/L2 candidate elimination steps,
//! keeping feasibility checks and allowed-mask filtering strictly in sync with zero heap allocation.

use crate::model::{Cage, ConstraintSet, digit_bit};

/// Outcome of evaluating arithmetic sum-combination feasibility for a single Killer cage.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum CagePruningOutcome {
    /// Cage state violates uniqueness, overflows `cage.sum`, or leaves an empty cell with zero candidates.
    Contradiction,
    /// Cage remains feasible; `entries[..len]` maps each empty cell to its allowed 9-bit candidate mask.
    Feasible {
        entries: [(usize, u16); 9],
        len: usize,
    },
}

/// Evaluates feasible candidate masks for all empty cells inside `cage`.
///
/// Applies exact asymmetric pair matching when 2 empty cells remain (capturing cases where digit `a`
/// is only legal in cell 0 and digit `b` is only legal in cell 1), and sound union filtering for
/// 1-cell or 3+-cell cages.
pub(crate) fn evaluate_cage_pruning(
    board: &[u8; 81],
    candidates: &[u16; 81],
    cage: &Cage,
) -> CagePruningOutcome {
    let mut placed_sum = 0u8;
    let mut placed_mask = 0u16;
    let mut empty_cells = [0usize; 9];
    let mut empty_count = 0usize;

    // 1. Partition cage cells into placed digits (verifying uniqueness) and empty slots.
    for &cell in &cage.cells {
        let val = board[cell];
        if val != 0 {
            let bit = digit_bit(val);
            if (placed_mask & bit) != 0 {
                return CagePruningOutcome::Contradiction;
            }
            placed_mask |= bit;
            placed_sum = placed_sum.saturating_add(val);
        } else {
            empty_cells[empty_count] = cell;
            empty_count += 1;
        }
    }

    if placed_sum > cage.sum {
        return CagePruningOutcome::Contradiction;
    }

    if empty_count == 0 {
        return if placed_sum == cage.sum {
            CagePruningOutcome::Feasible {
                entries: [(0, 0); 9],
                len: 0,
            }
        } else {
            CagePruningOutcome::Contradiction
        };
    }

    // 2. Fetch all valid distinct-digit combinations matching the remaining empty count and sum.
    let rem_sum = cage.sum - placed_sum;
    let combos = ConstraintSet::cage_combos(empty_count, rem_sum);
    if combos.is_empty() {
        return CagePruningOutcome::Contradiction;
    }

    let mut union_cands = 0u16;
    for &cell in &empty_cells[..empty_count] {
        union_cands |= candidates[cell];
    }

    let mut entries = [(0usize, 0u16); 9];

    // 3. Restrict candidates per cell (exact ordered pairing for 2 empty cells; sound union otherwise).
    if empty_count == 2 {
        let c0 = empty_cells[0];
        let c1 = empty_cells[1];
        let mut allow0 = 0u16;
        let mut allow1 = 0u16;

        for &combo in combos {
            if (combo & placed_mask) != 0 || (combo & union_cands) != combo {
                continue;
            }

            let low = combo.isolate_lowest_one();
            let high = combo ^ low;

            if (candidates[c0] & low) != 0 && (candidates[c1] & high) != 0 {
                allow0 |= low;
                allow1 |= high;
            }
            if (candidates[c0] & high) != 0 && (candidates[c1] & low) != 0 {
                allow0 |= high;
                allow1 |= low;
            }
        }

        if (candidates[c0] & allow0) == 0 || (candidates[c1] & allow1) == 0 {
            return CagePruningOutcome::Contradiction;
        }

        entries[0] = (c0, allow0);
        entries[1] = (c1, allow1);

        return CagePruningOutcome::Feasible { entries, len: 2 };
    }

    let mut allowed_union = 0u16;

    'combo_loop: for &combo in combos {
        if (combo & placed_mask) != 0 || (combo & union_cands) != combo {
            continue;
        }

        for &cell in &empty_cells[..empty_count] {
            if (candidates[cell] & combo) == 0 {
                continue 'combo_loop;
            }
        }

        allowed_union |= combo;
    }

    if allowed_union == 0 {
        return CagePruningOutcome::Contradiction;
    }

    for (idx, &cell) in empty_cells[..empty_count].iter().enumerate() {
        if (candidates[cell] & allowed_union) == 0 {
            return CagePruningOutcome::Contradiction;
        }
        entries[idx] = (cell, allowed_union);
    }

    CagePruningOutcome::Feasible {
        entries,
        len: empty_count,
    }
}

#[cfg(test)]
mod tests {
    use super::{CagePruningOutcome, evaluate_cage_pruning};
    use crate::model::{ALL_DIGITS_MASK, Cage, digit_bit};

    #[test]
    fn test_two_cell_asymmetric_pair_pruning_and_contradiction() {
        let board = [0u8; 81];
        let mut cands = [ALL_DIGITS_MASK; 81];

        // Sum 5 has combos {1,4} and {2,3}. Cell 0 can only hold {1,2}; cell 1 can only hold {4,9}.
        // Only (1, 4) pairs cleanly across cell 0 and cell 1.
        cands[0] = digit_bit(1) | digit_bit(2);
        cands[1] = digit_bit(4) | digit_bit(9);

        let cage = Cage {
            cells: vec![0, 1],
            sum: 5,
        };

        let outcome = evaluate_cage_pruning(&board, &cands, &cage);
        assert_eq!(
            outcome,
            CagePruningOutcome::Feasible {
                entries: [
                    (0, digit_bit(1)),
                    (1, digit_bit(4)),
                    (0, 0),
                    (0, 0),
                    (0, 0),
                    (0, 0),
                    (0, 0),
                    (0, 0),
                    (0, 0),
                ],
                len: 2,
            }
        );

        // Removing digit 4 from cell 1 eliminates every valid combination -> Contradiction.
        cands[1] = digit_bit(9);
        assert_eq!(
            evaluate_cage_pruning(&board, &cands, &cage),
            CagePruningOutcome::Contradiction
        );
    }

    #[test]
    fn test_three_cell_union_pruning_and_sum_overflow() {
        let mut board = [0u8; 81];
        let cands = [ALL_DIGITS_MASK; 81];

        // 3-cell cage summing to 6 forces digits strictly within {1, 2, 3}.
        let cage = Cage {
            cells: vec![0, 1, 2],
            sum: 6,
        };

        let expected_mask = digit_bit(1) | digit_bit(2) | digit_bit(3);
        match evaluate_cage_pruning(&board, &cands, &cage) {
            CagePruningOutcome::Feasible { entries, len } => {
                assert_eq!(len, 3);
                assert_eq!(entries[0], (0, expected_mask));
                assert_eq!(entries[1], (1, expected_mask));
                assert_eq!(entries[2], (2, expected_mask));
            }
            CagePruningOutcome::Contradiction => panic!("expected feasible 3-cell cage"),
        }

        // Placing 7 immediately exceeds target sum 6 -> Contradiction.
        board[0] = 7;
        assert_eq!(
            evaluate_cage_pruning(&board, &cands, &cage),
            CagePruningOutcome::Contradiction
        );
    }
}
