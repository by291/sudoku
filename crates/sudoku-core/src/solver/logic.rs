//! Staged human-style logical deduction engine (L1 Basic -> L2 Intermediate -> L3 Advanced).
//!
//! Shared by both the hybrid difficulty grader (`analysis::grader`) and the stateless
//! placement-oriented hint engine (`analysis::hint`).

use crate::model::{ConstraintSet, TechniqueId, bit_to_digit, digit_bit};

/// Single logical deduction step producing either a concrete placement or candidate eliminations.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LogicStep {
    pub technique: TechniqueId,
    /// Rule complexity tier: 1 = Basic, 2 = Intermediate, 3 = Advanced.
    pub tier: u8,
    /// Primary cells/house motivating the deduction (used for directional hint highlights).
    pub focus_cells: Vec<usize>,
    /// Concrete placement `(cell, digit)` if this step directly solves a cell.
    pub placement: Option<(usize, u8)>,
    /// Candidate eliminations `(cell, digit)` if this step narrows candidates.
    pub eliminations: Vec<(usize, u8)>,
}

/// Searches for the next logical step in strict L1 -> L2 -> L3 order.
pub fn find_next_logic_step(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    // --- L1: Basic deductions ---
    if let Some(step) = find_naked_single(board, candidates) {
        return Some(step);
    }
    if let Some(step) = find_hidden_single(board, candidates, constraints) {
        return Some(step);
    }
    if !constraints.cages().is_empty() {
        if let Some(step) = find_killer_cage_single(board, candidates, constraints) {
            return Some(step);
        }
        if let Some(step) = find_killer_cage_pruning(board, candidates, constraints, 2, 1) {
            return Some(step);
        }
    }

    // --- L2: Intermediate deductions ---
    if !constraints.cages().is_empty() {
        if let Some(step) = find_killer_rule_of_45(board, candidates, constraints) {
            return Some(step);
        }
        if let Some(step) = find_killer_cage_pruning(board, candidates, constraints, 9, 2) {
            return Some(step);
        }
    }
    if let Some(step) = find_pointing_claiming(board, candidates, constraints) {
        return Some(step);
    }
    if let Some(step) = find_naked_pair(board, candidates, constraints) {
        return Some(step);
    }
    if let Some(step) = find_hidden_pair(board, candidates, constraints) {
        return Some(step);
    }

    // --- L3: Advanced deductions ---
    if let Some(step) = find_naked_triple(board, candidates, constraints) {
        return Some(step);
    }
    if let Some(step) = find_hidden_triple(board, candidates, constraints) {
        return Some(step);
    }
    if let Some(step) = find_x_wing(board, candidates) {
        return Some(step);
    }
    if let Some(step) = find_xy_wing(board, candidates, constraints) {
        return Some(step);
    }

    None
}

/// Expands all set bits of `mask` into `(cell, digit)` elimination entries.
fn push_mask_eliminations(out: &mut Vec<(usize, u8)>, cell: usize, mut mask: u16) {
    while mask != 0 {
        let bit = mask & mask.wrapping_neg();
        out.push((cell, bit_to_digit(bit)));
        mask ^= bit;
    }
}

/// L1: Naked Single (empty cell with exactly one legal candidate).
fn find_naked_single(board: &[u8; 81], candidates: &[u16; 81]) -> Option<LogicStep> {
    for cell in 0..81 {
        if board[cell] == 0 && candidates[cell].count_ones() == 1 {
            return Some(LogicStep {
                technique: TechniqueId::NakedSingle,
                tier: 1,
                focus_cells: vec![cell],
                placement: Some((cell, bit_to_digit(candidates[cell]))),
                eliminations: Vec::new(),
            });
        }
    }

    None
}

