package dev.ninegrid.sudoku.core.ui.board

import androidx.compose.foundation.border
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.model.BoardGeometry
import dev.ninegrid.sudoku.core.model.BoardOverlaySpec
import dev.ninegrid.sudoku.core.model.Cage
import dev.ninegrid.sudoku.core.model.CandidateHighlight
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors

/**
 * Single-pass Jetpack Compose 9×9 Sudoku board supporting all 5 NineGrid variants, immediate
 * pointer-down selection & scroll-friendly drag scrubbing, hardware keyboard arrow navigation,
 * logical hint & Academy chain overlays, and lightweight `readOnly` gallery previews.
 *
 * Performance architecture:
 * - Renders via `Modifier.drawWithCache` so [BoardGlyphAtlas], Killer cage `Path`s, and chain-link
 *   `Path`s build synchronously on Frame 1 (zero blank initial frame, zero extra recomposition);
 * - Separates structural cache keys (size/theme/puzzle/overlay links) from dynamic per-tap state
 *   (selected cell, values, notes, conflicts) so tapping cells performs zero text re-measurement.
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
    enableDragScrub: Boolean = !readOnly,
    enableKeyboardNav: Boolean = !readOnly,
    decorativeDescription: String? = null,
    onSelectCell: (Int) -> Unit = {}
) {
    val colors = LocalPaperInkColors.current
    // Cache size 0 because BoardGlyphAtlas owns every pre-measured TextLayoutResult directly.
    val textMeasurer = rememberTextMeasurer(cacheSize = 0)
    val latestOnSelectCell by rememberUpdatedState(onSelectCell)
    val latestSelectedCell by rememberUpdatedState(selectedCell)
    var isKeyboardFocused by remember { mutableStateOf(false) }

    // Precompute the 81-entry exclusion peer table once per puzzle geometry.
    val peerTable =
        remember(variant, regions, cages, readOnly) {
            if (readOnly) null else BoardGeometry.buildPeerTable(variant, regions, cages)
        }

    // Flat 81-element lookup flags for active peer & knight-peer highlights (zero Set churn).
    val selectedPeerFlags =
        remember(peerTable, selectedCell, readOnly) {
            BooleanArray(81).also { flags ->
                if (!readOnly && peerTable != null && selectedCell != null && selectedCell in 0..80) {
                    for (peer in peerTable[selectedCell]) {
                        flags[peer] = true
                    }
                }
            }
        }

    val knightPeerFlags =
        remember(variant, selectedCell, readOnly) {
            if (readOnly || variant != VariantKind.AntiKnight || selectedCell == null || selectedCell !in 0..80) {
                null
            } else {
                BooleanArray(81).also { flags ->
                    for (kp in BoardGeometry.KNIGHT_PEER_TABLE[selectedCell]) {
                        flags[kp] = true
                    }
                }
            }
        }

    val activeSameDigit =
        remember(selectedCell, values, highlightedDigit, readOnly) {
            if (readOnly) {
                null
            } else {
                highlightedDigit
                    ?: selectedCell?.let { idx -> values.getOrElse(idx) { 0 }.takeIf { it in 1..9 } }
            }
        }

    val jigsawEdges =
        remember(variant, regions) {
            if (variant == VariantKind.Jigsaw && regions != null && regions.size == 81) {
                BoardGeometryLayout.jigsawInteriorEdges(regions)
            } else {
                emptySet()
            }
        }

    val killerCageData =
        remember(variant, cages) {
            if (variant == VariantKind.Killer) {
                cages.map { cage ->
                    CachedKillerCage(
                        cage = cage,
                        anchorCell = cage.cells.minOrNull() ?: -1,
                        borders = BoardGeometryLayout.killerCageBorders(cage)
                    )
                }
            } else {
                emptyList()
            }
        }

    // Allocate valuesArray and evaluate Killer cage violations ONLY for interactive Killer puzzles.
    val killerViolatedFlags =
        remember(variant, killerCageData, values, readOnly) {
            if (readOnly || variant != VariantKind.Killer || killerCageData.isEmpty()) {
                null
            } else {
                val valuesArray = IntArray(81) { values.getOrElse(it) { 0 } }
                BooleanArray(killerCageData.size) { idx ->
                    BoardGeometryLayout.isKillerCageViolated(killerCageData[idx].cage, valuesArray)
                }
            }
        }

    val candidateHighlightMap =
        remember(overlay) {
            overlay
                ?.highlightCandidates
                ?.associateBy { (it.cell shl 4) or it.digit }
                .orEmpty()
        }
    val hasCandidateHighlights = candidateHighlightMap.isNotEmpty()
    val overlayLinks = overlay?.links
    val killerSums =
        remember(variant, cages) {
            if (variant == VariantKind.Killer) cages.map { it.sum }.distinct() else emptyList()
        }

    val boardShape = RoundedCornerShape(if (readOnly) 6.dp else 8.dp)
    val outerBorderWidth = if (readOnly) 1.5.dp else 2.2.dp

    val a11yDescription =
        remember(variant, readOnly, decorativeDescription) {
            if (decorativeDescription != null) {
                decorativeDescription
            } else {
                val name = VariantMetaCatalog.meta(variant).name
                if (readOnly) "${name}预览棋盘" else "${name}棋盘"
            }
        }

    val a11yState =
        remember(selectedCell, givens, values, notes, conflicts, wrongHintCells, readOnly, obscureDigits, decorativeDescription) {
            when {
                readOnly || decorativeDescription != null -> null

                obscureDigits -> "已暂停，盘面已隐藏"

                selectedCell != null && selectedCell in 0..80 -> {
                    val row = selectedCell / 9 + 1
                    val col = selectedCell % 9 + 1
                    val value = values.getOrElse(selectedCell) { 0 }
                    val isGiven = givens.getOrElse(selectedCell) { 0 } != 0
                    val detail =
                        when {
                            value == 0 -> {
                                val noteCount = Integer.bitCount(notes.getOrElse(selectedCell) { 0 } and 0x1FF)
                                if (noteCount > 0) "空格，含 $noteCount 个候选笔记" else "空格"
                            }

                            selectedCell in conflicts || selectedCell in wrongHintCells -> "数字 $value，存在规则冲突或错误"

                            isGiven -> "已知数字 $value"

                            else -> "已填数字 $value"
                        }
                    "当前选中第 $row 行第 $col 列，$detail"
                }

                else -> "未选中格子"
            }
        }

    val keyboardModifier =
        if (readOnly || !enableKeyboardNav || decorativeDescription != null) {
            Modifier
        } else {
            Modifier
                .onFocusChanged { isKeyboardFocused = it.isFocused }
                .focusable()
                .onPreviewKeyEvent { keyEvent ->
                    if (keyEvent.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
                    val (dRow, dCol) =
                        when (keyEvent.key) {
                            Key.DirectionUp -> -1 to 0
                            Key.DirectionDown -> 1 to 0
                            Key.DirectionLeft -> 0 to -1
                            Key.DirectionRight -> 0 to 1
                            else -> return@onPreviewKeyEvent false
                        }
                    latestOnSelectCell(
                        BoardGeometryLayout.moveCellSelection(latestSelectedCell, dRow, dCol)
                    )
                    true
                }
        }

    // Unified gesture handler: selects immediately on pointer-down (zero UP delay).
    // When embedded inside a verticalScroll host, callers pass `enableDragScrub = false` so
    // vertical drag gestures pass straight through to the scroll container without interruption.
    val touchModifier =
        if (readOnly) {
            Modifier
        } else {
            Modifier.pointerInput(enableDragScrub) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    var lastCell =
                        BoardGeometryLayout.pixelToCell(
                            x = down.position.x,
                            y = down.position.y,
                            boardSizePx = size.width.toFloat()
                        )
                    if (lastCell != null) {
                        latestOnSelectCell(lastCell)
                    }
                    if (!enableDragScrub) return@awaitEachGesture

                    while (true) {
                        val event = awaitPointerEvent()
                        val change = event.changes.firstOrNull { it.id == down.id } ?: break
                        if (!change.pressed || change.isConsumed) break

                        val currentCell =
                            BoardGeometryLayout.pixelToCell(
                                x = change.position.x,
                                y = change.position.y,
                                boardSizePx = size.width.toFloat()
                            )
                        if (currentCell != null && currentCell != lastCell) {
                            lastCell = currentCell
                            change.consume()
                            latestOnSelectCell(currentCell)
                        }
                    }
                }
            }
        }

    val interactionModifier = keyboardModifier.then(touchModifier)

    // Hold rapidly changing per-tap state in a stable State wrapper read ONLY inside onDrawBehind,
    // so drawWithCache builds BoardGlyphAtlas synchronously on Frame 1 without rebuilding on taps.
    val dynamicDrawState =
        rememberUpdatedState(
            BoardDynamicDrawState(
                givens = givens,
                values = values,
                notes = notes,
                selectedCell = selectedCell,
                selectedPeerFlags = selectedPeerFlags,
                knightPeerFlags = knightPeerFlags,
                activeSameDigit = activeSameDigit,
                conflicts = conflicts,
                wrongHintCells = wrongHintCells,
                overlay = overlay,
                candidateHighlights = candidateHighlightMap,
                killerViolatedFlags = killerViolatedFlags,
                obscureDigits = obscureDigits
            )
        )

    Box(
        modifier =
            modifier
                .fillMaxWidth()
                .aspectRatio(1f)
                .shadow(elevation = if (readOnly) 2.dp else 6.dp, shape = boardShape, clip = false)
                .clip(boardShape)
                .border(
                    width = if (isKeyboardFocused) outerBorderWidth + 0.8.dp else outerBorderWidth,
                    color = if (isKeyboardFocused) colors.accentPrimary else colors.gridThick,
                    shape = boardShape
                )
                .semantics {
                    contentDescription = a11yDescription
                    if (a11yState != null) {
                        stateDescription = a11yState
                    }
                }.then(interactionModifier)
    ) {
        Spacer(
            modifier =
                Modifier
                    .fillMaxSize()
                    .graphicsLayer {}
                    .drawWithCache {
                        val drawBoardPx = size.minDimension
                        val drawCellPx = drawBoardPx / 9f
                        val atlas =
                            if (drawCellPx > 0f) {
                                buildBoardGlyphAtlas(
                                    cellPx = drawCellPx,
                                    density = density,
                                    fontScale = fontScale,
                                    colors = colors,
                                    textMeasurer = textMeasurer,
                                    readOnly = readOnly,
                                    killerSums = killerSums,
                                    includeCandidateHighlights = hasCandidateHighlights
                                )
                            } else {
                                null
                            }

                        val killerCagePaths =
                            if (drawCellPx > 0f && killerCageData.isNotEmpty()) {
                                val inset = (drawCellPx * 0.1f).coerceAtLeast(2f)
                                killerCageData.map { item -> buildKillerCagePath(item.borders, drawCellPx, inset) }
                            } else {
                                emptyList()
                            }

                        val cachedChainLinks =
                            if (drawCellPx > 0f && !overlayLinks.isNullOrEmpty()) {
                                buildCachedChainLinks(overlayLinks, drawCellPx)
                            } else {
                                emptyList()
                            }

                        onDrawBehind {
                            val currentAtlas = atlas ?: return@onDrawBehind
                            val state = dynamicDrawState.value

                            // Layer 1: Handmade board paper background.
                            drawRect(color = colors.bgBoard, size = Size(drawBoardPx, drawBoardPx))

                            // Layer 2: Variant base geometry (Jigsaw 9-hue pastel regions & Diagonal bands).
                            drawVariantBackdrop(
                                variant = variant,
                                regions = regions,
                                cellPx = drawCellPx,
                                colors = colors
                            )

                            // Layer 3: Dynamic cell selection, peer, same-digit, conflict, and overlay highlights.
                            drawCellHighlights(
                                values = state.values,
                                selectedCell = state.selectedCell,
                                selectedPeerFlags = state.selectedPeerFlags,
                                knightPeerFlags = state.knightPeerFlags,
                                activeSameDigit = state.activeSameDigit,
                                conflicts = state.conflicts,
                                wrongHintCells = state.wrongHintCells,
                                overlay = state.overlay,
                                cellPx = drawCellPx,
                                colors = colors,
                                readOnly = readOnly
                            )

                            // Layer 4: Thin cell grid + thick 3×3 or Jigsaw region borders.
                            drawGridLines(
                                variant = variant,
                                jigsawEdges = jigsawEdges,
                                boardPx = drawBoardPx,
                                cellPx = drawCellPx,
                                colors = colors,
                                readOnly = readOnly
                            )

                            // Layer 5: Killer Sudoku cached dashed inset cages & top-left sum badges.
                            if (variant == VariantKind.Killer && killerCageData.isNotEmpty() && killerCagePaths.size == killerCageData.size) {
                                drawKillerCages(
                                    killerCageData = killerCageData,
                                    killerCagePaths = killerCagePaths,
                                    violatedFlags = state.killerViolatedFlags,
                                    cellPx = drawCellPx,
                                    colors = colors,
                                    glyphAtlas = currentAtlas,
                                    readOnly = readOnly
                                )
                            }

                            // Layer 6: Givens, player digits, and 3×3 pencil candidate grids (hidden when paused).
                            if (!state.obscureDigits) {
                                drawDigitsAndNotes(
                                    givens = state.givens,
                                    values = state.values,
                                    notes = state.notes,
                                    conflicts = state.conflicts,
                                    wrongHintCells = state.wrongHintCells,
                                    candidateHighlights = state.candidateHighlights,
                                    cellPx = drawCellPx,
                                    colors = colors,
                                    glyphAtlas = currentAtlas,
                                    readOnly = readOnly
                                )

                                // Layer 7: Cached vector inference chain links (strong solid / weak dashed arrows).
                                if (cachedChainLinks.isNotEmpty()) {
                                    drawCachedChainLinks(
                                        links = cachedChainLinks,
                                        colors = colors,
                                        glyphAtlas = currentAtlas
                                    )
                                }
                            }
                        }
                    }
        )
    }
}

private val EmptyBoard: List<Int> = List(81) { 0 }

private class BoardDynamicDrawState(
    val givens: List<Int>,
    val values: List<Int>,
    val notes: List<Int>,
    val selectedCell: Int?,
    val selectedPeerFlags: BooleanArray,
    val knightPeerFlags: BooleanArray?,
    val activeSameDigit: Int?,
    val conflicts: Set<Int>,
    val wrongHintCells: Set<Int>,
    val overlay: BoardOverlaySpec?,
    val candidateHighlights: Map<Int, CandidateHighlight>,
    val killerViolatedFlags: BooleanArray?,
    val obscureDigits: Boolean
)
