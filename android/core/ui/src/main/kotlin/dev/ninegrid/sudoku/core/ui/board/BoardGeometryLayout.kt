package dev.ninegrid.sudoku.core.ui.board

import dev.ninegrid.sudoku.core.model.Cage

/**
 * Pure pixel-to-cell hit testing, px-bounded font scaling, keyboard navigation, and structural
 * border extraction helpers used by [SudokuBoard].
 *
 * Kept free of Android UI framework calls so every board geometry invariant runs in fast JVM tests.
 */
object BoardGeometryLayout {
    /**
     * Flags denoting which sides of a Killer cage cell lie on the cage's outer perimeter, plus
     * concave interior-corner flags where two orthogonal neighbors belong to the cage while the
     * diagonal neighbor sits outside (L/T/Z/U-shaped cages).
     */
    data class CellPerimeter(
        val top: Boolean,
        val right: Boolean,
        val bottom: Boolean,
        val left: Boolean,
        val concaveTopLeft: Boolean = false,
        val concaveTopRight: Boolean = false,
        val concaveBottomLeft: Boolean = false,
        val concaveBottomRight: Boolean = false
    )

    /** Thick interior grid edge separating two different irregular Jigsaw regions. */
    data class GridEdge(
        val isVertical: Boolean,
        val row: Int,
        val col: Int
    )

    /** Target board typography sizes expressed in `sp`, bounded in pixels against `cellPx`. */
    data class BoardFontSizesSp(
        val digitSp: Float,
        val noteSp: Float,
        val killerSumSp: Float
    )

    /** Maps a touch coordinate `(x, y)` inside a square board of size [boardSizePx] to `0..80`. */
    fun pixelToCell(
        x: Float,
        y: Float,
        boardSizePx: Float
    ): Int? {
        if (boardSizePx <= 0f) return null
        if (x < 0f || y < 0f || x >= boardSizePx || y >= boardSizePx) return null

        val cellSize = boardSizePx / 9f
        val col = (x / cellSize).toInt().coerceIn(0, 8)
        val row = (y / cellSize).toInt().coerceIn(0, 8)
        return row * 9 + col
    }

    /**
     * Computes `sp` sizes for main digits, 3×3 pencil notes, and Killer sum badges by clamping in
     * raw pixels first so high system `fontScale` (e.g. `1.5x`–`2.0x`) can never overflow cell or
     * sub-cell bounds.
     */
    fun computeBoardFontSizesSp(
        cellPx: Float,
        density: Float,
        fontScale: Float
    ): BoardFontSizesSp {
        val safeDensity = density.coerceAtLeast(0.5f)
        val safeFontScale = fontScale.coerceAtLeast(0.5f)
        val spToPx = safeDensity * safeFontScale

        val digitPx =
            (cellPx * 0.56f).coerceIn(
                minimumValue = minOf(8f * safeDensity, cellPx * 0.68f),
                maximumValue = minOf(26f * safeDensity, cellPx * 0.68f)
            )
        val notePx =
            (cellPx * 0.23f).coerceIn(
                minimumValue = minOf(5.5f * safeDensity, cellPx * 0.28f),
                maximumValue = minOf(11.5f * safeDensity, cellPx * 0.28f)
            )
        val sumPx =
            (cellPx * 0.21f).coerceIn(
                minimumValue = minOf(5.5f * safeDensity, cellPx * 0.26f),
                maximumValue = minOf(10.5f * safeDensity, cellPx * 0.26f)
            )

        return BoardFontSizesSp(
            digitSp = digitPx / spToPx,
            noteSp = notePx / spToPx,
            killerSumSp = sumPx / spToPx
        )
    }

    /**
     * Moves hardware-keyboard/D-pad cell selection by `(deltaRow, deltaCol)` clamped within `0..8`.
     * Initializes to cell `0` (top-left) when no cell is currently selected.
     */
    fun moveCellSelection(
        currentCell: Int?,
        deltaRow: Int,
        deltaCol: Int
    ): Int {
        if (currentCell == null || currentCell !in 0..80) return 0
        val nextRow = (currentCell / 9 + deltaRow).coerceIn(0, 8)
        val nextCol = (currentCell % 9 + deltaCol).coerceIn(0, 8)
        return nextRow * 9 + nextCol
    }

    /** Computes perimeter sides and concave inner-corner elbows for every cell in [cage]. */
    fun killerCageBorders(cage: Cage): Map<Int, CellPerimeter> {
        val memberSet = cage.cells.toSet()

        return buildMap(cage.cells.size) {
            for (cell in cage.cells) {
                val r = cell / 9
                val c = cell % 9

                val hasTop = r > 0 && ((r - 1) * 9 + c) in memberSet
                val hasBottom = r < 8 && ((r + 1) * 9 + c) in memberSet
                val hasLeft = c > 0 && (r * 9 + (c - 1)) in memberSet
                val hasRight = c < 8 && (r * 9 + (c + 1)) in memberSet

                val hasTopLeft = r > 0 && c > 0 && ((r - 1) * 9 + (c - 1)) in memberSet
                val hasTopRight = r > 0 && c < 8 && ((r - 1) * 9 + (c + 1)) in memberSet
                val hasBottomLeft = r < 8 && c > 0 && ((r + 1) * 9 + (c - 1)) in memberSet
                val hasBottomRight = r < 8 && c < 8 && ((r + 1) * 9 + (c + 1)) in memberSet

                put(
                    cell,
                    CellPerimeter(
                        top = !hasTop,
                        right = !hasRight,
                        bottom = !hasBottom,
                        left = !hasLeft,
                        concaveTopLeft = hasTop && hasLeft && !hasTopLeft,
                        concaveTopRight = hasTop && hasRight && !hasTopRight,
                        concaveBottomLeft = hasBottom && hasLeft && !hasBottomLeft,
                        concaveBottomRight = hasBottom && hasRight && !hasBottomRight
                    )
                )
            }
        }
    }

    /** Returns true when [cage] currently has duplicate digits, sum overflow, or a wrong full sum. */
    fun isKillerCageViolated(
        cage: Cage,
        values: IntArray
    ): Boolean {
        var sum = 0
        var filled = 0
        var seenMask = 0

        for (cell in cage.cells) {
            val digit = values.getOrElse(cell) { 0 }
            if (digit in 1..9) {
                val bit = 1 shl (digit - 1)
                if ((seenMask and bit) != 0) return true
                seenMask = seenMask or bit
                sum += digit
                filled += 1
            }
        }

        if (sum > cage.sum) return true
        return filled == cage.cells.size && sum != cage.sum
    }

    /** Extracts every interior thick edge separating two adjacent cells of different Jigsaw regions. */
    fun jigsawInteriorEdges(regions: List<Int>): Set<GridEdge> {
        if (regions.size != 81) return emptySet()

        val edges = HashSet<GridEdge>()

        for (r in 0 until 9) {
            for (c in 0 until 9) {
                val reg = regions[r * 9 + c]

                // Vertical border on the right of (r, c), i.e., column line `c + 1`.
                if (c < 8 && regions[r * 9 + (c + 1)] != reg) {
                    edges.add(GridEdge(isVertical = true, row = r, col = c + 1))
                }

                // Horizontal border on the bottom of (r, c), i.e., row line `r + 1`.
                if (r < 8 && regions[(r + 1) * 9 + c] != reg) {
                    edges.add(GridEdge(isVertical = false, row = r + 1, col = c))
                }
            }
        }

        return edges
    }
}
