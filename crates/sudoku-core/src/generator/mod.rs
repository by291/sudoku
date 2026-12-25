//! Deterministic 5-variant Sudoku generators, isomorphisms, and verified fallback pool.
//!
//! Generation never relies on wall-clock timeouts; instead it combines fixed deterministic
//! attempt budgets, fail-fast Jigsaw geometry filtering, 180° rotational symmetry digging,
//! binary-search tier calibration, and a pre-verified fallback pool so `wasm32` and future
//! `aarch64-linux-android` targets emit byte-identical puzzles.

pub mod fallback;
pub mod jigsaw;
pub mod killer;
pub mod transform;

pub use jigsaw::generate_jigsaw_regions;
pub use killer::generate_killer_cages;
pub use transform::apply_isomorphism;

use crate::analysis::grade_puzzle_with_constraints;
use crate::generator::fallback::fallback_puzzle;
use crate::generator::killer::{ensure_unique_killer_cages, split_largest_cage};
use crate::model::{ConstraintSet, Difficulty, Puzzle, SeededRng, VariantKind};
use crate::solver::count_solutions;
use crate::solver::exact::solve_randomized_with_budget;

/// Represents either a single dug cell (Jigsaw) or a 180°-symmetric pair of cells.
#[derive(Clone, Copy)]
struct DigGroup {
    cells: [usize; 2],
    len: usize,
}

impl DigGroup {
    #[inline]
    fn single(cell: usize) -> Self {
        Self {
            cells: [cell, cell],
            len: 1,
        }
    }

    #[inline]
    fn pair(a: usize, b: usize) -> Self {
        if a == b {
            Self::single(a)
        } else {
            Self {
                cells: [a, b],
                len: 2,
            }
        }
    }

    #[inline]
    fn as_slice(&self) -> &[usize] {
        &self.cells[..self.len]
    }
}

/// Generates a randomized completed 9×9 solution (plus irregular regions for Jigsaw).
///
/// Uses a tight node budget (`2_000`) for Jigsaw so pathological irregular geometries
/// fail fast in microseconds instead of stalling on deep backtracking.
fn generate_full_solution(
    variant: VariantKind,
    rng: &mut SeededRng,
) -> Option<([u8; 81], Option<[u8; 81]>)> {
    let empty = [0u8; 81];

    match variant {
        VariantKind::Jigsaw => {
            for _ in 0..24 {
                let regions = generate_jigsaw_regions(rng);
                let cs = ConstraintSet::from_variant(VariantKind::Jigsaw, Some(&regions), &[]);
                if let Some(sol) = solve_randomized_with_budget(&empty, &cs, rng, 2_000) {
                    return Some((sol, Some(regions)));
                }
            }
            None
        }
        _ => {
            let cs = ConstraintSet::from_variant(variant, None, &[]);
            let sol = solve_randomized_with_budget(&empty, &cs, rng, 20_000)?;
            Some((sol, None))
        }
    }
}

/// Builds a randomized digging schedule: 180°-symmetric pairs for symmetric variants,
/// and individual cells for irregular Jigsaw topologies.
fn build_dig_schedule(variant: VariantKind, rng: &mut SeededRng) -> Vec<DigGroup> {
    if variant == VariantKind::Jigsaw {
        let mut order: [usize; 81] = std::array::from_fn(|i| i);
        rng.shuffle(&mut order);
        order.into_iter().map(DigGroup::single).collect()
    } else {
        // Pair `cell` with its 180° opposite `80 - cell` (40 pairs + center cell 40).
        let mut groups: Vec<DigGroup> = (0..=40).map(|c| DigGroup::pair(c, 80 - c)).collect();
        rng.shuffle(&mut groups);
        groups
    }
}

/// Reconstructs a `givens` grid retaining all digits except the first `removed_count` dig groups.
fn build_givens_with_prefix(
    solution: &[u8; 81],
    removed_groups: &[DigGroup],
    removed_count: usize,
) -> [u8; 81] {
    let mut givens = *solution;
    for group in &removed_groups[..removed_count] {
        for &cell in group.as_slice() {
            givens[cell] = 0;
        }
    }
    givens
}

