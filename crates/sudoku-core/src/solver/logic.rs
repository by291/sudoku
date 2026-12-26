//! Staged human-style logical deduction engine (L1 Basic -> L2 Intermediate -> L3 Advanced).
//!
//! Shared by both the hybrid difficulty grader (`analysis::grader`) and the stateless
//! placement-oriented hint engine (`analysis::hint`).

use crate::model::{ConstraintSet, HintLink, TechniqueId, VariantKind, bit_to_digit, digit_bit};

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
    /// Visual strong/weak inference links illustrating fish, wing, or chain structures.
    pub links: Vec<HintLink>,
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
    if let Some(step) = find_skyscraper(board, candidates, constraints) {
        return Some(step);
    }
    if let Some(step) = find_swordfish(board, candidates) {
        return Some(step);
    }
    if let Some(step) = find_unique_rectangle(board, candidates, constraints) {
        return Some(step);
    }
    if let Some(step) = find_xy_chain(board, candidates, constraints) {
        return Some(step);
    }

    None
}

/// Expands all set bits of `mask` into `(cell, digit)` elimination entries.
fn push_mask_eliminations(out: &mut Vec<(usize, u8)>, cell: usize, mut mask: u16) {
    while mask != 0 {
        let bit = mask.isolate_lowest_one();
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
                links: Vec::new(),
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
                    links: Vec::new(),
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
                links: Vec::new(),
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
                        links: Vec::new(),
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
                        links: Vec::new(),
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
                        links: Vec::new(),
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
                let bit = m.isolate_lowest_one();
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
                        links: Vec::new(),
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
                            links: Vec::new(),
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
                let bit = m.isolate_lowest_one();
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
                            links: Vec::new(),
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
        for (r, mask) in row_masks.iter_mut().enumerate() {
            for c in 0..9 {
                let cell = r * 9 + c;
                if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                    *mask |= 1u16 << c;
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
                    let a = r1 * 9 + c1;
                    let b = r1 * 9 + c2;
                    let c = r2 * 9 + c1;
                    let d = r2 * 9 + c2;

                    return Some(LogicStep {
                        technique: TechniqueId::XWing,
                        tier: 3,
                        focus_cells: vec![a, b, c, d],
                        placement: None,
                        eliminations,
                        links: vec![
                            HintLink {
                                from_cell: a,
                                from_digit: Some(digit),
                                to_cell: b,
                                to_digit: Some(digit),
                                strong: true,
                            },
                            HintLink {
                                from_cell: c,
                                from_digit: Some(digit),
                                to_cell: d,
                                to_digit: Some(digit),
                                strong: true,
                            },
                            HintLink {
                                from_cell: a,
                                from_digit: Some(digit),
                                to_cell: c,
                                to_digit: Some(digit),
                                strong: false,
                            },
                            HintLink {
                                from_cell: b,
                                from_digit: Some(digit),
                                to_cell: d,
                                to_digit: Some(digit),
                                strong: false,
                            },
                        ],
                    });
                }
            }
        }

        // 2. Column-based X-Wing.
        let mut col_masks = [0u16; 9];
        for (c, mask) in col_masks.iter_mut().enumerate() {
            for r in 0..9 {
                let cell = r * 9 + c;
                if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                    *mask |= 1u16 << r;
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
                    let a = r1 * 9 + c1;
                    let b = r2 * 9 + c1;
                    let c = r1 * 9 + c2;
                    let d = r2 * 9 + c2;

                    return Some(LogicStep {
                        technique: TechniqueId::XWing,
                        tier: 3,
                        focus_cells: vec![a, b, c, d],
                        placement: None,
                        eliminations,
                        links: vec![
                            HintLink {
                                from_cell: a,
                                from_digit: Some(digit),
                                to_cell: b,
                                to_digit: Some(digit),
                                strong: true,
                            },
                            HintLink {
                                from_cell: c,
                                from_digit: Some(digit),
                                to_cell: d,
                                to_digit: Some(digit),
                                strong: true,
                            },
                            HintLink {
                                from_cell: a,
                                from_digit: Some(digit),
                                to_cell: c,
                                to_digit: Some(digit),
                                strong: false,
                            },
                            HintLink {
                                from_cell: b,
                                from_digit: Some(digit),
                                to_cell: d,
                                to_digit: Some(digit),
                                strong: false,
                            },
                        ],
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
        let x_bit = p_mask.isolate_lowest_one();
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
                    let x_digit = bit_to_digit(x_bit);
                    let y_digit = bit_to_digit(y_bit);

                    return Some(LogicStep {
                        technique: TechniqueId::XYWing,
                        tier: 3,
                        focus_cells: vec![pivot, w1, w2],
                        placement: None,
                        eliminations,
                        links: vec![
                            HintLink {
                                from_cell: pivot,
                                from_digit: Some(x_digit),
                                to_cell: w1,
                                to_digit: Some(x_digit),
                                strong: false,
                            },
                            HintLink {
                                from_cell: pivot,
                                from_digit: Some(y_digit),
                                to_cell: w2,
                                to_digit: Some(y_digit),
                                strong: false,
                            },
                        ],
                    });
                }
            }
        }
    }

    None
}

