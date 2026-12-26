package dev.ninegrid.sudoku.feature.archive

import android.os.Build
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import dev.ninegrid.sudoku.core.ui.components.NineGridSubpageScaffold
import dev.ninegrid.sudoku.core.ui.components.SeedShareHelper
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.feature.archive.components.BookmarkNoteBottomSheet
import dev.ninegrid.sudoku.feature.archive.components.BookmarksTabContent
import dev.ninegrid.sudoku.feature.archive.components.HistoryTabContent
import kotlinx.coroutines.launch

/**
 * Full-screen Match Archive destination (`收藏夹` + single-row filterable `历史记录`).
 *
 * Uses [NineGridSubpageScaffold], preserves open note-editing sheets across rotation via
 * `editingBookmarkKey` (`rememberSaveable`), and dismisses stale queued snackbars before
 * showing a new feedback banner.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ArchiveScreen(
    onNavigateBack: () -> Unit,
    onLaunchPlay: (PlayLaunchIntent) -> Unit,
    modifier: Modifier = Modifier,
    initialTabIndex: Int = 0,
    viewModel: ArchiveViewModel = hiltViewModel()
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }

    var selectedTab by rememberSaveable { mutableIntStateOf(initialTabIndex.coerceIn(0, 1)) }
    var editingBookmarkKey by rememberSaveable { mutableStateOf<String?>(null) }
    var editingBookmarkDraft by rememberSaveable { mutableStateOf("") }

    val showImmediateSnackbar: (String) -> Unit = { message ->
        scope.launch {
            snackbarHostState.currentSnackbarData?.dismiss()
            snackbarHostState.showSnackbar(message)
        }
    }

    val copySeedWithFeedback: (Long) -> Unit = { seed ->
        SeedShareHelper.copySeed(context, seed)
        // Android 13+ already presents a system clipboard toast; show a snackbar only on API 26–32.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            showImmediateSnackbar("已复制种子 #$seed")
        }
    }

    NineGridSubpageScaffold(
        title = "对局档案",
        onBack = onNavigateBack,
        modifier = modifier,
        snackbarHostState = snackbarHostState
    ) { innerPadding ->
        Box(
            modifier =
                Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            Column(
                modifier =
                    Modifier
                        .fillMaxSize()
                        .widthIn(max = 720.dp)
            ) {
                PrimaryTabRow(
                    selectedTabIndex = selectedTab,
                    containerColor = colors.bgCanvas
                ) {
                    Tab(
                        selected = selectedTab == 0,
                        onClick = { selectedTab = 0 },
                        text = { Text("收藏夹 (${uiState.bookmarks.size})") }
                    )
                    Tab(
                        selected = selectedTab == 1,
                        onClick = { selectedTab = 1 },
                        text = { Text("历史记录 (${uiState.history.size})") }
                    )
                }

                if (selectedTab == 0) {
                    BookmarksTabContent(
                        bookmarks = uiState.bookmarks,
                        formatTimestamp = viewModel::formatTimestamp,
                        onEditNote = { bm ->
                            editingBookmarkKey = bm.key
                            editingBookmarkDraft = bm.note
                        },
                        onRemove = { bm ->
                            if (editingBookmarkKey == bm.key) {
                                editingBookmarkKey = null
                                editingBookmarkDraft = ""
                            }
                            viewModel.removeBookmark(bm)
                            scope.launch {
                                snackbarHostState.currentSnackbarData?.dismiss()
                                val res =
                                    snackbarHostState.showSnackbar(
                                        message = "已取消收藏 #${bm.seed}",
                                        actionLabel = "撤销",
                                        duration = SnackbarDuration.Short
                                    )
                                if (res == SnackbarResult.ActionPerformed) {
                                    viewModel.restoreBookmark(bm)
                                }
                            }
                        },
                        onCopySeed = copySeedWithFeedback,
                        onShareSeed = { bm ->
                            SeedShareHelper.shareSeed(context, bm.variant, bm.difficulty, bm.seed)
                        },
                        onPlaySeed = { bm ->
                            onLaunchPlay(
                                PlayLaunchIntent.Seeded(
                                    variant = bm.variant,
                                    difficulty = bm.difficulty,
                                    seed = bm.seed
                                )
                            )
                        }
                    )
                } else {
                    HistoryTabContent(
                        uiState = uiState,
                        formatTimestamp = viewModel::formatTimestamp,
                        onSelectVariant = viewModel::setVariantFilter,
                        onSelectStatus = viewModel::setStatusFilter,
                        onResetFilters = viewModel::resetFilters,
                        onToggleBookmark = { match ->
                            viewModel.toggleBookmark(match.variant, match.difficulty, match.seed)
                        },
                        onCopySeed = copySeedWithFeedback,
                        onReplay = { match ->
                            onLaunchPlay(
                                PlayLaunchIntent.Seeded(
                                    variant = match.variant,
                                    difficulty = match.difficulty,
                                    seed = match.seed
                                )
                            )
                        }
                    )
                }
            }
        }
    }

    val editingBookmark =
        editingBookmarkKey?.let { key -> uiState.bookmarks.firstOrNull { it.key == key } }
    if (editingBookmark != null) {
        BookmarkNoteBottomSheet(
            bookmark = editingBookmark,
            draft = editingBookmarkDraft,
            onDraftChange = { editingBookmarkDraft = it },
            onSave = { note -> viewModel.updateBookmarkNote(editingBookmark.key, note) },
            onDismiss = {
                editingBookmarkKey = null
                editingBookmarkDraft = ""
            }
        )
    }
}
