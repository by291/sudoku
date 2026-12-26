package dev.ninegrid.sudoku.core.model

/**
 * Client-side Chinese localization and `SudokuBoard` overlay builder for structured Rust hints.
 *
 * Mirrors `web/src/features/play/model/hintFormatter.ts` while keeping `sudoku-core` strictly
 * language-neutral.
 */
object HintFormatter {
    /** Returns the Chinese display name for a logical deduction [technique]. */
    fun getTechniqueLabel(technique: TechniqueId): String =
        when (technique) {
            TechniqueId.NakedSingle -> "唯一余数法"
            TechniqueId.HiddenSingle -> "排除法"
            TechniqueId.KillerCageSingle -> "杀手笼余数法"
            TechniqueId.KillerCagePruning -> "杀手笼组合剪枝"
            TechniqueId.PointingClaiming -> "区块摒除"
            TechniqueId.NakedPair -> "显性数对"
            TechniqueId.HiddenPair -> "隐性数对"
            TechniqueId.KillerRuleOf45 -> "杀手 45 法则"
            TechniqueId.NakedTriple -> "显性三数组"
            TechniqueId.HiddenTriple -> "隐性三数组"
            TechniqueId.XWing -> "X-Wing 矩形排除"
            TechniqueId.XYWing -> "XY-Wing 翼型排除"
            TechniqueId.Swordfish -> "Swordfish 三链列"
            TechniqueId.Skyscraper -> "摩天楼 / 双弦风筝"
            TechniqueId.UniqueRectangle -> "唯一矩形"
            TechniqueId.XYChain -> "XY-Chain 链式推理"
        }

    /** Formats a 0-based cell index (`0..80`) as a 1-based Chinese row/column coordinate. */
    fun formatCellCoord(cell: Int): String {
        val row = cell / 9 + 1
        val col = cell % 9 + 1
        return "第 $row 行第 $col 列"
    }

    /** Formats a concise user-facing Chinese explanation from a [HintKind.LogicalPlacement]. */
    fun formatLogicalHintSummary(detail: HintKind.LogicalPlacement): String {
        val primary = getTechniqueLabel(detail.primaryTechnique)
        val coord = formatCellCoord(detail.targetCell)

        if (detail.prerequisiteTechniques.isEmpty()) {
            return "观察高亮区域，利用「$primary」可以直接确定${coord}的数字。"
        }

        val firstPre = getTechniqueLabel(detail.prerequisiteTechniques.first())
        if (detail.eliminations.isNotEmpty()) {
            return "先结合「$firstPre」删去 ${detail.eliminations.size} 处候选数，再用「$primary」即可确定${coord}的数字。"
        }

        return "先结合「$firstPre」收窄候选数，再用「$primary」即可确定${coord}的数字。"
    }

    /**
     * Converts structured hint eliminations and chain links into a [BoardOverlaySpec] for
     * `SudokuBoard`, or returns `null` when the hint carries no extra candidate/link overlay.
     */
    fun buildHintOverlay(detail: HintKind?): BoardOverlaySpec? {
        if (detail !is HintKind.LogicalPlacement) return null

        val hasFocus = detail.focusCells.isNotEmpty()
        val hasEliminations = detail.eliminations.isNotEmpty()
        val hasLinks = detail.links.isNotEmpty()
        if (!hasFocus && !hasEliminations && !hasLinks) return null

        val highlightCells =
            buildMap {
                for (cell in detail.focusCells) {
                    put(cell, CellHighlightTone.Focus)
                }
                put(detail.targetCell, CellHighlightTone.Target)
            }

        return BoardOverlaySpec(
            highlightCells = highlightCells,
            highlightCandidates =
                detail.eliminations.map { elim ->
                    CandidateHighlight(
                        cell = elim.cell,
                        digit = elim.digit,
                        tone = CandidateTone.Eliminate,
                    )
                },
            links =
                detail.links.map { link ->
                    ChainLink(
                        fromCell = link.fromCell,
                        fromDigit = link.fromDigit,
                        toCell = link.toCell,
                        toDigit = link.toDigit,
                        style = if (link.strong) ChainLinkStyle.Strong else ChainLinkStyle.Weak,
                    )
                },
        )
    }
}