/// Helper collecting all empty cells carrying `digit` that see both `roof_a` and `roof_b`.
fn collect_common_peer_eliminations(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
    roof_a: usize,
    roof_b: usize,
    excluded: &[usize],
    digit: u8,
) -> Vec<(usize, u8)> {
    let bit = digit_bit(digit);
    let mut common = constraints.peers(roof_a) & constraints.peers(roof_b);
    let mut eliminations = Vec::new();

    while common != 0 {
        let target = common.trailing_zeros() as usize;
        common &= common - 1;

        if !excluded.contains(&target) && board[target] == 0 && (candidates[target] & bit) != 0 {
            eliminations.push((target, digit));
        }
    }

    eliminations
}

/// L3: Single-digit short chains — parallel Skyscraper (rows/cols) and generalized 2-String Kite.
///
/// Both patterns form a 3-link alternating chain `strong -> weak -> strong` on one digit `d`,
/// forcing at least one endpoint ("roof") to contain `d` and eliminating `d` from their common peers.
fn find_skyscraper(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    for digit in 1..=9u8 {
        let bit = digit_bit(digit);

        let mut row_pairs: Vec<(usize, usize)> = Vec::new();
        for r in 0..9 {
            let mut found = [0usize; 2];
            let mut cnt = 0usize;
            for c in 0..9 {
                let cell = r * 9 + c;
                if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                    if cnt < 2 {
                        found[cnt] = cell;
                    }
                    cnt += 1;
                }
            }
            if cnt == 2 {
                row_pairs.push((found[0], found[1]));
            }
        }

        let mut col_pairs: Vec<(usize, usize)> = Vec::new();
        for c in 0..9 {
            let mut found = [0usize; 2];
            let mut cnt = 0usize;
            for r in 0..9 {
                let cell = r * 9 + c;
                if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                    if cnt < 2 {
                        found[cnt] = cell;
                    }
                    cnt += 1;
                }
            }
            if cnt == 2 {
                col_pairs.push((found[0], found[1]));
            }
        }

        // 1. Row-based Skyscraper: two row conjugate pairs sharing exactly one aligned column base.
        for i in 0..row_pairs.len() {
            for j in (i + 1)..row_pairs.len() {
                let (a1, b1) = row_pairs[i];
                let (a2, b2) = row_pairs[j];

                let pairs = [
                    (a1, b1, a2, b2),
                    (a1, b1, b2, a2),
                    (b1, a1, a2, b2),
                    (b1, a1, b2, a2),
                ];

                for (base1, roof1, base2, roof2) in pairs {
                    if (base1 % 9) != (base2 % 9) || (roof1 % 9) == (roof2 % 9) {
                        continue;
                    }

                    let excluded = [base1, roof1, base2, roof2];
                    let eliminations = collect_common_peer_eliminations(
                        board,
                        candidates,
                        constraints,
                        roof1,
                        roof2,
                        &excluded,
                        digit,
                    );

                    if !eliminations.is_empty() {
                        return Some(LogicStep {
                            technique: TechniqueId::Skyscraper,
                            tier: 3,
                            focus_cells: vec![roof1, base1, base2, roof2],
                            placement: None,
                            eliminations,
                            links: vec![
                                HintLink {
                                    from_cell: roof1,
                                    from_digit: Some(digit),
                                    to_cell: base1,
                                    to_digit: Some(digit),
                                    strong: true,
                                },
                                HintLink {
                                    from_cell: base1,
                                    from_digit: Some(digit),
                                    to_cell: base2,
                                    to_digit: Some(digit),
                                    strong: false,
                                },
                                HintLink {
                                    from_cell: base2,
                                    from_digit: Some(digit),
                                    to_cell: roof2,
                                    to_digit: Some(digit),
                                    strong: true,
                                },
                            ],
                        });
                    }
                }
            }
        }

        // 2. Column-based Skyscraper: two column conjugate pairs sharing exactly one aligned row base.
        for i in 0..col_pairs.len() {
            for j in (i + 1)..col_pairs.len() {
                let (a1, b1) = col_pairs[i];
                let (a2, b2) = col_pairs[j];

                let pairs = [
                    (a1, b1, a2, b2),
                    (a1, b1, b2, a2),
                    (b1, a1, a2, b2),
                    (b1, a1, b2, a2),
                ];

                for (base1, roof1, base2, roof2) in pairs {
                    if (base1 / 9) != (base2 / 9) || (roof1 / 9) == (roof2 / 9) {
                        continue;
                    }

                    let excluded = [base1, roof1, base2, roof2];
                    let eliminations = collect_common_peer_eliminations(
                        board,
                        candidates,
                        constraints,
                        roof1,
                        roof2,
                        &excluded,
                        digit,
                    );

                    if !eliminations.is_empty() {
                        return Some(LogicStep {
                            technique: TechniqueId::Skyscraper,
                            tier: 3,
                            focus_cells: vec![roof1, base1, base2, roof2],
                            placement: None,
                            eliminations,
                            links: vec![
                                HintLink {
                                    from_cell: roof1,
                                    from_digit: Some(digit),
                                    to_cell: base1,
                                    to_digit: Some(digit),
                                    strong: true,
                                },
                                HintLink {
                                    from_cell: base1,
                                    from_digit: Some(digit),
                                    to_cell: base2,
                                    to_digit: Some(digit),
                                    strong: false,
                                },
                                HintLink {
                                    from_cell: base2,
                                    from_digit: Some(digit),
                                    to_cell: roof2,
                                    to_digit: Some(digit),
                                    strong: true,
                                },
                            ],
                        });
                    }
                }
            }
        }

        // 3. Generalized 2-String Kite: one row conjugate pair and one column conjugate pair linked
        //    by a peer relationship (e.g., same 3×3 box, Jigsaw region, diagonal, or knight peer).
        for &(r_a, r_b) in &row_pairs {
            for &(c_a, c_b) in &col_pairs {
                let combos = [
                    (r_a, r_b, c_a, c_b),
                    (r_a, r_b, c_b, c_a),
                    (r_b, r_a, c_a, c_b),
                    (r_b, r_a, c_b, c_a),
                ];

                for (end_r, roof_r, end_c, roof_c) in combos {
                    if end_r == end_c || roof_r == roof_c || end_r == roof_c || end_c == roof_r {
                        continue;
                    }
                    if (constraints.peers(end_r) & (1u128 << end_c)) == 0 {
                        continue;
                    }

                    let excluded = [end_r, roof_r, end_c, roof_c];
                    let eliminations = collect_common_peer_eliminations(
                        board,
                        candidates,
                        constraints,
                        roof_r,
                        roof_c,
                        &excluded,
                        digit,
                    );

                    if !eliminations.is_empty() {
                        return Some(LogicStep {
                            technique: TechniqueId::Skyscraper,
                            tier: 3,
                            focus_cells: vec![roof_r, end_r, end_c, roof_c],
                            placement: None,
                            eliminations,
                            links: vec![
                                HintLink {
                                    from_cell: roof_r,
                                    from_digit: Some(digit),
                                    to_cell: end_r,
                                    to_digit: Some(digit),
                                    strong: true,
                                },
                                HintLink {
                                    from_cell: end_r,
                                    from_digit: Some(digit),
                                    to_cell: end_c,
                                    to_digit: Some(digit),
                                    strong: false,
                                },
                                HintLink {
                                    from_cell: end_c,
                                    from_digit: Some(digit),
                                    to_cell: roof_c,
                                    to_digit: Some(digit),
                                    strong: true,
                                },
                            ],
                        });
                    }
                }
            }
        }
    }

    None
}

