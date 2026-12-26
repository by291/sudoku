package dev.ninegrid.sudoku.core.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** Ordered curriculum tiers in the Techniques Academy (23 lessons total). */
@Serializable
enum class LessonTier(
    val label: String,
    val shortLabel: String,
    val subtitle: String,
) {
    @SerialName("beginner")
    Beginner("入门基础", "入门", "直接落子与排除"),

    @SerialName("intermediate")
    Intermediate("进阶必备", "进阶", "区块与数对"),

    @SerialName("advanced")
    Advanced("高手进阶", "高手", "鱼型、翼型与唯一矩形"),

    @SerialName("master")
    Master("大师之路", "大师", "单数字链与双值格链"),

    @SerialName("variant")
    Variant("变体专项", "变体", "四变体专属核心与高阶杀招"),
}

/** Cell-level semantic highlight tone used by Academy walkthroughs and Play hints. */
@Serializable
enum class CellHighlightTone {
    @SerialName("primary")
    Primary,

    @SerialName("secondary")
    Secondary,

    @SerialName("target")
    Target,

    @SerialName("focus")
    Focus,
}

/** Candidate-level visual highlight tone used to mark pattern digits vs eliminated digits. */
@Serializable
enum class CandidateTone {
    @SerialName("focus")
    Focus,

    @SerialName("strong")
    Strong,

    @SerialName("eliminate")
    Eliminate,

    @SerialName("answer")
    Answer,

    @SerialName("target")
    Target,
}

/** Visual highlight targeting a specific candidate [digit] inside [cell]. */
@Serializable
data class CandidateHighlight(
    val cell: Int,
    val digit: Int,
    val tone: CandidateTone,
)

/** Line stroke style for an inference chain link rendered on `SudokuBoard`. */
@Serializable
enum class ChainLinkStyle {
    @SerialName("strong")
    Strong,

    @SerialName("weak")
    Weak,
}

/** Directed chain link between two cells or candidate sub-positions. */
@Serializable
data class ChainLink(
    val fromCell: Int,
    val fromDigit: Int? = null,
    val toCell: Int,
    val toDigit: Int? = null,
    val style: ChainLinkStyle,
)

/** Combined board overlay specification rendered by `SudokuBoard` for hints and lessons. */
data class BoardOverlaySpec(
    val highlightCells: Map<Int, CellHighlightTone> = emptyMap(),
    val highlightCandidates: List<CandidateHighlight> = emptyList(),
    val links: List<ChainLink> = emptyList(),
)

/** Single concrete cell/digit coordinate referenced by lesson placements, eliminations, and drills. */
@Serializable
data class CellDigitTarget(
    val cell: Int,
    val digit: Int,
)

/** Single playback step inside an interactive Techniques Academy walkthrough. */
@Serializable
data class LessonStep(
    val title: String,
    val explanation: String,
    val highlightCells: Map<Int, CellHighlightTone> = emptyMap(),
    val highlightCandidates: List<CandidateHighlight> = emptyList(),
    val links: List<ChainLink> = emptyList(),
    val placement: CellDigitTarget? = null,
    val eliminations: List<CellDigitTarget> = emptyList(),
)

/** Interactive drill interaction mode (`eliminate` a candidate vs `place` a digit). */
@Serializable
enum class DrillMode {
    @SerialName("eliminate")
    Eliminate,

    @SerialName("place")
    Place,
}

/** Interactive single-step practice drill attached to each Academy lesson. */
@Serializable
data class PracticeDrillSpec(
    val board: String,
    val regions: List<Int>? = null,
    val cages: List<Cage> = emptyList(),
    val candidateOverrides: Map<Int, List<Int>> = emptyMap(),
    val prompt: String,
    val mode: DrillMode,
    val highlightCells: Map<Int, CellHighlightTone> = emptyMap(),
    val highlightCandidates: List<CandidateHighlight> = emptyList(),
    val links: List<ChainLink> = emptyList(),
    val targets: List<CellDigitTarget>,
    val successExplanation: String,
)

/** Complete solver-verified curriculum entry loaded from `assets/academy_lessons.json`. */
@Serializable
data class TechniqueLesson(
    val id: String,
    val order: Int,
    val tier: LessonTier,
    val variant: VariantKind = VariantKind.Classic,
    val showAllCandidates: Boolean = false,
    val name: String,
    val englishName: String,
    val coreIdea: String,
    val whenToUse: String,
    val mnemonic: String,
    val demoBoard: String,
    val demoRegions: List<Int>? = null,
    val demoCages: List<Cage> = emptyList(),
    val demoCandidateOverrides: Map<Int, List<Int>> = emptyMap(),
    val steps: List<LessonStep>,
    val drill: PracticeDrillSpec,
)

/** Canonical total count of verified Academy lessons across Web and Android. */
const val ACADEMY_LESSON_COUNT = 23
