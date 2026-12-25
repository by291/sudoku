//! Pure-Rust typed request/response dispatchers bridging `sudoku-wasm` to `sudoku-core`.
//!
//! Contains zero `unsafe` code and zero JS runtime dependencies so every constraint guard
//! and serialization round-trip runs natively via `cargo test -p sudoku-wasm`.

use serde::{Deserialize, Serialize};
use sudoku_core::{
    Cage, ConstraintSet, Difficulty, DifficultyReport, Hint, Puzzle, VariantKind, find_solutions,
    generate_puzzle, get_hint, grade_puzzle, serde_board, serde_opt_board,
};

#[derive(Debug, Deserialize)]
pub struct GenerateRequest {
    pub variant: VariantKind,
    pub difficulty: Difficulty,
    pub seed: u64,
}

#[derive(Debug, Deserialize)]
pub struct GradeRequest {
    pub variant: VariantKind,
    #[serde(with = "serde_board")]
    pub givens: [u8; 81],
    #[serde(default, with = "serde_opt_board")]
    pub regions: Option<[u8; 81]>,
    #[serde(default)]
    pub cages: Vec<Cage>,
}

#[derive(Debug, Deserialize)]
pub struct HintRequest {
    pub puzzle: Puzzle,
    #[serde(with = "serde_board")]
    pub current_board: [u8; 81],
}

#[derive(Debug, Deserialize)]
pub struct SolveRequest {
    pub variant: VariantKind,
    #[serde(with = "serde_board")]
    pub board: [u8; 81],
    #[serde(default, with = "serde_opt_board")]
    pub regions: Option<[u8; 81]>,
    #[serde(default)]
    pub cages: Vec<Cage>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SolveResponse {
    pub solution: Option<Vec<u8>>,
    pub solution_count: usize,
}

/// Validates variant-specific constraint payloads before constructing `ConstraintSet`,
/// returning a clean error string instead of panicking inside WASM.
fn validate_variant_constraints(
    variant: VariantKind,
    regions: Option<&[u8; 81]>,
    cages: &[Cage],
) -> Result<(), String> {
    if variant == VariantKind::Jigsaw {
        let Some(map) = regions else {
            return Err("Jigsaw variant requires an 81-cell regions array".to_string());
        };
        let mut counts = [0u8; 9];
        for &rid in map {
            if rid >= 9 {
                return Err(format!("invalid Jigsaw region id: {rid}"));
            }
            counts[rid as usize] += 1;
        }
        if counts.iter().any(|&c| c != 9) {
            return Err("each Jigsaw region must contain exactly 9 cells".to_string());
        }
    }

    if variant == VariantKind::Killer {
        let mut seen_cells = [false; 81];

        for (idx, cage) in cages.iter().enumerate() {
            if cage.cells.is_empty() {
                return Err(format!("Killer cage {idx} must not be empty"));
            }
            if cage.cells.len() > 9 {
                return Err(format!(
                    "Killer cage {idx} has {} cells (maximum is 9)",
                    cage.cells.len()
                ));
            }
            if cage.sum == 0 || cage.sum > 45 {
                return Err(format!(
                    "Killer cage {idx} has impossible sum {}",
                    cage.sum
                ));
            }

            for &cell in &cage.cells {
                if cell >= 81 {
                    return Err(format!("Killer cage {idx} has out-of-range cell {cell}"));
                }
                if seen_cells[cell] {
                    return Err(format!(
                        "Killer cage {idx} overlaps or duplicates cell {cell}"
                    ));
                }
                seen_cells[cell] = true;
            }
        }
    }

    Ok(())
}

/// Dispatches a typed puzzle generation request.
pub fn dispatch_generate(req: GenerateRequest) -> Puzzle {
    generate_puzzle(req.variant, req.difficulty, req.seed)
}

/// Dispatches a validated difficulty grading request.
pub fn dispatch_grade(req: GradeRequest) -> Result<DifficultyReport, String> {
    validate_variant_constraints(req.variant, req.regions.as_ref(), &req.cages)?;
    Ok(grade_puzzle(
        req.variant,
        &req.givens,
        req.regions.as_ref(),
        &req.cages,
    ))
}

/// Dispatches a validated stateless hint request.
pub fn dispatch_hint(req: HintRequest) -> Result<Hint, String> {
    validate_variant_constraints(
        req.puzzle.variant,
        req.puzzle.regions.as_ref(),
        &req.puzzle.cages,
    )?;
    Ok(get_hint(&req.puzzle, &req.current_board))
}

/// Dispatches a validated exact solve & uniqueness check request (`solutionCount` in `{0, 1, 2}`).
pub fn dispatch_solve(req: SolveRequest) -> Result<SolveResponse, String> {
    validate_variant_constraints(req.variant, req.regions.as_ref(), &req.cages)?;

    // Single search pass collects up to 2 solutions, avoiding separate count + solve traversals.
    let sols = if let Some(cached) = ConstraintSet::cached_static(req.variant) {
        find_solutions(&req.board, cached, 2)
    } else {
        let cs = ConstraintSet::from_variant(req.variant, req.regions.as_ref(), &req.cages);
        find_solutions(&req.board, &cs, 2)
    };

    let solution_count = sols.len();
    let solution = sols.into_iter().next().map(|sol| sol.to_vec());

    Ok(SolveResponse {
        solution,
        solution_count,
    })
}

#[cfg(test)]
mod tests {
    use super::{
        GenerateRequest, GradeRequest, HintRequest, SolveRequest, dispatch_generate,
        dispatch_grade, dispatch_hint, dispatch_solve,
    };
    use sudoku_core::{Cage, Difficulty, VariantKind};