/// L3: Row-based and column-based Swordfish (3×3 fish) elimination.
fn find_swordfish(board: &[u8; 81], candidates: &[u16; 81]) -> Option<LogicStep> {
    for digit in 1..=9u8 {
        let bit = digit_bit(digit);

        // 1. Row-based Swordfish: 3 rows whose candidates fall within at most 3 shared columns.
        let mut row_masks = [0u16; 9];
        for (r, mask) in row_masks.iter_mut().enumerate() {
            for c in 0..9 {
                let cell = r * 9 + c;
                if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                    *mask |= 1u16 << c;
                }
            }
        }

        let eligible_rows: Vec<usize> = (0..9)
            .filter(|&r| (2..=3).contains(&row_masks[r].count_ones()))
            .collect();

        if eligible_rows.len() >= 3 {
            for i in 0..eligible_rows.len() {
                for j in (i + 1)..eligible_rows.len() {
                    for k in (j + 1)..eligible_rows.len() {
                        let (r1, r2, r3) =
                            (eligible_rows[i], eligible_rows[j], eligible_rows[k]);
                        let col_union = row_masks[r1] | row_masks[r2] | row_masks[r3];
                        if col_union.count_ones() != 3 {
                            continue;
                        }

                        let mut eliminations = Vec::new();
                        for r in 0..9 {
                            if r == r1 || r == r2 || r == r3 {
                                continue;
                            }
                            let mut cols = col_union;
                            while cols != 0 {
                                let c = cols.trailing_zeros() as usize;
                                cols &= cols - 1;
                                let cell = r * 9 + c;
                                if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                                    eliminations.push((cell, digit));
                                }
                            }
                        }

                        if !eliminations.is_empty() {
                            let mut focus_cells = Vec::new();
                            let mut links = Vec::new();

                            for r in [r1, r2, r3] {
                                let mut row_cells = Vec::new();
                                let mut cols = row_masks[r];
                                while cols != 0 {
                                    let c = cols.trailing_zeros() as usize;
                                    cols &= cols - 1;
                                    let cell = r * 9 + c;
                                    focus_cells.push(cell);
                                    row_cells.push(cell);
                                }
                                for pair in row_cells.windows(2) {
                                    links.push(HintLink {
                                        from_cell: pair[0],
                                        from_digit: Some(digit),
                                        to_cell: pair[1],
                                        to_digit: Some(digit),
                                        strong: true,
                                    });
                                }
                            }

                            return Some(LogicStep {
                                technique: TechniqueId::Swordfish,
                                tier: 3,
                                focus_cells,
                                placement: None,
                                eliminations,
                                links,
                            });
                        }
                    }
                }
            }
        }

        // 2. Column-based Swordfish: 3 columns whose candidates fall within at most 3 shared rows.
        let mut col_masks = [0u16; 9];
        for (c, mask) in col_masks.iter_mut().enumerate() {
            for r in 0..9 {
                let cell = r * 9 + c;
                if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                    *mask |= 1u16 << r;
                }
            }
        }

        let eligible_cols: Vec<usize> = (0..9)
            .filter(|&c| (2..=3).contains(&col_masks[c].count_ones()))
            .collect();

        if eligible_cols.len() >= 3 {
            for i in 0..eligible_cols.len() {
                for j in (i + 1)..eligible_cols.len() {
                    for k in (j + 1)..eligible_cols.len() {
                        let (c1, c2, c3) =
                            (eligible_cols[i], eligible_cols[j], eligible_cols[k]);
                        let row_union = col_masks[c1] | col_masks[c2] | col_masks[c3];
                        if row_union.count_ones() != 3 {
                            continue;
                        }

                        let mut eliminations = Vec::new();
                        for c in 0..9 {
                            if c == c1 || c == c2 || c == c3 {
                                continue;
                            }
                            let mut rows = row_union;
                            while rows != 0 {
                                let r = rows.trailing_zeros() as usize;
                                rows &= rows - 1;
                                let cell = r * 9 + c;
                                if board[cell] == 0 && (candidates[cell] & bit) != 0 {
                                    eliminations.push((cell, digit));
                                }
                            }
                        }

                        if !eliminations.is_empty() {
                            let mut focus_cells = Vec::new();
                            let mut links = Vec::new();

                            for c in [c1, c2, c3] {
                                let mut col_cells = Vec::new();
                                let mut rows = col_masks[c];
                                while rows != 0 {
                                    let r = rows.trailing_zeros() as usize;
                                    rows &= rows - 1;
                                    let cell = r * 9 + c;
                                    focus_cells.push(cell);
                                    col_cells.push(cell);
                                }
                                for pair in col_cells.windows(2) {
                                    links.push(HintLink {
                                        from_cell: pair[0],
                                        from_digit: Some(digit),
                                        to_cell: pair[1],
                                        to_digit: Some(digit),
                                        strong: true,
                                    });
                                }
                            }

                            return Some(LogicStep {
                                technique: TechniqueId::Swordfish,
                                tier: 3,
                                focus_cells,
                                placement: None,
                                eliminations,
                                links,
                            });
                        }
                    }
                }
            }
        }
    }

    None
}

