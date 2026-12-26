package dev.ninegrid.sudoku.core.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.ui.icons.NineGridIcons

/**
 * Paired Copy Seed + Share Puzzle action buttons reused across Play Info and Victory sheets.
 */
@Composable
fun SeedShareActions(
    onCopy: () -> Unit,
    onShare: () -> Unit,
    modifier: Modifier = Modifier,
    compact: Boolean = false,
    leadingAction: (@Composable RowScope.() -> Unit)? = null
) {
    val iconSize = if (compact) 15.dp else 16.dp
    val spacing = if (compact) 4.dp else 6.dp

    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(if (compact) 8.dp else 10.dp)
    ) {
        leadingAction?.invoke(this)

        OutlinedButton(
            onClick = onCopy,
            modifier = Modifier.weight(1f)
        ) {
            Icon(
                painter = painterResource(NineGridIcons.ContentCopy),
                contentDescription = null,
                modifier = Modifier.size(iconSize)
            )
            Spacer(modifier = Modifier.size(spacing))
            Text(if (compact) "复制" else "复制种子")
        }

        OutlinedButton(
            onClick = onShare,
            modifier = Modifier.weight(1f)
        ) {
            Icon(
                imageVector = Icons.Rounded.Share,
                contentDescription = null,
                modifier = Modifier.size(iconSize)
            )
            Spacer(modifier = Modifier.size(spacing))
            Text(if (compact) "分享" else "分享题目")
        }
    }
}