    #[test]
    fn test_dispatch_round_trip_killer() {
        let puzzle = dispatch_generate(GenerateRequest {
            variant: VariantKind::Killer,
            difficulty: Difficulty::Medium,
            seed: 20261225,
        });
        assert_eq!(puzzle.variant, VariantKind::Killer);
        assert_eq!(puzzle.difficulty, Difficulty::Medium);
        assert_eq!(puzzle.report.tier, Difficulty::Medium);

        let hint = dispatch_hint(HintRequest {
            current_board: puzzle.givens,
            puzzle: puzzle.clone(),
        })
        .expect("hint succeeds");
        let hint_json = serde_json::to_value(&hint).expect("serializable hint");
        assert!(hint_json["detail"]["kind"].is_string());

        let solved = dispatch_solve(SolveRequest {
            variant: VariantKind::Killer,
            board: puzzle.givens,
            regions: None,
            cages: puzzle.cages.clone(),
        })
        .expect("solve succeeds");
        assert_eq!(solved.solution_count, 1);
        assert_eq!(solved.solution, Some(puzzle.solution.to_vec()));

        let report = dispatch_grade(GradeRequest {
            variant: VariantKind::Killer,
            givens: puzzle.givens,
            regions: None,
            cages: puzzle.cages,
        })
        .expect("grade succeeds");
        assert_eq!(report.tier, Difficulty::Medium);
    }

    #[test]
    fn test_invalid_variant_payloads_return_clean_errors() {
        let empty = [0u8; 81];

        assert!(
            dispatch_solve(SolveRequest {
                variant: VariantKind::Jigsaw,
                board: empty,
                regions: None,
                cages: vec![],
            })
            .is_err()
        );

        assert!(
            dispatch_grade(GradeRequest {
                variant: VariantKind::Jigsaw,
                givens: empty,
                regions: Some([9u8; 81]),
                cages: vec![],
            })
            .is_err()
        );

        assert!(
            dispatch_solve(SolveRequest {
                variant: VariantKind::Killer,
                board: empty,
                regions: None,
                cages: vec![Cage {
                    cells: vec![0, 99],
                    sum: 10,
                }],
            })
            .is_err()
        );

        // Overlapping cells across cages and duplicate cells inside a single cage must fail cleanly.
        assert!(
            dispatch_solve(SolveRequest {
                variant: VariantKind::Killer,
                board: empty,
                regions: None,
                cages: vec![
                    Cage {
                        cells: vec![0, 1],
                        sum: 9,
                    },
                    Cage {
                        cells: vec![1, 2],
                        sum: 11,
                    },
                ],
            })
            .is_err()
        );

        assert!(
            dispatch_solve(SolveRequest {
                variant: VariantKind::Killer,
                board: empty,
                regions: None,
                cages: vec![Cage {
                    cells: vec![3, 3],
                    sum: 8,
                }],
            })
            .is_err()
        );

        assert!(
            dispatch_solve(SolveRequest {
                variant: VariantKind::Killer,
                board: empty,
                regions: None,
                cages: vec![Cage {
                    cells: vec![0, 1],
                    sum: 46,
                }],
            })
            .is_err()
        );
    }
}
