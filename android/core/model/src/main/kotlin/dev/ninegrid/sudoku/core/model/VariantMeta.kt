package dev.ninegrid.sudoku.core.model

/** User-facing Chinese labels and rules describing a single Sudoku variant. */
data class VariantMeta(
    val kind: VariantKind,
    val name: String,
    val shortName: String,
    val shortRule: String,
    val fullRule: String,
)

/**
 * Canonical catalog of NineGrid variant metadata, difficulty labels, and static preview geometry
 * shared across Home, Play, Archive, Records, and Academy.
 */
object VariantMetaCatalog {
    val variants: List<VariantMeta> =
        listOf(
            VariantMeta(
                kind = VariantKind.Classic,
                name = "经典数独",
                shortName = "经典",
                shortRule = "每行、每列、每个 3×3 宫填满 1–9 不重复",
                fullRule = "标准 9×9 数独规则：每一行、每一列以及每一个粗线 3×3 宫内，数字 1 到 9 各出现恰好一次。",
            ),
            VariantMeta(
                kind = VariantKind.Diagonal,
                name = "对角线数独",
                shortName = "对角线",
                shortRule = "经典规则 + 两条主对角线也不重复 1–9",
                fullRule = "在经典数独基础上，两条贯穿棋盘的主对角线（左上到右下、右上到左下）也必须包含 1 到 9 且互不重复。",
            ),
            VariantMeta(
                kind = VariantKind.Killer,
                name = "杀手数独",
                shortName = "杀手",
                shortRule = "虚线笼内数字不重复，且之和等于左上角数字",
                fullRule = "满足经典数独规则，同时每个虚线笼子内所填数字互不重复，且所有数字之和必须等于笼子左上角标注的总和。",
            ),
            VariantMeta(
                kind = VariantKind.Jigsaw,
                name = "锯齿数独",
                shortName = "锯齿",
                shortRule = "9 个不规则彩色连通宫替代标准 3×3 宫",
                fullRule = "每行、每列以及每一个粗线围成的 9 格不规则区域内，数字 1 到 9 各出现恰好一次。",
            ),
            VariantMeta(
                kind = VariantKind.AntiKnight,
                name = "无马步数独",
                shortName = "无马步",
                shortRule = "国际象棋“日字格”位置不能填相同数字",
                fullRule = "在经典数独基础上，任意两格若相差一步国际象棋骑士走法（横 2 竖 1 或横 1 竖 2），则不能填入相同数字。",
            ),
        )

    private val variantMap: Map<VariantKind, VariantMeta> = variants.associateBy { it.kind }

    val difficulties: List<Difficulty> =
        listOf(
            Difficulty.Easy,
            Difficulty.Medium,
            Difficulty.Hard,
            Difficulty.Expert,
        )

    /** Returns display metadata for [kind] in O(1) time. */
    fun meta(kind: VariantKind): VariantMeta = variantMap.getValue(kind)

    /** Returns the localized Chinese label for [difficulty]. */
    fun difficultyLabel(difficulty: Difficulty): String =
        when (difficulty) {
            Difficulty.Easy -> "入门"
            Difficulty.Medium -> "进阶"
            Difficulty.Hard -> "困难"
            Difficulty.Expert -> "专家"
        }

    /** Representative static board clues shared by Home variant gallery previews. */
    val SAMPLE_CLASSIC_BOARD: List<Int> =
        listOf(
            5,
            3,
            4,
            0,
            7,
            0,
            0,
            0,
            0,
            6,
            0,
            2,
            1,
            9,
            5,
            0,
            0,
            0,
            0,
            9,
            8,
            0,
            0,
            0,
            0,
            6,
            0,
            8,
            0,
            0,
            0,
            6,
            0,
            0,
            0,
            3,
            4,
            0,
            0,
            8,
            5,
            3,
            0,
            0,
            1,
            7,
            0,
            0,
            0,
            2,
            0,
            0,
            0,
            6,
            0,
            6,
            1,
            0,
            0,
            0,
            2,
            8,
            0,
            0,
            0,
            0,
            4,
            1,
            9,
            0,
            0,
            5,
            0,
            0,
            0,
            0,
            8,
            0,
            0,
            7,
            9,
        )

    /** Valid 9×9 irregular connected Jigsaw partition used in Home gallery previews. */
    val PREVIEW_JIGSAW_REGIONS: List<Int> =
        listOf(
            0,
            0,
            0,
            0,
            1,
            1,
            1,
            2,
            2,
            0,
            0,
            3,
            0,
            1,
            1,
            2,
            2,
            2,
            0,
            3,
            3,
            0,
            1,
            1,
            1,
            2,
            2,
            3,
            3,
            3,
            4,
            4,
            1,
            5,
            2,
            2,
            3,
            3,
            4,
            4,
            4,
            5,
            5,
            5,
            6,
            7,
            3,
            4,
            4,
            5,
            5,
            5,
            6,
            6,
            7,
            7,
            4,
            4,
            8,
            5,
            5,
            6,
            6,
            7,
            7,
            7,
            8,
            8,
            8,
            6,
            6,
            6,
            7,
            7,
            7,
            8,
            8,
            8,
            8,
            8,
            6,
        )

    /** Representative Killer Sudoku cages illustrating dashed outlines and sum badges. */
    val PREVIEW_KILLER_CAGES: List<Cage> =
        listOf(
            Cage(sum = 14, cells = listOf(0, 1, 9)),
            Cage(sum = 9, cells = listOf(2, 3)),
            Cage(sum = 17, cells = listOf(4, 5, 14)),
            Cage(sum = 13, cells = listOf(6, 7)),
            Cage(sum = 11, cells = listOf(8, 17)),
            Cage(sum = 16, cells = listOf(10, 11, 19)),
            Cage(sum = 12, cells = listOf(12, 13)),
            Cage(sum = 20, cells = listOf(15, 16, 25)),
            Cage(sum = 22, cells = listOf(20, 21, 22)),
            Cage(sum = 18, cells = listOf(28, 29, 37)),
            Cage(sum = 19, cells = listOf(31, 32, 40)),
            Cage(sum = 21, cells = listOf(41, 42, 51)),
            Cage(sum = 16, cells = listOf(48, 49, 57)),
            Cage(sum = 23, cells = listOf(58, 67, 68)),
            Cage(sum = 15, cells = listOf(69, 70)),
        )
}