/// L3: Unique Rectangle Type 1 (deadly-pattern avoidance across 2 rows × 2 cols × 2 boxes).
///
/// Strictly restricted to `VariantKind::Classic` because extra variant constraints (diagonals,
/// knight moves, irregular regions, or Killer cages) can legitimately break a deadly rectangle.
fn find_unique_rectangle(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    if constraints.variant() != VariantKind::Classic {
        return None;
    }

    for r1 in 0..9 {
        for r2 in (r1 + 1)..9 {
            for c1 in 0..9 {
                for c2 in (c1 + 1)..9 {
                    let same_row_band = (r1 / 3) == (r2 / 3);
                    let same_col_band = (c1 / 3) == (c2 / 3);

                    // Exactly two 3×3 boxes are spanned iff the rectangle shares one band but not both.
                    if same_row_band == same_col_band {
                        continue;
                    }

                    let corners = [r1 * 9 + c1, r1 * 9 + c2, r2 * 9 + c1, r2 * 9 + c2];
                    if corners.iter().any(|&cell| board[cell] != 0) {
                        continue;
                    }

                    // Locate a pair mask shared identically by 3 corners while the 4th has extra digits.
                    for roof_idx in 0..4 {
                        let floor_a = corners[(roof_idx + 1) % 4];
                        let floor_b = corners[(roof_idx + 2) % 4];
                        let floor_c = corners[(roof_idx + 3) % 4];
                        let roof = corners[roof_idx];

                        let pair_mask = candidates[floor_a];
                        if pair_mask.count_ones() != 2
                            || candidates[floor_b] != pair_mask
                            || candidates[floor_c] != pair_mask
                        {
                            continue;
                        }

                        if (candidates[roof] & pair_mask) == pair_mask
                            && candidates[roof] != pair_mask
                        {
                            let mut eliminations = Vec::new();
                            push_mask_eliminations(&mut eliminations, roof, pair_mask);

                            return Some(LogicStep {
                                technique: TechniqueId::UniqueRectangle,
                                tier: 3,
                                focus_cells: corners.to_vec(),
                                placement: None,
                                eliminations,
                                links: vec![
                                    HintLink {
                                        from_cell: corners[0],
                                        from_digit: None,
                                        to_cell: corners[1],
                                        to_digit: None,
                                        strong: true,
                                    },
                                    HintLink {
                                        from_cell: corners[1],
                                        from_digit: None,
                                        to_cell: corners[3],
                                        to_digit: None,
                                        strong: true,
                                    },
                                    HintLink {
                                        from_cell: corners[3],
                                        from_digit: None,
                                        to_cell: corners[2],
                                        to_digit: None,
                                        strong: true,
                                    },
                                    HintLink {
                                        from_cell: corners[2],
                                        from_digit: None,
                                        to_cell: corners[0],
                                        to_digit: None,
                                        strong: true,
                                    },
                                ],
                            });
                        }
                    }
                }
            }
        }
    }

    None
}