/// Executes one adaptive clue-digging pass against a pre-solved `(solution, regions, cs)` board.
fn dig_clue_puzzle_from_solution(
    variant: VariantKind,
    difficulty: Difficulty,
    seed: u64,
    solution: &[u8; 81],
    regions: Option<&[u8; 81]>,
    cs: &ConstraintSet,
    rng: &mut SeededRng,
) -> Option<Puzzle> {
    let schedule = build_dig_schedule(variant, rng);
    let mut givens = *solution;
    let mut removed_groups: Vec<DigGroup> = Vec::with_capacity(schedule.len());

    // Extra constraints (Anti-Knight / Diagonal) sustain fewer givens uniquely.
    let min_clues: usize = match (variant, difficulty) {
        (VariantKind::AntiKnight, Difficulty::Easy) => 28,
        (VariantKind::AntiKnight, Difficulty::Medium) => 22,
        (VariantKind::AntiKnight, Difficulty::Hard) => 17,
        (VariantKind::AntiKnight, Difficulty::Expert) => 15,
        (_, Difficulty::Easy) => 34,
        (_, Difficulty::Medium) => 27,
        (_, Difficulty::Hard) => 22,
        (_, Difficulty::Expert) => 19,
    };

    let mut clues_left = 81usize;
    let mut steps_since_grade = 0usize;

    for group in schedule {
        if clues_left <= min_clues {
            break;
        }

        // Remove the entire cell group (single cell or 180° pair) and verify unique solvability.
        for &cell in group.as_slice() {
            givens[cell] = 0;
        }

        if count_solutions(&givens, cs, 2) != 1 {
            for &cell in group.as_slice() {
                givens[cell] = solution[cell];
            }
            continue;
        }

        clues_left -= group.len;
        removed_groups.push(group);
        steps_since_grade += 1;

        // Sample Easy/Medium boundaries periodically to avoid grading on every single cell removal.
        if difficulty == Difficulty::Easy && clues_left <= 44 {
            let report = grade_puzzle_with_constraints(cs, &givens);
            if report.tier > Difficulty::Easy {
                for &cell in group.as_slice() {
                    givens[cell] = solution[cell];
                }
                clues_left += group.len;
                removed_groups.pop();
            }
        } else if difficulty == Difficulty::Medium
            && clues_left <= 36
            && (steps_since_grade >= 2 || clues_left <= 30)
        {
            steps_since_grade = 0;
            let report = grade_puzzle_with_constraints(cs, &givens);

            if report.tier == Difficulty::Medium {
                return Some(Puzzle {
                    variant,
                    difficulty,
                    seed,
                    givens,
                    solution: *solution,
                    regions: regions.copied(),
                    cages: Vec::new(),
                    report,
                });
            }

            if report.tier > Difficulty::Medium {
                // Step back one group to test whether the previous clue count hit Medium cleanly.
                if let Some(last) = removed_groups.pop() {
                    for &cell in last.as_slice() {
                        givens[cell] = solution[cell];
                    }
                    clues_left += last.len;
                }
            }
        }
    }

    let mut report = grade_puzzle_with_constraints(cs, &givens);

    // If Medium or Hard overshot the target tier, binary-search `removed_groups` for the boundary
    // in O(log N) grader invocations instead of rolling back linearly one cell at a time.
    if matches!(difficulty, Difficulty::Medium | Difficulty::Hard) && report.tier > difficulty {
        let mut lo = 0usize;
        let mut hi = removed_groups.len();
        let mut best: Option<([u8; 81], crate::model::DifficultyReport)> = None;

        while lo < hi {
            let mid = lo + (hi - lo) / 2;
            let candidate_givens = build_givens_with_prefix(solution, &removed_groups, mid);
            let candidate_report = grade_puzzle_with_constraints(cs, &candidate_givens);

            if candidate_report.tier == difficulty {
                best = Some((candidate_givens, candidate_report));
                // Prefer deeper clue removal (fewer givens) when multiple prefixes hit the tier.
                lo = mid + 1;
            } else if candidate_report.tier < difficulty {
                lo = mid + 1;
            } else {
                hi = mid;
            }
        }

        if let Some((best_givens, best_report)) = best {
            givens = best_givens;
            report = best_report;
        }
    }

    // Reject unfun brute-force outliers.
    if report.search_nodes > 800 {
        return None;
    }

    if report.tier == difficulty {
        return Some(Puzzle {
            variant,
            difficulty,
            seed,
            givens,
            solution: *solution,
            regions: regions.copied(),
            cages: Vec::new(),
            report,
        });
    }

    None
}

