package dev.ninegrid.sudoku.feature.home.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.model.ThemeMode
import dev.ninegrid.sudoku.core.model.UserPreferences
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors

/**
 * Native Android settings bottom sheet managing 3-state Paper & Ink theme, haptics,
 * conflict highlights, digit-lock rapid entry, and keep-screen-on during play.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PreferencesBottomSheet(
    preferences: UserPreferences,
    onThemeModeChange: (ThemeMode) -> Unit,
    onHapticsChange: (Boolean) -> Unit,
    onKeepScreenOnChange: (Boolean) -> Unit,
    onConflictHighlightChange: (Boolean) -> Unit,
    onDigitLockChange: (Boolean) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalPaperInkColors.current
    val themeOptions =
        listOf(
            ThemeMode.System to "跟随系统",
            ThemeMode.Light to "暖纸浅色",
            ThemeMode.Dark to "深墨护眼",
        )

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colors.bgSurface,
    ) {
        Column(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                text = "偏好设置",
                style = MaterialTheme.typography.titleLarge,
                color = colors.inkPrimary,
            )

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("纸墨主题", style = MaterialTheme.typography.labelLarge, color = colors.inkSecondary)

                SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                    themeOptions.forEachIndexed { index, (mode, label) ->
                        SegmentedButton(
                            shape = SegmentedButtonDefaults.itemShape(index, themeOptions.size),
                            selected = preferences.themeMode == mode,
                            onClick = { onThemeModeChange(mode) },
                        ) {
                            Text(label, style = MaterialTheme.typography.labelMedium)
                        }
                    }
                }
            }

            HorizontalDivider(color = colors.borderSubtle)

            PreferenceToggleRow(
                title = "长按数字锁定连填",
                subtitle = "长按数字键锁定后，直接点击多个空格即可连续填入",
                checked = preferences.digitLockEnabled,
                onCheckedChange = onDigitLockChange,
            )

            PreferenceToggleRow(
                title = "实时规则冲突提示",
                subtitle = "重复数字或杀手笼子超和时以朱砂色标记",
                checked = preferences.conflictHighlightEnabled,
                onCheckedChange = onConflictHighlightChange,
            )

            PreferenceToggleRow(
                title = "分层触感反馈",
                subtitle = "选格、落子、冲突与通关提供轻重有别的震动手感",
                checked = preferences.hapticsEnabled,
                onCheckedChange = onHapticsChange,
            )

            PreferenceToggleRow(
                title = "对局时保持屏幕常亮",
                subtitle = "深度思考高难度残局时防止自动息屏",
                checked = preferences.keepScreenOn,
                onCheckedChange = onKeepScreenOnChange,
            )
        }
    }
}

@Composable
private fun PreferenceToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
) {
    val colors = LocalPaperInkColors.current

    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall, color = colors.inkPrimary)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = colors.inkSecondary)
        }
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
