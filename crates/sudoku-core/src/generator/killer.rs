//! Killer Sudoku connected cage partitioning and ambiguity-targeted cage splitting.

use crate::model::{Cage, ConstraintSet, Difficulty, SeededRng, VariantKind};
use crate::solver::exact::find_solutions;

/// Samples a target cage cardinality skewed by the requested difficulty tier.
fn sample_cage_size(difficulty: Difficulty, rng: &mut SeededRng) -> usize {
    let roll = rng.gen_range(100);
    match difficulty {
        Difficulty::Easy => {
            if roll < 22 {
                1
            } else if roll < 80 {
                2
            } else {
                3
            }
        }
        Difficulty::Medium => {
            if roll < 62 {
                2
            } else if roll < 92 {
                3
            } else {
                4
            }
        }
        Difficulty::Hard => {
            if roll < 30 {
                2
            } else if roll < 75 {
                3
            } else if roll < 95 {
                4
            } else {
                5
            }
        }
        Difficulty::Expert => {
            if roll < 15 {
                2
            } else if roll < 52 {
                3
            } else if roll < 85 {
                4
            } else {
                5
            }
        }
    }
}

/// Checks whether removing `remove_cell` from `cells` keeps the remaining subset connected.
fn remains_connected_without(cells: &[usize], remove_cell: usize) -> bool {
    let remaining: Vec<usize> = cells
        .iter()
        .copied()
        .filter(|&c| c != remove_cell)
        .collect();
    if remaining.len() <= 1 {
        return true;
    }

    let mut visited = [false; 81];
    let mut stack = vec![remaining[0]];
    visited[remaining[0]] = true;
    let mut seen = 0usize;

    while let Some(cur) = stack.pop() {
        seen += 1;
        let r = cur / 9;
        let c = cur % 9;
        let neighbors = [
            (r > 0).then(|| (r - 1) * 9 + c),
            (r < 8).then(|| (r + 1) * 9 + c),
            (c > 0).then(|| r * 9 + (c - 1)),
            (c < 8).then(|| r * 9 + (c + 1)),
        ];

        for n in neighbors.into_iter().flatten() {
            if !visited[n] && remaining.contains(&n) {
                visited[n] = true;
                stack.push(n);
            }
        }
    }

    seen == remaining.len()
}

/// Partitions a valid 9×9 solution into connected, duplicate-free Killer cages.
pub fn generate_killer_cages(
    solution: &[u8; 81],
    difficulty: Difficulty,
    rng: &mut SeededRng,
) -> Vec<Cage> {
    let mut assigned = [false; 81];
    let mut order: [usize; 81] = std::array::from_fn(|i| i);
    rng.shuffle(&mut order);

    let mut cages = Vec::with_capacity(40);

    for start in order {
        if assigned[start] {
            continue;
        }

        let target_len = sample_cage_size(difficulty, rng);
        let mut cells = Vec::with_capacity(target_len);
        let mut used_digits = 0u16;

        assigned[start] = true;
        cells.push(start);
        used_digits |= 1u16 << solution[start];

        // Grow the cage across unassigned orthogonal neighbors without repeating digits.
        while cells.len() < target_len {
            let mut candidates = Vec::new();

            for &cur in &cells {
                let r = cur / 9;
                let c = cur % 9;
                let neighbors = [
                    (r > 0).then(|| (r - 1) * 9 + c),
                    (r < 8).then(|| (r + 1) * 9 + c),
                    (c > 0).then(|| r * 9 + (c - 1)),
                    (c < 8).then(|| r * 9 + (c + 1)),
                ];

                for n in neighbors.into_iter().flatten() {
                    if !assigned[n]
                        && (used_digits & (1u16 << solution[n])) == 0
                        && !candidates.contains(&n)
                    {
                        candidates.push(n);
                    }
                }
            }

            if candidates.is_empty() {
                break;
            }

            let next = candidates[rng.gen_range(candidates.len())];
            assigned[next] = true;
            cells.push(next);
            used_digits |= 1u16 << solution[next];
        }

        cells.sort_unstable();
        let sum: u8 = cells.iter().map(|&c| solution[c]).sum();
        cages.push(Cage { cells, sum });
    }

    // Keep cages deterministically sorted by their top-left anchor cell.
    cages.sort_by_key(|c| c.cells[0]);
    cages
}