/// Attempts one solution + multi-order clue-digging generation pass for non-Killer variants.
///
/// Reuses a valid `(solution, regions, ConstraintSet)` across multiple randomized digging orders
/// so expensive Jigsaw region construction and empty-grid solves are amortized cleanly.
pub(crate) fn try_generate_clue_puzzle(
    variant: VariantKind,
    difficulty: Difficulty,
    seed: u64,
    rng: &mut SeededRng,
) -> Option<Puzzle> {
    let (solution, regions) = generate_full_solution(variant, rng)?;
    let cs = ConstraintSet::from_variant(variant, regions.as_ref(), &[]);

    let dig_passes = if variant == VariantKind::Jigsaw { 3 } else { 2 };

    for _ in 0..dig_passes {
        if let Some(puzzle) = dig_clue_puzzle_from_solution(
            variant,
            difficulty,
            seed,
            &solution,
            regions.as_ref(),
            &cs,
            rng,
        ) {
            return Some(puzzle);
        }
    }

    None
}

/// Attempts one Killer Sudoku generation pass with uniqueness repair and tier calibration.
pub(crate) fn try_generate_killer_puzzle(
    difficulty: Difficulty,
    seed: u64,
    rng: &mut SeededRng,
) -> Option<Puzzle> {
    let classic_cs = ConstraintSet::cached_static(VariantKind::Classic)
        .expect("Classic static topology is always available");
    let empty = [0u8; 81];
    let solution = solve_randomized_with_budget(&empty, classic_cs, rng, 20_000)?;

    let mut cages = generate_killer_cages(&solution, difficulty, rng);
    let mut givens = [0u8; 81];

    // Easy Killer allows a modest set of starter digits; Medium/Hard/Expert strictly have 0 givens.
    if difficulty == Difficulty::Easy {
        let mut cells: [usize; 81] = std::array::from_fn(|i| i);
        rng.shuffle(&mut cells);
        for &c in &cells[..14] {
            givens[c] = solution[c];
        }
    }

    if !ensure_unique_killer_cages(&solution, &givens, &mut cages, 24) {
        return None;
    }

    let mut killer_cs = ConstraintSet::from_variant(VariantKind::Killer, None, &cages);
    let mut report = grade_puzzle_with_constraints(&killer_cs, &givens);

    if difficulty == Difficulty::Easy && report.tier != Difficulty::Easy {
        let mut cells: [usize; 81] = std::array::from_fn(|i| i);
        rng.shuffle(&mut cells);
        for &c in &cells {
            if givens[c] != 0 {
                continue;
            }
            givens[c] = solution[c];
            report = grade_puzzle_with_constraints(&killer_cs, &givens);
            if report.tier == Difficulty::Easy {
                break;
            }
        }
    }

    if (difficulty == Difficulty::Medium || difficulty == Difficulty::Hard)
        && report.tier > difficulty
    {
        for _ in 0..10 {
            if !split_largest_cage(&solution, &mut cages) {
                break;
            }
            killer_cs = ConstraintSet::from_variant(VariantKind::Killer, None, &cages);
            report = grade_puzzle_with_constraints(&killer_cs, &givens);
            if report.tier <= difficulty {
                break;
            }
        }
    }

    if report.search_nodes > 1200 {
        return None;
    }

    if report.tier == difficulty {
        return Some(Puzzle {
            variant: VariantKind::Killer,
            difficulty,
            seed,
            givens,
            solution,
            regions: None,
            cages,
            report,
        });
    }

    None
}

