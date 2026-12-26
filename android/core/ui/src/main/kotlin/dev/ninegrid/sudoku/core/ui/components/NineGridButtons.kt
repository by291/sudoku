package dev.ninegrid.sudoku.core.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle

/**
 * Full-width high-contrast ink-black primary CTA matching NineGrid's editorial front-door style.
 *
 * Uses [dev.ninegrid.sudoku.core.ui.theme.PaperInkColors.onInkPrimary] so text contrast stays
 * WCAG AA-compliant in both light and dark modes.
 */
@Composable
fun NineGridPrimaryButton(
    title: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    trailingIcon: ImageVector? = Icons.AutoMirrored.Rounded.ArrowForward,
    enabled: Boolean = true
) {
    val colors = LocalPaperInkColors.current
    val shape = MaterialTheme.shapes.medium

    Row(
        modifier =
            modifier
                .fillMaxWidth()
                .heightIn(min = 52.dp)
                .alpha(if (enabled) 1f else 0.45f)
                .clip(shape)
                .background(colors.inkPrimary)
                .semantics(mergeDescendants = true) {}
                .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
                .padding(horizontal = 22.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                color = colors.onInkPrimary
            )
            if (subtitle != null) {
                Text(
                    text = subtitle,
                    style = MonoTabularStyle.copy(fontSize = 12.sp),
                    color = colors.onInkPrimary.copy(alpha = 0.78f)
                )
            }
        }

        if (trailingIcon != null) {
            Icon(
                imageVector = trailingIcon,
                contentDescription = null,
                tint = colors.onInkPrimary,
                modifier = Modifier.size(18.dp)
            )
        }
    }
}

/**
 * Full-width subtle bordered paper secondary CTA matching NineGrid's editorial front-door style.
 */
@Composable
fun NineGridSecondaryButton(
    title: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    trailingIcon: ImageVector? = Icons.AutoMirrored.Rounded.ArrowForward,
    enabled: Boolean = true
) {
    val colors = LocalPaperInkColors.current
    val shape = MaterialTheme.shapes.medium

    Row(
        modifier =
            modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .alpha(if (enabled) 1f else 0.45f)
                .clip(shape)
                .background(colors.bgSurface)
                .border(1.dp, colors.borderSubtle, shape)
                .semantics(mergeDescendants = true) {}
                .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
                .padding(horizontal = 22.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(
            text = title,
            style =
                MaterialTheme.typography.titleSmall.copy(
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold
                ),
            color = colors.inkPrimary
        )

        if (trailingIcon != null) {
            Icon(
                imageVector = trailingIcon,
                contentDescription = null,
                tint = colors.inkMuted,
                modifier = Modifier.size(16.dp)
            )
        }
    }
}
