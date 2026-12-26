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
 * Root Compose theme applying NineGrid's Paper & Ink Craft design system.
 *
 * Explicitly disables Material You Dynamic Color so warm-paper light and deep-ink dark palettes
 * remain faithful to the handcrafted board-game aesthetic on every Android device.
 */
@Composable
fun NineGridTheme(
    themeMode: ThemeMode = ThemeMode.System,
    hapticsEnabled: Boolean = true,
    content: @Composable () -> Unit,
) {
    val useDark =
        when (themeMode) {
            ThemeMode.System -> isSystemInDarkTheme()
            ThemeMode.Light -> false
            ThemeMode.Dark -> true
        }

    val paperColors = if (useDark) DarkPaperInkColors else LightPaperInkColors
    val haptics = rememberNineGridHaptics(enabled = hapticsEnabled)

    val materialScheme =
        if (useDark) {
            darkColorScheme(
                primary = paperColors.accentPrimary,
                onPrimary = Color(0xFF0E1B33),
                primaryContainer = paperColors.accentPrimarySoft,
                onPrimaryContainer = paperColors.accentPrimary,
                secondary = paperColors.accentGold,
                onSecondary = Color(0xFF1F1606),
                secondaryContainer = paperColors.accentGoldSoft,
                onSecondaryContainer = paperColors.accentGold,
                tertiary = paperColors.accentJade,
                onTertiary = Color(0xFF092218),
                background = paperColors.bgCanvas,
                onBackground = paperColors.inkPrimary,
                surface = paperColors.bgSurface,
                onSurface = paperColors.inkPrimary,
                surfaceVariant = paperColors.bgSurfaceAlt,
                onSurfaceVariant = paperColors.inkSecondary,
                outline = paperColors.borderSubtle,
                outlineVariant = paperColors.gridThin,
                error = paperColors.accentCrimson,
                onError = Color.White,
            )
        } else {
            lightColorScheme(
                primary = paperColors.accentPrimary,
                onPrimary = Color.White,
                primaryContainer = paperColors.accentPrimarySoft,
                onPrimaryContainer = paperColors.accentPrimary,
                secondary = paperColors.accentGold,
                onSecondary = Color.White,
                secondaryContainer = paperColors.accentGoldSoft,
                onSecondaryContainer = paperColors.accentGold,
                tertiary = paperColors.accentJade,
                onTertiary = Color.White,
                background = paperColors.bgCanvas,
                onBackground = paperColors.inkPrimary,
                surface = paperColors.bgSurface,
                onSurface = paperColors.inkPrimary,
                surfaceVariant = paperColors.bgSurfaceAlt,
                onSurfaceVariant = paperColors.inkSecondary,
                outline = paperColors.borderSubtle,
                outlineVariant = paperColors.gridThin,
                error = paperColors.accentCrimson,
                onError = Color.White,
            )
        }

    CompositionLocalProvider(
        LocalPaperInkColors provides paperColors,
        LocalNineGridHaptics provides haptics,
    ) {
        MaterialTheme(
            colorScheme = materialScheme,
            typography = PaperInkTypography,
            content = content,
        )
    }
}
