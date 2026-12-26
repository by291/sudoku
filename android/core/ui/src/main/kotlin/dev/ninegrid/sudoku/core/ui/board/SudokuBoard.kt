package dev.ninegrid.sudoku.core.ui.board

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.ninegrid.sudoku.core.model.BoardGeometry
import dev.ninegrid.sudoku.core.model.BoardOverlaySpec
import dev.ninegrid.sudoku.core.model.Cage
import dev.ninegrid.sudoku.core.model.CandidateTone
import dev.ninegrid.sudoku.core.model.CellHighlightTone
import dev.ninegrid.sudoku.core.model.ChainLink
import dev.ninegrid.sudoku.core.model.ChainLinkStyle
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.PaperInkColors
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

/**
 * Single-pass Jetpack Compose `Canvas` 9×9 Sudoku board supporting all 5 NineGrid variants,
 * interactive Play/Drill editing, logical hint & Academy chain overlays, scrub-touch selection,
 * and lightweight `readOnly` gallery previews.
 */
@Composable
fun SudokuBoard(
    variant: VariantKind,
    givens: List<Int>,
    values: List<Int>,
    modifier: Modifier = Modifier,
    notes: List<Int> = EmptyBoard,
    regions: List<Int>? = null,
    cages: List<Cage> = emptyList(),
    selectedCell: Int? = null,
    highlightedDigit: Int? = null,
    conflicts: Set<Int> = emptySet(),
    wrongHintCells: Set<Int> = emptySet(),
    overlay: BoardOverlaySpec? = null,
    readOnly: Boolean = false,
    obscureDigits: Boolean = false,
    onSelectCell: (Int) -> Unit = {},
) {
    val colors = LocalPaperInkColors.current
    val textMeasurer = rememberTextMeasurer(cacheSize = 64)
    val latestOnSelectCell by rememberUpdatedState(onSelectCell)

    val selectedPeers = remember(variant, selectedCell, regions, cages, readOnly) {
        if (readOnly || selectedCell == null) {
            emptySet()
        } else {
            BoardGeometry.getPeerCells(variant, selectedCell, regions, cages)
        }
    }

    val knightPeers = remember(variant, selectedCell, readOnly) {
        if (readOnly || variant != VariantKind.AntiKnight || selectedCell == null) {
            emptySet()
        } else {
            BoardGeometry.getKnightPeers(selectedCell)
        }
    }

    val activeSameDigit = remember(selectedCell, values, highlightedDigit, readOnly) {
        if (readOnly) {
            null
        } else {
            highlightedDigit
                ?: selectedCell?.let { idx -> values.getOrElse(idx) { 0 }.takeIf { it in 1..9 } }
        }
    }

    val jigsawEdges = remember(variant, regions) {
        if (variant == VariantKind.Jigsaw && regions != null && regions.size == 81) {
            BoardGeometryLayout.jigsawInteriorEdges(regions)
        } else {
            emptySet()
        }
    }

    val killerBordersByCage = remember(variant, cages) {
        if (variant == VariantKind.Killer) {
            cages.map { cage -> cage to BoardGeometryLayout.killerCageBorders(cage) }
        } else {
            emptyList()
        }
    }

    val valuesArray = remember(values) { IntArray(81) { values.getOrElse(it) { 0 } } }
    val candidateHighlightMap = remember(overlay) {
        overlay?.highlightCandidates
            ?.associateBy { (it.cell shl 4) or it.digit }
            .orEmpty()
    }
    val density = LocalDensity.current
    val boardShape = RoundedCornerShape(if (readOnly) 6.dp else 8.dp)
    val outerBorderWidth = if (readOnly) 1.5.dp else 2.2.dp

    val a11yDescription = remember(variant, selectedCell, values, conflicts, readOnly) {
        if (readOnly) {
            "${VariantMetaCatalog.meta(variant).name}预览棋盘"
        } else if (selectedCell != null) {
            val row = selectedCell / 9 + 1
            val col = selectedCell % 9 + 1
            val v = values.getOrElse(selectedCell) { 0 }
            val state = when {
                v == 0 -> "空格"
                selectedCell in conflicts -> "数字 $v，存在冲突"
                else -> "数字 $v"
            }
            "${VariantMetaCatalog.meta(variant).name}棋盘，当前选中第 $row 行第 $col 列，$state"
        } else {
            "${VariantMetaCatalog.meta(variant).name}棋盘"
        }
    }

    val touchModifier = if (readOnly) {
        Modifier
    } else {
        Modifier
            .pointerInput(Unit) {
                detectTapGestures { offset ->
                    val cell = BoardGeometryLayout.pixelToCell(
                        x = offset.x,
                        y = offset.y,
                        boardSizePx = size.width.toFloat(),
                    )
                    if (cell != null) {
                        latestOnSelectCell(cell)
                    }
                }
            }
            .pointerInput(Unit) {
                var lastDraggedCell = -1
                detectDragGestures(
                    onDragStart = { offset ->
                        val cell = BoardGeometryLayout.pixelToCell(
                            x = offset.x,
                            y = offset.y,
                            boardSizePx = size.width.toFloat(),
                        )
                        if (cell != null) {
                            lastDraggedCell = cell
                            latestOnSelectCell(cell)
                        }
                    },
                    onDragEnd = { lastDraggedCell = -1 },
                    onDragCancel = { lastDraggedCell = -1 },
                    onDrag = { change, _ ->
                        val cell = BoardGeometryLayout.pixelToCell(
                            x = change.position.x,
                            y = change.position.y,
                            boardSizePx = size.width.toFloat(),
                        )
                        if (cell != null && cell != lastDraggedCell) {
                            lastDraggedCell = cell
                            latestOnSelectCell(cell)
                        }
                    },
                )
            }
    }

    BoxWithConstraints(
        modifier = modifier
            .fillMaxWidth()
            .aspectRatio(1f)
            .shadow(elevation = if (readOnly) 2.dp else 6.dp, shape = boardShape, clip = false)
            .clip(boardShape)
            .border(width = outerBorderWidth, color = colors.gridThick, shape = boardShape)
            .semantics { contentDescription = a11yDescription }
            .then(touchModifier),
    ) {
        val boardPx = with(density) { minOf(maxWidth, maxHeight).toPx() }
        val cellPx = boardPx / 9f

        // Pre-measure every digit (1..9) and distinct Killer cage sum once per size/theme so
        // tapping cells or entering digits executes ZERO text shaping / TextStyle allocations.
        val glyphAtlas = remember(
            boardPx.toInt(),
            density.density,
            density.fontScale,
            colors,
            readOnly,
            variant,
            cages,
        ) {
            buildBoardGlyphAtlas(
                cellPx = cellPx,
                density = density.density,
                fontScale = density.fontScale,
                colors = colors,
                textMeasurer = textMeasurer,
                readOnly = readOnly,
                killerSums = if (variant == VariantKind.Killer) cages.map { it.sum }.distinct() else emptyList(),
            )
        }

        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {},
        ) {
            val drawBoardPx = size.minDimension
            val drawCellPx = drawBoardPx / 9f

            // Layer 1: Handmade board paper background.
            drawRect(color = colors.bgBoard, size = Size(drawBoardPx, drawBoardPx))

            // Layer 2: Variant base geometry (Jigsaw 9-hue pastel regions & Diagonal bands).
            drawVariantBackdrop(
                variant = variant,
                regions = regions,
                cellPx = drawCellPx,
                colors = colors,
            )

            // Layer 3: Dynamic cell selection, peer, same-digit, conflict, and overlay highlights.
            drawCellHighlights(
                values = values,
                selectedCell = selectedCell,
                selectedPeers = selectedPeers,
                knightPeers = knightPeers,
                activeSameDigit = activeSameDigit,
                conflicts = conflicts,
                wrongHintCells = wrongHintCells,
                overlay = overlay,
                cellPx = drawCellPx,
                colors = colors,
                readOnly = readOnly,
            )

            // Layer 4: Thin cell grid + thick 3×3 or Jigsaw region borders (outer frame drawn via Modifier.border).
            drawGridLines(
                variant = variant,
                jigsawEdges = jigsawEdges,
                boardPx = drawBoardPx,
                cellPx = drawCellPx,
                colors = colors,
                readOnly = readOnly,
            )

            // Layer 5: Killer Sudoku dashed inset cages & top-left sum badges.
            if (variant == VariantKind.Killer && killerBordersByCage.isNotEmpty()) {
                drawKillerCages(
                    killerBordersByCage = killerBordersByCage,
                    valuesArray = valuesArray,
                    cellPx = drawCellPx,
                    colors = colors,
                    glyphAtlas = glyphAtlas,
                    readOnly = readOnly,
                )
            }

            // Layer 6: Givens, player digits, and 3×3 pencil candidate grids (hidden when paused).
            if (!obscureDigits) {
                drawDigitsAndNotes(
                    givens = givens,
                    values = values,
                    notes = notes,
                    conflicts = conflicts,
                    wrongHintCells = wrongHintCells,
                    candidateHighlights = candidateHighlightMap,
                    cellPx = drawCellPx,
                    colors = colors,
                    glyphAtlas = glyphAtlas,
                    readOnly = readOnly,
                )

                // Layer 7: Vector inference chain links (strong solid / weak dashed arrows).
                if (overlay != null && overlay.links.isNotEmpty()) {
                    drawChainLinks(
                        links = overlay.links,
                        cellPx = drawCellPx,
                        colors = colors,
                        dashEffect = glyphAtlas.chainDashEffect,
                    )
                }
            }
        }
    }
}

