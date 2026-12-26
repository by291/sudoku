package dev.ninegrid.sudoku.core.ui.theme

import androidx.compose.material3.ColorScheme
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.luminance
import kotlin.math.max
import kotlin.math.min
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Guards WCAG 2.1 AA (`>= 4.5:1`) contrast ratios across both Light and Dark Paper & Ink palettes,
 * alpha-composited soft containers, and Material 3 `ColorScheme` `on*` pairs.
 */
class PaperInkContrastTest {
    private fun contrastRatio(
        foreground: Color,
        background: Color
    ): Double {
        val opaqueBg = if (background.alpha < 1f) background.compositeOver(Color.White) else background
        val opaqueFg = if (foreground.alpha < 1f) foreground.compositeOver(opaqueBg) else foreground
        val l1 = opaqueFg.luminance().toDouble()
        val l2 = opaqueBg.luminance().toDouble()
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

    private fun assertPaletteContrast(
        prefix: String,
        c: PaperInkColors,
        scheme: ColorScheme
    ) {
        for ((surfaceName, surface) in listOf(
            "bgCanvas" to c.bgCanvas,
            "bgSurface" to c.bgSurface,
            "bgSurfaceAlt" to c.bgSurfaceAlt
        )) {
            assertWcagAA("$prefix inkPrimary on $surfaceName", c.inkPrimary, surface)
            assertWcagAA("$prefix inkSecondary on $surfaceName", c.inkSecondary, surface)
            assertWcagAA("$prefix inkMuted on $surfaceName", c.inkMuted, surface)
            assertWcagAA("$prefix accentPrimary on $surfaceName", c.accentPrimary, surface)
            assertWcagAA("$prefix accentGold on $surfaceName", c.accentGold, surface)
            assertWcagAA("$prefix accentCrimson on $surfaceName", c.accentCrimson, surface)
            assertWcagAA("$prefix accentJade on $surfaceName", c.accentJade, surface)
        }

        assertWcagAA("$prefix onInkPrimary on inkPrimary", c.onInkPrimary, c.inkPrimary)

        // Alpha-composited soft containers over bgSurface (badges, error buttons, tinted pills).
        assertWcagAA("$prefix accentPrimary on accentPrimarySoft", c.accentPrimary, c.accentPrimarySoft.compositeOver(c.bgSurface))
        assertWcagAA("$prefix accentGold on accentGoldSoft", c.accentGold, c.accentGoldSoft.compositeOver(c.bgSurface))
        assertWcagAA("$prefix accentCrimson on accentCrimsonSoft", c.accentCrimson, c.accentCrimsonSoft.compositeOver(c.bgSurface))
        assertWcagAA("$prefix accentJade on accentJadeSoft", c.accentJade, c.accentJadeSoft.compositeOver(c.bgSurface))

        // Material 3 ColorScheme foreground/container pairs.
        assertWcagAA("$prefix M3 onPrimary on primary", scheme.onPrimary, scheme.primary)
        assertWcagAA("$prefix M3 onSecondary on secondary", scheme.onSecondary, scheme.secondary)
        assertWcagAA("$prefix M3 onTertiary on tertiary", scheme.onTertiary, scheme.tertiary)
        assertWcagAA("$prefix M3 onError on error", scheme.onError, scheme.error)
        assertWcagAA("$prefix M3 onPrimaryContainer on primaryContainer", scheme.onPrimaryContainer, scheme.primaryContainer.compositeOver(c.bgSurface))
        assertWcagAA("$prefix M3 onSecondaryContainer on secondaryContainer", scheme.onSecondaryContainer, scheme.secondaryContainer.compositeOver(c.bgSurface))
        assertWcagAA("$prefix M3 onTertiaryContainer on tertiaryContainer", scheme.onTertiaryContainer, scheme.tertiaryContainer.compositeOver(c.bgSurface))
        assertWcagAA("$prefix M3 onErrorContainer on errorContainer", scheme.onErrorContainer, scheme.errorContainer.compositeOver(c.bgSurface))
    }

    @Test
    fun `light palette and M3 scheme meet WCAG AA contrast across all surfaces and containers`() {
        assertPaletteContrast("light", LightPaperInkColors, LightMaterialColorScheme)
    }

    @Test
    fun `dark palette and M3 scheme meet WCAG AA contrast across all surfaces and containers`() {
        assertPaletteContrast("dark", DarkPaperInkColors, DarkMaterialColorScheme)
    }
}
