package dev.ninegrid.sudoku.core.ui.board

import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.text.drawText
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.model.BoardOverlaySpec
import dev.ninegrid.sudoku.core.model.Cage
import dev.ninegrid.sudoku.core.model.CandidateHighlight
import dev.ninegrid.sudoku.core.model.CandidateTone
import dev.ninegrid.sudoku.core.model.CellHighlightTone
import dev.ninegrid.sudoku.core.model.ChainLink
import dev.ninegrid.sudoku.core.model.ChainLinkStyle
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.ui.theme.PaperInkColors
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

internal class CachedKillerCage(
    val cage: Cage,
    val anchorCell: Int,
    val borders: Map<Int, BoardGeometryLayout.CellPerimeter>
)

internal class CachedChainLink(
    val isStrong: Boolean,
    val path: Path,
    val end: Offset,
    val leftWing: Offset,
    val rightWing: Offset
)

private val BoxDividerIndices = intArrayOf(3, 6)

/**
 * Builds a single batched dashed-inset [Path] for one Killer cage, including 90° elbow stubs at
 * concave interior corners (L/T/Z/U cages) so dashed borders close without visual gaps.
 */
internal fun buildKillerCagePath(
    borders: Map<Int, BoardGeometryLayout.CellPerimeter>,
    cellPx: Float,
    inset: Float
): Path = Path().apply {
    for ((cell, sides) in borders) {
        val r = cell / 9
        val c = cell % 9
        val left = c * cellPx
        val top = r * cellPx
        val right = left + cellPx
        val bottom = top + cellPx

        val inL = if (sides.left) left + inset else left
        val inR = if (sides.right) right - inset else right
        val inT = if (sides.top) top + inset else top
        val inB = if (sides.bottom) bottom - inset else bottom

        if (sides.top) {
            moveTo(inL, inT)
            lineTo(inR, inT)
        }
        if (sides.bottom) {
            moveTo(inL, inB)
            lineTo(inR, inB)
        }
        if (sides.left) {
            moveTo(inL, inT)
            lineTo(inL, inB)
        }
        if (sides.right) {
            moveTo(inR, inT)
            lineTo(inR, inB)
        }

        // Concave inner-corner elbows connect neighboring cells' inset borders cleanly.
        if (sides.concaveTopLeft) {
            moveTo(left, top + inset)
            lineTo(left + inset, top + inset)
            lineTo(left + inset, top)
        }
        if (sides.concaveTopRight) {
            moveTo(right, top + inset)
            lineTo(right - inset, top + inset)
            lineTo(right - inset, top)
        }
        if (sides.concaveBottomLeft) {
            moveTo(left, bottom - inset)
            lineTo(left + inset, bottom - inset)
            lineTo(left + inset, bottom)
        }
        if (sides.concaveBottomRight) {
            moveTo(right, bottom - inset)
            lineTo(right - inset, bottom - inset)
            lineTo(right - inset, bottom)
        }
    }
}

/** Pre-builds curved quadratic inference chain-link [Path]s and arrowhead wings once per size. */
internal fun buildCachedChainLinks(
    links: List<ChainLink>,
    cellPx: Float
): List<CachedChainLink> = buildList(links.size) {
    for ((index, link) in links.withIndex()) {
        val start = anchorPoint(link.fromCell, link.fromDigit, cellPx)
        val end = anchorPoint(link.toCell, link.toDigit, cellPx)
        val dx = end.x - start.x
        val dy = end.y - start.y
        val dist = hypot(dx, dy)
        if (dist < 4f) continue

        val curveSign = if (index % 2 == 0) 1f else -1f
        val bend = (dist * 0.12f).coerceIn(6f, cellPx * 0.45f) * curveSign
        val midX = (start.x + end.x) / 2f - (dy / dist) * bend
        val midY = (start.y + end.y) / 2f + (dx / dist) * bend

        val path =
            Path().apply {
                moveTo(start.x, start.y)
                quadraticTo(midX, midY, end.x, end.y)
            }

        val angle = atan2(end.y - midY, end.x - midX)
        val headLen = (cellPx * 0.18f).coerceIn(6f, 11f)
        val wing = 0.48f
        val leftWing =
            Offset(
                x = end.x - headLen * cos(angle - wing),
                y = end.y - headLen * sin(angle - wing)
            )
        val rightWing =
            Offset(
                x = end.x - headLen * cos(angle + wing),
                y = end.y - headLen * sin(angle + wing)
            )

        add(
            CachedChainLink(
                isStrong = link.style == ChainLinkStyle.Strong,
                path = path,
                end = end,
                leftWing = leftWing,
                rightWing = rightWing
            )
        )
    }
}

