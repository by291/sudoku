package dev.ninegrid.sudoku.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BoardGeometryTest {
    @Test
    fun `classic peers contain exactly 20 distinct neighbors`() {
        val peers = BoardGeometry.getPeerCells(VariantKind.Classic, cell = 40)

        assertEquals(20, peers.size)
        assertFalse(40 in peers)
        assertTrue(0 !in peers)
        assertTrue(36 in peers) // Same row
        assertTrue(4 in peers) // Same col
        assertTrue(30 in peers) // Same 3x3 box
    }

    @Test
    fun `diagonal peers add both main diagonals for center cell`() {
        val centerPeers = BoardGeometry.getPeerCells(VariantKind.Diagonal, cell = 40)

        // 20 classic peers + 6 extra main diagonal + 6 extra anti-diagonal = 32 peers.
        assertEquals(32, centerPeers.size)
        assertTrue(0 in centerPeers)
        assertTrue(80 in centerPeers)
        assertTrue(8 in centerPeers)
        assertTrue(72 in centerPeers)
    }

    @Test
    fun `anti-knight peers add all 8 knight-move cells for center cell`() {
        val centerPeers = BoardGeometry.getPeerCells(VariantKind.AntiKnight, cell = 40)

        // 20 classic peers + 8 knight jumps outside center 3x3 box = 28 peers.
        assertEquals(28, centerPeers.size)
        assertTrue(21 in centerPeers) // r=2, c=3
        assertTrue(23 in centerPeers) // r=2, c=5
        assertTrue(57 in centerPeers) // r=6, c=3
        assertTrue(59 in centerPeers) // r=6, c=5
    }

    @Test
    fun `jigsaw peers replace standard box with irregular region`() {
        val peers =
            BoardGeometry.getPeerCells(
                variant = VariantKind.Jigsaw,
                cell = 0,
                regions = VariantMetaCatalog.PREVIEW_JIGSAW_REGIONS,
            )

        // Cell 12 (r=1, c=3) belongs to region 0 in PREVIEW_JIGSAW_REGIONS even though outside 3x3 box.
        assertTrue(12 in peers)
        // Cell 11 (r=1, c=2) belongs to region 3 (not region 0), not same row/col as cell 0.
        assertFalse(11 in peers)
    }

    @Test
    fun `killer conflicts detect duplicate cage digits and sum overflow`() {
        val cages =
            listOf(
                Cage(cells = listOf(0, 1), sum = 7),
                Cage(cells = listOf(2, 3, 4), sum = 10),
            )
        val board = IntArray(81)
        board[0] = 5
        board[1] = 4 // Sum 9 > 7 -> both cells conflict

        val conflicts =
            BoardGeometry.findConflictCells(
                variant = VariantKind.Killer,
                values = board,
                cages = cages,
            )

        assertTrue(0 in conflicts)
        assertTrue(1 in conflicts)
        assertFalse(2 in conflicts)
    }

    @Test
    fun `computeCandidateMasks eliminates variant peers and honors overrides`() {
        val board = IntArray(81)
        board[0] = 5
        board[80] = 9

        val masks =
            BoardGeometry.computeCandidateMasks(
                variant = VariantKind.Diagonal,
                board = board,
                overrides = mapOf(40 to listOf(1, 2)),
            )

        // Cell 10 (r=1, c=1) lies on main diagonal with cells 0 (5) and 80 (9).
        assertEquals(0, masks[10] and (1 shl (5 - 1)))
        assertEquals(0, masks[10] and (1 shl (9 - 1)))
        assertTrue((masks[10] and (1 shl (1 - 1))) != 0)

        // Cell 40 respects explicit override [1, 2].
        assertEquals((1 shl 0) or (1 shl 1), masks[40])
    }
}
