package dev.ninegrid.sudoku.feature.archive.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.ninegrid.sudoku.core.ui.icons.NineGridIcons
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle

/** Right-aligned status & tabular clock column shared by both Bookmarks and History cards. */
@Composable
internal fun ArchiveStatusMetric(
    primaryText: String,
    statusLabel: String,
    highlighted: Boolean
) {
    val colors = LocalPaperInkColors.current

    Column(
        horizontalAlignment = Alignment.End,
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Text(
            text = primaryText,
            style =
                MonoTabularStyle.copy(
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold
                ),
            color = if (highlighted) colors.accentJade else colors.inkSecondary
        )
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Box(
                modifier =
                    Modifier
                        .size(6.dp)
                        .clip(CircleShape)
                        .background(if (highlighted) colors.accentJade else colors.inkMuted)
            )
            Text(
                text = statusLabel,
                style = MaterialTheme.typography.labelSmall,
                color = if (highlighted) colors.accentJade else colors.inkMuted
            )
        }
    }
}

/** Shared tappable `#seed` copy pill used in the bottom-left footer of all Archive cards. */
@Composable
internal fun ArchiveSeedCopyPill(
    seed: Long,
    onCopySeed: () -> Unit
) {
    val colors = LocalPaperInkColors.current

    Row(
        modifier =
            Modifier
                .minimumInteractiveComponentSize()
                .clip(RoundedCornerShape(8.dp))
                .semantics(mergeDescendants = true) {}
                .clickable(role = Role.Button, onClickLabel = "复制种子 #$seed", onClick = onCopySeed)
                .padding(horizontal = 4.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Text(
            text = "#$seed",
            style = MonoTabularStyle.copy(fontSize = 12.sp),
            color = colors.inkMuted
        )
        Icon(
            painter = painterResource(NineGridIcons.ContentCopy),
            contentDescription = null,
            tint = colors.inkMuted,
            modifier = Modifier.size(13.dp)
        )
    }
}

/** Shared compact paper action pill (`挑战` / `重玩`) used in the bottom-right footer of all Archive cards. */
@Composable
internal fun ArchiveActionPill(
    painter: Painter,
    label: String,
    onClick: () -> Unit
) {
    val colors = LocalPaperInkColors.current
    val shape = RoundedCornerShape(9.dp)

    Box(
        modifier =
            Modifier
                .minimumInteractiveComponentSize()
                .semantics(mergeDescendants = true) {}
                .clickable(role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Row(
            modifier =
                Modifier
                    .heightIn(min = 34.dp)
                    .clip(shape)
                    .background(colors.bgSurfaceAlt)
                    .border(1.dp, colors.borderSubtle, shape)
                    .padding(horizontal = 12.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Icon(
                painter = painter,
                contentDescription = null,
                tint = colors.inkPrimary,
                modifier = Modifier.size(14.dp)
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                color = colors.inkPrimary
            )
        }
    }
}
