//! Strongly-typed `wasm-bindgen` + `tsify` wire DTOs for WebAssembly.
//!
//! Uses `tsify::Ts<T>` (zero-leak ABI handles) so `wasm-bindgen` emits concrete TypeScript
//! interfaces and discriminated unions directly into `pkg/sudoku_wasm.d.ts`, eliminating
//! untyped `JsValue` / `any` boundaries across the Web Worker and Vitest suites.

use serde::{Deserialize, Serialize};
use sudoku_core::{
    Cage, DailyChallengeInfo, Difficulty, DifficultyReport, GenerateRequest, Hint, HintElimination,
    HintKind, HintLink, HintRequest, Puzzle, SolveRequest, SolveResponse, TechniqueId, VariantKind,
};
use tsify::Tsify;

/// Supported NineGrid Sudoku rule variants exported to TypeScript.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Tsify)]
pub enum WasmVariantKind {
    Classic,
    Diagonal,
    Killer,
    Jigsaw,
    AntiKnight,
}

/// Calibrated difficulty tiers exported to TypeScript.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Tsify)]
pub enum WasmDifficulty {
    Easy,
    Medium,
    Hard,
    Expert,
}

/// Arithmetic Killer Sudoku cage exported to TypeScript.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Tsify)]
#[serde(rename_all = "camelCase")]
pub struct WasmCage {
    pub cells: Vec<usize>,
    pub sum: u8,
}

/// Hybrid logic + search difficulty report exported to TypeScript.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Tsify)]
#[serde(rename_all = "camelCase")]
pub struct WasmDifficultyReport {
    pub tier: WasmDifficulty,
    pub score: u32,
    pub max_logic_tier: u8,
    pub requires_search: bool,
    pub backtracks: u32,
    pub search_nodes: u32,
}

/// Complete uniquely solvable Sudoku puzzle exported to TypeScript.
///
/// `seed` is typed as JS `number` (50-bit safe integer lossless between JS and Rust `u64`),
/// and `regions` serializes `None` as JS `null` via `#[tsify(missing_as_null)]`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Tsify)]
#[serde(rename_all = "camelCase")]
#[tsify(missing_as_null)]
pub struct WasmPuzzle {
    pub variant: WasmVariantKind,
    pub difficulty: WasmDifficulty,
    #[tsify(type = "number")]
    pub seed: u64,
    pub givens: Vec<u8>,
    pub solution: Vec<u8>,
    #[tsify(type = "number[] | null")]
    pub regions: Option<Vec<u8>>,
    pub cages: Vec<WasmCage>,
    pub report: WasmDifficultyReport,
}

/// Logical deduction rule identifiers exported to TypeScript.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Tsify)]
pub enum WasmTechniqueId {
    NakedSingle,
    HiddenSingle,
    KillerCageSingle,
    KillerCagePruning,
    PointingClaiming,
    NakedPair,
    HiddenPair,
    KillerRuleOf45,
    NakedTriple,
    HiddenTriple,
    XWing,
    XYWing,
    Swordfish,
    Skyscraper,
    UniqueRectangle,
    XYChain,
}

/// Single candidate elimination derived during a logical hint step.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Tsify)]
#[serde(rename_all = "camelCase")]
pub struct WasmHintElimination {
    pub cell: usize,
    pub digit: u8,
}

/// Directed inference chain link exported to TypeScript.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Tsify)]
#[serde(rename_all = "camelCase")]
#[tsify(missing_as_null)]
pub struct WasmHintLink {
    pub from_cell: usize,
    #[tsify(type = "number | null")]
    pub from_digit: Option<u8>,
    pub to_cell: usize,
    #[tsify(type = "number | null")]
    pub to_digit: Option<u8>,
    pub strong: bool,
}

/// Tagged discriminated union (`kind`) of logical hint outcomes exported to TypeScript.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Tsify)]
#[serde(tag = "kind", rename_all_fields = "camelCase")]
#[tsify(missing_as_null)]
pub enum WasmHintKind {
    MistakeFound {
        wrong_cells: Vec<usize>,
    },
    AlreadySolved,
    LogicalPlacement {
        primary_technique: WasmTechniqueId,
        prerequisite_techniques: Vec<WasmTechniqueId>,
        focus_cells: Vec<usize>,
        target_cell: usize,
        value: u8,
        eliminations: Vec<WasmHintElimination>,
        links: Vec<WasmHintLink>,
    },
    RevealCell {
        target_cell: usize,
        value: u8,
    },
}

/// Top-level hint wrapper exported to TypeScript.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Tsify)]
#[serde(rename_all = "camelCase")]
#[tsify(missing_as_null)]
pub struct WasmHint {
    pub detail: WasmHintKind,
}

/// Strongly-typed request payload for `generatePuzzle`.
#[derive(Debug, Clone, Deserialize, Tsify)]
#[serde(rename_all = "camelCase")]
pub struct WasmGenerateRequest {
    pub variant: WasmVariantKind,
    pub difficulty: WasmDifficulty,
    #[tsify(type = "number")]
    pub seed: u64,
}

