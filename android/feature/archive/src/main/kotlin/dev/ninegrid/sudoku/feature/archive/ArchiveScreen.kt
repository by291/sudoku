package dev.ninegrid.sudoku.feature.archive

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.ninegrid.sudoku.core.model.BookmarkedPuzzle
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.MatchRecord
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.components.BadgeTone
import dev.ninegrid.sudoku.core.ui.components.NineGridBadge
import dev.ninegrid.sudoku.core.ui.components.SeedShareHelper
import dev.ninegrid.sudoku.core.ui.components.VariantArtwork
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle
import dev.ninegrid.sudoku.feature.archive.components.BookmarkNoteBottomSheet
import kotlinx.coroutines.launch

/**
 * Full-screen Match Archive destination (`收藏夹` + filterable 100-entry `历史记录`).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ArchiveScreen(
    onNavigateBack: () -> Unit,
    onLaunchPlay: (PlayLaunchIntent) -> Unit,
    initialTabIndex: Int = 0,
    viewModel: ArchiveViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }

    var selectedTab by rememberSaveable { mutableIntStateOf(initialTabIndex.coerceIn(0, 1)) }
    var editingBookmark by remember { mutableStateOf<BookmarkedPuzzle?>(null) }

    Scaffold(
        containerColor = colors.bgCanvas,
        snackbarHost = { SnackbarHost(snackbarHostState) },
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .safeDrawingPadding()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = 720.dp),
            ) {
                // Header
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    IconButton(onClick = onNavigateBack) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                            contentDescription = "返回大厅",
                            tint = colors.inkPrimary,
                        )
                    }
                    Text(
                        text = "对局档案",
                        style = MaterialTheme.typography.titleLarge,
                        color = colors.inkPrimary,
                    )
                }

                PrimaryTabRow(
                    selectedTabIndex = selectedTab,
                    containerColor = colors.bgCanvas,
                ) {
                    Tab(
                        selected = selectedTab == 0,
                        onClick = { selectedTab = 0 },
                        text = { Text("收藏夹 (${uiState.bookmarks.size})") },
                    )
                    Tab(
                        selected = selectedTab == 1,
                        onClick = { selectedTab = 1 },
                        text = { Text("历史记录 (${uiState.history.size})") },
                    )
                }

                if (selectedTab == 0) {
                    BookmarksTabContent(
                        bookmarks = uiState.bookmarks,
                        onEditNote = { editingBookmark = it },
                        onRemove = { bm ->
                            viewModel.removeBookmark(bm)
                            scope.launch {
                                val res = snackbarHostState.showSnackbar(
                                    message = "已取消收藏 #${bm.seed}",
                                    actionLabel = "撤销",
                                    duration = SnackbarDuration.Short,
                                )
                                if (res == SnackbarResult.ActionPerformed) {
                                    viewModel.restoreBookmark(bm)
                                }
                            }
                        },
                        onCopySeed = { seed ->
                            SeedShareHelper.copySeed(context, seed)
                            scope.launch { snackbarHostState.showSnackbar("已复制种子 #$seed") }
                        },
                        onShareSeed = { bm ->
                            SeedShareHelper.shareSeed(context, bm.variant, bm.difficulty, bm.seed)
                        },
                        onPlaySeed = { bm ->
                            onLaunchPlay(
                                PlayLaunchIntent(
                                    variant = bm.variant,
                                    difficulty = bm.difficulty,
                                    seed = bm.seed,
                                    resumeSaved = false,
                                ),
                            )
                        },
                    )
                } else {
                    HistoryTabContent(
                        uiState = uiState,
                        onSelectVariant = viewModel::setVariantFilter,
                        onSelectStatus = viewModel::setStatusFilter,
                        onResetFilters = viewModel::resetFilters,
                        onToggleBookmark = { match ->
                            viewModel.toggleBookmark(match.variant, match.difficulty, match.seed)
                        },
                        onCopySeed = { seed ->
                            SeedShareHelper.copySeed(context, seed)
                            scope.launch { snackbarHostState.showSnackbar("已复制种子 #$seed") }
                        },
                        onReplay = { match ->
                            onLaunchPlay(
                                PlayLaunchIntent(
                                    variant = match.variant,
                                    difficulty = match.difficulty,
                                    seed = match.seed,
                                    resumeSaved = false,
                                ),
                            )
                        },
                    )
                }
            }
        }
    }

    val editing = editingBookmark
    if (editing != null) {
        BookmarkNoteBottomSheet(
            bookmark = editing,
            onSave = { note -> viewModel.updateBookmarkNote(editing.key, note) },
            onDismiss = { editingBookmark = null },
        )
    }
}

@Composable
private fun BookmarksTabContent(
    bookmarks: List<BookmarkedPuzzle>,
    onEditNote: (BookmarkedPuzzle) -> Unit,
    onRemove: (BookmarkedPuzzle) -> Unit,
    onCopySeed: (Long) -> Unit,
    onShareSeed: (BookmarkedPuzzle) -> Unit,
    onPlaySeed: (BookmarkedPuzzle) -> Unit,
) {
    val colors = LocalPaperInkColors.current

    if (bookmarks.isEmpty()) {
        EmptyArchiveCard(
            title = "还没有收藏的题目",
            description = "在对局顶栏、通关结算或历史记录中点一下星标，就能把好题收进这里随时重刷。",
        )
        return
    }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        items(bookmarks, key = { it.key }) { item ->
            val shape = RoundedCornerShape(16.dp)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(shape)
                    .background(colors.bgSurface)
                    .border(1.dp, colors.borderSubtle, shape)
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    VariantArtwork(variant = item.variant, size = 34.dp)
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Text(
                                text = VariantMetaCatalog.meta(item.variant).name,
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.inkPrimary,
                            )
                            NineGridBadge(text = VariantMetaCatalog.difficultyLabel(item.difficulty))
                            val bestSeconds = item.bestSeconds
                            if (bestSeconds != null) {
                                NineGridBadge(
                                    text = "最佳 ${DailySeed.formatClock(bestSeconds)}",
                                    tone = BadgeTone.Jade,
                                )
                            }
                        }
                        Text("#${item.seed}", style = MonoTabularStyle, color = colors.inkMuted)
                    }
                    IconButton(onClick = { onRemove(item) }) {
                        Icon(
                            imageVector = Icons.Rounded.DeleteOutline,
                            contentDescription = "取消收藏",
                            tint = colors.inkMuted,
                        )
                    }
                }

                // Editable note strip
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(colors.bgSurfaceAlt)
                        .clickable { onEditNote(item) }
                        .padding(horizontal = 12.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Edit,
                        contentDescription = null,
                        tint = colors.inkMuted,
                        modifier = Modifier.size(14.dp),
                    )
                    Text(
                        text = item.note.ifBlank { "添加一句话备注…" },
                        style = MaterialTheme.typography.bodySmall,
                        color = if (item.note.isBlank()) colors.inkMuted else colors.inkPrimary,
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    IconButton(onClick = { onCopySeed(item.seed) }) {
                        Icon(Icons.Rounded.ContentCopy, contentDescription = "复制种子", tint = colors.inkSecondary)
                    }
                    IconButton(onClick = { onShareSeed(item) }) {
                        Icon(Icons.Rounded.Share, contentDescription = "分享种子", tint = colors.inkSecondary)
                    }
                    Spacer(Modifier.weight(1f))
                    Button(onClick = { onPlaySeed(item) }) {
                        Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(4.dp))
                        Text("开始挑战")
                    }
                }
            }
        }
    }
}

@Composable
private fun HistoryTabContent(
    uiState: ArchiveUiState,
    onSelectVariant: (dev.ninegrid.sudoku.core.model.VariantKind?) -> Unit,
    onSelectStatus: (ArchiveStatusFilter) -> Unit,
    onResetFilters: () -> Unit,
    onToggleBookmark: (MatchRecord) -> Unit,
    onCopySeed: (Long) -> Unit,
    onReplay: (MatchRecord) -> Unit,
) {
    val colors = LocalPaperInkColors.current

    Column(modifier = Modifier.fillMaxSize()) {
        // Variant filter strip
        LazyRow(
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            item {
                FilterChip(
                    selected = uiState.variantFilter == null,
                    onClick = { onSelectVariant(null) },
                    label = { Text("全部玩法") },
                )
            }
            items(VariantMetaCatalog.variants, key = { it.kind.name }) { meta ->
                FilterChip(
                    selected = uiState.variantFilter == meta.kind,
                    onClick = { onSelectVariant(meta.kind) },
                    label = { Text(meta.shortName) },
                )
            }
        }

        // Status filter strip
        LazyRow(
            contentPadding = PaddingValues(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(ArchiveStatusFilter.entries, key = { it.name }) { status ->
                FilterChip(
                    selected = uiState.statusFilter == status,
                    onClick = { onSelectStatus(status) },
                    label = { Text(status.label) },
                )
            }
        }

        if (uiState.filteredHistory.isEmpty()) {
            EmptyArchiveCard(
                title = if (uiState.hasActiveFilter) "当前筛选下没有对局记录" else "还没有历史对局",
                description = if (uiState.hasActiveFilter) {
                    "换个玩法或状态条件看看，或重置全部筛选。"
                } else {
                    "通关后的对局以及中途放弃的有进度对局，都会自动归档在这里（最多保留近 100 条）。"
                },
                actionLabel = if (uiState.hasActiveFilter) "重置筛选" else null,
                onAction = onResetFilters,
            )
            return
        }

        LazyColumn(
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            items(uiState.filteredHistory, key = { it.id }) { match ->
                val shape = RoundedCornerShape(14.dp)
                val starred = BookmarkedPuzzle.keyOf(match.variant, match.difficulty, match.seed) in uiState.bookmarkedKeys

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(shape)
                        .background(colors.bgSurface)
                        .border(1.dp, colors.borderSubtle, shape)
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        VariantArtwork(variant = match.variant, size = 30.dp)
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Text(
                                    text = VariantMetaCatalog.meta(match.variant).name,
                                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.inkPrimary,
                                )
                                NineGridBadge(text = VariantMetaCatalog.difficultyLabel(match.difficulty))
                                if (match.isDaily) NineGridBadge(text = "每日", tone = BadgeTone.Gold)
                                if (match.outcome == MatchOutcome.Won) {
                                    NineGridBadge(text = "已通关", tone = BadgeTone.Jade)
                                } else {
                                    NineGridBadge(
                                        text = "未完成 ${match.progressPct ?: 0}%",
                                        tone = BadgeTone.Muted,
                                    )
                                }
                            }
                            Text(
                                text = "#${match.seed} · 用时 ${DailySeed.formatClock(match.seconds)} · 失误 ${match.mistakes} · 提示 ${match.hintsUsed} · ${DailySeed.formatShortDate(match.date)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.inkSecondary,
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.End,
                    ) {
                        IconButton(onClick = { onToggleBookmark(match) }) {
                            Icon(
                                imageVector = if (starred) Icons.Rounded.Star else Icons.Outlined.StarBorder,
                                contentDescription = if (starred) "取消收藏" else "收藏此题",
                                tint = if (starred) colors.accentGold else colors.inkSecondary,
                            )
                        }
                        IconButton(onClick = { onCopySeed(match.seed) }) {
                            Icon(Icons.Rounded.ContentCopy, contentDescription = "复制种子", tint = colors.inkSecondary)
                        }
                        OutlinedButton(onClick = { onReplay(match) }) {
                            Icon(Icons.Rounded.Replay, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.size(4.dp))
                            Text("重玩")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EmptyArchiveCard(
    title: String,
    description: String,
    actionLabel: String? = null,
    onAction: () -> Unit = {},
) {
    val colors = LocalPaperInkColors.current

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(24.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(colors.bgSurface)
            .border(1.dp, colors.borderSubtle, RoundedCornerShape(16.dp))
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(
            imageVector = Icons.Rounded.History,
            contentDescription = null,
            tint = colors.inkMuted,
            modifier = Modifier.size(30.dp),
        )
        Text(title, style = MaterialTheme.typography.titleMedium, color = colors.inkPrimary)
        Text(description, style = MaterialTheme.typography.bodySmall, color = colors.inkSecondary)
        if (actionLabel != null) {
            Spacer(Modifier.height(4.dp))
            OutlinedButton(onClick = onAction) {
                Text(actionLabel)
            }
        }
    }
}