/// Deterministically generates a unique-solution puzzle strictly matching `(variant, difficulty)`.
pub fn generate_puzzle(variant: VariantKind, difficulty: Difficulty, seed: u64) -> Puzzle {
    let mut rng = SeededRng::new(seed);

    let max_attempts: usize = match (variant, difficulty) {
        (VariantKind::Killer, Difficulty::Easy) => 12,
        (VariantKind::Killer, _) => 18,
        (VariantKind::Jigsaw, _) => 10,
        (VariantKind::AntiKnight, Difficulty::Expert) => 16,
        _ => 18,
    };

    for _ in 0..max_attempts {
        let attempt = if variant == VariantKind::Killer {
            try_generate_killer_puzzle(difficulty, seed, &mut rng)
        } else {
            try_generate_clue_puzzle(variant, difficulty, seed, &mut rng)
        };

        if let Some(puzzle) = attempt {
            return puzzle;
        }
    }

    fallback_puzzle(variant, difficulty, seed)
}

#[cfg(test)]
mod tests {
    use super::{generate_puzzle, try_generate_clue_puzzle};
    use crate::model::{ConstraintSet, Difficulty, SeededRng, VariantKind};
    use crate::solver::count_solutions;

    #[test]
    fn test_generate_all_20_variant_difficulty_slots() {
        let variants = [
            VariantKind::Classic,
            VariantKind::Diagonal,
            VariantKind::Killer,
            VariantKind::Jigsaw,
            VariantKind::AntiKnight,
        ];
        let difficulties = [
            Difficulty::Easy,
            Difficulty::Medium,
            Difficulty::Hard,
            Difficulty::Expert,
        ];

        for (vi, &variant) in variants.iter().enumerate() {
            for (di, &difficulty) in difficulties.iter().enumerate() {
                let seed = 2026_0000 + (vi as u64) * 100 + (di as u64);
                let puzzle = generate_puzzle(variant, difficulty, seed);

                assert_eq!(puzzle.variant, variant);
                assert_eq!(puzzle.difficulty, difficulty);
                assert_eq!(puzzle.report.tier, difficulty);

                let cs = ConstraintSet::from_variant(
                    puzzle.variant,
                    puzzle.regions.as_ref(),
                    &puzzle.cages,
                );
                assert_eq!(count_solutions(&puzzle.givens, &cs, 2), 1);

                for i in 0..81 {
                    if puzzle.givens[i] != 0 {
                        assert_eq!(puzzle.givens[i], puzzle.solution[i]);
                    }
                }

                if variant == VariantKind::Killer && difficulty != Difficulty::Easy {
                    assert!(puzzle.givens.iter().all(|&v| v == 0));
                }

                assert_eq!(puzzle, generate_puzzle(variant, difficulty, seed));
            }
        }
    }

    #[test]
    fn test_symmetric_variants_preserve_180_degree_symmetry() {
        for variant in [
            VariantKind::Classic,
            VariantKind::Diagonal,
            VariantKind::AntiKnight,
        ] {
            let mut rng = SeededRng::new(777);
            let mut generated = None;
            for attempt in 0..16 {
                if let Some(p) =
                    try_generate_clue_puzzle(variant, Difficulty::Medium, 777 + attempt, &mut rng)
                {
                    generated = Some(p);
                    break;
                }
            }

            let puzzle = generated.expect("live symmetric generation should succeed");
            for cell in 0..41 {
                assert_eq!(
                    puzzle.givens[cell] != 0,
                    puzzle.givens[80 - cell] != 0,
                    "variant {variant:?} broke 180-degree symmetry at cell {cell}"
                );
            }
        }
    }
}