/// Strongly-typed request payload for `getHint`.
#[derive(Debug, Clone, Deserialize, Tsify)]
#[serde(rename_all = "camelCase")]
pub struct WasmHintRequest {
    pub puzzle: WasmPuzzle,
    pub current_board: Vec<u8>,
}

/// Strongly-typed request payload for `solvePuzzle`.
#[derive(Debug, Clone, Deserialize, Tsify)]
#[serde(rename_all = "camelCase")]
pub struct WasmSolveRequest {
    pub variant: WasmVariantKind,
    pub board: Vec<u8>,
    #[serde(default)]
    #[tsify(type = "number[] | null | undefined")]
    pub regions: Option<Vec<u8>>,
    #[serde(default)]
    pub cages: Vec<WasmCage>,
}

/// Strongly-typed response payload for `solvePuzzle`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Tsify)]
#[serde(rename_all = "camelCase")]
#[tsify(missing_as_null)]
pub struct WasmSolveResponse {
    #[tsify(type = "number[] | null")]
    pub solution: Option<Vec<u8>>,
    pub solution_count: usize,
}

/// Strongly-typed Daily Challenge descriptor returned by `computeDailyInfo`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Tsify)]
#[serde(rename_all = "camelCase")]
pub struct WasmDailyChallengeInfo {
    pub date: String,
    pub variant: WasmVariantKind,
    pub difficulty: WasmDifficulty,
    #[tsify(type = "number")]
    pub seed: u64,
}

/* ── Bidirectional conversions between `sudoku-core` and `sudoku-wasm` Tsify DTOs ── */

impl From<VariantKind> for WasmVariantKind {
    fn from(v: VariantKind) -> Self {
        match v {
            VariantKind::Classic => Self::Classic,
            VariantKind::Diagonal => Self::Diagonal,
            VariantKind::Killer => Self::Killer,
            VariantKind::Jigsaw => Self::Jigsaw,
            VariantKind::AntiKnight => Self::AntiKnight,
        }
    }
}

impl From<WasmVariantKind> for VariantKind {
    fn from(v: WasmVariantKind) -> Self {
        match v {
            WasmVariantKind::Classic => Self::Classic,
            WasmVariantKind::Diagonal => Self::Diagonal,
            WasmVariantKind::Killer => Self::Killer,
            WasmVariantKind::Jigsaw => Self::Jigsaw,
            WasmVariantKind::AntiKnight => Self::AntiKnight,
        }
    }
}

impl From<Difficulty> for WasmDifficulty {
    fn from(d: Difficulty) -> Self {
        match d {
            Difficulty::Easy => Self::Easy,
            Difficulty::Medium => Self::Medium,
            Difficulty::Hard => Self::Hard,
            Difficulty::Expert => Self::Expert,
        }
    }
}

impl From<WasmDifficulty> for Difficulty {
    fn from(d: WasmDifficulty) -> Self {
        match d {
            WasmDifficulty::Easy => Self::Easy,
            WasmDifficulty::Medium => Self::Medium,
            WasmDifficulty::Hard => Self::Hard,
            WasmDifficulty::Expert => Self::Expert,
        }
    }
}

impl From<TechniqueId> for WasmTechniqueId {
    fn from(t: TechniqueId) -> Self {
        match t {
            TechniqueId::NakedSingle => Self::NakedSingle,
            TechniqueId::HiddenSingle => Self::HiddenSingle,
            TechniqueId::KillerCageSingle => Self::KillerCageSingle,
            TechniqueId::KillerCagePruning => Self::KillerCagePruning,
            TechniqueId::PointingClaiming => Self::PointingClaiming,
            TechniqueId::NakedPair => Self::NakedPair,
            TechniqueId::HiddenPair => Self::HiddenPair,
            TechniqueId::KillerRuleOf45 => Self::KillerRuleOf45,
            TechniqueId::NakedTriple => Self::NakedTriple,
            TechniqueId::HiddenTriple => Self::HiddenTriple,
            TechniqueId::XWing => Self::XWing,
            TechniqueId::XYWing => Self::XYWing,
            TechniqueId::Swordfish => Self::Swordfish,
            TechniqueId::Skyscraper => Self::Skyscraper,
            TechniqueId::UniqueRectangle => Self::UniqueRectangle,
            TechniqueId::XYChain => Self::XYChain,
        }
    }
}

impl From<Cage> for WasmCage {
    fn from(c: Cage) -> Self {
        Self {
            cells: c.cells,
            sum: c.sum,
        }
    }
}

impl From<WasmCage> for Cage {
    fn from(c: WasmCage) -> Self {
        Self {
            cells: c.cells,
            sum: c.sum,
        }
    }
}

impl From<DifficultyReport> for WasmDifficultyReport {
    fn from(r: DifficultyReport) -> Self {
        Self {
            tier: r.tier.into(),
            score: r.score,
            max_logic_tier: r.max_logic_tier,
            requires_search: r.requires_search,
            backtracks: r.backtracks,
            search_nodes: r.search_nodes,
        }
    }
}

