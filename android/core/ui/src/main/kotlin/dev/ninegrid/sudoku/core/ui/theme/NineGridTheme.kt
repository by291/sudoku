package dev.ninegrid.sudoku.core.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import dev.ninegrid.sudoku.core.model.ThemeMode
import dev.ninegrid.sudoku.core.ui.haptics.LocalNineGridHaptics
import dev.ninegrid.sudoku.core.ui.haptics.rememberNineGridHaptics

/**
 * Pre-allocated Material 3 light scheme aligned with [LightPaperInkColors] and M3 surface container
 * elevation tiers, avoiding per-recomposition `ColorScheme` allocation.
 */
internal val LightMaterialColorScheme =
    lightColorScheme(
        primary = LightPaperInkColors.accentPrimary,
        onPrimary = Color.White,
        primaryContainer = LightPaperInkColors.accentPrimarySoft,
        onPrimaryContainer = LightPaperInkColors.accentPrimary,
        secondary = LightPaperInkColors.accentGold,
        onSecondary = Color.White,
        secondaryContainer = LightPaperInkColors.accentGoldSoft,
        onSecondaryContainer = LightPaperInkColors.accentGold,
        tertiary = LightPaperInkColors.accentJade,
        onTertiary = Color.White,
        tertiaryContainer = LightPaperInkColors.accentJadeSoft,
        onTertiaryContainer = LightPaperInkColors.accentJade,
        background = LightPaperInkColors.bgCanvas,
        onBackground = LightPaperInkColors.inkPrimary,
        surface = LightPaperInkColors.bgSurface,
        onSurface = LightPaperInkColors.inkPrimary,
        surfaceVariant = LightPaperInkColors.bgSurfaceAlt,
        onSurfaceVariant = LightPaperInkColors.inkSecondary,
        surfaceTint = LightPaperInkColors.accentPrimary,
        surfaceBright = LightPaperInkColors.bgBoard,
        surfaceDim = Color(0xFFE7DFCF),
        surfaceContainerLowest = LightPaperInkColors.bgBoard,
        surfaceContainerLow = LightPaperInkColors.bgSurface,
        surfaceContainer = LightPaperInkColors.bgCanvas,
        surfaceContainerHigh = LightPaperInkColors.bgSurfaceAlt,
        surfaceContainerHighest = Color(0xFFE7DEC9),
        inverseSurface = LightPaperInkColors.inkPrimary,
        inverseOnSurface = LightPaperInkColors.onInkPrimary,
        inversePrimary = DarkPaperInkColors.accentPrimary,
        outline = LightPaperInkColors.borderSubtle,
        outlineVariant = LightPaperInkColors.gridThin,
        error = LightPaperInkColors.accentCrimson,
        onError = Color.White,
        errorContainer = LightPaperInkColors.accentCrimsonSoft,
        onErrorContainer = LightPaperInkColors.accentCrimson,
        scrim = Color(0x661E2329)
    )

/**
 * Pre-allocated Material 3 dark scheme aligned with [DarkPaperInkColors] and M3 surface container
 * elevation tiers, avoiding per-recomposition `ColorScheme` allocation.
 */
internal val DarkMaterialColorScheme =
    darkColorScheme(
        primary = DarkPaperInkColors.accentPrimary,
        onPrimary = Color(0xFF0E1B33),
        primaryContainer = DarkPaperInkColors.accentPrimarySoft,
        onPrimaryContainer = DarkPaperInkColors.accentPrimary,
        secondary = DarkPaperInkColors.accentGold,
        onSecondary = Color(0xFF1F1606),
        secondaryContainer = DarkPaperInkColors.accentGoldSoft,
        onSecondaryContainer = DarkPaperInkColors.accentGold,
        tertiary = DarkPaperInkColors.accentJade,
        onTertiary = Color(0xFF092218),
        tertiaryContainer = DarkPaperInkColors.accentJadeSoft,
        onTertiaryContainer = DarkPaperInkColors.accentJade,
        background = DarkPaperInkColors.bgCanvas,
        onBackground = DarkPaperInkColors.inkPrimary,
        surface = DarkPaperInkColors.bgSurface,
        onSurface = DarkPaperInkColors.inkPrimary,
        surfaceVariant = DarkPaperInkColors.bgSurfaceAlt,
        onSurfaceVariant = DarkPaperInkColors.inkSecondary,
        surfaceTint = DarkPaperInkColors.accentPrimary,
        surfaceBright = Color(0xFF2C313B),
        surfaceDim = Color(0xFF0F1115),
        surfaceContainerLowest = Color(0xFF101216),
        surfaceContainerLow = DarkPaperInkColors.bgCanvas,
        surfaceContainer = DarkPaperInkColors.bgBoard,
        surfaceContainerHigh = DarkPaperInkColors.bgSurface,
        surfaceContainerHighest = DarkPaperInkColors.bgSurfaceAlt,
        inverseSurface = DarkPaperInkColors.inkPrimary,
        inverseOnSurface = DarkPaperInkColors.onInkPrimary,
        inversePrimary = LightPaperInkColors.accentPrimary,
        outline = DarkPaperInkColors.borderSubtle,
        outlineVariant = DarkPaperInkColors.gridThin,
        error = DarkPaperInkColors.accentCrimson,
        onError = Color(0xFF2D0B0A),
        errorContainer = DarkPaperInkColors.accentCrimsonSoft,
        onErrorContainer = DarkPaperInkColors.accentCrimson,
        scrim = Color(0x99000000)
    )

/**
 * Root Compose theme applying NineGrid's Paper & Ink Craft design system.
 *
 * Explicitly disables Material You Dynamic Color so warm-paper light and deep-ink dark palettes
 * remain faithful to the handcrafted board-game aesthetic on every Android device.
 */
@Composable
fun NineGridTheme(
    themeMode: ThemeMode = ThemeMode.System,
    hapticsEnabled: Boolean = true,
    content: @Composable () -> Unit
) {
    val useDark =
        when (themeMode) {
            ThemeMode.System -> isSystemInDarkTheme()
            ThemeMode.Light -> false
            ThemeMode.Dark -> true
        }

    val paperColors = if (useDark) DarkPaperInkColors else LightPaperInkColors
    val materialScheme = if (useDark) DarkMaterialColorScheme else LightMaterialColorScheme
    val haptics = rememberNineGridHaptics(enabled = hapticsEnabled)

    CompositionLocalProvider(
        LocalPaperInkColors provides paperColors,
        LocalNineGridHaptics provides haptics
    ) {
        MaterialTheme(
            colorScheme = materialScheme,
            typography = PaperInkTypography,
            shapes = PaperInkShapes,
            content = content
        )
    }
}
