//! Fast exact solver combining bitmask constraint propagation, Killer cage combo pruning,
//! and MRV (Minimum Remaining Values) backtracking search.

use crate::model::{ALL_DIGITS_MASK, ConstraintSet, SeededRng, bit_to_digit, digit_bit};

/// Search-effort metrics captured during MRV backtracking for hybrid difficulty grading.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct SolveStats {
    pub backtracks: u32,
    pub search_nodes: u32,
    pub max_depth: u32,
}

/// Internal solver snapshot holding placed digits and per-cell 9-bit candidate masks.
#[derive(Clone)]
struct SolverState {
    board: [u8; 81],
    cands: [u16; 81],
    unsolved: usize,
}

impl SolverState {
    /// Constructs an initial solver state from `board`; returns `None` on immediate contradiction.
    fn from_board(board: &[u8; 81], constraints: &ConstraintSet) -> Option<Self> {
        let mut state = Self {
            board: [0u8; 81],
            cands: [ALL_DIGITS_MASK; 81],
            unsolved: 81,
        };

        // Place initial givens one by one, propagating peer eliminations and checking conflicts.
        for (cell, &digit) in board.iter().enumerate() {
            if digit == 0 {
                continue;
            }
            if digit > 9 {
                return None;
            }
            if !state.assign(cell, digit, constraints) {
                return None;
            }
        }

        // Run an initial Killer cage feasibility check and candidate restriction pass.
        if !constraints.cages().is_empty() && !state.prune_killer_cages(constraints) {
            return None;
        }

        Some(state)
    }

    /// Assigns `digit` to `cell` and removes it from all direct peers in `[u128; 81]`.
    fn assign(&mut self, cell: usize, digit: u8, constraints: &ConstraintSet) -> bool {
        let bit = digit_bit(digit);

        if self.board[cell] != 0 {
            return self.board[cell] == digit;
        }
        if (self.cands[cell] & bit) == 0 {
            return false;
        }

        self.board[cell] = digit;
        self.cands[cell] = bit;
        self.unsolved -= 1;

        let mut peers = constraints.peers(cell);
        while peers != 0 {
            let peer = peers.trailing_zeros() as usize;
            peers &= peers - 1;

            if (self.cands[peer] & bit) != 0 {
                self.cands[peer] &= !bit;
                if self.cands[peer] == 0 {
                    return false;
                }
            }
        }

        true
    }

    /// Restricts candidates inside every Killer cage using precomputed valid sum-combination masks.
    fn prune_killer_cages(&mut self, constraints: &ConstraintSet) -> bool {
        for cage in constraints.cages() {
            let mut placed_sum = 0u8;
            let mut placed_mask = 0u16;
            let mut empty_cells = [0usize; 9];
            let mut empty_count = 0usize;

            for &cell in &cage.cells {
                let val = self.board[cell];
                if val != 0 {
                    let bit = digit_bit(val);
                    if (placed_mask & bit) != 0 {
                        return false;
                    }
                    placed_mask |= bit;
                    placed_sum = placed_sum.saturating_add(val);
                } else {
                    empty_cells[empty_count] = cell;
                    empty_count += 1;
                }
            }

            if placed_sum > cage.sum {
                return false;
            }

            if empty_count == 0 {
                if placed_sum != cage.sum {
                    return false;
                }
                continue;
            }

            let rem_sum = cage.sum - placed_sum;
            let combos = ConstraintSet::cage_combos(empty_count, rem_sum);
            if combos.is_empty() {
                return false;
            }

            let mut union_cands = 0u16;
            for &c in &empty_cells[..empty_count] {
                union_cands |= self.cands[c];
            }

            // Use exact asymmetric pair matching for 2 empty cells; sound union filtering for 3+ cells.
            if empty_count == 2 {
                let c0 = empty_cells[0];
                let c1 = empty_cells[1];
                let mut mask0 = 0u16;
                let mut mask1 = 0u16;

                for &combo in combos {
                    if (combo & placed_mask) != 0 || (combo & union_cands) != combo {
                        continue;
                    }

                    let low = combo & combo.wrapping_neg();
                    let high = combo ^ low;

                    if (self.cands[c0] & low) != 0 && (self.cands[c1] & high) != 0 {
                        mask0 |= low;
                        mask1 |= high;
                    }
                    if (self.cands[c0] & high) != 0 && (self.cands[c1] & low) != 0 {
                        mask0 |= high;
                        mask1 |= low;
                    }
                }

                self.cands[c0] &= mask0;
                self.cands[c1] &= mask1;

                if self.cands[c0] == 0 || self.cands[c1] == 0 {
                    return false;
                }
            } else {
                let mut allowed_union = 0u16;

                'combo_loop: for &combo in combos {
                    if (combo & placed_mask) != 0 || (combo & union_cands) != combo {
                        continue;
                    }

                    for &c in &empty_cells[..empty_count] {
                        if (self.cands[c] & combo) == 0 {
                            continue 'combo_loop;
                        }
                    }

                    allowed_union |= combo;
                }

                if allowed_union == 0 {
                    return false;
                }

                for &c in &empty_cells[..empty_count] {
                    self.cands[c] &= allowed_union;
                    if self.cands[c] == 0 {
                        return false;
                    }
                }
            }
        }