/**
 * Immutable pre-measured glyph cache for [SudokuBoard].
 *
 * Eliminates per-frame `TextMeasurer.measure` & `TextStyle` churn on interactive digit entry,
 * especially when 3×3 pencil notes or Killer cage labels are displayed.
 */
private class BoardGlyphAtlas(
    val givenDigits: Array<TextLayoutResult>,
    val userDigits: Array<TextLayoutResult>,
    val errorDigits: Array<TextLayoutResult>,
    val noteDigits: Array<TextLayoutResult>,
    val noteHighlightDigits: Map<CandidateTone, Array<TextLayoutResult>>,
    val killerNormalSums: Map<Int, TextLayoutResult>,
    val killerErrorSums: Map<Int, TextLayoutResult>,
    val killerDashEffect: PathEffect,
    val chainDashEffect: PathEffect,
)

private fun buildBoardGlyphAtlas(
    cellPx: Float,
    density: Float,
    fontScale: Float,
    colors: PaperInkColors,
    textMeasurer: TextMeasurer,
    readOnly: Boolean,
    killerSums: List<Int>,
): BoardGlyphAtlas {
    val safeFontScale = fontScale.coerceAtLeast(0.5f)
    val spScale = (density * safeFontScale).coerceAtLeast(0.5f)
    val digitFontSp = ((cellPx / spScale) * 0.56f).coerceIn(8f, 26f).sp
    val noteFontSp = ((cellPx / spScale) * 0.23f).coerceIn(6f, 11f).sp
    val sumFontSp = ((cellPx / spScale) * 0.22f).coerceIn(6.5f, 10.5f).sp

    fun measureDigits(color: Color, fontSize: TextUnit, weight: FontWeight): Array<TextLayoutResult> {
        val style = TextStyle(
            color = color,
            fontSize = fontSize,
            fontWeight = weight,
            fontFamily = FontFamily.SansSerif,
            fontFeatureSettings = "tnum",
        )
        return Array(9) { idx ->
            textMeasurer.measure((idx + 1).toString(), style = style)
        }
    }

    val givenDigits = measureDigits(colors.inkPrimary, digitFontSp, FontWeight.Bold)
    val userDigits = measureDigits(colors.inkUser, digitFontSp, FontWeight.Medium)
    val errorDigits = measureDigits(colors.accentCrimson, digitFontSp, FontWeight.Medium)

    val noteDigits = if (readOnly) {
        givenDigits
    } else {
        measureDigits(colors.inkNote, noteFontSp, FontWeight.Medium)
    }

    val noteHighlightDigits = if (readOnly) {
        emptyMap()
    } else {
        mapOf(
            CandidateTone.Eliminate to measureDigits(colors.accentCrimson, noteFontSp, FontWeight.Bold),
            CandidateTone.Answer to measureDigits(colors.accentJade, noteFontSp, FontWeight.Bold),
            CandidateTone.Target to measureDigits(colors.accentJade, noteFontSp, FontWeight.Bold),
            CandidateTone.Strong to measureDigits(colors.accentGold, noteFontSp, FontWeight.Bold),
            CandidateTone.Focus to measureDigits(colors.accentPrimary, noteFontSp, FontWeight.Bold),
        )
    }

    val killerNormalSums = HashMap<Int, TextLayoutResult>(killerSums.size)
    val killerErrorSums = HashMap<Int, TextLayoutResult>(killerSums.size)
    if (killerSums.isNotEmpty() && cellPx >= 18f) {
        val normalStyle = TextStyle(
            color = colors.killerSumInk,
            fontSize = sumFontSp,
            fontWeight = FontWeight.Bold,
            fontFamily = FontFamily.SansSerif,
            fontFeatureSettings = "tnum",
        )
        val errorStyle = normalStyle.copy(color = colors.accentCrimson)
        for (sum in killerSums) {
            val label = sum.toString()
            killerNormalSums[sum] = textMeasurer.measure(label, style = normalStyle)
            killerErrorSums[sum] = textMeasurer.measure(label, style = errorStyle)
        }
    }

    val dashLen = (cellPx * 0.11f).coerceAtLeast(2.5f)
    val gapLen = (cellPx * 0.08f).coerceAtLeast(2f)

    return BoardGlyphAtlas(
        givenDigits = givenDigits,
        userDigits = userDigits,
        errorDigits = errorDigits,
        noteDigits = noteDigits,
        noteHighlightDigits = noteHighlightDigits,
        killerNormalSums = killerNormalSums,
        killerErrorSums = killerErrorSums,
        killerDashEffect = PathEffect.dashPathEffect(floatArrayOf(dashLen, gapLen)),
        chainDashEffect = PathEffect.dashPathEffect(floatArrayOf(8f, 6f)),
    )
}

