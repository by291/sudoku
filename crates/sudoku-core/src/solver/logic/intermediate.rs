//! L2 Intermediate logical deductions: Pointing / Claiming, Naked Pair, and Hidden Pair.

use crate::model::{ConstraintSet, TechniqueId, bit_to_digit, digit_bit};

use super::{LogicStep, push_mask_eliminations};

/// L2: Generalized Locked Candidates (Pointing / Claiming) across any two intersecting houses.
pub(super) fn find_pointing_claiming(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    let houses = constraints.houses();

    for (idx_a, house_a) in houses.iter().enumerate() {
        for digit in 1..=9u8 {
            let bit = digit_bit(digit);
            let mut cells_with_d = Vec::with_capacity(4);

            for &cell in house_a {
                if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                    cells_with_d.push(cell);
                }
            }

            if cells_with_d.len() < 2 || cells_with_d.len() > 3 {
                continue;
            }

            let first_cell = cells_with_d[0];
            for &idx_b in constraints.houses_of(first_cell) {
                if idx_b == idx_a {
                    continue;
                }

                let house_b = &houses[idx_b];
                if !cells_with_d.iter().all(|cell| house_b.contains(cell)) {
                    continue;
                }

                let mut eliminations = Vec::new();
                for &cell in house_b {
                    if board[cell] == 0
                        && (candidates[cell] & bit) != 0
                        && !cells_with_d.contains(&cell)
                    {
                        eliminations.push((cell, digit));
                    }
                }

                if !eliminations.is_empty() {
                    return Some(LogicStep {
                        technique: TechniqueId::PointingClaiming,
                        tier: 2,
                        focus_cells: cells_with_d,
                        placement: None,
                        eliminations,
                        links: Vec::new(),
                    });
                }
            }
        }
    }

    None
}

/// L2: Naked Pair within any 9-cell house.
pub(super) fn find_naked_pair(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    for house in constraints.houses() {
        let bivalue: Vec<usize> = house
            .iter()
            .copied()
            .filter(|&cell| board[cell] == 0 && candidates[cell].count_ones() == 2)
            .collect();

        for i in 0..bivalue.len() {
            for j in (i + 1)..bivalue.len() {
                let c1 = bivalue[i];
                let c2 = bivalue[j];
                let pair_mask = candidates[c1];
                if pair_mask != candidates[c2] {
                    continue;
                }

                let mut eliminations = Vec::new();
                for &other in house {
                    if other != c1 && other != c2 && board[other] == 0 {
                        push_mask_eliminations(
                            &mut eliminations,
                            other,
                            candidates[other] & pair_mask,
                        );
                    }
                }

                if !eliminations.is_empty() {
                    return Some(LogicStep {
                        technique: TechniqueId::NakedPair,
                        tier: 2,
                        focus_cells: vec![c1, c2],
                        placement: None,
                        eliminations,
                        links: Vec::new(),
                    });
                }
            }
        }
    }

    None
}

/// L2: Hidden Pair within any 9-cell house.
pub(super) fn find_hidden_pair(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    for house in constraints.houses() {
        let mut digit_pos = [0u16; 10];

        for (pos, &cell) in house.iter().enumerate() {
            if board[cell] != 0 {
                continue;
            }

            let mut mask = candidates[cell];
            while mask != 0 {
                let bit = mask.isolate_lowest_one();
                digit_pos[bit_to_digit(bit) as usize] |= 1u16 << pos;
                mask ^= bit;
            }
        }

        for d1 in 1..=9u8 {
            let p1 = digit_pos[d1 as usize];
            if p1.count_ones() != 2 {
                continue;
            }

            for d2 in (d1 + 1)..=9u8 {
                if digit_pos[d2 as usize] != p1 {
                    continue;
                }

                let keep_mask = digit_bit(d1) | digit_bit(d2);
                let mut focus_cells = Vec::with_capacity(2);
                let mut eliminations = Vec::new();

                for (pos, &cell) in house.iter().enumerate() {
                    if (p1 & (1u16 << pos)) != 0 {
                        focus_cells.push(cell);
                        push_mask_eliminations(
                            &mut eliminations,
                            cell,
                            candidates[cell] & !keep_mask,
                        );
                    }
                }

                if !eliminations.is_empty() {
                    return Some(LogicStep {
                        technique: TechniqueId::HiddenPair,
                        tier: 2,
                        focus_cells,
                        placement: None,
                        eliminations,
                        links: Vec::new(),
                    });
                }
            }
        }
    }

    None
}