        true
    }

    /// Runs iterative fixed-point propagation (naked singles, hidden singles, and Killer cage pruning).
    fn propagate(&mut self, constraints: &ConstraintSet) -> bool {
        let has_cages = !constraints.cages().is_empty();

        loop {
            let mut progress = false;

            // 1. Naked singles: any empty cell with a single remaining bit.
            for cell in 0..81 {
                if self.board[cell] == 0 {
                    let mask = self.cands[cell];
                    if mask == 0 {
                        return false;
                    }
                    if mask.count_ones() == 1 {
                        if !self.assign(cell, bit_to_digit(mask), constraints) {
                            return false;
                        }
                        progress = true;
                    }
                }
            }

            if self.unsolved == 0 {
                return !has_cages || self.prune_killer_cages(constraints);
            }

            // 2. Hidden singles across all 9-cell houses.
            for house in constraints.houses() {
                let mut placed = 0u16;
                let mut once = 0u16;
                let mut twice = 0u16;

                for &cell in house {
                    if self.board[cell] != 0 {
                        placed |= digit_bit(self.board[cell]);
                    } else {
                        let m = self.cands[cell];
                        twice |= once & m;
                        once |= m;
                    }
                }

                if (placed | once) != ALL_DIGITS_MASK {
                    return false;
                }

                let singles = once & !twice & !placed;
                if singles != 0 {
                    for &cell in house {
                        if self.board[cell] == 0 {
                            let hit = self.cands[cell] & singles;
                            if hit != 0 {
                                if hit.count_ones() > 1 {
                                    return false;
                                }
                                if !self.assign(cell, bit_to_digit(hit), constraints) {
                                    return false;
                                }
                                progress = true;
                            }
                        }
                    }
                }
            }

            // 3. Killer cage feasible combination pruning.
            if has_cages {
                let prev_cands = self.cands;
                if !self.prune_killer_cages(constraints) {
                    return false;
                }
                if self.cands != prev_cands {
                    progress = true;
                }
            }

            if !progress {
                return true;
            }
        }
    }

    /// Selects the next branching cell with the fewest remaining candidates (MRV heuristic).
    fn pick_mrv_cell(&self) -> Option<usize> {
        let mut best_cell = None;
        let mut best_count = 10u32;

        for cell in 0..81 {
            if self.board[cell] == 0 {
                let cnt = self.cands[cell].count_ones();
                if cnt < best_count {
                    best_count = cnt;
                    best_cell = Some(cell);
                    if cnt == 2 {
                        break;
                    }
                }
            }
        }

        best_cell
    }
}

