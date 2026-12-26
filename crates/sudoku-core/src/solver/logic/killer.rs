//! Killer Sudoku logical deductions: Cage Single, Cage Combination Pruning, and Rule of 45.

use crate::model::{ConstraintSet, TechniqueId, digit_bit};
use crate::solver::killer_pruning::{CagePruningOutcome, evaluate_cage_pruning};

use super::{LogicStep, push_mask_eliminations};

/// L1: Killer Cage Single (only one empty cell remains in a cage -> exact remainder).
pub(super) fn find_killer_cage_single(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    for cage in constraints.cages() {
        let mut placed_sum = 0u8;
        let mut empty_cell = None;
        let mut empty_count = 0usize;

        for &cell in &cage.cells {
            if board[cell] != 0 {
                placed_sum = placed_sum.saturating_add(board[cell]);
            } else {
                empty_cell = Some(cell);
                empty_count += 1;
            }
        }

        if empty_count == 1
            && let Some(cell) = empty_cell
            && cage.sum > placed_sum
        {
            let digit = cage.sum - placed_sum;
            if (1..=9).contains(&digit) && (candidates[cell] & digit_bit(digit)) != 0 {
                return Some(LogicStep {
                    technique: TechniqueId::KillerCageSingle,
                    tier: 1,
                    focus_cells: cage.cells.clone(),
                    placement: Some((cell, digit)),
                    eliminations: Vec::new(),
                    links: Vec::new(),
                });
            }
        }
    }

    None
}

/// L1 / L2: Killer cage combination pruning (`max_empty_len == 2` at L1, multi-cell at L2).
///
/// Delegates exact 2-cell pairing and multi-cell union filtering to `solver::killer_pruning`
/// so logical hints and exact propagation apply identical arithmetic constraints.
pub(super) fn find_killer_cage_pruning(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
    max_empty_len: usize,
    tier: u8,
) -> Option<LogicStep> {
    for cage in constraints.cages() {
        let empty_count = cage.cells.iter().filter(|&&cell| board[cell] == 0).count();
        if empty_count < 2 || empty_count > max_empty_len {
            continue;
        }

        let CagePruningOutcome::Feasible { entries, len } =
            evaluate_cage_pruning(board, candidates, cage)
        else {
            continue;
        };

        let mut eliminations = Vec::new();
        for &(cell, allowed_mask) in &entries[..len] {
            push_mask_eliminations(&mut eliminations, cell, candidates[cell] & !allowed_mask);
        }

        if !eliminations.is_empty() {
            return Some(LogicStep {
                technique: TechniqueId::KillerCagePruning,
                tier,
                focus_cells: cage.cells.clone(),
                placement: None,
                eliminations,
                links: Vec::new(),
            });
        }
    }

    None
}

/// L2: Killer Rule of 45 (single innie or single outie on any 9-cell house).
pub(super) fn find_killer_rule_of_45(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    let cages = constraints.cages();
    if cages.is_empty() {
        return None;
    }

    for house in constraints.houses() {
        let mut house_mask = 0u128;
        for &cell in house {
            house_mask |= 1u128 << cell;
        }

        let mut contained_sum = 0u16;
        let mut contained_cells = 0u128;
        let mut touching_sum = 0u16;
        let mut touching_cells = 0u128;

        for cage in cages {
            let mut cmask = 0u128;
            for &cell in &cage.cells {
                cmask |= 1u128 << cell;
            }

            if (cmask & house_mask) == 0 {
                continue;
            }

            touching_sum += cage.sum as u16;
            touching_cells |= cmask;

            if (cmask & !house_mask) == 0 {
                contained_sum += cage.sum as u16;
                contained_cells |= cmask;
            }
        }

        // Case A (single innie): exactly one empty cell inside the house lies outside contained cages.
        let rem_inside = house_mask & !contained_cells;
        let mut extra_placed_sum = 0u16;
        let mut target_empty = None;
        let mut empty_cnt = 0usize;
        let mut iter = rem_inside;

        while iter != 0 {
            let cell = iter.trailing_zeros() as usize;
            iter &= iter - 1;

            if board[cell] != 0 {
                extra_placed_sum += board[cell] as u16;
            } else {
                target_empty = Some(cell);
                empty_cnt += 1;
            }
        }

        if empty_cnt == 1
            && let Some(cell) = target_empty
        {
            let known = contained_sum + extra_placed_sum;
            if known < 45 {
                let digit = (45 - known) as u8;
                if (1..=9).contains(&digit) && (candidates[cell] & digit_bit(digit)) != 0 {
                    return Some(LogicStep {
                        technique: TechniqueId::KillerRuleOf45,
                        tier: 2,
                        focus_cells: house.to_vec(),
                        placement: Some((cell, digit)),
                        eliminations: Vec::new(),
                        links: Vec::new(),
                    });
                }
            }
        }

        // Case B (single outie): touching cages cover the entire house and protrude by one empty cell.
        if (touching_cells & house_mask) == house_mask {
            let rem_outside = touching_cells & !house_mask;
            let mut out_placed_sum = 0u16;
            let mut out_target = None;
            let mut out_empty = 0usize;
            let mut out_iter = rem_outside;

            while out_iter != 0 {
                let cell = out_iter.trailing_zeros() as usize;
                out_iter &= out_iter - 1;

                if board[cell] != 0 {
                    out_placed_sum += board[cell] as u16;
                } else {
                    out_target = Some(cell);
                    out_empty += 1;
                }
            }

            if out_empty == 1
                && let Some(cell) = out_target
                && touching_sum > 45 + out_placed_sum
            {
                let digit = (touching_sum - 45 - out_placed_sum) as u8;
                if (1..=9).contains(&digit) && (candidates[cell] & digit_bit(digit)) != 0 {
                    return Some(LogicStep {
                        technique: TechniqueId::KillerRuleOf45,
                        tier: 2,
                        focus_cells: house.to_vec(),
                        placement: Some((cell, digit)),
                        eliminations: Vec::new(),
                        links: Vec::new(),
                    });
                }
            }
        }
    }

    None
}
