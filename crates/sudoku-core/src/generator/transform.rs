//! Difficulty-preserving puzzle isomorphisms (D4 dihedral symmetries + digit relabeling).
//!
//! All 8 D4 coordinate symmetries preserve rows, columns, 3×3 boxes, both main diagonals,
//! chess knight offsets, Jigsaw connectivity, and Killer cage sums. Non-Killer variants
//! additionally support full `1..=9` digit permutations (362,880 relabelings).

use crate::analysis::grade_puzzle;
use crate::model::{Cage, Puzzle, SeededRng, VariantKind};

/// Applies D4 dihedral symmetry `sym ∈ 0..8` to a 0..81 cell index.
#[inline]
fn map_coord(cell: usize, sym: usize) -> usize {
    let mut r = cell / 9;
    let mut c = cell % 9;

    if (sym & 4) != 0 {
        c = 8 - c;
    }

    for _ in 0..(sym & 3) {
        let nr = c;
        let nc = 8 - r;
        r = nr;
        c = nc;
    }

    r * 9 + c
}

/// Transforms a puzzle under a fixed D4 symmetry and digit permutation map.
fn transform_with(puzzle: &Puzzle, sym: usize, digit_map: &[u8; 10], new_seed: u64) -> Puzzle {
    let mut givens = [0u8; 81];
    let mut solution = [0u8; 81];

    for cell in 0..81 {
        let dst = map_coord(cell, sym);
        let g = puzzle.givens[cell];
        givens[dst] = if g == 0 { 0 } else { digit_map[g as usize] };
        solution[dst] = digit_map[puzzle.solution[cell] as usize];
    }

    let regions = puzzle.regions.map(|reg| {
        let mut out = [0u8; 81];
        for cell in 0..81 {
            out[map_coord(cell, sym)] = reg[cell];
        }
        out
    });

    let mut cages: Vec<Cage> = puzzle
        .cages
        .iter()
        .map(|cage| {
            let mut cells: Vec<usize> = cage.cells.iter().map(|&c| map_coord(c, sym)).collect();
            cells.sort_unstable();
            Cage {
                cells,
                sum: cage.sum,
            }
        })
        .collect();
    cages.sort_by_key(|c| c.cells[0]);

    let report = grade_puzzle(puzzle.variant, &givens, regions.as_ref(), &cages);

    Puzzle {
        variant: puzzle.variant,
        difficulty: puzzle.difficulty,
        seed: new_seed,
        givens,
        solution,
        regions,
        cages,
        report,
    }
}

/// Applies a deterministic isomorphism keyed by `seed`, guaranteeing exact difficulty preservation.
pub fn apply_isomorphism(puzzle: &Puzzle, seed: u64) -> Puzzle {
    let mut rng = SeededRng::new(seed ^ 0xA5A5_5A5A_1234_5678);

    // Killer cage sums break under digit permutation, so only relabel non-Killer variants.
    let mut digit_map = [0u8, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    if puzzle.variant != VariantKind::Killer {
        rng.shuffle(&mut digit_map[1..10]);
    }

    // Prefer non-identity symmetries first so derived puzzles look visually fresh.
    let mut syms = [1usize, 2, 3, 4, 5, 6, 7, 0];
    rng.shuffle(&mut syms[0..7]);

    for sym in syms {
        let candidate = transform_with(puzzle, sym, &digit_map, seed);
        if candidate.report.tier == puzzle.difficulty {
            return candidate;
        }
    }

    let id_map = [0u8, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    transform_with(puzzle, 0, &id_map, seed)
}

#[cfg(test)]
mod tests {
    use super::apply_isomorphism;
    use crate::analysis::grade_puzzle;
    use crate::model::{ConstraintSet, Difficulty, Puzzle, VariantKind};
    use crate::solver::{count_solutions, solve_with_stats};

    #[test]
    fn test_isomorphism_preserves_uniqueness_and_tier() {
        let givens: [u8; 81] = [
            5, 3, 0, 0, 7, 0, 0, 0, 0,
            6, 0, 0, 1, 9, 5, 0, 0, 0,
            0, 9, 8, 0, 0, 0, 0, 6, 0,
            8, 0, 0, 0, 6, 0, 0, 0, 3,
            4, 0, 0, 8, 0, 3, 0, 0, 1,
            7, 0, 0, 0, 2, 0, 0, 0, 6,
            0, 6, 0, 0, 0, 0, 2, 8, 0,
            0, 0, 0, 4, 1, 9, 0, 0, 5,
            0, 0, 0, 0, 8, 0, 0, 7, 9,
        ];
        let cs = ConstraintSet::from_variant(VariantKind::Classic, None, &[]);
        let (solution, _) = solve_with_stats(&givens, &cs).unwrap();
        let report = grade_puzzle(VariantKind::Classic, &givens, None, &[]);

        let base = Puzzle {
            variant: VariantKind::Classic,
            difficulty: Difficulty::Easy,
            seed: 1,
            givens,
            solution,
            regions: None,
            cages: Vec::new(),
            report,
        };

        let transformed = apply_isomorphism(&base, 12345);
        let t_cs = ConstraintSet::from_variant(
            transformed.variant,
            transformed.regions.as_ref(),
            &transformed.cages,
        );
        assert_eq!(count_solutions(&transformed.givens, &t_cs, 2), 1);
        assert_eq!(transformed.report.tier, base.report.tier);
        assert_ne!(transformed.givens, base.givens);
    }
}