/// Recursive MRV DFS supporting solution counting up to `limit`, optional node budgets,
/// and optional deterministic RNG ordering for randomized full-grid generation.
#[allow(clippy::too_many_arguments)]
fn dfs_search(
    mut state: SolverState,
    constraints: &ConstraintSet,
    depth: u32,
    limit: usize,
    rng: Option<&mut SeededRng>,
    solutions: &mut Vec<[u8; 81]>,
    stats: &mut SolveStats,
    node_budget: Option<u32>,
) {
    if solutions.len() >= limit {
        return;
    }
    if let Some(budget) = node_budget
        && stats.search_nodes >= budget
    {
        return;
    }

    stats.search_nodes = stats.search_nodes.saturating_add(1);
    if depth > stats.max_depth {
        stats.max_depth = depth;
    }

    if !state.propagate(constraints) {
        stats.backtracks = stats.backtracks.saturating_add(1);
        return;
    }

    if state.unsolved == 0 {
        solutions.push(state.board);
        return;
    }

    let Some(cell) = state.pick_mrv_cell() else {
        return;
    };

    let mut digits = [0u8; 9];
    let mut count = 0usize;
    let mut mask = state.cands[cell];

    while mask != 0 {
        let bit = mask & mask.wrapping_neg();
        digits[count] = bit_to_digit(bit);
        count += 1;
        mask ^= bit;
    }

    let mut rng_opt = rng;
    if let Some(r) = rng_opt.as_deref_mut() {
        r.shuffle(&mut digits[..count]);
    }

    for &digit in &digits[..count] {
        let mut next = state.clone();
        if next.assign(cell, digit, constraints) {
            dfs_search(
                next,
                constraints,
                depth + 1,
                limit,
                rng_opt.as_deref_mut(),
                solutions,
                stats,
                node_budget,
            );

            if solutions.len() >= limit {
                return;
            }
            if let Some(budget) = node_budget
                && stats.search_nodes >= budget
            {
                return;
            }
        }
    }

    stats.backtracks = stats.backtracks.saturating_add(1);
}

/// Computes initial legal candidate masks for every empty cell; returns `None` if invalid.
pub fn compute_candidates(board: &[u8; 81], constraints: &ConstraintSet) -> Option<[u16; 81]> {
    let state = SolverState::from_board(board, constraints)?;
    Some(state.cands)
}

/// Solves `board` under `constraints`, returning the first valid solution and search stats.
pub fn solve_with_stats(
    board: &[u8; 81],
    constraints: &ConstraintSet,
) -> Option<([u8; 81], SolveStats)> {
    let state = SolverState::from_board(board, constraints)?;
    let mut solutions = Vec::with_capacity(1);
    let mut stats = SolveStats::default();

    dfs_search(
        state,
        constraints,
        0,
        1,
        None,
        &mut solutions,
        &mut stats,
        None,
    );

    solutions.into_iter().next().map(|sol| (sol, stats))
}

/// Generates a randomized completed grid under `constraints` with a deterministic node budget.
pub(crate) fn solve_randomized_with_budget(
    board: &[u8; 81],
    constraints: &ConstraintSet,
    rng: &mut SeededRng,
    node_budget: u32,
) -> Option<[u8; 81]> {
    let state = SolverState::from_board(board, constraints)?;
    let mut solutions = Vec::with_capacity(1);
    let mut stats = SolveStats::default();

    dfs_search(
        state,
        constraints,
        0,
        1,
        Some(rng),
        &mut solutions,
        &mut stats,
        Some(node_budget),
    );

    solutions.into_iter().next()
}

/// Finds up to `limit` distinct valid solutions (used by Killer ambiguity splitting).
pub(crate) fn find_solutions(
    board: &[u8; 81],
    constraints: &ConstraintSet,
    limit: usize,
) -> Vec<[u8; 81]> {
    if limit == 0 {
        return Vec::new();
    }

    let Some(state) = SolverState::from_board(board, constraints) else {
        return Vec::new();
    };

    let mut solutions = Vec::with_capacity(limit);
    let mut stats = SolveStats::default();

    dfs_search(
        state,
        constraints,
        0,
        limit,
        None,
        &mut solutions,
        &mut stats,
        None,
    );

    solutions
}

