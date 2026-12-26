package dev.ninegrid.sudoku.core.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors

/**
 * Selectable Paper & Ink filter pill shared by Launch Config, Archive, Records, and Academy.
 *
 * Keeps a compact `38.dp` visual capsule while expanding the interactive hit area via
 * `minimumInteractiveComponentSize()` (`>= 48.dp`) with explicit TalkBack `selected` + [role].
 */
@Composable
fun NineGridFilterPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    showDot: Boolean = false,
    dotColor: Color? = null,
    role: Role = Role.Tab
) {
    val colors = LocalPaperInkColors.current
    val chipShape = MaterialTheme.shapes.small
    val resolvedDotColor =
        dotColor ?: if (selected) colors.accentGold else colors.accentPrimary

    Box(
        modifier =
            modifier
                .minimumInteractiveComponentSize()
                .semantics(mergeDescendants = true) {
                    this.selected = selected
                }.clickable(role = role, onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Row(
            modifier =
                Modifier
                    .heightIn(min = 38.dp)
                    .clip(chipShape)
                    .background(if (selected) colors.inkPrimary else colors.bgSurfaceAlt)
                    .border(
                        width = 1.dp,
                        color = if (selected) colors.inkPrimary else colors.borderSubtle,
                        shape = chipShape
                    ).padding(horizontal = 13.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelLarge,
                color = if (selected) colors.onInkPrimary else colors.inkPrimary,
                maxLines = 1
            )
            if (showDot) {
                Box(
                    modifier =
                        Modifier
                            .size(6.dp)
                            .clip(CircleShape)
                            .background(resolvedDotColor)
                )
            }
        }
    }
}
