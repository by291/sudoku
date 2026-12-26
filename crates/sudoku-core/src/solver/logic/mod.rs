//! Staged human-style logical deduction engine (L1 Basic -> L2 Intermediate -> L3 Advanced).
//!
//! Shared by both the hybrid difficulty grader (`analysis::grader`) and the stateless
//! placement-oriented hint engine (`analysis::hint`). Individual deduction families live in
//! focused submodules (`basic`, `intermediate`, `advanced`, `killer`).

mod advanced;
mod basic;
mod intermediate;
mod killer;

use crate::model::{ConstraintSet, HintLink, TechniqueId, bit_to_digit, digit_bit};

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
    if let Some(step) = basic::find_naked_single(board, candidates) {
        return Some(step);
    }
    if let Some(step) = basic::find_hidden_single(board, candidates, constraints) {
        return Some(step);
    }
    if !constraints.cages().is_empty() {
        if let Some(step) = killer::find_killer_cage_single(board, candidates, constraints) {
            return Some(step);
        }
        if let Some(step) = killer::find_killer_cage_pruning(board, candidates, constraints, 2, 1) {
            return Some(step);
        }
    }

    // --- L2: Intermediate deductions ---
    if !constraints.cages().is_empty() {
        if let Some(step) = killer::find_killer_rule_of_45(board, candidates, constraints) {
            return Some(step);
        }
        if let Some(step) = killer::find_killer_cage_pruning(board, candidates, constraints, 9, 2) {
            return Some(step);
        }
    }
    if let Some(step) = intermediate::find_pointing_claiming(board, candidates, constraints) {
        return Some(step);
    }
    if let Some(step) = intermediate::find_naked_pair(board, candidates, constraints) {
        return Some(step);
    }
    if let Some(step) = intermediate::find_hidden_pair(board, candidates, constraints) {
        return Some(step);
    }

    // --- L3: Advanced deductions ---
    if let Some(step) = advanced::find_naked_triple(board, candidates, constraints) {
        return Some(step);
    }
    if let Some(step) = advanced::find_hidden_triple(board, candidates, constraints) {
        return Some(step);
    }
    if let Some(step) = advanced::find_x_wing(board, candidates) {
        return Some(step);
    }
    if let Some(step) = advanced::find_xy_wing(board, candidates, constraints) {
        return Some(step);
    }
    if let Some(step) = advanced::find_skyscraper(board, candidates, constraints) {
        return Some(step);
    }
    if let Some(step) = advanced::find_swordfish(board, candidates) {
        return Some(step);
    }
    if let Some(step) = advanced::find_unique_rectangle(board, candidates, constraints) {
        return Some(step);
    }
    if let Some(step) = advanced::find_xy_chain(board, candidates, constraints) {
        return Some(step);
    }

    None
}

/// Expands all set bits of `mask` into `(cell, digit)` elimination entries.
pub(super) fn push_mask_eliminations(out: &mut Vec<(usize, u8)>, cell: usize, mut mask: u16) {
    while mask != 0 {
        let bit = mask.isolate_lowest_one();
        out.push((cell, bit_to_digit(bit)));
        mask ^= bit;
    }
}

/// Collects all empty cells carrying `digit` that see both `roof_a` and `roof_b` outside `excluded`.
pub(super) fn collect_common_peer_eliminations(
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
                let idx = cell(r, c);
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
        ak_cands[cell(4, 4)] = digit_bit(1) | digit_bit(2);
        ak_cands[cell(4, 0)] = digit_bit(1) | digit_bit(3);
        ak_cands[cell(2, 3)] = digit_bit(2) | digit_bit(3);

        let ak_step =
            find_next_logic_step(&board, &ak_cands, &anti_knight).expect("should find XY-Wing");
        assert_eq!(ak_step.technique, TechniqueId::XYWing);
        assert_eq!(ak_step.tier, 3);
        assert!(ak_step.eliminations.contains(&(cell(2, 0), 3)));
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
                    sf_cands[cell(r, c)] &= !digit_bit(4);
                }
            }
        }
        let sf_step =
            find_next_logic_step(&board, &sf_cands, &classic).expect("should find Swordfish");
        assert_eq!(sf_step.technique, TechniqueId::Swordfish);
        assert!(sf_step.eliminations.contains(&(cell(1, 1), 4)));
        assert!(!sf_step.links.is_empty());

        // 2. Row-based Skyscraper on digit 7: row 1 has {c1, c5}, row 4 has {c1, c4}.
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

        // 3. Unique Rectangle Type 1 on Classic (strictly suppressed on Diagonal).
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

        // 4. 4-cell XY-Chain eliminating digit 1 from common peer (0,8) = cell 8.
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