/// Counts valid solutions up to `limit` (uniqueness verification uses `limit = 2`).
pub fn count_solutions(board: &[u8; 81], constraints: &ConstraintSet, limit: usize) -> usize {
    find_solutions(board, constraints, limit).len()
}

#[cfg(test)]
mod tests {
    use super::{count_solutions, solve_with_stats};
    use crate::model::{Cage, ConstraintSet, VariantKind};

    fn parse_board(s: &str) -> [u8; 81] {
        let digits: Vec<u8> = s
            .bytes()
            .filter(|b| b.is_ascii_digit() || *b == b'.')
            .map(|b| if b == b'.' { 0 } else { b - b'0' })
            .collect();
        digits.try_into().expect("board string must have 81 cells")
    }

    #[test]
    fn test_exact_solver_and_uniqueness() {
        let classic_givens = parse_board(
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
        let expected_solution = parse_board(
            "534678912\
             672195348\
             198342567\
             859761423\
             426853791\
             713924856\
             961537284\
             287419635\
             345286179",
        );

        let classic = ConstraintSet::from_variant(VariantKind::Classic, None, &[]);
        let (solved, _stats) = solve_with_stats(&classic_givens, &classic).expect("should solve");
        assert_eq!(solved, expected_solution);
        assert_eq!(count_solutions(&classic_givens, &classic, 2), 1);

        // Removing too many givens must be flagged as non-unique.
        let mut ambiguous = classic_givens;
        for cell in 0..27 {
            ambiguous[cell] = 0;
        }
        assert_eq!(count_solutions(&ambiguous, &classic, 2), 2);

        // Anti-Knight must reject duplicate digits at a knight's move apart.
        let mut knight_conflict = [0u8; 81];
        knight_conflict[0] = 1;
        knight_conflict[11] = 1;
        let anti_knight = ConstraintSet::from_variant(VariantKind::AntiKnight, None, &[]);
        assert_eq!(count_solutions(&knight_conflict, &anti_knight, 2), 0);

        // Killer 0-given uniqueness check using staggered alternating 2-cell cages.
        let mut cages = Vec::new();
        for br in 0..4 {
            let r0 = br * 2;
            let r1 = r0 + 1;

            for bc in 0..4 {
                let c0 = bc * 2;
                let c1 = c0 + 1;

                if (br + bc) % 2 == 0 {
                    let (a, b, c, d) = (r0 * 9 + c0, r0 * 9 + c1, r1 * 9 + c0, r1 * 9 + c1);
                    cages.push(Cage {
                        cells: vec![a, b],
                        sum: expected_solution[a] + expected_solution[b],
                    });
                    cages.push(Cage {
                        cells: vec![c, d],
                        sum: expected_solution[c] + expected_solution[d],
                    });
                } else {
                    let (a, b, c, d) = (r0 * 9 + c0, r1 * 9 + c0, r0 * 9 + c1, r1 * 9 + c1);
                    cages.push(Cage {
                        cells: vec![a, b],
                        sum: expected_solution[a] + expected_solution[b],
                    });
                    cages.push(Cage {
                        cells: vec![c, d],
                        sum: expected_solution[c] + expected_solution[d],
                    });
                }
            }

            let right_a = r0 * 9 + 8;
            let right_b = r1 * 9 + 8;
            cages.push(Cage {
                cells: vec![right_a, right_b],
                sum: expected_solution[right_a] + expected_solution[right_b],
            });
        }

        for c in 0..9 {
            let cell = 8 * 9 + c;
            cages.push(Cage {
                cells: vec![cell],
                sum: expected_solution[cell],
            });
        }

        let killer = ConstraintSet::from_variant(VariantKind::Killer, None, &cages);
        let empty = [0u8; 81];
        let (killer_sol, _) = solve_with_stats(&empty, &killer).expect("killer should solve");
        assert_eq!(killer_sol, expected_solution);
        assert_eq!(count_solutions(&empty, &killer, 2), 1);
    }
}
