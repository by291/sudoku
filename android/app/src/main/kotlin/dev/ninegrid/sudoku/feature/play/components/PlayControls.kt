package dev.ninegrid.sudoku.feature.play.components

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Backspace
import androidx.compose.material.icons.automirrored.rounded.Redo
import androidx.compose.material.icons.automirrored.rounded.Undo
import androidx.compose.material.icons.rounded.AutoFixHigh
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Lightbulb
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors

/**
 * Six-action control strip (`撤销 / 重做 / 擦除 / 笔记 / 候选 / 提示`) positioned ergonomically
 * between the 9×9 board and thumb numpad.
 */
@Composable
fun PlayActionRow(
    canUndo: Boolean,
    canRedo: Boolean,
    notesMode: Boolean,
    hintLoading: Boolean,
    hasActiveHint: Boolean,
    enabled: Boolean,
    onUndo: () -> Unit,
    onRedo: () -> Unit,
    onErase: () -> Unit,
    onToggleNotes: () -> Unit,
    onToggleAllNotes: () -> Unit,
    onRequestHint: () -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        ActionChipButton(
            icon = Icons.AutoMirrored.Rounded.Undo,
            label = "撤销",
            enabled = enabled && canUndo,
            active = false,
            onClick = onUndo,
            modifier = Modifier.weight(1f)
        )
        ActionChipButton(
            icon = Icons.AutoMirrored.Rounded.Redo,
            label = "重做",
            enabled = enabled && canRedo,
            active = false,
            onClick = onRedo,
            modifier = Modifier.weight(1f)
        )
        ActionChipButton(
            icon = Icons.AutoMirrored.Rounded.Backspace,
            label = "擦除",
            enabled = enabled,
            active = false,
            onClick = onErase,
            modifier = Modifier.weight(1f)
        )
        ActionChipButton(
            icon = Icons.Rounded.Edit,
            label = "笔记",
            enabled = enabled,
            active = notesMode,
            stateLabel = if (notesMode) "已开启" else "已关闭",
            onClick = onToggleNotes,
            modifier = Modifier.weight(1f)
        )
        ActionChipButton(
            icon = Icons.Rounded.AutoFixHigh,
            label = "候选",
            enabled = enabled,
            active = false,
            onClick = onToggleAllNotes,
            modifier = Modifier.weight(1f)
        )
        ActionChipButton(
            icon = Icons.Rounded.Lightbulb,
            label = "提示",
            enabled = enabled,
            active = hasActiveHint,
            loading = hintLoading,
            stateLabel =
                when {
                    hintLoading -> "计算中"
                    hasActiveHint -> "已显示提示"
                    else -> null
                },
            onClick = onRequestHint,
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
private fun ActionChipButton(
    icon: ImageVector,
    label: String,
    enabled: Boolean,
    active: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    loading: Boolean = false,
    stateLabel: String? = null
) {
    val colors = LocalPaperInkColors.current
    val shape = RoundedCornerShape(12.dp)
    val bg = if (active) colors.accentPrimary else colors.bgSurface
    val fg = if (active) MaterialTheme.colorScheme.onPrimary else colors.inkPrimary
    val border = if (active) colors.accentPrimary else colors.borderSubtle

    Column(
        modifier =
            modifier
                .heightIn(min = 48.dp)
                .alpha(if (enabled) 1f else 0.42f)
                .clip(shape)
                .background(bg)
                .border(1.dp, border, shape)
                .semantics(mergeDescendants = true) {
                    if (active) selected = true
                    if (stateLabel != null) stateDescription = stateLabel
                }
                .clickable(
                    enabled = enabled && !loading,
                    role = Role.Button,
                    onClick = onClick
                )
                .padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        if (loading) {
            CircularProgressIndicator(
                modifier = Modifier.size(18.dp),
                strokeWidth = 2.dp,
                color = fg
            )
        } else {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = fg,
                modifier = Modifier.size(18.dp)
            )
        }
        Spacer(modifier = Modifier.height(2.dp))
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = fg,
            maxLines = 1
        )
    }
}

