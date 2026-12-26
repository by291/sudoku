package dev.ninegrid.sudoku.feature.play.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle
import kotlinx.coroutines.flow.StateFlow

/**
 * Compact edge-to-edge top bar for Zen Play: back arrow, clickable variant/difficulty pill
 * opening the Game Info sheet, tabular monospace clock + pause button, and reactive bookmark star.
 */
@Composable
fun PlayTopBar(
    variant: VariantKind,
    difficulty: Difficulty,
    isDaily: Boolean,
    elapsedSecondsFlow: StateFlow<Int>,
    paused: Boolean,
    isBookmarked: Boolean,
    canInteract: Boolean,
    onBack: () -> Unit,
    onOpenInfoSheet: () -> Unit,
    onTogglePause: () -> Unit,
    onToggleBookmark: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalPaperInkColors.current
    val pillShape = RoundedCornerShape(999.dp)
    val titleText =
        buildString {
            if (isDaily) append("每日 · ")
            append(VariantMetaCatalog.meta(variant).shortName)
            append(" · ")
            append(VariantMetaCatalog.difficultyLabel(difficulty))
        }

    Row(
        modifier =
            modifier
                .fillMaxWidth()
                .padding(horizontal = 6.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = onBack) {
            Icon(
                imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                contentDescription = "返回大厅",
                tint = colors.inkPrimary,
            )
        }

        Row(
            modifier =
                Modifier
                    .clip(pillShape)
                    .background(colors.bgSurface)
                    .border(1.dp, colors.borderSubtle, pillShape)
                    .clickable(enabled = canInteract, onClick = onOpenInfoSheet)
                    .padding(horizontal = 12.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Text(
                text = titleText,
                style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                color = if (isDaily) colors.accentGold else colors.inkPrimary,
                maxLines = 1,
            )
            Icon(
                imageVector = Icons.Rounded.Info,
                contentDescription = "对局详情与规则",
                tint = colors.inkMuted,
                modifier = Modifier.size(15.dp),
            )
        }

        Spacer(modifier = Modifier.weight(1f))

        Row(
            modifier =
                Modifier
                    .clip(pillShape)
                    .background(colors.bgSurfaceAlt)
                    .clickable(enabled = canInteract, onClick = onTogglePause)
                    .padding(start = 10.dp, end = 6.dp, top = 5.dp, bottom = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            PlayClockText(elapsedSecondsFlow = elapsedSecondsFlow)
            Spacer(modifier = Modifier.width(3.dp))
            Icon(
                imageVector = if (paused) Icons.Rounded.PlayArrow else Icons.Rounded.Pause,
                contentDescription = if (paused) "继续计时" else "暂停计时",
                tint = colors.inkSecondary,
                modifier = Modifier.size(16.dp),
            )
        }

        IconButton(onClick = onToggleBookmark, enabled = canInteract) {
            Icon(
                imageVector = if (isBookmarked) Icons.Rounded.Star else Icons.Outlined.StarBorder,
                contentDescription = if (isBookmarked) "取消收藏" else "收藏此题",
                tint = if (isBookmarked) colors.accentGold else colors.inkSecondary,
            )
        }
    }
}

/** Leaf clock composable so 1-second ticks recompose strictly this single Text node. */
@Composable
private fun PlayClockText(elapsedSecondsFlow: StateFlow<Int>) {
    val seconds by elapsedSecondsFlow.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current
    Text(
        text = DailySeed.formatClock(seconds),
        style = MonoTabularStyle,
        color = colors.inkPrimary,
    )
}
