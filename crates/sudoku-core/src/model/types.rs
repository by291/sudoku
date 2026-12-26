//! Core serializable data models shared across Web WASM (`sudoku-wasm`) and Android UniFFI (`sudoku-ffi`).
//!
//! All public structs are kept flat and value-oriented so they map cleanly to both
//! JSON wire payloads and UniFFI records.

use serde::{Deserialize, Serialize};

/// Custom Serde helper serializing `[u8; 81]` boards as standard JSON arrays.
pub mod serde_board {
    use serde::{Deserialize, Deserializer, Serialize, Serializer, de::Error};

    pub fn serialize<S>(board: &[u8; 81], serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        board.as_slice().serialize(serializer)
    }

    pub fn deserialize<'de, D>(deserializer: D) -> Result<[u8; 81], D::Error>
    where
        D: Deserializer<'de>,
    {
        let vec = Vec::<u8>::deserialize(deserializer)?;
        vec.try_into()
            .map_err(|v: Vec<u8>| Error::custom(format!("expected 81 cells, got {}", v.len())))
    }
}

/// Custom Serde helper for optional `[u8; 81]` maps (used by Jigsaw `regions`).
pub mod serde_opt_board {
    use serde::{Deserialize, Deserializer, Serialize, Serializer, de::Error};

    pub fn serialize<S>(board: &Option<[u8; 81]>, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        match board {
            Some(arr) => Some(arr.as_slice()).serialize(serializer),
            None => serializer.serialize_none(),
        }
    }

    pub fn deserialize<'de, D>(deserializer: D) -> Result<Option<[u8; 81]>, D::Error>
    where
        D: Deserializer<'de>,
    {
        let opt = Option::<Vec<u8>>::deserialize(deserializer)?;
        match opt {
            Some(vec) => vec
                .try_into()
                .map(Some)
                .map_err(|v: Vec<u8>| Error::custom(format!("expected 81 cells, got {}", v.len()))),
            None => Ok(None),
        }
    }
}

/// Supported 9×9 Sudoku variants.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum VariantKind {
    /// Standard 9×9 Sudoku.
    Classic,
    /// X-Sudoku: both main diagonals must also contain digits 1..=9 without repetition.
    Diagonal,
    /// Killer Sudoku: dashed cages enforce distinct digits summing to `cage.sum`.
    Killer,
    /// Irregular Sudoku: nine connected 9-cell regions replace standard 3×3 boxes.
    Jigsaw,
    /// Anti-Knight Sudoku: cells a chess knight's move apart cannot share a digit.
    AntiKnight,
}

/// Four calibrated difficulty tiers supported uniformly across all variants.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum Difficulty {
    Easy,
    Medium,
    Hard,
    Expert,
}

/// Single arithmetic cage constraint for Killer Sudoku.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cage {
    /// Sorted cell indices (`0..81`) belonging to this cage.
    pub cells: Vec<usize>,
    /// Required sum of all digits inside the cage.
    pub sum: u8,
}

/// Diagnostic breakdown emitted by the hybrid difficulty grader.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DifficultyReport {
    /// Final calibrated difficulty tier.
    pub tier: Difficulty,
    /// Composite numeric difficulty score combining logic steps and search effort.
    pub score: u32,
    /// Highest logical rule tier applied (`1..=3`).
    pub max_logic_tier: u8,
    /// Whether deterministic MRV backtracking was required after L1–L3 logic stalled.
    pub requires_search: bool,
    /// Backtrack count recorded during MRV search.
    pub backtracks: u32,
    /// Total search nodes expanded during MRV search.
    pub search_nodes: u32,
}

/// Complete, uniqueness-verified Sudoku puzzle ready for gameplay.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Puzzle {
    pub variant: VariantKind,
    pub difficulty: Difficulty,
    pub seed: u64,
    #[serde(with = "serde_board")]
    pub givens: [u8; 81],
    #[serde(with = "serde_board")]
    pub solution: [u8; 81],
    #[serde(with = "serde_opt_board")]
    pub regions: Option<[u8; 81]>,
    pub cages: Vec<Cage>,
    pub report: DifficultyReport,
}

/// Logical deduction rules recognized by the L1–L3 solver and hint engine.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum TechniqueId {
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

/// Single candidate elimination `(cell, digit)` deduced by a logical step.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HintElimination {
    pub cell: usize,
    pub digit: u8,
}

/// Visual inference link connecting two cells or candidate digits inside a fish, wing, or chain.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HintLink {
    pub from_cell: usize,
    pub from_digit: Option<u8>,
    pub to_cell: usize,
    pub to_digit: Option<u8>,
    /// `true` renders a solid strong inference link; `false` renders a dashed weak link.
    pub strong: bool,
}

/// Stateless, placement-oriented hint payload for two-stage UI presentation.
///
/// Variant tags stay PascalCase (`MistakeFound`, `LogicalPlacement`, etc.) while every struct
/// variant field serializes as `camelCase` (`wrongCells`, `primaryTechnique`, `targetCell`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all_fields = "camelCase")]
pub enum HintKind {
    /// One or more user-entered cells contradict the unique solution.
    MistakeFound { wrong_cells: Vec<usize> },
    /// Board is already completely and validly solved.
    AlreadySolved,
    /// L1–L3 logical deduction (optionally chaining prerequisite eliminations) unlocked a placement.
    ///
    /// Kept strictly language-neutral so Web and Android clients can localize hint prose
    /// and render visual elimination / chain overlays from structured fields.
    LogicalPlacement {
        primary_technique: TechniqueId,
        prerequisite_techniques: Vec<TechniqueId>,
        focus_cells: Vec<usize>,
        target_cell: usize,
        value: u8,
        /// Key candidate eliminations from the prerequisite step that unlocked this placement.
        eliminations: Vec<HintElimination>,
        /// Visual strong/weak inference links from the unlocking fish, wing, or chain step.
        links: Vec<HintLink>,
    },
    /// Board requires logic beyond L3; reveals the most constrained empty cell directly.
    RevealCell { target_cell: usize, value: u8 },
}

/// Top-level hint response envelope.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Hint {
    pub detail: HintKind,
}