internal fun DrawScope.drawVariantBackdrop(
    variant: VariantKind,
    regions: List<Int>?,
    cellPx: Float,
    colors: PaperInkColors
) {
    if (variant == VariantKind.Jigsaw && regions != null && regions.size == 81) {
        for (cell in 0 until 81) {
            val reg = regions[cell].coerceIn(0, 8)
            val r = cell / 9
            val c = cell % 9
            drawRect(
                color = colors.jigsawPalette[reg],
                topLeft = Offset(c * cellPx, r * cellPx),
                size = Size(cellPx, cellPx)
            )
        }
    }

    if (variant == VariantKind.Diagonal) {
        for (i in 0 until 9) {
            drawRect(
                color = colors.cellDiagonalBg,
                topLeft = Offset(i * cellPx, i * cellPx),
                size = Size(cellPx, cellPx)
            )
            if (i != 4) {
                drawRect(
                    color = colors.cellDiagonalBg,
                    topLeft = Offset((8 - i) * cellPx, i * cellPx),
                    size = Size(cellPx, cellPx)
                )
            }
        }

        val diagStroke = (cellPx * 0.045f).coerceAtLeast(1.2f)
        val diagColor = colors.accentGold.copy(alpha = 0.24f)
        drawLine(diagColor, Offset(0f, 0f), Offset(cellPx * 9f, cellPx * 9f), diagStroke)
        drawLine(diagColor, Offset(cellPx * 9f, 0f), Offset(0f, cellPx * 9f), diagStroke)
    }
}

internal fun DrawScope.drawCellHighlights(
    values: List<Int>,
    selectedCell: Int?,
    selectedPeerFlags: BooleanArray,
    knightPeerFlags: BooleanArray?,
    activeSameDigit: Int?,
    conflicts: Set<Int>,
    wrongHintCells: Set<Int>,
    overlay: BoardOverlaySpec?,
    cellPx: Float,
    colors: PaperInkColors,
    readOnly: Boolean
) {
    val overlayCells = overlay?.highlightCells.orEmpty()

    for (cell in 0 until 81) {
        val r = cell / 9
        val c = cell % 9
        val topLeft = Offset(c * cellPx, r * cellPx)
        val cellSize = Size(cellPx, cellPx)

        // Base peer / knight / same-digit wash
        if (!readOnly) {
            if (knightPeerFlags != null && knightPeerFlags[cell]) {
                drawRect(colors.cellKnightPeer, topLeft, cellSize)
            } else if (selectedPeerFlags[cell]) {
                drawRect(colors.cellPeer, topLeft, cellSize)
            }

            if (activeSameDigit != null && values.getOrElse(cell) { 0 } == activeSameDigit) {
                drawRect(colors.cellSameDigit, topLeft, cellSize)
            }
        }

        // Academy / Hint semantic cell tones
        when (overlayCells[cell]) {
            CellHighlightTone.Primary -> drawRect(colors.accentPrimarySoft, topLeft, cellSize)
            CellHighlightTone.Secondary -> drawRect(colors.accentGoldSoft, topLeft, cellSize)
            CellHighlightTone.Target -> drawRect(colors.accentJadeSoft, topLeft, cellSize)
            CellHighlightTone.Focus -> drawRect(colors.accentVioletSoft, topLeft, cellSize)
            null -> Unit
        }

        // Selected cell primary highlight
        if (!readOnly && cell == selectedCell) {
            drawRect(colors.cellSelected, topLeft, cellSize)
        }

        // Rule conflict or hint-identified mistake wash
        if (cell in conflicts || cell in wrongHintCells) {
            drawRect(colors.accentCrimsonSoft, topLeft, cellSize)
        }
    }
}

