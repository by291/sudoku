package dev.ninegrid.sudoku.core.model

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class HintFormatterTest {
    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun `formats direct and prerequisite logical hints in Chinese`() {
        val direct =
            HintKind.LogicalPlacement(
                primaryTechnique = TechniqueId.HiddenSingle,
                prerequisiteTechniques = emptyList(),
                focusCells = listOf(0, 1, 2),
                targetCell = 10,
                value = 4,
                eliminations = emptyList(),
                links = emptyList()
            )
        assertEquals(
            "观察高亮区域，利用「排除法」可以直接确定第 2 行第 2 列的数字。",
            HintFormatter.formatLogicalHintSummary(direct)
        )
        val directOverlay = HintFormatter.buildHintOverlay(direct)
        assertNotNull(directOverlay)
        assertEquals(CellHighlightTone.Focus, directOverlay!!.highlightCells[0])
        assertEquals(CellHighlightTone.Target, directOverlay.highlightCells[10])

        val chained =
            HintKind.LogicalPlacement(
                primaryTechnique = TechniqueId.NakedSingle,
                prerequisiteTechniques = listOf(TechniqueId.XYWing),
                focusCells = listOf(1, 2),
                targetCell = 2,
                value = 9,
                eliminations = listOf(HintElimination(cell = 3, digit = 4)),
                links =
                    listOf(
                        HintLink(
                            fromCell = 1,
                            fromDigit = 4,
                            toCell = 2,
                            toDigit = null,
                            strong = true
                        )
                    )
            )
        assertEquals(
            "先结合「XY-Wing 翼型排除」删去 1 处候选数，再用「唯一余数法」即可确定第 1 行第 3 列的数字。",
            HintFormatter.formatLogicalHintSummary(chained)
        )

        val overlay = HintFormatter.buildHintOverlay(chained)
        assertNotNull(overlay)
        assertEquals(1, overlay!!.highlightCandidates.size)
        assertEquals(CandidateTone.Eliminate, overlay.highlightCandidates[0].tone)
        assertEquals(ChainLinkStyle.Strong, overlay.links[0].style)
    }

    @Test
    fun `decodes camelCase Rust Hint JSON envelope cleanly`() {
        val raw =
            """
            {
              "detail": {
                "kind": "LogicalPlacement",
                "primaryTechnique": "NakedSingle",
                "prerequisiteTechniques": ["XYWing"],
                "focusCells": [1, 2],
                "targetCell": 2,
                "value": 9,
                "eliminations": [{"cell": 3, "digit": 4}],
                "links": [{"fromCell": 1, "fromDigit": 4, "toCell": 2, "toDigit": null, "strong": true}]
              }
            }
            """.trimIndent()

        val hint = json.decodeFromString<Hint>(raw)
        val detail = hint.detail as HintKind.LogicalPlacement
        assertEquals(TechniqueId.NakedSingle, detail.primaryTechnique)
        assertEquals(2, detail.targetCell)
        assertEquals(9, detail.value)
        assertEquals(1, detail.links.size)
        assertNull(detail.links[0].toDigit)
    }

    @Test
    fun `buildHintOverlay highlights targetCell for RevealCell and minimal LogicalPlacement`() {
        val revealOverlay = HintFormatter.buildHintOverlay(HintKind.RevealCell(targetCell = 40, value = 7))
        assertNotNull(revealOverlay)
        assertEquals(mapOf(40 to CellHighlightTone.Target), revealOverlay!!.highlightCells)

        val minimalLogical =
            HintKind.LogicalPlacement(
                primaryTechnique = TechniqueId.NakedSingle,
                targetCell = 15,
                value = 6
            )
        val minimalOverlay = HintFormatter.buildHintOverlay(minimalLogical)
        assertNotNull(minimalOverlay)
        assertEquals(mapOf(15 to CellHighlightTone.Target), minimalOverlay!!.highlightCells)

        // Non-placement hints still return null overlay.
        assertNull(HintFormatter.buildHintOverlay(HintKind.AlreadySolved))
        assertNull(HintFormatter.buildHintOverlay(HintKind.MistakeFound(listOf(0))))
    }
}
