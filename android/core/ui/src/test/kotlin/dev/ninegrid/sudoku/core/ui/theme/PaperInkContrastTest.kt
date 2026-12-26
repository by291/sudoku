package dev.ninegrid.sudoku.core.ui.theme

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import kotlin.math.max
import kotlin.math.min
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Guards WCAG 2.1 AA (`>= 4.5:1`) contrast ratios across both Light and Dark Paper & Ink palettes
 * so quiet ink/accent typography remains legible across all surfaces.
 */
class PaperInkContrastTest {
    private fun contrastRatio(
        foreground: Color,
        background: Color
    ): Double {
        val l1 = foreground.luminance().toDouble()
        val l2 = background.luminance().toDouble()
        val lighter = max(l1, l2)
        val darker = min(l1, l2)
        return (lighter + 0.05) / (darker + 0.05)
    }

    private fun assertWcagAA(
        label: String,
        foreground: Color,
        background: Color,
        minRatio: Double = 4.5
    ) {
        val ratio = contrastRatio(foreground, background)
        assertTrue(
            "$label contrast ratio was %.2f:1 (expected >= %.1f:1)".format(ratio, minRatio),
            ratio >= minRatio
        )
    }

    @Test
    fun `light palette meets WCAG AA contrast across ink and accent tokens`() {
        val c = LightPaperInkColors
        assertWcagAA("light inkPrimary on bgCanvas", c.inkPrimary, c.bgCanvas)
        assertWcagAA("light inkSecondary on bgCanvas", c.inkSecondary, c.bgCanvas)
        assertWcagAA("light inkMuted on bgCanvas", c.inkMuted, c.bgCanvas)
        assertWcagAA("light inkMuted on bgSurface", c.inkMuted, c.bgSurface)
        assertWcagAA("light accentPrimary on bgSurface", c.accentPrimary, c.bgSurface)
        assertWcagAA("light accentGold on bgSurface", c.accentGold, c.bgSurface)
        assertWcagAA("light accentCrimson on bgSurface", c.accentCrimson, c.bgSurface)
        assertWcagAA("light accentJade on bgSurface", c.accentJade, c.bgSurface)
        assertWcagAA("light onInkPrimary on inkPrimary", c.onInkPrimary, c.inkPrimary)
    }

    @Test
    fun `dark palette meets WCAG AA contrast across ink and accent tokens`() {
        val c = DarkPaperInkColors
        assertWcagAA("dark inkPrimary on bgCanvas", c.inkPrimary, c.bgCanvas)
        assertWcagAA("dark inkSecondary on bgCanvas", c.inkSecondary, c.bgCanvas)
        assertWcagAA("dark inkMuted on bgCanvas", c.inkMuted, c.bgCanvas)
        assertWcagAA("dark inkMuted on bgSurface", c.inkMuted, c.bgSurface)
        assertWcagAA("dark accentPrimary on bgSurface", c.accentPrimary, c.bgSurface)
        assertWcagAA("dark accentGold on bgSurface", c.accentGold, c.bgSurface)
        assertWcagAA("dark accentCrimson on bgSurface", c.accentCrimson, c.bgSurface)
        assertWcagAA("dark accentJade on bgSurface", c.accentJade, c.bgSurface)
        assertWcagAA("dark onInkPrimary on inkPrimary", c.onInkPrimary, c.inkPrimary)
    }
}