impl From<WasmDifficultyReport> for DifficultyReport {
    fn from(r: WasmDifficultyReport) -> Self {
        Self {
            tier: r.tier.into(),
            score: r.score,
            max_logic_tier: r.max_logic_tier,
            requires_search: r.requires_search,
            backtracks: r.backtracks,
            search_nodes: r.search_nodes,
        }
    }
}

impl From<Puzzle> for WasmPuzzle {
    fn from(p: Puzzle) -> Self {
        Self {
            variant: p.variant.into(),
            difficulty: p.difficulty.into(),
            seed: p.seed,
            givens: p.givens.to_vec(),
            solution: p.solution.to_vec(),
            regions: p.regions.map(|r| r.to_vec()),
            cages: p.cages.into_iter().map(Into::into).collect(),
            report: p.report.into(),
        }
    }
}

fn to_board_array(cells: Vec<u8>, field_name: &str) -> Result<[u8; 81], String> {
    cells.try_into().map_err(|v: Vec<u8>| {
        format!(
            "{field_name} must contain exactly 81 cells, got {}",
            v.len()
        )
    })
}

impl TryFrom<WasmPuzzle> for Puzzle {
    type Error = String;

    fn try_from(p: WasmPuzzle) -> Result<Self, Self::Error> {
        let givens = to_board_array(p.givens, "puzzle.givens")?;
        let solution = to_board_array(p.solution, "puzzle.solution")?;
        let regions = match p.regions {
            Some(vec) => Some(to_board_array(vec, "puzzle.regions")?),
            None => None,
        };

        Ok(Self {
            variant: p.variant.into(),
            difficulty: p.difficulty.into(),
            seed: p.seed,
            givens,
            solution,
            regions,
            cages: p.cages.into_iter().map(Into::into).collect(),
            report: p.report.into(),
        })
    }
}

impl From<HintElimination> for WasmHintElimination {
    fn from(e: HintElimination) -> Self {
        Self {
            cell: e.cell,
            digit: e.digit,
        }
    }
}

impl From<HintLink> for WasmHintLink {
    fn from(l: HintLink) -> Self {
        Self {
            from_cell: l.from_cell,
            from_digit: l.from_digit,
            to_cell: l.to_cell,
            to_digit: l.to_digit,
            strong: l.strong,
        }
    }
}

impl From<HintKind> for WasmHintKind {
    fn from(kind: HintKind) -> Self {
        match kind {
            HintKind::MistakeFound { wrong_cells } => Self::MistakeFound { wrong_cells },
            HintKind::AlreadySolved => Self::AlreadySolved,
            HintKind::LogicalPlacement {
                primary_technique,
                prerequisite_techniques,
                focus_cells,
                target_cell,
                value,
                eliminations,
                links,
            } => Self::LogicalPlacement {
                primary_technique: primary_technique.into(),
                prerequisite_techniques: prerequisite_techniques
                    .into_iter()
                    .map(Into::into)
                    .collect(),
                focus_cells,
                target_cell,
                value,
                eliminations: eliminations.into_iter().map(Into::into).collect(),
                links: links.into_iter().map(Into::into).collect(),
            },
            HintKind::RevealCell { target_cell, value } => {
                Self::RevealCell { target_cell, value }
            }
        }
    }
}

impl From<Hint> for WasmHint {
    fn from(h: Hint) -> Self {
        Self {
            detail: h.detail.into(),
        }
    }
}

impl From<WasmGenerateRequest> for GenerateRequest {
    fn from(req: WasmGenerateRequest) -> Self {
        Self {
            variant: req.variant.into(),
            difficulty: req.difficulty.into(),
            seed: req.seed,
        }
    }
}

impl TryFrom<WasmHintRequest> for HintRequest {
    type Error = String;

    fn try_from(req: WasmHintRequest) -> Result<Self, Self::Error> {
        Ok(Self {
            puzzle: Puzzle::try_from(req.puzzle)?,
            current_board: to_board_array(req.current_board, "currentBoard")?,
        })
    }
}

impl TryFrom<WasmSolveRequest> for SolveRequest {
    type Error = String;

    fn try_from(req: WasmSolveRequest) -> Result<Self, Self::Error> {
        let regions = match req.regions {
            Some(vec) => Some(to_board_array(vec, "regions")?),
            None => None,
        };

        Ok(Self {
            variant: req.variant.into(),
            board: to_board_array(req.board, "board")?,
            regions,
            cages: req.cages.into_iter().map(Into::into).collect(),
        })
    }
}

impl From<SolveResponse> for WasmSolveResponse {
    fn from(res: SolveResponse) -> Self {
        Self {
            solution: res.solution,
            solution_count: res.solution_count,
        }
    }
}

impl From<DailyChallengeInfo> for WasmDailyChallengeInfo {
    fn from(info: DailyChallengeInfo) -> Self {
        Self {
            date: info.date,
            variant: info.variant.into(),
            difficulty: info.difficulty.into(),
            seed: info.seed,
        }
    }
}