/// L3: Bounded XY-Chain (length 4..=6 alternating bivalue inference chain).
///
/// Starting from bivalue cell `start = {Z, A}`, follows consecutive bivalue peer cells whose
/// shared link digit forces the chain's far endpoint `end` to contain `Z` whenever `start != Z`.
/// Consequently every common peer of `start` and `end` can eliminate `Z`.
fn find_xy_chain(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    let bivalue: Vec<usize> = (0..81)
        .filter(|&c| board[c] == 0 && candidates[c].count_ones() == 2)
        .collect();

    if bivalue.len() < 4 {
        return None;
    }

    const MAX_CHAIN_LEN: usize = 6;
    const MAX_EXPANSIONS: usize = 2_000;
    let mut expansions = 0usize;

    // Frame holds `(cell, link_in_digit, out_bit)` along the active DFS path.
    struct SearchCtx<'a> {
        board: &'a [u8; 81],
        candidates: &'a [u16; 81],
        constraints: &'a ConstraintSet,
        bivalue: &'a [usize],
        expansions: &'a mut usize,
    }

    fn dfs(
        ctx: &mut SearchCtx<'_>,
        start: usize,
        z_bit: u16,
        out_bit: u16,
        path: &mut Vec<(usize, u8)>,
        visited_mask: u128,
    ) -> Option<LogicStep> {
        if *ctx.expansions >= MAX_EXPANSIONS || path.len() >= MAX_CHAIN_LEN {
            return None;
        }
        *ctx.expansions += 1;

        let cur = path.last().expect("path non-empty").0;
        let cur_peers = ctx.constraints.peers(cur);
        let link_digit = bit_to_digit(out_bit);

        for &next in ctx.bivalue {
            let next_flag = 1u128 << next;
            if (visited_mask & next_flag) != 0 || (cur_peers & next_flag) == 0 {
                continue;
            }

            let next_mask = ctx.candidates[next];
            if (next_mask & out_bit) == 0 {
                continue;
            }

            let next_out = next_mask ^ out_bit;
            path.push((next, link_digit));

            // Length >= 4 differentiates XY-Chain from 3-cell XY-Wing.
            if path.len() >= 4 && next_out == z_bit {
                let z_digit = bit_to_digit(z_bit);
                let excluded: Vec<usize> = path.iter().map(|&(c, _)| c).collect();
                let eliminations = collect_common_peer_eliminations(
                    ctx.board,
                    ctx.candidates,
                    ctx.constraints,
                    start,
                    next,
                    &excluded,
                    z_digit,
                );

                if !eliminations.is_empty() {
                    let mut links = Vec::with_capacity(path.len() - 1);
                    for pair in path.windows(2) {
                        links.push(HintLink {
                            from_cell: pair[0].0,
                            from_digit: Some(pair[1].1),
                            to_cell: pair[1].0,
                            to_digit: Some(pair[1].1),
                            strong: false,
                        });
                    }

                    return Some(LogicStep {
                        technique: TechniqueId::XYChain,
                        tier: 3,
                        focus_cells: excluded,
                        placement: None,
                        eliminations,
                        links,
                    });
                }
            }

            if let Some(found) =
                dfs(ctx, start, z_bit, next_out, path, visited_mask | next_flag)
            {
                return Some(found);
            }

            path.pop();
        }

        None
    }

    let mut ctx = SearchCtx {
        board,
        candidates,
        constraints,
        bivalue: &bivalue,
        expansions: &mut expansions,
    };

    for &start in &bivalue {
        if *ctx.expansions >= MAX_EXPANSIONS {
            break;
        }

        let mask = candidates[start];
        let low = mask.isolate_lowest_one();
        let high = mask ^ low;

        for (z_bit, out_bit) in [(low, high), (high, low)] {
            let mut path = vec![(start, bit_to_digit(z_bit))];
            if let Some(step) = dfs(&mut ctx, start, z_bit, out_bit, &mut path, 1u128 << start) {
                return Some(step);
            }
        }
    }

    None
}