/// L1: Hidden Single across any 9-cell house (rows, cols, boxes, Jigsaw regions, diagonals).
fn find_hidden_single(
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
                let m = candidates[cell];
                twice |= once & m;
                once |= m;
            }
        }

        let singles = once & !twice & !placed;
        if singles != 0 {
            let bit = singles & singles.wrapping_neg();
            let digit = bit_to_digit(bit);

            for &cell in house {
                if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                    return Some(LogicStep {
                        technique: TechniqueId::HiddenSingle,
                        tier: 1,
                        focus_cells: house.to_vec(),
                        placement: Some((cell, digit)),
                        eliminations: Vec::new(),
                    });
                }
            }
        }
    }

    None
}

/// L1: Killer Cage Single (only one empty cell remains in a cage -> exact remainder).
fn find_killer_cage_single(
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
                });
            }
        }
    }

    None
}

/// L1 / L2: Killer cage combination pruning (`max_empty_len == 2` at L1, multi-cell at L2).
fn find_killer_cage_pruning(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
    max_empty_len: usize,
    tier: u8,
) -> Option<LogicStep> {
    for cage in constraints.cages() {
        let mut placed_sum = 0u8;
        let mut placed_mask = 0u16;
        let mut empty_cells = Vec::new();

        for &cell in &cage.cells {
            let v = board[cell];
            if v != 0 {
                placed_sum = placed_sum.saturating_add(v);
                placed_mask |= digit_bit(v);
            } else {
                empty_cells.push(cell);
            }
        }

        let len = empty_cells.len();
        if len < 2 || len > max_empty_len || placed_sum >= cage.sum {
            continue;
        }

        let rem_sum = cage.sum - placed_sum;
        let combos = ConstraintSet::cage_combos(len, rem_sum);
        if combos.is_empty() {
            continue;
        }

        let mut union_cands = 0u16;
        for &c in &empty_cells {
            union_cands |= candidates[c];
        }

        let mut eliminations = Vec::new();

        if len == 2 {
            let c0 = empty_cells[0];
            let c1 = empty_cells[1];
            let mut allow0 = 0u16;
            let mut allow1 = 0u16;

            for &combo in combos {
                if (combo & placed_mask) != 0 || (combo & union_cands) != combo {
                    continue;
                }
                let low = combo & combo.wrapping_neg();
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

            push_mask_eliminations(&mut eliminations, c0, candidates[c0] & !allow0);
            push_mask_eliminations(&mut eliminations, c1, candidates[c1] & !allow1);
        } else {
            let mut allowed_union = 0u16;

            'combo: for &combo in combos {
                if (combo & placed_mask) != 0 || (combo & union_cands) != combo {
                    continue;
                }
                for &c in &empty_cells {
                    if (candidates[c] & combo) == 0 {
                        continue 'combo;
                    }
                }
                allowed_union |= combo;
            }

            for &c in &empty_cells {
                push_mask_eliminations(&mut eliminations, c, candidates[c] & !allowed_union);
            }
        }

        if !eliminations.is_empty() {
            return Some(LogicStep {
                technique: TechniqueId::KillerCagePruning,
                tier,
                focus_cells: cage.cells.clone(),
                placement: None,
                eliminations,
            });
        }
    }

    None
}

/// L2: Killer Rule of 45 (single innie or single outie on any 9-cell house).
fn find_killer_rule_of_45(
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
        for &c in house {
            house_mask |= 1u128 << c;
        }

        let mut contained_sum = 0u16;
        let mut contained_cells = 0u128;
        let mut touching_sum = 0u16;
        let mut touching_cells = 0u128;

        for cage in cages {
            let mut cmask = 0u128;
            for &c in &cage.cells {
                cmask |= 1u128 << c;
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
            let c = iter.trailing_zeros() as usize;
            iter &= iter - 1;

            if board[c] != 0 {
                extra_placed_sum += board[c] as u16;
            } else {
                target_empty = Some(c);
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
                let c = out_iter.trailing_zeros() as usize;
                out_iter &= out_iter - 1;

                if board[c] != 0 {
                    out_placed_sum += board[c] as u16;
                } else {
                    out_target = Some(c);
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
                    });
                }
            }
        }
    }

    None
}

