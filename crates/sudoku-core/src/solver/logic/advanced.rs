//! L3 Advanced logical deductions: Triples, X-Wing, XY-Wing, Skyscraper / 2-String Kite,
//! Swordfish, Unique Rectangle (Type 1), and bounded XY-Chain.

use crate::model::{ConstraintSet, HintLink, TechniqueId, VariantKind, bit_to_digit, digit_bit};

use super::{LogicStep, collect_common_peer_eliminations, push_mask_eliminations};

/// L3: Naked Triple within any 9-cell house.
pub(super) fn find_naked_triple(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    for house in constraints.houses() {
        let eligible: Vec<usize> = house
            .iter()
            .copied()
            .filter(|&cell| board[cell] == 0 && (2..=3).contains(&candidates[cell].count_ones()))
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
                            push_mask_eliminations(
                                &mut eliminations,
                                other,
                                candidates[other] & union,
                            );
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
pub(super) fn find_hidden_triple(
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

        let eligible_digits: Vec<u8> = (1..=9u8)
            .filter(|&d| (2..=3).contains(&digit_pos[d as usize].count_ones()))
            .collect();

        if eligible_digits.len() < 3 {
            continue;
        }

        for i in 0..eligible_digits.len() {
            for j in (i + 1)..eligible_digits.len() {
                for k in (j + 1)..eligible_digits.len() {
                    let (d1, d2, d3) =
                        (eligible_digits[i], eligible_digits[j], eligible_digits[k]);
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
                            push_mask_eliminations(
                                &mut eliminations,
                                cell,
                                candidates[cell] & !keep,
                            );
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
pub(super) fn find_x_wing(board: &[u8; 81], candidates: &[u16; 81]) -> Option<LogicStep> {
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
pub(super) fn find_xy_wing(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    let bivalue: Vec<usize> = (0..81)
        .filter(|&cell| board[cell] == 0 && candidates[cell].count_ones() == 2)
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
                let excluded = [pivot];
                let eliminations = collect_common_peer_eliminations(
                    board,
                    candidates,
                    constraints,
                    w1,
                    w2,
                    &excluded,
                    z_digit,
                );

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

/// L3: Single-digit short chains — parallel Skyscraper (rows/cols) and generalized 2-String Kite.
pub(super) fn find_skyscraper(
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

        // 1. Row-based Skyscraper: two row conjugate pairs sharing one aligned column base.
        for i in 0..row_pairs.len() {
            for j in (i + 1)..row_pairs.len() {
                let (a1, b1) = row_pairs[i];
                let (a2, b2) = row_pairs[j];

                for (base1, roof1, base2, roof2) in [
                    (a1, b1, a2, b2),
                    (a1, b1, b2, a2),
                    (b1, a1, a2, b2),
                    (b1, a1, b2, a2),
                ] {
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
                        return Some(build_skyscraper_step(
                            roof1,
                            base1,
                            base2,
                            roof2,
                            digit,
                            eliminations,
                        ));
                    }
                }
            }
        }

        // 2. Column-based Skyscraper: two column conjugate pairs sharing one aligned row base.
        for i in 0..col_pairs.len() {
            for j in (i + 1)..col_pairs.len() {
                let (a1, b1) = col_pairs[i];
                let (a2, b2) = col_pairs[j];

                for (base1, roof1, base2, roof2) in [
                    (a1, b1, a2, b2),
                    (a1, b1, b2, a2),
                    (b1, a1, a2, b2),
                    (b1, a1, b2, a2),
                ] {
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
                        return Some(build_skyscraper_step(
                            roof1,
                            base1,
                            base2,
                            roof2,
                            digit,
                            eliminations,
                        ));
                    }
                }
            }
        }

        // 3. Generalized 2-String Kite: row conjugate pair + column conjugate pair linked via peers.
        for &(r_a, r_b) in &row_pairs {
            for &(c_a, c_b) in &col_pairs {
                for (end_r, roof_r, end_c, roof_c) in [
                    (r_a, r_b, c_a, c_b),
                    (r_a, r_b, c_b, c_a),
                    (r_b, r_a, c_a, c_b),
                    (r_b, r_a, c_b, c_a),
                ] {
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
                        return Some(build_skyscraper_step(
                            roof_r,
                            end_r,
                            end_c,
                            roof_c,
                            digit,
                            eliminations,
                        ));
                    }
                }
            }
        }
    }

    None
}

/// Builds a uniform 3-link `strong -> weak -> strong` Skyscraper / 2-String Kite step.
fn build_skyscraper_step(
    roof_a: usize,
    base_a: usize,
    base_b: usize,
    roof_b: usize,
    digit: u8,
    eliminations: Vec<(usize, u8)>,
) -> LogicStep {
    LogicStep {
        technique: TechniqueId::Skyscraper,
        tier: 3,
        focus_cells: vec![roof_a, base_a, base_b, roof_b],
        placement: None,
        eliminations,
        links: vec![
            HintLink {
                from_cell: roof_a,
                from_digit: Some(digit),
                to_cell: base_a,
                to_digit: Some(digit),
                strong: true,
            },
            HintLink {
                from_cell: base_a,
                from_digit: Some(digit),
                to_cell: base_b,
                to_digit: Some(digit),
                strong: false,
            },
            HintLink {
                from_cell: base_b,
                from_digit: Some(digit),
                to_cell: roof_b,
                to_digit: Some(digit),
                strong: true,
            },
        ],
    }
}

/// L3: Row-based and column-based Swordfish (3×3 fish) elimination.
pub(super) fn find_swordfish(board: &[u8; 81], candidates: &[u16; 81]) -> Option<LogicStep> {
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
pub(super) fn find_unique_rectangle(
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
pub(super) fn find_xy_chain(
    board: &[u8; 81],
    candidates: &[u16; 81],
    constraints: &ConstraintSet,
) -> Option<LogicStep> {
    let bivalue: Vec<usize> = (0..81)
        .filter(|&cell| board[cell] == 0 && candidates[cell].count_ones() == 2)
        .collect();

    if bivalue.len() < 4 {
        return None;
    }

    const MAX_CHAIN_LEN: usize = 6;
    const MAX_EXPANSIONS: usize = 2_000;
    let mut expansions = 0usize;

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
                let excluded: Vec<usize> = path.iter().map(|&(cell, _)| cell).collect();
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
