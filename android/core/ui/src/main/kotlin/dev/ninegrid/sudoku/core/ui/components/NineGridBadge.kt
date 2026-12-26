package dev.ninegrid.sudoku.core.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors

/** Semantic color tones for compact Paper & Ink badges. */
enum class BadgeTone {
    Neutral,
    Primary,
    Gold,
    Jade,
    Crimson,
    Violet,
    Muted,
}

/** Compact pill badge matching the Paper & Ink Craft visual grammar across all screens. */
@Composable
fun NineGridBadge(
    text: String,
    modifier: Modifier = Modifier,
    tone: BadgeTone = BadgeTone.Neutral,
) {
    val colors = LocalPaperInkColors.current

    val (bg, fg, border) =
        when (tone) {
            BadgeTone.Neutral -> Triple(colors.bgSurfaceAlt, colors.inkSecondary, colors.borderSubtle)
            BadgeTone.Primary -> Triple(colors.accentPrimarySoft, colors.accentPrimary, colors.accentPrimary.copy(alpha = 0.24f))
            BadgeTone.Gold -> Triple(colors.accentGoldSoft, colors.accentGold, colors.accentGold.copy(alpha = 0.28f))
            BadgeTone.Jade -> Triple(colors.accentJadeSoft, colors.accentJade, colors.accentJade.copy(alpha = 0.28f))
            BadgeTone.Crimson -> Triple(colors.accentCrimsonSoft, colors.accentCrimson, colors.accentCrimson.copy(alpha = 0.28f))
            BadgeTone.Violet -> Triple(colors.accentVioletSoft, colors.accentViolet, colors.accentViolet.copy(alpha = 0.28f))
            BadgeTone.Muted -> Triple(colors.bgSurfaceAlt.copy(alpha = 0.7f), colors.inkMuted, colors.borderSubtle)
        }

    val shape = RoundedCornerShape(999.dp)

    Text(
        text = text,
        color = fg,
        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
        maxLines = 1,
        modifier =
            modifier
                .clip(shape)
                .background(bg)
                .border(width = 0.75.dp, color = border, shape = shape)
                .padding(horizontal = 8.dp, vertical = 3.dp),
    )
}