/// L2: Generalized Locked Candidates (Pointing / Claiming) across any two intersecting houses.
fn find_pointing_claiming(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    let houses = constraints.houses();

    for (idx_a, house_a) in houses.iter().enumerate() {
        for digit in 1..=9u8 {
            let bit = digit_bit(digit);
            let mut cells_with_d = Vec::with_capacity(4);

            for &c in house_a {
                if board[c] == 0 && (candidates[c] & bit) != 0 {
                    cells_with_d.push(c);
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
                if !cells_with_d.iter().all(|c| house_b.contains(c)) {
                    continue;
                }

                let mut eliminations = Vec::new();
                for &c in house_b {
                    if board[c] == 0 && (candidates[c] & bit) != 0 && !cells_with_d.contains(&c) {
                        eliminations.push((c, digit));
                    }
                }

                if !eliminations.is_empty() {
                    return Some(LogicStep {
                        technique: TechniqueId::PointingClaiming,
                        tier: 2,
                        focus_cells: cells_with_d,
                        placement: None,
                        eliminations,
                    });
                }
            }
        }
    }

    None
}

/// L2: Naked Pair within any 9-cell house.
fn find_naked_pair(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    for house in constraints.houses() {
        let bivalue: Vec<usize> = house
            .iter()
            .copied()
            .filter(|&c| board[c] == 0 && candidates[c].count_ones() == 2)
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
                        push_mask_eliminations(&mut eliminations, other, candidates[other] & pair_mask);
                    }
                }

                if !eliminations.is_empty() {
                    return Some(LogicStep {
                        technique: TechniqueId::NakedPair,
                        tier: 2,
                        focus_cells: vec![c1, c2],
                        placement: None,
                        eliminations,
                    });
                }
            }
        }
    }

    None
}

/// L2: Hidden Pair within any 9-cell house.
fn find_hidden_pair(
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
            let mut m = candidates[cell];
            while m != 0 {
                let bit = m & m.wrapping_neg();
                digit_pos[bit_to_digit(bit) as usize] |= 1u16 << pos;
                m ^= bit;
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
                        push_mask_eliminations(&mut eliminations, cell, candidates[cell] & !keep_mask);
                    }
                }

                if !eliminations.is_empty() {
                    return Some(LogicStep {
                        technique: TechniqueId::HiddenPair,
                        tier: 2,
                        focus_cells,
                        placement: None,
                        eliminations,
                    });
                }
            }
        }
    }

    None
}

/// L3: Naked Triple within any 9-cell house.
fn find_naked_triple(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    for house in constraints.houses() {
        let eligible: Vec<usize> = house
            .iter()
            .copied()
            .filter(|&c| board[c] == 0 && (2..=3).contains(&candidates[c].count_ones()))
            .collect();

        if eligible.len() < 3 {
            continue;
        }

        for i in 0..eligible.len() {
            for j in (i + 1)..eligible.len() {
                for k in (j + 1)..eligible.len() {
                    let (c1, c2, c3) = (eligible[i], eligible[j], eligible[k]);
                    let union = candidates[c1] | candidates[c2] | candidates[c3];
                    if union.count_ones() != 3 {
                        continue;
                    }

                    let mut eliminations = Vec::new();
                    for &other in house {
                        if other != c1 && other != c2 && other != c3 && board[other] == 0 {
                            push_mask_eliminations(&mut eliminations, other, candidates[other] & union);
                        }
                    }

                    if !eliminations.is_empty() {
                        return Some(LogicStep {
                            technique: TechniqueId::NakedTriple,
                            tier: 3,
                            focus_cells: vec![c1, c2, c3],
                            placement: None,
                            eliminations,
                        });
                    }
                }
            }
        }
    }

    None
}

