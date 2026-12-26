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
}