#[cfg(test)]
mod tests {
    use super::find_next_logic_step;
    use crate::model::{ALL_DIGITS_MASK, Cage, ConstraintSet, TechniqueId, VariantKind, digit_bit};

    #[inline]
    const fn cell(row: usize, col: usize) -> usize {
        row * 9 + col
    }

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
                cands[cell(1, c)] &= !digit_bit(6);
                cands[cell(5, c)] &= !digit_bit(6);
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
        assert_eq!(ak_step.links.len(), 2);
    }

    #[test]
    fn test_l3_swordfish_skyscraper_unique_rectangle_and_xy_chain() {
        let classic = ConstraintSet::from_variant(VariantKind::Classic, None, &[]);
        let board = [0u8; 81];

        // 1. Row-based Swordfish on digit 4 across rows {0, 3, 6} and columns {1, 4, 8}.
        let mut sf_cands = [ALL_DIGITS_MASK; 81];
        for r in [0, 3, 6] {
            for c in 0..9 {
                let keep = (r == 0 && (c == 1 || c == 4))
                    || (r == 3 && (c == 4 || c == 8))
                    || (r == 6 && (c == 1 || c == 8));
                if !keep {
                    sf_cands[r * 9 + c] &= !digit_bit(4);
                }
            }
        }
        let sf_step =
            find_next_logic_step(&board, &sf_cands, &classic).expect("should find Swordfish");
        assert_eq!(sf_step.technique, TechniqueId::Swordfish);
        assert!(sf_step.eliminations.contains(&(cell(1, 1), 4)));
        assert!(!sf_step.links.is_empty());

        // 2. Row-based Skyscraper on digit 7: row 1 has {c1, c5}, row 4 has {c1, c4}.
        //    Roofs are (1,5) and (4,4); common peers retaining digit 7 include (0,4) and (3,5).
        let mut sky_cands = [ALL_DIGITS_MASK; 81];
        for c in 0..9 {
            if c != 1 && c != 5 {
                sky_cands[cell(1, c)] &= !digit_bit(7);
            }
            if c != 1 && c != 4 {
                sky_cands[cell(4, c)] &= !digit_bit(7);
            }
        }
        let sky_step =
            find_next_logic_step(&board, &sky_cands, &classic).expect("should find Skyscraper");
        assert_eq!(sky_step.technique, TechniqueId::Skyscraper);
        assert!(sky_step.eliminations.contains(&(cell(0, 4), 7)));
        assert!(sky_step.eliminations.contains(&(cell(3, 5), 7)));
        assert_eq!(sky_step.links.len(), 3);

        // 2b. 2-String Kite on digit 9: row 0 has {(0,1), (0,7)}, col 2 has {(1,2), (6,2)}.
        //     (0,1) and (1,2) share box 0; roofs (0,7) and (6,2) eliminate 9 from (6,7).
        let mut kite_cands = [ALL_DIGITS_MASK; 81];
        for i in 0..9 {
            if i != 1 && i != 7 {
                kite_cands[cell(0, i)] &= !digit_bit(9);
            }
            if i != 1 && i != 6 {
                kite_cands[cell(i, 2)] &= !digit_bit(9);
            }
        }
        let kite_step = find_next_logic_step(&board, &kite_cands, &classic)
            .expect("should find 2-String Kite");
        assert_eq!(kite_step.technique, TechniqueId::Skyscraper);
        assert!(kite_step.eliminations.contains(&(cell(6, 7), 9)));
        assert_eq!(kite_step.links.len(), 3);

        // 3. Unique Rectangle Type 1 on Classic (and strictly suppressed on Diagonal).
        //    Clear {2, 8} from other cells in row 0, col 0, and box 0 so NakedPair is already exhausted.
        let mut ur_cands = [ALL_DIGITS_MASK; 81];
        let pair = digit_bit(2) | digit_bit(8);
        for i in 0..9 {
            ur_cands[cell(0, i)] &= !pair;
            ur_cands[cell(i, 0)] &= !pair;
        }
        for r in 0..3 {
            for c in 0..3 {
                ur_cands[cell(r, c)] &= !pair;
            }
        }
        ur_cands[cell(0, 0)] = pair;
        ur_cands[cell(0, 4)] = pair;
        ur_cands[cell(1, 0)] = pair;
        ur_cands[cell(1, 4)] = pair | digit_bit(5);

        let ur_step =
            find_next_logic_step(&board, &ur_cands, &classic).expect("should find UniqueRectangle");
        assert_eq!(ur_step.technique, TechniqueId::UniqueRectangle);
        assert!(ur_step.eliminations.contains(&(cell(1, 4), 2)));
        assert!(ur_step.eliminations.contains(&(cell(1, 4), 8)));

        let diagonal = ConstraintSet::from_variant(VariantKind::Diagonal, None, &[]);
        let diag_step = find_next_logic_step(&board, &ur_cands, &diagonal);
        assert_ne!(
            diag_step.map(|s| s.technique),
            Some(TechniqueId::UniqueRectangle),
            "Unique Rectangle must never fire on Diagonal Sudoku"
        );

        // 4. 4-cell XY-Chain: (0,0)={1,2} -> (0,4)={2,3} -> (4,4)={3,4} -> (4,8)={4,1}
        //    Eliminates digit 1 from common peer (0,8) = cell 8.
        let mut xy_cands = [ALL_DIGITS_MASK; 81];
        xy_cands[cell(0, 0)] = digit_bit(1) | digit_bit(2);
        xy_cands[cell(0, 4)] = digit_bit(2) | digit_bit(3);
        xy_cands[cell(4, 4)] = digit_bit(3) | digit_bit(4);
        xy_cands[cell(4, 8)] = digit_bit(4) | digit_bit(1);

        let xy_step =
            find_next_logic_step(&board, &xy_cands, &classic).expect("should find XY-Chain");
        assert_eq!(xy_step.technique, TechniqueId::XYChain);
        assert!(xy_step.eliminations.contains(&(8, 1)));
        assert_eq!(xy_step.links.len(), 3);
    }
}