private val EmptyBoard: List<Int> = List(81) { 0 }

private fun DrawScope.drawVariantBackdrop(
    variant: VariantKind,
    regions: List<Int>?,
    cellPx: Float,
    colors: PaperInkColors,
) {
    if (variant == VariantKind.Jigsaw && regions != null && regions.size == 81) {
        for (cell in 0 until 81) {
            val reg = regions[cell].coerceIn(0, 8)
            val r = cell / 9
            val c = cell % 9
            drawRect(
                color = colors.jigsawPalette[reg],
                topLeft = Offset(c * cellPx, r * cellPx),
                size = Size(cellPx, cellPx),
            )
        }
    }

    if (variant == VariantKind.Diagonal) {
        for (i in 0 until 9) {
            drawRect(
                color = colors.cellDiagonalBg,
                topLeft = Offset(i * cellPx, i * cellPx),
                size = Size(cellPx, cellPx),
            )
            if (i != 4) {
                drawRect(
                    color = colors.cellDiagonalBg,
                    topLeft = Offset((8 - i) * cellPx, i * cellPx),
                    size = Size(cellPx, cellPx),
                )
            }
        }

        val diagStroke = (cellPx * 0.045f).coerceAtLeast(1.2f)
        val diagColor = colors.accentGold.copy(alpha = 0.24f)
        drawLine(diagColor, Offset(0f, 0f), Offset(cellPx * 9f, cellPx * 9f), diagStroke)
        drawLine(diagColor, Offset(cellPx * 9f, 0f), Offset(0f, cellPx * 9f), diagStroke)
    }
}

