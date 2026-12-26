package dev.ninegrid.sudoku.feature.play.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Star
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
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.icons.NineGridIcons
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors

/**
 * Compact edge-to-edge top bar for Zen Play: back arrow, clickable variant/difficulty pill
 * opening the Game Info sheet, isolated [clockContent] + pause toggle, and reactive bookmark star.
 */
@Composable
fun PlayTopBar(
    variant: VariantKind,
    difficulty: Difficulty,
    isDaily: Boolean,
    clockContent: @Composable () -> Unit,
    paused: Boolean,
    isBookmarked: Boolean,
    canInteract: Boolean,
    onBack: () -> Unit,
    onOpenInfoSheet: () -> Unit,
    onTogglePause: () -> Unit,
    onToggleBookmark: () -> Unit,
    modifier: Modifier = Modifier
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
        verticalAlignment = Alignment.CenterVertically
    ) {
        IconButton(onClick = onBack) {
            Icon(
                imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                contentDescription = "返回大厅",
                tint = colors.inkPrimary
            )
        }

        Box(
            modifier = Modifier.weight(1f).padding(end = 8.dp),
            contentAlignment = Alignment.CenterStart
        ) {
            Row(
                modifier =
                    Modifier
                        .heightIn(min = 40.dp)
                        .clip(pillShape)
                        .background(colors.bgSurface)
                        .border(1.dp, colors.borderSubtle, pillShape)
                        .semantics(mergeDescendants = true) {
                            contentDescription = "$titleText，查看对局详情与规则"
                        }
                        .clickable(
                            enabled = canInteract,
                            role = Role.Button,
                            onClick = onOpenInfoSheet
                        )
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Text(
                    text = titleText,
                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                    color = if (isDaily) colors.accentGold else colors.inkPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier =
                        Modifier
                            .weight(1f, fill = false)
                            .clearAndSetSemantics {}
                )
                Icon(
                    imageVector = Icons.Rounded.Info,
                    contentDescription = null,
                    tint = colors.inkMuted,
                    modifier = Modifier.size(15.dp)
                )
            }
        }

        Row(
            modifier =
                Modifier
                    .heightIn(min = 40.dp)
                    .clip(pillShape)
                    .background(colors.bgSurfaceAlt)
                    .semantics(mergeDescendants = true) {}
                    .clickable(
                        enabled = canInteract,
                        role = Role.Button,
                        onClickLabel = if (paused) "继续计时" else "暂停计时",
                        onClick = onTogglePause
                    )
                    .padding(start = 12.dp, end = 8.dp, top = 6.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            clockContent()
            Spacer(modifier = Modifier.width(4.dp))
            Icon(
                painter = if (paused) rememberVectorPainter(Icons.Rounded.PlayArrow) else painterResource(NineGridIcons.Pause),
                contentDescription = if (paused) "已暂停" else "计时中",
                tint = colors.inkSecondary,
                modifier = Modifier.size(16.dp)
            )
        }

        IconButton(onClick = onToggleBookmark, enabled = canInteract) {
            Icon(
                painter = if (isBookmarked) rememberVectorPainter(Icons.Rounded.Star) else painterResource(NineGridIcons.StarOutline),
                contentDescription = if (isBookmarked) "取消收藏" else "收藏此题",
                tint = if (isBookmarked) colors.accentGold else colors.inkSecondary
            )
        }
    }
}