/// L3: Hidden Triple within any 9-cell house.
fn find_hidden_triple(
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
            let mut m = candidates[cell];
            while m != 0 {
                let bit = m & m.wrapping_neg();
                digit_pos[bit_to_digit(bit) as usize] |= 1u16 << pos;
                m ^= bit;
            }
        }

        let eligible_digits: Vec<u8> = (1..=9u8)
            .filter(|&d| (2..=3).contains(&digit_pos[d as usize].count_ones()))
            .collect();

        if eligible_digits.len() < 3 {
            continue;
        }

        for i in 0..eligible_digits.len() {
            for j in (i + 1)..eligible_digits.len() {
                for k in (j + 1)..eligible_digits.len() {
                    let (d1, d2, d3) = (eligible_digits[i], eligible_digits[j], eligible_digits[k]);
                    let pos_union = digit_pos[d1 as usize]
                        | digit_pos[d2 as usize]
                        | digit_pos[d3 as usize];

                    if pos_union.count_ones() != 3 {
                        continue;
                    }

                    let keep = digit_bit(d1) | digit_bit(d2) | digit_bit(d3);
                    let mut focus_cells = Vec::with_capacity(3);
                    let mut eliminations = Vec::new();

                    for (pos, &cell) in house.iter().enumerate() {
                        if (pos_union & (1u16 << pos)) != 0 {
                            focus_cells.push(cell);
                            push_mask_eliminations(&mut eliminations, cell, candidates[cell] & !keep);
                        }
                    }

                    if !eliminations.is_empty() {
                        return Some(LogicStep {
                            technique: TechniqueId::HiddenTriple,
                            tier: 3,
                            focus_cells,
                            placement: None,
                            eliminations,
                        });
                    }
                }
            }
        }
    }

    None
}

/// L3: Row-based and column-based X-Wing fish elimination.
fn find_x_wing(board: &[u8; 81], candidates: &[u16; 81]) -> Option<LogicStep> {
    for digit in 1..=9u8 {
        let bit = digit_bit(digit);

        // 1. Row-based X-Wing.
        let mut row_masks = [0u16; 9];
        for r in 0..9 {
            for c in 0..9 {
                let cell = r * 9 + c;
                if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                    row_masks[r] |= 1u16 << c;
                }
            }
        }

        for r1 in 0..9 {
            if row_masks[r1].count_ones() != 2 {
                continue;
            }
            for r2 in (r1 + 1)..9 {
                if row_masks[r2] != row_masks[r1] {
                    continue;
                }

                let c1 = row_masks[r1].trailing_zeros() as usize;
                let c2 = (row_masks[r1] ^ (1u16 << c1)).trailing_zeros() as usize;
                let mut eliminations = Vec::new();

                for r in 0..9 {
                    if r == r1 || r == r2 {
                        continue;
                    }
                    for c in [c1, c2] {
                        let cell = r * 9 + c;
                        if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                            eliminations.push((cell, digit));
                        }
                    }
                }

                if !eliminations.is_empty() {
                    return Some(LogicStep {
                        technique: TechniqueId::XWing,
                        tier: 3,
                        focus_cells: vec![r1 * 9 + c1, r1 * 9 + c2, r2 * 9 + c1, r2 * 9 + c2],
                        placement: None,
                        eliminations,
                    });
                }
            }
        }

        // 2. Column-based X-Wing.
        let mut col_masks = [0u16; 9];
        for c in 0..9 {
            for r in 0..9 {
                let cell = r * 9 + c;
                if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                    col_masks[c] |= 1u16 << r;
                }
            }
        }

        for c1 in 0..9 {
            if col_masks[c1].count_ones() != 2 {
                continue;
            }
            for c2 in (c1 + 1)..9 {
                if col_masks[c2] != col_masks[c1] {
                    continue;
                }

                let r1 = col_masks[c1].trailing_zeros() as usize;
                let r2 = (col_masks[c1] ^ (1u16 << r1)).trailing_zeros() as usize;
                let mut eliminations = Vec::new();

                for c in 0..9 {
                    if c == c1 || c == c2 {
                        continue;
                    }
                    for r in [r1, r2] {
                        let cell = r * 9 + c;
                        if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                            eliminations.push((cell, digit));
                        }
                    }
                }

                if !eliminations.is_empty() {
                    return Some(LogicStep {
                        technique: TechniqueId::XWing,
                        tier: 3,
                        focus_cells: vec![r1 * 9 + c1, r2 * 9 + c1, r1 * 9 + c2, r2 * 9 + c2],
                        placement: None,
                        eliminations,
                    });
                }
            }
        }
    }

    None
}