private fun DrawScope.drawCellHighlights(
    values: List<Int>,
    selectedCell: Int?,
    selectedPeers: Set<Int>,
    knightPeers: Set<Int>,
    activeSameDigit: Int?,
    conflicts: Set<Int>,
    wrongHintCells: Set<Int>,
    overlay: BoardOverlaySpec?,
    cellPx: Float,
    colors: PaperInkColors,
    readOnly: Boolean,
) {
    val overlayCells = overlay?.highlightCells.orEmpty()

    for (cell in 0 until 81) {
        val r = cell / 9
        val c = cell % 9
        val topLeft = Offset(c * cellPx, r * cellPx)
        val cellSize = Size(cellPx, cellPx)

        // Base peer / knight / same-digit wash
        if (!readOnly) {
            if (cell in knightPeers) {
                drawRect(colors.cellKnightPeer, topLeft, cellSize)
            } else if (cell in selectedPeers) {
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

private fun DrawScope.drawGridLines(
    variant: VariantKind,
    jigsawEdges: Set<BoardGeometryLayout.GridEdge>,
    boardPx: Float,
    cellPx: Float,
    colors: PaperInkColors,
    readOnly: Boolean,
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
                    cap = StrokeCap.Square,
                )
            } else {
                val y = edge.row * cellPx
                val x0 = edge.col * cellPx
                drawLine(
                    color = colors.gridThick,
                    start = Offset(x0, y),
                    end = Offset(x0 + cellPx, y),
                    strokeWidth = thickWidth,
                    cap = StrokeCap.Square,
                )
            }
        }
    } else {
        for (i in listOf(3, 6)) {
            val pos = i * cellPx
            drawLine(colors.gridThick, Offset(pos, 0f), Offset(pos, boardPx), strokeWidth = thickWidth)
            drawLine(colors.gridThick, Offset(0f, pos), Offset(boardPx, pos), strokeWidth = thickWidth)
        }
    }
}