internal fun DrawScope.drawGridLines(
    variant: VariantKind,
    jigsawEdges: Set<BoardGeometryLayout.GridEdge>,
    boardPx: Float,
    cellPx: Float,
    colors: PaperInkColors,
    readOnly: Boolean
) {
    val thinWidth = if (readOnly) 0.7.dp.toPx() else 1.dp.toPx()
    val thickWidth = if (readOnly) 1.5.dp.toPx() else 2.3.dp.toPx()

    // Thin inner grid lines
    for (i in 1 until 9) {
        val pos = i * cellPx
        drawLine(colors.gridThin, Offset(pos, 0f), Offset(pos, boardPx), strokeWidth = thinWidth)
        drawLine(colors.gridThin, Offset(0f, pos), Offset(boardPx, pos), strokeWidth = thinWidth)
    }

    // Thick region dividers
    if (variant == VariantKind.Jigsaw && jigsawEdges.isNotEmpty()) {
        for (edge in jigsawEdges) {
            if (edge.isVertical) {
                val x = edge.col * cellPx
                val y0 = edge.row * cellPx
                drawLine(
                    color = colors.gridThick,
                    start = Offset(x, y0),
                    end = Offset(x, y0 + cellPx),
                    strokeWidth = thickWidth,
                    cap = StrokeCap.Square
                )
            } else {
                val y = edge.row * cellPx
                val x0 = edge.col * cellPx
                drawLine(
                    color = colors.gridThick,
                    start = Offset(x0, y),
                    end = Offset(x0 + cellPx, y),
                    strokeWidth = thickWidth,
                    cap = StrokeCap.Square
                )
            }
        }
    } else {
        for (i in BoxDividerIndices) {
            val pos = i * cellPx
            drawLine(colors.gridThick, Offset(pos, 0f), Offset(pos, boardPx), strokeWidth = thickWidth)
            drawLine(colors.gridThick, Offset(0f, pos), Offset(boardPx, pos), strokeWidth = thickWidth)
        }
    }
}

internal fun DrawScope.drawKillerCages(
    killerCageData: List<CachedKillerCage>,
    killerCagePaths: List<Path>,
    violatedFlags: BooleanArray?,
    cellPx: Float,
    colors: PaperInkColors,
    glyphAtlas: BoardGlyphAtlas,
    readOnly: Boolean
) {
    val padX = cellPx * 0.08f
    val padY = cellPx * 0.04f

    for (idx in killerCageData.indices) {
        val item = killerCageData[idx]
        val violated = !readOnly && (violatedFlags?.get(idx) == true)
        val strokeColor = if (violated) colors.accentCrimson else colors.killerStroke

        drawPath(
            path = killerCagePaths[idx],
            color = strokeColor,
            style = glyphAtlas.killerStroke
        )

        val anchor = item.anchorCell
        if (anchor < 0) continue

        val measured =
            if (violated) {
                glyphAtlas.killerErrorSums[item.cage.sum]
            } else {
                glyphAtlas.killerNormalSums[item.cage.sum]
            } ?: continue

        val ar = anchor / 9
        val ac = anchor % 9
        val badgeX = ac * cellPx + padX
        val badgeY = ar * cellPx + padY

        drawRoundRect(
            color = colors.killerSumBg.copy(alpha = 0.92f),
            topLeft = Offset(badgeX - 1.5f, badgeY - 1f),
            size = Size(measured.size.width + 3f, measured.size.height + 2f),
            cornerRadius = CornerRadius(3f, 3f)
        )
        drawText(measured, topLeft = Offset(badgeX, badgeY))
    }
}

