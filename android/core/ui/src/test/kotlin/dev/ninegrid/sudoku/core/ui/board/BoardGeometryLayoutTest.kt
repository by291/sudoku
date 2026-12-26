package dev.ninegrid.sudoku.core.ui.board

import dev.ninegrid.sudoku.core.model.Cage
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BoardGeometryLayoutTest {
    @Test
    fun `pixelToCell maps valid board coordinates and rejects out-of-bounds taps`() {
        val boardSize = 900f

        assertEquals(0, BoardGeometryLayout.pixelToCell(x = 1f, y = 1f, boardSizePx = boardSize))
        assertEquals(40, BoardGeometryLayout.pixelToCell(x = 450f, y = 450f, boardSizePx = boardSize))
        assertEquals(80, BoardGeometryLayout.pixelToCell(x = 899f, y = 899f, boardSizePx = boardSize))

        assertNull(BoardGeometryLayout.pixelToCell(x = -1f, y = 10f, boardSizePx = boardSize))
        assertNull(BoardGeometryLayout.pixelToCell(x = 901f, y = 10f, boardSizePx = boardSize))
        assertNull(BoardGeometryLayout.pixelToCell(x = 10f, y = 10f, boardSizePx = 0f))
    }

    @Test
    fun `killerCageBorderFlags identifies outer perimeter sides cleanly`() {
        // L-shaped cage covering cells 0 (r0,c0), 1 (r0,c1), and 9 (r1,c0).
        val cage = Cage(cells = listOf(0, 1, 9), sum = 14)
        val borders = BoardGeometryLayout.killerCageBorders(cage)

        val cell0 = borders.getValue(0)
        assertTrue(cell0.top)
        assertTrue(cell0.left)
        assertFalse(cell0.right) // Shared with cell 1
        assertFalse(cell0.bottom) // Shared with cell 9

        val cell1 = borders.getValue(1)
        assertTrue(cell1.top)
        assertTrue(cell1.right)
        assertTrue(cell1.bottom)
        assertFalse(cell1.left) // Shared with cell 0
    }

    @Test
    fun `killerCageViolated detects duplicate digits, overflow, and wrong completed sum`() {
        val cage = Cage(cells = listOf(0, 1), sum = 8)

        val partialOk = IntArray(81).apply { this[0] = 3 }
        assertFalse(BoardGeometryLayout.isKillerCageViolated(cage, partialOk))

        val duplicate =
            IntArray(81).apply {
                this[0] = 4
                this[1] = 4
            }
        assertTrue(BoardGeometryLayout.isKillerCageViolated(cage, duplicate))

        val overflow =
            IntArray(81).apply {
                this[0] = 5
                this[1] = 6
            }
        assertTrue(BoardGeometryLayout.isKillerCageViolated(cage, overflow))

        val exactMatch =
            IntArray(81).apply {
                this[0] = 3
                this[1] = 5
            }
        assertFalse(BoardGeometryLayout.isKillerCageViolated(cage, exactMatch))
    }

    @Test
    fun `jigsawRegionEdges emits borders only where adjacent cells belong to different regions`() {
        val regions = VariantMetaCatalog.PREVIEW_JIGSAW_REGIONS
        val edges = BoardGeometryLayout.jigsawInteriorEdges(regions)

        // Cell 0 (region 0) and cell 1 (region 0) share no thick interior border.
        assertFalse(BoardGeometryLayout.GridEdge(isVertical = true, row = 0, col = 1) in edges)
        // Cell 3 (region 0) and cell 4 (region 1) MUST have a vertical thick border at row=0, col=4.
        assertTrue(BoardGeometryLayout.GridEdge(isVertical = true, row = 0, col = 4) in edges)
    }

    @Test
    fun `killerCageBorders flags concave interior corners on L-shaped cages and clears them on solid rectangles`() {
        // L-shaped cage covering cells 0 (r0,c0), 1 (r0,c1), and 9 (r1,c0); diagonal cell 10 is outside.
        val lCage = Cage(cells = listOf(0, 1, 9), sum = 14)
        val lBorders = BoardGeometryLayout.killerCageBorders(lCage)
        val cell0 = lBorders.getValue(0)
        assertTrue(cell0.concaveBottomRight)
        assertFalse(cell0.concaveTopLeft)
        assertFalse(cell0.concaveTopRight)
        assertFalse(cell0.concaveBottomLeft)

        // Solid 2×2 square cage covering 0, 1, 9, 10 has zero concave corners.
        val squareCage = Cage(cells = listOf(0, 1, 9, 10), sum = 20)
        val squareBorders = BoardGeometryLayout.killerCageBorders(squareCage)
        assertFalse(squareBorders.getValue(0).concaveBottomRight)

        // T-shaped cage covering cells 1 (r0,c1), 9 (r1,c0), 10 (r1,c1), 11 (r1,c2):
        // Center cell 10 has both concaveTopLeft (0 outside) and concaveTopRight (2 outside).
        val tCage = Cage(cells = listOf(1, 9, 10, 11), sum = 22)
        val tCenter = BoardGeometryLayout.killerCageBorders(tCage).getValue(10)
        assertTrue(tCenter.concaveTopLeft)
        assertTrue(tCenter.concaveTopRight)
        assertFalse(tCenter.concaveBottomLeft)
        assertFalse(tCenter.concaveBottomRight)

        // Z-shaped cage covering cells 0 (r0,c0), 1 (r0,c1), 10 (r1,c1), 11 (r1,c2):
        // Cell 1 has concaveBottomLeft (9 outside); cell 10 has concaveTopRight (2 outside).
        val zCage = Cage(cells = listOf(0, 1, 10, 11), sum = 19)
        val zBorders = BoardGeometryLayout.killerCageBorders(zCage)
        assertTrue(zBorders.getValue(1).concaveBottomLeft)
        assertTrue(zBorders.getValue(10).concaveTopRight)
    }

    @Test
    fun `computeBoardFontSizesSp clamps rendered pixel height inside cell and sub-cell bounds at 2x fontScale`() {
        val cellPx = 99f
        val density = 3f
        val fontScale = 2.0f

        val sizes = BoardGeometryLayout.computeBoardFontSizesSp(cellPx = cellPx, density = density, fontScale = fontScale)
        val spToPx = density * fontScale

        val digitPx = sizes.digitSp * spToPx
        val notePx = sizes.noteSp * spToPx
        val sumPx = sizes.killerSumSp * spToPx

        assertTrue("digitPx=$digitPx exceeded 68% of cellPx=$cellPx", digitPx <= cellPx * 0.68f + 0.01f)
        assertTrue("notePx=$notePx exceeded 26% of cellPx=$cellPx (would crowd 33px sub-cell)", notePx <= cellPx * 0.26f + 0.01f)
        assertTrue("sumPx=$sumPx exceeded 26% of cellPx=$cellPx", sumPx <= cellPx * 0.26f + 0.01f)
    }

    @Test
    fun `moveCellSelection moves within 9x9 bounds and initializes to cell 0 when unselected`() {
        assertEquals(0, BoardGeometryLayout.moveCellSelection(currentCell = null, deltaRow = 0, deltaCol = 1))
        assertEquals(0, BoardGeometryLayout.moveCellSelection(currentCell = 0, deltaRow = -1, deltaCol = 0))
        assertEquals(0, BoardGeometryLayout.moveCellSelection(currentCell = 0, deltaRow = 0, deltaCol = -1))
        assertEquals(1, BoardGeometryLayout.moveCellSelection(currentCell = 0, deltaRow = 0, deltaCol = 1))
        assertEquals(9, BoardGeometryLayout.moveCellSelection(currentCell = 0, deltaRow = 1, deltaCol = 0))
        assertEquals(80, BoardGeometryLayout.moveCellSelection(currentCell = 80, deltaRow = 1, deltaCol = 1))
        assertEquals(71, BoardGeometryLayout.moveCellSelection(currentCell = 80, deltaRow = -1, deltaCol = 0))
    }
}