private fun DrawScope.drawKillerCages(
    killerBordersByCage: List<Pair<Cage, Map<Int, BoardGeometryLayout.CellPerimeter>>>,
    valuesArray: IntArray,
    cellPx: Float,
    colors: PaperInkColors,
    glyphAtlas: BoardGlyphAtlas,
    readOnly: Boolean,
) {
    val inset = (cellPx * 0.1f).coerceAtLeast(2f)
    val dashEffect = glyphAtlas.killerDashEffect
    val strokeWidth = if (readOnly) 0.9.dp.toPx() else 1.2.dp.toPx()

    for ((cage, borders) in killerBordersByCage) {
        val violated = !readOnly && BoardGeometryLayout.isKillerCageViolated(cage, valuesArray)
        val strokeColor = if (violated) colors.accentCrimson else colors.killerStroke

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
                drawLine(strokeColor, Offset(inL, inT), Offset(inR, inT), strokeWidth, pathEffect = dashEffect)
            }
            if (sides.bottom) {
                drawLine(strokeColor, Offset(inL, inB), Offset(inR, inB), strokeWidth, pathEffect = dashEffect)
            }
            if (sides.left) {
                drawLine(strokeColor, Offset(inL, inT), Offset(inL, inB), strokeWidth, pathEffect = dashEffect)
            }
            if (sides.right) {
                drawLine(strokeColor, Offset(inR, inT), Offset(inR, inB), strokeWidth, pathEffect = dashEffect)
            }
        }

        // Anchor sum badge at top-left cell of cage (skip text on tiny previews < 18px/cell).
        val anchor = cage.cells.minOrNull() ?: continue
        val measured = if (violated) {
            glyphAtlas.killerErrorSums[cage.sum]
        } else {
            glyphAtlas.killerNormalSums[cage.sum]
        } ?: continue

        val ar = anchor / 9
        val ac = anchor % 9
        val padX = cellPx * 0.08f
        val padY = cellPx * 0.04f
        val badgeX = ac * cellPx + padX
        val badgeY = ar * cellPx + padY

        drawRoundRect(
            color = colors.killerSumBg.copy(alpha = 0.92f),
            topLeft = Offset(badgeX - 1.5f, badgeY - 1f),
            size = Size(measured.size.width + 3f, measured.size.height + 2f),
            cornerRadius = CornerRadius(3f, 3f),
        )
        drawText(measured, topLeft = Offset(badgeX, badgeY))
    }
}