/// L3: Generic XY-Wing over arbitrary `peers` bitsets (naturally supports Anti-Knight & Diagonal).
fn find_xy_wing(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    let bivalue: Vec<usize> = (0..81)
        .filter(|&c| board[c] == 0 && candidates[c].count_ones() == 2)
        .collect();

    for &pivot in &bivalue {
        let p_mask = candidates[pivot];
        let x_bit = p_mask & p_mask.wrapping_neg();
        let y_bit = p_mask ^ x_bit;
        let pivot_peers = constraints.peers(pivot);

        let mut x_wings = Vec::new();
        let mut y_wings = Vec::new();

        for &wing in &bivalue {
            if wing == pivot || (pivot_peers & (1u128 << wing)) == 0 {
                continue;
            }
            let w_mask = candidates[wing];
            if (w_mask & p_mask).count_ones() != 1 {
                continue;
            }

            if (w_mask & x_bit) != 0 {
                x_wings.push((wing, w_mask ^ x_bit));
            } else {
                y_wings.push((wing, w_mask ^ y_bit));
            }
        }

        for &(w1, z1) in &x_wings {
            for &(w2, z2) in &y_wings {
                if z1 != z2 || w1 == w2 {
                    continue;
                }

                let z_digit = bit_to_digit(z1);
                let common_peers = constraints.peers(w1) & constraints.peers(w2);
                let mut eliminations = Vec::new();
                let mut iter = common_peers;

                while iter != 0 {
                    let target = iter.trailing_zeros() as usize;
                    iter &= iter - 1;

                    if target != pivot && board[target] == 0 && (candidates[target] & z1) != 0 {
                        eliminations.push((target, z_digit));
                    }
                }

                if !eliminations.is_empty() {
                    return Some(LogicStep {
                        technique: TechniqueId::XYWing,
                        tier: 3,
                        focus_cells: vec![pivot, w1, w2],
                        placement: None,
                        eliminations,
                    });
                }
            }
        }
    }

    None
}

#[cfg(test)]
mod tests {
    use super::find_next_logic_step;
    use crate::model::{ALL_DIGITS_MASK, Cage, ConstraintSet, TechniqueId, VariantKind, digit_bit};

    #[test]
    fn test_l1_naked_and_hidden_singles() {
        let classic = ConstraintSet::from_variant(VariantKind::Classic, None, &[]);
        let board = [0u8; 81];
        let mut cands = [ALL_DIGITS_MASK; 81];
        cands[0] = digit_bit(7);

        let step = find_next_logic_step(&board, &cands, &classic).expect("should find naked single");
        assert_eq!(step.technique, TechniqueId::NakedSingle);
        assert_eq!(step.tier, 1);
        assert_eq!(step.placement, Some((0, 7)));

        let diagonal = ConstraintSet::from_variant(VariantKind::Diagonal, None, &[]);
        let mut diag_cands = [digit_bit(1) | digit_bit(2); 81];
        diag_cands[40] = digit_bit(1) | digit_bit(2) | digit_bit(9);

        let step2 =
            find_next_logic_step(&board, &diag_cands, &diagonal).expect("should find hidden single");
        assert_eq!(step2.technique, TechniqueId::HiddenSingle);
        assert_eq!(step2.tier, 1);
        assert_eq!(step2.placement, Some((40, 9)));

        let cages = vec![Cage {
            cells: vec![0, 1],
            sum: 11,
        }];
        let killer = ConstraintSet::from_variant(VariantKind::Killer, None, &cages);
        let mut killer_board = [0u8; 81];
        killer_board[0] = 4;
        let mut killer_cands = [digit_bit(1) | digit_bit(2) | digit_bit(7); 81];
        killer_cands[0] = digit_bit(4);

        let step3 = find_next_logic_step(&killer_board, &killer_cands, &killer)
            .expect("should find killer cage single");
        assert_eq!(step3.technique, TechniqueId::KillerCageSingle);
        assert_eq!(step3.tier, 1);
        assert_eq!(step3.placement, Some((1, 7)));
    }