/**
 * Thumb-ergonomic 1–9 numpad with remaining-count badges, completed-digit dimming,
 * tap for cell-first entry, and long-press to lock a digit for rapid multi-cell entry.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun PlayNumpad(
    values: List<Int>,
    lockedDigit: Int?,
    notesMode: Boolean,
    digitLockEnabled: Boolean,
    enabled: Boolean,
    onDigitTap: (Int) -> Unit,
    onDigitLongPress: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalPaperInkColors.current
    val counts =
        remember(values) {
            IntArray(10).also { arr ->
                for (v in values) {
                    if (v in 1..9) arr[v] += 1
                }
            }
        }

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            for (digit in 1..9) {
                val remaining = (9 - counts[digit]).coerceAtLeast(0)
                NumpadDigitKey(
                    digit = digit,
                    remaining = remaining,
                    isLocked = lockedDigit == digit,
                    hasOtherLockedDigit = lockedDigit != null && lockedDigit != digit,
                    notesMode = notesMode,
                    digitLockEnabled = digitLockEnabled,
                    enabled = enabled,
                    onDigitTap = onDigitTap,
                    onDigitLongPress = onDigitLongPress,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        if (digitLockEnabled) {
            val hintCopy =
                if (lockedDigit != null) {
                    "已锁定数字 $lockedDigit · 直接点击棋盘空格即可连填，再点数字键解除"
                } else {
                    "提示：长按任意数字键可锁定连填"
                }
            Text(
                text = hintCopy,
                style = MaterialTheme.typography.labelSmall,
                color = if (lockedDigit != null) colors.accentPrimary else colors.inkMuted,
                modifier = Modifier.align(Alignment.CenterHorizontally)
            )
        }
    }
}

/**
 * Isolated single digit key so entering a digit skips recomposing the 8 unchanged keys.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun NumpadDigitKey(
    digit: Int,
    remaining: Int,
    isLocked: Boolean,
    hasOtherLockedDigit: Boolean,
    notesMode: Boolean,
    digitLockEnabled: Boolean,
    enabled: Boolean,
    onDigitTap: (Int) -> Unit,
    onDigitLongPress: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalPaperInkColors.current
    val isCompleted = remaining == 0
    val shape = RoundedCornerShape(12.dp)

    val bg =
        when {
            isLocked -> colors.accentPrimary
            isCompleted -> colors.bgSurfaceAlt.copy(alpha = 0.65f)
            else -> colors.bgSurface
        }
    val fg =
        when {
            isLocked -> MaterialTheme.colorScheme.onPrimary
            isCompleted -> colors.inkMuted
            notesMode -> colors.inkSecondary
            else -> colors.inkUser
        }
    val border =
        when {
            isLocked -> colors.accentPrimary
            else -> colors.borderSubtle
        }

    val keyDescription =
        buildString {
            append("数字 ")
            append(digit)
            append(if (isCompleted) "，已全部填完" else "，剩余 $remaining 个")
            if (isLocked) append("，已锁定连填")
        }

    Box(
        modifier =
            modifier
                .heightIn(min = 54.dp)
                .clip(shape)
                .background(bg)
                .border(width = if (isLocked) 1.5.dp else 1.dp, color = border, shape = shape)
                .semantics(mergeDescendants = true) {
                    contentDescription = keyDescription
                    if (isLocked) selected = true
                }
                .combinedClickable(
                    enabled = enabled,
                    role = Role.Button,
                    onClickLabel =
                        when {
                            isLocked -> "解除锁定数字 $digit"
                            hasOtherLockedDigit -> "切换锁定数字 $digit"
                            else -> "填入数字 $digit"
                        },
                    onLongClickLabel = if (digitLockEnabled) "锁定数字 $digit 连填" else null,
                    onClick = { onDigitTap(digit) },
                    onLongClick = {
                        if (digitLockEnabled) {
                            onDigitLongPress(digit)
                        }
                    }
                )
                .padding(vertical = 4.dp),
        contentAlignment = Alignment.Center
    ) {
        if (isLocked) {
            Icon(
                imageVector = Icons.Rounded.Lock,
                contentDescription = null,
                tint = fg.copy(alpha = 0.85f),
                modifier =
                    Modifier
                        .align(Alignment.TopEnd)
                        .padding(3.dp)
                        .size(10.dp)
            )
        }

        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.clearAndSetSemantics {}
        ) {
            Text(
                text = digit.toString(),
                fontSize = 21.sp,
                fontWeight = FontWeight.Bold,
                color = fg
            )
            Text(
                text = if (isCompleted) "✓" else remaining.toString(),
                fontSize = 10.sp,
                color = if (isLocked) fg.copy(alpha = 0.85f) else colors.inkMuted
            )
        }
    }
}
