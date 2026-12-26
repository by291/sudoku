package dev.ninegrid.sudoku.core.model

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonClassDiscriminator

/**
 * Supported NineGrid Sudoku rule variants.
 *
 * Enum entry names strictly match `sudoku-core::VariantKind` Serde tokens so Rust JSON
 * payloads decode without field remapping.
 */
@Serializable
enum class VariantKind {
    Classic,
    Diagonal,
    Killer,
    Jigsaw,
    AntiKnight,
}

/**
 * Calibrated puzzle difficulty tiers matching `sudoku-core::Difficulty`.
 */
@Serializable
enum class Difficulty {
    Easy,
    Medium,
    Hard,
    Expert,
}

/**
 * Arithmetic Killer Sudoku cage whose cells must contain distinct digits summing to [sum].
 *
 * `cells` is sorted ascending in `0..80`, with `cells.first()` anchoring the top-left sum badge.
 */
@Serializable
data class Cage(
    val cells: List<Int>,
    val sum: Int,
)

/**
 * Hybrid human-logic and search-effort difficulty report computed by `sudoku-core`.
 */
@Serializable
data class DifficultyReport(
    val tier: Difficulty,
    val score: Int,
    val maxLogicTier: Int,
    val requiresSearch: Boolean,
    val backtracks: Int,
    val searchNodes: Int,
)

/**
 * Complete generated puzzle payload returned by `sudoku-core` via `sudoku-ffi` (UniFFI).
 *
 * - [givens] holds 81 integers (`0` = empty cell, `1..9` = fixed clue).
 * - [solution] holds the unique 81-integer solution (`1..9`).
 * - [regions] holds an 81-integer region map (`0..8`) for [VariantKind.Jigsaw], or `null` otherwise.
 * - [cages] holds arithmetic cages for [VariantKind.Killer], or empty list otherwise.
 */
@Serializable
data class Puzzle(
    val variant: VariantKind,
    val difficulty: Difficulty,
    val seed: Long,
    val givens: List<Int>,
    val solution: List<Int>,
    val regions: List<Int>? = null,
    val cages: List<Cage> = emptyList(),
    val report: DifficultyReport,
)

/**
 * Logical deduction rule identifiers returned by `sudoku-core` hints.
 */
@Serializable
enum class TechniqueId {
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

/** Single candidate elimination derived during a logical hint step. */
@Serializable
data class HintElimination(
    val cell: Int,
    val digit: Int,
)

/** Directed inference link rendered as a strong (solid) or weak (dashed) arrow on the board. */
@Serializable
data class HintLink(
    val fromCell: Int,
    val fromDigit: Int? = null,
    val toCell: Int,
    val toDigit: Int? = null,
    val strong: Boolean,
)

/**
 * Tagged union of hint outcomes serialized by `sudoku-core` with `#[serde(tag = "kind")]`.
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
@JsonClassDiscriminator("kind")
sealed interface HintKind {
    @Serializable
    @SerialName("MistakeFound")
    data class MistakeFound(
        val wrongCells: List<Int>,
    ) : HintKind

    @Serializable
    @SerialName("AlreadySolved")
    data object AlreadySolved : HintKind

    @Serializable
    @SerialName("LogicalPlacement")
    data class LogicalPlacement(
        val primaryTechnique: TechniqueId,
        val prerequisiteTechniques: List<TechniqueId> = emptyList(),
        val focusCells: List<Int> = emptyList(),
        val targetCell: Int,
        val value: Int,
        val eliminations: List<HintElimination> = emptyList(),
        val links: List<HintLink> = emptyList(),
    ) : HintKind

    @Serializable
    @SerialName("RevealCell")
    data class RevealCell(
        val targetCell: Int,
        val value: Int,
    ) : HintKind
}

/** Top-level hint wrapper emitted by `sudoku-core::get_hint`. */
@Serializable
data class Hint(
    val detail: HintKind,
)

/** Exact solver response returned by `sudoku-core::dispatch_solve`. */
@Serializable
data class SolveResult(
    val solution: List<Int>? = null,
    val solutionCount: Int,
)

/** Deterministic Daily Challenge descriptor for a single calendar date (`YYYY-MM-DD`). */
@Serializable
data class DailyChallengeInfo(
    val date: String,
    val variant: VariantKind,
    val difficulty: Difficulty,
    val seed: Long,
)
