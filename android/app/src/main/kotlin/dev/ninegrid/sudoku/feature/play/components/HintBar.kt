package dev.ninegrid.sudoku.feature.play.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.rememberVectorPainter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.model.HintFormatter
import dev.ninegrid.sudoku.core.model.HintKind
import dev.ninegrid.sudoku.core.ui.icons.NineGridIcons
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors

/**
 * Non-blocking inline Hint bar docked directly below `SudokuBoard` so logical explanations
 * and the Stage-2 "填入" action never obscure any cell of the 9×9 grid.
 */
@Composable
fun HintBar(
    hint: HintKind?,
    onApply: () -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalPaperInkColors.current

    AnimatedVisibility(
        visible = hint != null,
        enter = fadeIn() + expandVertically(),
        exit = fadeOut() + shrinkVertically(),
        modifier = modifier
    ) {
        if (hint == null) return@AnimatedVisibility

        val isMistake = hint is HintKind.MistakeFound
        val canApply = hint is HintKind.LogicalPlacement || hint is HintKind.RevealCell
        val accent =
            when {
                isMistake -> colors.accentCrimson
                hint is HintKind.AlreadySolved -> colors.accentJade
                else -> colors.accentPrimary
            }
        val bg = if (isMistake) colors.accentCrimsonSoft else colors.bgSurface
        val border = if (isMistake) colors.accentCrimson.copy(alpha = 0.35f) else colors.borderSubtle

        val message =
            when (hint) {
                is HintKind.MistakeFound -> "发现 ${hint.wrongCells.size} 处错格，已在盘面标红"
                HintKind.AlreadySolved -> "盘面已经完成"
                is HintKind.LogicalPlacement -> HintFormatter.formatLogicalHintSummary(hint)
                is HintKind.RevealCell -> "${HintFormatter.formatCellCoord(hint.targetCell)}可作为突破口"
            }

        val shape = RoundedCornerShape(14.dp)

        Row(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .clip(shape)
                    .background(bg)
                    .border(1.dp, border, shape)
                    .padding(start = 12.dp, end = 6.dp, top = 8.dp, bottom = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                painter =
                    when {
                        isMistake -> painterResource(NineGridIcons.ErrorOutline)
                        hint is HintKind.AlreadySolved -> rememberVectorPainter(Icons.Rounded.CheckCircle)
                        else -> painterResource(NineGridIcons.Lightbulb)
                    },
                contentDescription = null,
                tint = accent,
                modifier = Modifier.size(18.dp)
            )

            Text(
                text = message,
                style = MaterialTheme.typography.bodySmall,
                color = colors.inkPrimary,
                modifier = Modifier.weight(1f)
            )

            if (canApply) {
                FilledTonalButton(
                    onClick = onApply,
                    colors =
                        ButtonDefaults.filledTonalButtonColors(
                            containerColor = colors.accentPrimary,
                            contentColor = MaterialTheme.colorScheme.onPrimary
                        ),
                    contentPadding = ButtonDefaults.TextButtonContentPadding
                ) {
                    Text("填入", style = MaterialTheme.typography.labelMedium)
                }
            }

            IconButton(
                onClick = onDismiss
            ) {
                Icon(
                    imageVector = Icons.Rounded.Close,
                    contentDescription = "关闭提示",
                    tint = colors.inkMuted,
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}
