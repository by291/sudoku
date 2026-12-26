package dev.ninegrid.sudoku.core.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.ui.unit.dp

/**
 * Paper & Ink Craft shape scale wired into Material 3 `MaterialTheme.shapes`.
 *
 * Keeps cards, chips, inputs, primary CTAs, and modal sheets visually consistent without
 * repeating magic corner radii across feature screens.
 */
val PaperInkShapes =
    Shapes(
        extraSmall = RoundedCornerShape(6.dp),
        small = RoundedCornerShape(10.dp),
        medium = RoundedCornerShape(14.dp),
        large = RoundedCornerShape(18.dp),
        extraLarge = RoundedCornerShape(24.dp)
    )