private fun DrawScope.drawDigitsAndNotes(
    givens: List<Int>,
    values: List<Int>,
    notes: List<Int>,
    conflicts: Set<Int>,
    wrongHintCells: Set<Int>,
    candidateHighlights: Map<Int, dev.ninegrid.sudoku.core.model.CandidateHighlight>,
    cellPx: Float,
    colors: PaperInkColors,
    glyphAtlas: BoardGlyphAtlas,
    readOnly: Boolean,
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
            val measured = when {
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

                // Draw crisp pill highlight behind focused/eliminated candidates
                if (highlight != null) {
                    val pillBg = when (highlight.tone) {
                        CandidateTone.Eliminate -> colors.accentCrimsonSoft
                        CandidateTone.Answer, CandidateTone.Target -> colors.accentJadeSoft
                        CandidateTone.Strong -> colors.accentGoldSoft
                        CandidateTone.Focus -> colors.accentPrimarySoft
                    }
                    drawCircle(
                        color = pillBg,
                        radius = subCell * 0.44f,
                        center = Offset(cx, cy),
                    )
                }

                val measured = highlight
                    ?.let { glyphAtlas.noteHighlightDigits[it.tone]?.get(d - 1) }
                    ?: glyphAtlas.noteDigits[d - 1]

                drawText(
                    textLayoutResult = measured,
                    topLeft = Offset(cx - measured.size.width / 2f, cy - measured.size.height / 2f),
                )

                // Strike-through line for eliminated candidates
                if (highlight?.tone == CandidateTone.Eliminate) {
                    val rSlash = subCell * 0.34f
                    drawLine(
                        color = colors.accentCrimson,
                        start = Offset(cx - rSlash, cy + rSlash * 0.7f),
                        end = Offset(cx + rSlash, cy - rSlash * 0.7f),
                        strokeWidth = slashStrokePx,
                        cap = StrokeCap.Round,
                    )
                }
            }
        }
    }
}

private fun DrawScope.drawChainLinks(
    links: List<ChainLink>,
    cellPx: Float,
    colors: PaperInkColors,
    dashEffect: PathEffect,
) {
    val strokeW = 1.8.dp.toPx()

    for ((index, link) in links.withIndex()) {
        val start = anchorPoint(link.fromCell, link.fromDigit, cellPx)
        val end = anchorPoint(link.toCell, link.toDigit, cellPx)
        val dx = end.x - start.x
        val dy = end.y - start.y
        val dist = hypot(dx, dy)
        if (dist < 4f) continue

        val isStrong = link.style == ChainLinkStyle.Strong
        val color = if (isStrong) colors.accentPrimary else colors.accentViolet

        // Slight perpendicular quadratic curve prevents overlapping links along the same row/col.
        val curveSign = if (index % 2 == 0) 1f else -1f
        val bend = (dist * 0.12f).coerceIn(6f, cellPx * 0.45f) * curveSign
        val midX = (start.x + end.x) / 2f - (dy / dist) * bend
        val midY = (start.y + end.y) / 2f + (dx / dist) * bend

        val path = Path().apply {
            moveTo(start.x, start.y)
            quadraticTo(midX, midY, end.x, end.y)
        }

        drawPath(
            path = path,
            color = color.copy(alpha = 0.85f),
            style = Stroke(
                width = strokeW,
                cap = StrokeCap.Round,
                pathEffect = if (isStrong) null else dashEffect,
            ),
        )

        // Arrowhead aligned with the quadratic tangent at `end`
        val angle = atan2(end.y - midY, end.x - midX)
        val headLen = (cellPx * 0.18f).coerceIn(6f, 11f)
        val wing = 0.48f
        val leftWing = Offset(
            x = end.x - headLen * cos(angle - wing),
            y = end.y - headLen * sin(angle - wing),
        )
        val rightWing = Offset(
            x = end.x - headLen * cos(angle + wing),
            y = end.y - headLen * sin(angle + wing),
        )
        drawLine(color, end, leftWing, strokeWidth = strokeW, cap = StrokeCap.Round)
        drawLine(color, end, rightWing, strokeWidth = strokeW, cap = StrokeCap.Round)
    }
}

private fun anchorPoint(cell: Int, digit: Int?, cellPx: Float): Offset {
    val r = cell / 9
    val c = cell % 9
    if (digit == null || digit !in 1..9) {
        return Offset((c + 0.5f) * cellPx, (r + 0.5f) * cellPx)
    }

    val sub = cellPx / 3f
    val sr = (digit - 1) / 3
    val sc = (digit - 1) % 3
    return Offset(c * cellPx + (sc + 0.5f) * sub, r * cellPx + (sr + 0.5f) * sub)
}
