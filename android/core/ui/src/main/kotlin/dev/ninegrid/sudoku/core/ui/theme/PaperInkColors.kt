package dev.ninegrid.sudoku.core.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

/**
 * Paper & Ink Craft semantic color tokens matching `web/src/styles/tokens.css`.
 *
 * Intentionally decoupled from Android Dynamic Color so the warm handmade paper canvas
 * and indigo/vermilion/jade ink hierarchy stay crisp across every device OEM.
 */
@Immutable
data class PaperInkColors(
    val isDark: Boolean,
    val bgCanvas: Color,
    val bgSurface: Color,
    val bgSurfaceAlt: Color,
    val bgBoard: Color,
    val inkPrimary: Color,
    val onInkPrimary: Color,
    val inkSecondary: Color,
    val inkMuted: Color,
    val inkUser: Color,
    val inkNote: Color,
    val accentPrimary: Color,
    val accentPrimarySoft: Color,
    val accentGold: Color,
    val accentGoldSoft: Color,
    val accentCrimson: Color,
    val accentCrimsonSoft: Color,
    val accentJade: Color,
    val accentJadeSoft: Color,
    val accentViolet: Color,
    val accentVioletSoft: Color,
    val gridThin: Color,
    val gridThick: Color,
    val cellSelected: Color,
    val cellPeer: Color,
    val cellSameDigit: Color,
    val cellKnightPeer: Color,
    val cellDiagonalBg: Color,
    val killerStroke: Color,
    val killerSumBg: Color,
    val killerSumInk: Color,
    val jigsawPalette: List<Color>,
    val borderSubtle: Color
)

/** Warm-paper light palette (`tokens.css :root`). */
val LightPaperInkColors =
    PaperInkColors(
        isDark = false,
        bgCanvas = Color(0xFFF5F0E6),
        bgSurface = Color(0xFFFDFAF3),
        bgSurfaceAlt = Color(0xFFF0E9DB),
        bgBoard = Color(0xFFFFFDF8),
        inkPrimary = Color(0xFF1E2329),
        onInkPrimary = Color(0xFFFFFDF8),
        inkSecondary = Color(0xFF5A6069),
        inkMuted = Color(0xFF636973),
        inkUser = Color(0xFF2254A3),
        inkNote = Color(0xFF5E6673),
        accentPrimary = Color(0xFF2254A3),
        accentPrimarySoft = Color(0x212254A3),
        accentGold = Color(0xFF94640E),
        accentGoldSoft = Color(0x2EB8860B),
        accentCrimson = Color(0xFFC73E3A),
        accentCrimsonSoft = Color(0x26C73E3A),
        accentJade = Color(0xFF237A57),
        accentJadeSoft = Color(0x29237A57),
        accentViolet = Color(0xFF6B48A8),
        accentVioletSoft = Color(0x246B48A8),
        gridThin = Color(0xFFD8D0C1),
        gridThick = Color(0xFF2C3138),
        cellSelected = Color(0x382254A3),
        cellPeer = Color(0x112254A3),
        cellSameDigit = Color(0x38B8860B),
        cellKnightPeer = Color(0x1F6B48A8),
        cellDiagonalBg = Color(0x13B8860B),
        killerStroke = Color(0xFF6E6559),
        killerSumBg = Color(0xFFFFFDF8),
        killerSumInk = Color(0xFF3E3830),
        jigsawPalette =
            listOf(
                Color(0x26D9985F),
                Color(0x24629AC4),
                Color(0x267CB086),
                Color(0x24C47E94),
                Color(0x24A48CC6),
                Color(0x26D0B260),
                Color(0x2462ACA8),
                Color(0x24C6866C),
                Color(0x26929E70)
            ),
        borderSubtle = Color(0x1F2C3138)
    )

/** Eye-care deep-ink dark palette (`tokens.css [data-theme='dark']`). */
val DarkPaperInkColors =
    PaperInkColors(
        isDark = true,
        bgCanvas = Color(0xFF14161A),
        bgSurface = Color(0xFF1C1F25),
        bgSurfaceAlt = Color(0xFF242830),
        bgBoard = Color(0xFF191C22),
        inkPrimary = Color(0xFFEAE4D8),
        onInkPrimary = Color(0xFF14161A),
        inkSecondary = Color(0xFFA5ABB6),
        inkMuted = Color(0xFF8B93A1),
        inkUser = Color(0xFF6EA8FE),
        inkNote = Color(0xFF9AA2B1),
        accentPrimary = Color(0xFF6EA8FE),
        accentPrimarySoft = Color(0x296EA8FE),
        accentGold = Color(0xFFE0B04F),
        accentGoldSoft = Color(0x33E0B04F),
        accentCrimson = Color(0xFFEF6C68),
        accentCrimsonSoft = Color(0x33EF6C68),
        accentJade = Color(0xFF4EC28F),
        accentJadeSoft = Color(0x334EC28F),
        accentViolet = Color(0xFFB18EF2),
        accentVioletSoft = Color(0x2EB18EF2),
        gridThin = Color(0xFF313640),
        gridThick = Color(0xFFC8C1B4),
        cellSelected = Color(0x426EA8FE),
        cellPeer = Color(0x146EA8FE),
        cellSameDigit = Color(0x3DE0B04F),
        cellKnightPeer = Color(0x29B18EF2),
        cellDiagonalBg = Color(0x17E0B04F),
        killerStroke = Color(0xFF9E9689),
        killerSumBg = Color(0xFF191C22),
        killerSumInk = Color(0xFFE2DACB),
        jigsawPalette =
            listOf(
                Color(0x29D9985F),
                Color(0x29629AC4),
                Color(0x297CB086),
                Color(0x29C47E94),
                Color(0x29A48CC6),
                Color(0x29D0B260),
                Color(0x2962ACA8),
                Color(0x29C6866C),
                Color(0x29929E70)
            ),
        borderSubtle = Color(0x1AEAE4D8)
    )

/** CompositionLocal exposing active [PaperInkColors] across all Compose features. */
val LocalPaperInkColors = staticCompositionLocalOf { LightPaperInkColors }
