//! L1 Basic logical deductions: Naked Single and Hidden Single across any 9-cell house.

use crate::model::{ConstraintSet, TechniqueId, bit_to_digit, digit_bit};

use super::LogicStep;

/// L1: Naked Single (empty cell with exactly one legal candidate remaining).
pub(super) fn find_naked_single(board: &[u8; 81], candidates: &[u16; 81]) -> Option<LogicStep> {
    for cell in 0..81 {
        if board[cell] == 0 && candidates[cell].count_ones() == 1 {
            return Some(LogicStep {
                technique: TechniqueId::NakedSingle,
                tier: 1,
                focus_cells: vec![cell],
                placement: Some((cell, bit_to_digit(candidates[cell]))),
                eliminations: Vec::new(),
                links: Vec::new(),
            });
        }
    }

    None
}

/// L1: Hidden Single across any 9-cell house (rows, columns, boxes, Jigsaw regions, diagonals).
pub(super) fn find_hidden_single(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    for house in constraints.houses() {
        let mut placed = 0u16;
        let mut once = 0u16;
        let mut twice = 0u16;

        for &cell in house {
            if board[cell] != 0 {
                placed |= digit_bit(board[cell]);
            } else {
                let mask = candidates[cell];
                twice |= once & mask;
                once |= mask;
            }
        }

        let singles = once & !twice & !placed;
        if singles == 0 {
            continue;
        }

        let bit = singles.isolate_lowest_one();
        let digit = bit_to_digit(bit);

        for &cell in house {
            if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                return Some(LogicStep {
                    technique: TechniqueId::HiddenSingle,
                    tier: 1,
                    focus_cells: house.to_vec(),
                    placement: Some((cell, digit)),
                    eliminations: Vec::new(),
                    links: Vec::new(),
                });
            }
        }
    }

    None
}
