//! Deterministic 5-variant Sudoku generators, isomorphisms, and verified fallback pool.
//!
//! Generation never relies on wall-clock timeouts; instead it combines fixed deterministic
//! attempt budgets with a pre-verified fallback pool and difficulty-preserving symmetries so
//! `wasm32` and future `aarch64-linux-android` targets emit byte-identical puzzles.

pub mod fallback;
pub mod jigsaw;
pub mod killer;
pub mod transform;

pub use jigsaw::generate_jigsaw_regions;
pub use killer::generate_killer_cages;
pub use transform::apply_isomorphism;

use crate::analysis::grade_puzzle;
use crate::generator::fallback::fallback_puzzle;
use crate::generator::killer::{ensure_unique_killer_cages, split_largest_cage};
use crate::model::{ConstraintSet, Difficulty, Puzzle, SeededRng, VariantKind};
use crate::solver::count_solutions;
use crate::solver::exact::solve_randomized_with_budget;

/// Generates a randomized completed 9×9 solution (plus irregular regions for Jigsaw).
fn generate_full_solution(
    variant: VariantKind,
    rng: &mut SeededRng,
) -> Option<([u8; 81], Option<[u8; 81]>)> {
    let empty = [0u8; 81];

    match variant {
        VariantKind::Jigsaw => {
            for _ in 0..16 {
                let regions = generate_jigsaw_regions(rng);
                let cs = ConstraintSet::from_variant(VariantKind::Jigsaw, Some(&regions), &[]);
                if let Some(sol) = solve_randomized_with_budget(&empty, &cs, rng, 20_000) {
                    return Some((sol, Some(regions)));
                }
            }
            None
        }
        _ => {
            let cs = ConstraintSet::from_variant(variant, None, &[]);
            let sol = solve_randomized_with_budget(&empty, &cs, rng, 40_000)?;
            Some((sol, None))
        }
    }
}

/// Attempts one adaptive clue-digging generation pass for non-Killer variants.
pub(crate) fn try_generate_clue_puzzle(
    variant: VariantKind,
    difficulty: Difficulty,
    seed: u64,
    rng: &mut SeededRng,
) -> Option<Puzzle> {
    let (solution, regions) = generate_full_solution(variant, rng)?;
    let cs = ConstraintSet::from_variant(variant, regions.as_ref(), &[]);

    let mut order: [usize; 81] = std::array::from_fn(|i| i);
    rng.shuffle(&mut order);

    let mut givens = solution;
    let mut removed_history: Vec<usize> = Vec::with_capacity(64);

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

    for &cell in &order {
        if clues_left <= min_clues {
            break;
        }

        let backup = givens[cell];
        givens[cell] = 0;

        if count_solutions(&givens, &cs, 2) != 1 {
            givens[cell] = backup;
            continue;
        }

        clues_left -= 1;
        removed_history.push(cell);

        // Adaptive boundary checks for Easy and Medium avoid overshooting into higher tiers.
        if difficulty == Difficulty::Easy && clues_left <= 44 {
            let report = grade_puzzle(variant, &givens, regions.as_ref(), &[]);
            if report.tier > Difficulty::Easy {
                givens[cell] = backup;
                clues_left += 1;
                removed_history.pop();
            }
        } else if difficulty == Difficulty::Medium && clues_left <= 36 {
            let report = grade_puzzle(variant, &givens, regions.as_ref(), &[]);
            if report.tier == Difficulty::Medium {
                return Some(Puzzle {
                    variant,
                    difficulty,
                    seed,
                    givens,
                    solution,
                    regions,
                    cages: Vec::new(),
                    report,
                });
            }
            if report.tier > Difficulty::Medium {
                givens[cell] = backup;
                clues_left += 1;
                removed_history.pop();
            }
        }
    }

    let mut report = grade_puzzle(variant, &givens, regions.as_ref(), &[]);

    // If Hard overshot into Expert, restore recently removed clues until landing back on Hard.
    if difficulty == Difficulty::Hard && report.tier == Difficulty::Expert {
        while let Some(restore_cell) = removed_history.pop() {
            givens[restore_cell] = solution[restore_cell];
            report = grade_puzzle(variant, &givens, regions.as_ref(), &[]);
            if report.tier <= Difficulty::Hard {
                break;
            }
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
            solution,
            regions,
            cages: Vec::new(),
            report,
        });
    }

    None
}

/// Attempts one Killer Sudoku generation pass with uniqueness repair and tier calibration.
pub(crate) fn try_generate_killer_puzzle(
    difficulty: Difficulty,
    seed: u64,
    rng: &mut SeededRng,
) -> Option<Puzzle> {
    let classic_cs = ConstraintSet::from_variant(VariantKind::Classic, None, &[]);
    let empty = [0u8; 81];
    let solution = solve_randomized_with_budget(&empty, &classic_cs, rng, 20_000)?;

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

    let mut report = grade_puzzle(VariantKind::Killer, &givens, None, &cages);

    if difficulty == Difficulty::Easy && report.tier != Difficulty::Easy {
        let mut cells: [usize; 81] = std::array::from_fn(|i| i);
        rng.shuffle(&mut cells);
        for &c in &cells {
            if givens[c] != 0 {
                continue;
            }
            givens[c] = solution[c];
            report = grade_puzzle(VariantKind::Killer, &givens, None, &cages);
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
            report = grade_puzzle(VariantKind::Killer, &givens, None, &cages);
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
        (VariantKind::Jigsaw, _) => 16,
        (VariantKind::AntiKnight, Difficulty::Expert) => 20,
        _ => 24,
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
    use super::generate_puzzle;
    use crate::model::{ConstraintSet, Difficulty, VariantKind};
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
}
