package dev.ninegrid.sudoku.feature.archive.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.model.BookmarkedPuzzle
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.components.NineGridBottomSheet
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors

/**
 * Bottom sheet for editing a bookmarked puzzle's note (capped strictly at 80 characters).
 *
 * Accepts hoisted [draft] and [onDraftChange] state so parent screens preserve unsaved edits
 * across both configuration changes and process death while Room re-emits the bookmark list.
 */
@Composable
fun BookmarkNoteBottomSheet(
    bookmark: BookmarkedPuzzle,
    draft: String,
    onDraftChange: (String) -> Unit,
    onSave: (String) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalPaperInkColors.current

    NineGridBottomSheet(
        onDismissRequest = onDismiss,
        modifier = modifier,
        verticalSpacing = 12.dp
    ) {
        Text(
            text = "编辑题目备注",
            style = MaterialTheme.typography.titleLarge,
            color = colors.inkPrimary
        )

        Text(
            text = "${VariantMetaCatalog.meta(bookmark.variant).name} · ${VariantMetaCatalog.difficultyLabel(bookmark.difficulty)} · #${bookmark.seed}",
            style = MaterialTheme.typography.bodySmall,
            color = colors.inkSecondary
        )

        OutlinedTextField(
            value = draft,
            onValueChange = { if (it.length <= BookmarkedPuzzle.MAX_NOTE_LENGTH) onDraftChange(it) },
            modifier = Modifier.fillMaxWidth(),
            placeholder = { Text("写一句这道题的亮点或卡点思路…") },
            maxLines = 3,
            supportingText = {
                Text("${draft.length} / ${BookmarkedPuzzle.MAX_NOTE_LENGTH}")
            }
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            OutlinedButton(
                onClick = onDismiss,
                modifier = Modifier.weight(1f)
            ) {
                Text("取消")
            }

            Button(
                onClick = {
                    onSave(draft)
                    onDismiss()
                },
                modifier = Modifier.weight(1f)
            ) {
                Text("保存备注")
            }
        }
    }
}
