//! Pure-Rust typed request/response dispatchers shared by `sudoku-wasm` and `sudoku-ffi`.
//!
//! Centralizes variant constraint validation and typed solver dispatch inside `sudoku-core`
//! so WebAssembly (`tsify`) and Android (`UniFFI`) adapters remain thin, zero-duplication shells.

use serde::{Deserialize, Serialize};

use crate::analysis::get_hint;
use crate::generator::generate_puzzle;
use crate::model::{
    Cage, ConstraintSet, Difficulty, Hint, Puzzle, VariantKind, serde_board, serde_opt_board,
};
use crate::solver::find_solutions;

/// Wire request for generating a uniquely solvable puzzle from a variant, difficulty, and seed.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerateRequest {
    pub variant: VariantKind,
    pub difficulty: Difficulty,
    pub seed: u64,
}

/// Wire request for computing a stateless placement-oriented logical hint on `current_board`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HintRequest {
    pub puzzle: Puzzle,
    #[serde(with = "serde_board")]
    pub current_board: [u8; 81],
}

/// Wire request for solving a board and counting solutions up to 2 (uniqueness verification).
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolveRequest {
    pub variant: VariantKind,
    #[serde(with = "serde_board")]
    pub board: [u8; 81],
    #[serde(default, with = "serde_opt_board")]
    pub regions: Option<[u8; 81]>,
    #[serde(default)]
    pub cages: Vec<Cage>,
}

/// Wire response returned by [`dispatch_solve`] with `solutionCount` in `{0, 1, 2}`.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolveResponse {
    pub solution: Option<Vec<u8>>,
    pub solution_count: usize,
}

/// Validates variant-specific constraint payloads before constructing `ConstraintSet`,
/// returning a descriptive error string instead of panicking inside WASM or JNI.
pub fn validate_variant_constraints(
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