    #[test]
    fn test_l2_pointing_pairs_and_killer_45() {
        let classic = ConstraintSet::from_variant(VariantKind::Classic, None, &[]);
        let board = [0u8; 81];
        let base = ALL_DIGITS_MASK & !digit_bit(5);
        let mut cands = [ALL_DIGITS_MASK; 81];

        for r in 0..3 {
            for c in 0..3 {
                let idx = r * 9 + c;
                if idx != 0 && idx != 1 {
                    cands[idx] = base;
                }
            }
        }

        let step = find_next_logic_step(&board, &cands, &classic).expect("should find pointing");
        assert_eq!(step.technique, TechniqueId::PointingClaiming);
        assert_eq!(step.tier, 2);
        assert!(step.eliminations.contains(&(5, 5)));

        let cages = vec![
            Cage { cells: vec![0, 1], sum: 11 },
            Cage { cells: vec![2, 3], sum: 9 },
            Cage { cells: vec![4, 5], sum: 10 },
            Cage { cells: vec![6, 7], sum: 10 },
            Cage { cells: vec![8, 17], sum: 12 },
        ];
        let killer = ConstraintSet::from_variant(VariantKind::Killer, None, &cages);
        let mut cur_cands = [ALL_DIGITS_MASK; 81];
        let mut found_45 = false;

        for _ in 0..16 {
            let Some(s) = find_next_logic_step(&board, &cur_cands, &killer) else {
                break;
            };
            if s.technique == TechniqueId::KillerRuleOf45 {
                assert_eq!(s.placement, Some((8, 5)));
                found_45 = true;
                break;
            }
            for (c, d) in s.eliminations {
                cur_cands[c] &= !digit_bit(d);
            }
        }

        assert!(found_45, "expected KillerRuleOf45 to deduce cell 8 = 5");
    }

    #[test]
    fn test_l3_triples_xwing_xywing() {
        let classic = ConstraintSet::from_variant(VariantKind::Classic, None, &[]);
        let board = [0u8; 81];
        let mut cands = [ALL_DIGITS_MASK; 81];
        for c in 0..9 {
            if c != 2 && c != 7 {
                cands[1 * 9 + c] &= !digit_bit(6);
                cands[5 * 9 + c] &= !digit_bit(6);
            }
        }

        let step = find_next_logic_step(&board, &cands, &classic).expect("should find X-Wing");
        assert_eq!(step.technique, TechniqueId::XWing);
        assert_eq!(step.tier, 3);
        assert!(step.eliminations.contains(&(2, 6)));

        let anti_knight = ConstraintSet::from_variant(VariantKind::AntiKnight, None, &[]);
        let mut ak_cands = [ALL_DIGITS_MASK; 81];
        ak_cands[4 * 9 + 4] = digit_bit(1) | digit_bit(2);
        ak_cands[4 * 9] = digit_bit(1) | digit_bit(3);
        ak_cands[2 * 9 + 3] = digit_bit(2) | digit_bit(3);

        let ak_step =
            find_next_logic_step(&board, &ak_cands, &anti_knight).expect("should find XY-Wing");
        assert_eq!(ak_step.technique, TechniqueId::XYWing);
        assert_eq!(ak_step.tier, 3);
        assert!(ak_step.eliminations.contains(&(2 * 9, 3)));
    }
}