internal fun DrawScope.drawDigitsAndNotes(
    givens: List<Int>,
    values: List<Int>,
    notes: List<Int>,
    conflicts: Set<Int>,
    wrongHintCells: Set<Int>,
    candidateHighlights: Map<Int, CandidateHighlight>,
    cellPx: Float,
    colors: PaperInkColors,
    glyphAtlas: BoardGlyphAtlas,
    readOnly: Boolean
) {
    val subCell = cellPx / 3f
    val slashStrokePx = 1.4.dp.toPx()

    for (cell in 0 until 81) {
        val r = cell / 9
        val c = cell % 9
        val cellLeft = c * cellPx
        val cellTop = r * cellPx

        val value = values.getOrElse(cell) { 0 }
        if (value in 1..9) {
            val isGiven = givens.getOrElse(cell) { 0 } != 0
            val isError = !readOnly && (cell in conflicts || cell in wrongHintCells)
            val measured =
                when {
                    isError -> glyphAtlas.errorDigits[value - 1]
                    isGiven -> glyphAtlas.givenDigits[value - 1]
                    else -> glyphAtlas.userDigits[value - 1]
                }
            val x = cellLeft + (cellPx - measured.size.width) / 2f
            val y = cellTop + (cellPx - measured.size.height) / 2f
            drawText(measured, topLeft = Offset(x, y))
        } else if (!readOnly) {
            val mask = notes.getOrElse(cell) { 0 }
            if (mask == 0) continue

            for (d in 1..9) {
                if ((mask and (1 shl (d - 1))) == 0) continue

                val subRow = (d - 1) / 3
                val subCol = (d - 1) % 3
                val cx = cellLeft + (subCol + 0.5f) * subCell
                val cy = cellTop + (subRow + 0.5f) * subCell

                val highlight = candidateHighlights[(cell shl 4) or d]

                if (highlight != null) {
                    val pillBg =
                        when (highlight.tone) {
                            CandidateTone.Eliminate -> colors.accentCrimsonSoft
                            CandidateTone.Answer, CandidateTone.Target -> colors.accentJadeSoft
                            CandidateTone.Strong -> colors.accentGoldSoft
                            CandidateTone.Focus -> colors.accentPrimarySoft
                        }
                    drawCircle(
                        color = pillBg,
                        radius = subCell * 0.44f,
                        center = Offset(cx, cy)
                    )
                }

                val measured =
                    highlight
                        ?.let { glyphAtlas.noteHighlightDigits[it.tone]?.get(d - 1) }
                        ?: glyphAtlas.noteDigits[d - 1]

                drawText(
                    textLayoutResult = measured,
                    topLeft = Offset(cx - measured.size.width / 2f, cy - measured.size.height / 2f)
                )

                if (highlight?.tone == CandidateTone.Eliminate) {
                    val rSlash = subCell * 0.34f
                    drawLine(
                        color = colors.accentCrimson,
                        start = Offset(cx - rSlash, cy + rSlash * 0.7f),
                        end = Offset(cx + rSlash, cy - rSlash * 0.7f),
                        strokeWidth = slashStrokePx,
                        cap = StrokeCap.Round
                    )
                }
            }
        }
    }
}

internal fun DrawScope.drawCachedChainLinks(
    links: List<CachedChainLink>,
    colors: PaperInkColors,
    glyphAtlas: BoardGlyphAtlas
) {
    val strokeW = glyphAtlas.chainStrongStroke.width

    for (link in links) {
        val color = if (link.isStrong) colors.accentPrimary else colors.accentViolet
        val stroke = if (link.isStrong) glyphAtlas.chainStrongStroke else glyphAtlas.chainWeakStroke

        drawPath(
            path = link.path,
            color = color.copy(alpha = 0.85f),
            style = stroke
        )

        drawLine(color, link.end, link.leftWing, strokeWidth = strokeW, cap = StrokeCap.Round)
        drawLine(color, link.end, link.rightWing, strokeWidth = strokeW, cap = StrokeCap.Round)
    }
}

private fun anchorPoint(
    cell: Int,
    digit: Int?,
    cellPx: Float
): Offset {
    val r = cell / 9
    val c = cell % 9
    if (digit == null || digit !in 1..9) {
        return Offset((c + 0.5f) * cellPx, (r + 0.5f) * cellPx)
    }

    val sub = cellPx / 3f
    val subRow = (digit - 1) / 3
    val subCol = (digit - 1) % 3
    return Offset(c * cellPx + (subCol + 0.5f) * sub, r * cellPx + (subRow + 0.5f) * sub)
}