/// Resolves multi-solution Killer layouts by splitting cages that contain differing cells.
pub(crate) fn ensure_unique_killer_cages(
    solution: &[u8; 81],
    givens: &[u8; 81],
    cages: &mut Vec<Cage>,
    max_splits: usize,
) -> bool {
    for _ in 0..max_splits {
        let cs = ConstraintSet::from_variant(VariantKind::Killer, None, cages);
        let sols = find_solutions(givens, &cs, 2);

        if sols.len() == 1 {
            return true;
        }
        if sols.is_empty() {
            return false;
        }

        let diff_cells: Vec<usize> = (0..81).filter(|&c| sols[0][c] != sols[1][c]).collect();

        let best_split = cages
            .iter()
            .enumerate()
            .filter(|(_, cage)| cage.cells.len() >= 2)
            .filter_map(|(idx, cage)| {
                let peel = cage
                    .cells
                    .iter()
                    .copied()
                    .find(|c| diff_cells.contains(c) && remains_connected_without(&cage.cells, *c))?;
                Some((idx, cage.cells.len(), peel))
            })
            .max_by_key(|&(_, len, _)| len);

        let Some((cage_idx, _, peel_cell)) = best_split else {
            return false;
        };

        let mut remain_cells: Vec<usize> = cages[cage_idx]
            .cells
            .iter()
            .copied()
            .filter(|&c| c != peel_cell)
            .collect();
        remain_cells.sort_unstable();

        let remain_sum: u8 = remain_cells.iter().map(|&c| solution[c]).sum();
        cages[cage_idx] = Cage {
            cells: remain_cells,
            sum: remain_sum,
        };
        cages.push(Cage {
            cells: vec![peel_cell],
            sum: solution[peel_cell],
        });
        cages.sort_by_key(|c| c.cells[0]);
    }

    let cs = ConstraintSet::from_variant(VariantKind::Killer, None, cages);
    find_solutions(givens, &cs, 2).len() == 1
}

/// Peels one cell off the largest multi-cell cage to step Killer difficulty down smoothly.
pub(crate) fn split_largest_cage(solution: &[u8; 81], cages: &mut Vec<Cage>) -> bool {
    let best = cages
        .iter()
        .enumerate()
        .filter(|(_, c)| c.cells.len() >= 3)
        .filter_map(|(idx, c)| {
            let peel = c
                .cells
                .iter()
                .copied()
                .find(|&cell| remains_connected_without(&c.cells, cell))?;
            Some((idx, c.cells.len(), peel))
        })
        .max_by_key(|&(_, len, _)| len);

    let Some((idx, _, peel_cell)) = best else {
        return false;
    };

    let mut remain: Vec<usize> = cages[idx]
        .cells
        .iter()
        .copied()
        .filter(|&c| c != peel_cell)
        .collect();
    remain.sort_unstable();
    let remain_sum: u8 = remain.iter().map(|&c| solution[c]).sum();

    cages[idx] = Cage {
        cells: remain,
        sum: remain_sum,
    };
    cages.push(Cage {
        cells: vec![peel_cell],
        sum: solution[peel_cell],
    });
    cages.sort_by_key(|c| c.cells[0]);
    true
}

#[cfg(test)]
mod tests {
    use super::generate_killer_cages;
    use crate::model::{Difficulty, SeededRng};

    #[test]
    fn test_killer_cages_partition_and_unique_digits() {
        let solution: [u8; 81] = [
            5, 3, 4, 6, 7, 8, 9, 1, 2,
            6, 7, 2, 1, 9, 5, 3, 4, 8,
            1, 9, 8, 3, 4, 2, 5, 6, 7,
            8, 5, 9, 7, 6, 1, 4, 2, 3,
            4, 2, 6, 8, 5, 3, 7, 9, 1,
            7, 1, 3, 9, 2, 4, 8, 5, 6,
            9, 6, 1, 5, 3, 7, 2, 8, 4,
            2, 8, 7, 4, 1, 9, 6, 3, 5,
            3, 4, 5, 2, 8, 6, 7, 1, 9,
        ];
        let mut rng = SeededRng::new(99);

        for diff in [
            Difficulty::Easy,
            Difficulty::Medium,
            Difficulty::Hard,
            Difficulty::Expert,
        ] {
            let cages = generate_killer_cages(&solution, diff, &mut rng);
            let mut covered = [false; 81];

            for cage in &cages {
                assert!(!cage.cells.is_empty());
                if diff == Difficulty::Easy {
                    assert!(cage.cells.len() <= 3);
                } else {
                    assert!(cage.cells.len() <= 5);
                }

                let mut seen_digits = 0u16;
                let mut sum = 0u8;
                for &cell in &cage.cells {
                    assert!(!covered[cell]);
                    covered[cell] = true;
                    let d = solution[cell];
                    let bit = 1u16 << d;
                    assert_eq!(seen_digits & bit, 0);
                    seen_digits |= bit;
                    sum += d;
                }
                assert_eq!(sum, cage.sum);
            }

            assert!(covered.iter().all(|&c| c));
        }
    }
}
