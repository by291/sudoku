package dev.ninegrid.sudoku.feature.archive

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.ninegrid.sudoku.core.model.BookmarkedPuzzle
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.MatchRecord
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.components.BadgeTone
import dev.ninegrid.sudoku.core.ui.components.NineGridBadge
import dev.ninegrid.sudoku.core.ui.components.SeedShareHelper
import dev.ninegrid.sudoku.core.ui.components.VariantArtwork
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle
import dev.ninegrid.sudoku.feature.archive.components.BookmarkNoteBottomSheet
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlinx.coroutines.launch

private val SHORT_DATETIME_FMT: DateTimeFormatter = DateTimeFormatter.ofPattern("MM.dd HH:mm")
private val FULL_DATETIME_FMT: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyy.MM.dd HH:mm")

/** Formats an epoch millisecond timestamp into a concise local date-time label (`12.26 20:55`). */
private fun formatArchiveTimestamp(epochMillis: Long): String {
    if (epochMillis <= 0L) return ""
    val zone = ZoneId.systemDefault()
    val dt = Instant.ofEpochMilli(epochMillis).atZone(zone)
    val nowYear = Instant.now().atZone(zone).year
    return if (dt.year == nowYear) {
        dt.format(SHORT_DATETIME_FMT)
    } else {
        dt.format(FULL_DATETIME_FMT)
    }
}

/**
 * Full-screen Match Archive destination (`收藏夹` + single-row filterable `历史记录`).
 *
 * Keeps bookmarks rich with collection timestamp & personal best status, and eliminates
 * double-stacked filter bars and run-on metadata strings in match history.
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
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = 720.dp),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    IconButton(onClick = onNavigateBack) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                            contentDescription = "返回首页",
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
            val savedTime = remember(item.createdAt) { formatArchiveTimestamp(item.createdAt) }
            val bestSeconds = item.bestSeconds

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(shape)
                    .background(colors.bgSurface)
                    .border(1.dp, colors.borderSubtle, shape)
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                // Header: variant artwork + name/difficulty + saved timestamp + remove icon
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    VariantArtwork(variant = item.variant, size = 36.dp)

                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(3.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Text(
                                text = VariantMetaCatalog.meta(item.variant).name,
                                style = MaterialTheme.typography.titleSmall.copy(
                                    fontSize = 15.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                ),
                                color = colors.inkPrimary,
                            )
                            NineGridBadge(text = VariantMetaCatalog.difficultyLabel(item.difficulty))
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            if (savedTime.isNotEmpty()) {
                                Text(
                                    text = "收藏于 $savedTime",
                                    style = MonoTabularStyle.copy(fontSize = 11.5.sp),
                                    color = colors.inkMuted,
                                )
                            }
                            Text(
                                text = if (bestSeconds != null) {
                                    "· 最佳 ${DailySeed.formatClock(bestSeconds)}"
                                } else {
                                    "· 尚未通关"
                                },
                                style = MonoTabularStyle.copy(
                                    fontSize = 11.5.sp,
                                    fontWeight = if (bestSeconds != null) FontWeight.SemiBold else FontWeight.Normal,
                                ),
                                color = if (bestSeconds != null) colors.accentJade else colors.inkMuted,
                            )
                        }
                    }

                    IconButton(
                        onClick = { onRemove(item) },
                        modifier = Modifier.size(36.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.DeleteOutline,
                            contentDescription = "取消收藏",
                            tint = colors.inkMuted,
                            modifier = Modifier.size(20.dp),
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
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                // Footer: tappable seed + share on left, crisp ink-black Play CTA on right
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .clickable { onCopySeed(item.seed) }
                            .padding(horizontal = 6.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Text(
                            text = "#${item.seed}",
                            style = MonoTabularStyle.copy(fontSize = 12.sp),
                            color = colors.inkMuted,
                        )
                        Icon(
                            imageVector = Icons.Rounded.ContentCopy,
                            contentDescription = "复制种子",
                            tint = colors.inkMuted,
                            modifier = Modifier.size(13.dp),
                        )
                    }

                    IconButton(
                        onClick = { onShareSeed(item) },
                        modifier = Modifier.size(34.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Share,
                            contentDescription = "分享种子",
                            tint = colors.inkSecondary,
                            modifier = Modifier.size(18.dp),
                        )
                    }

                    Spacer(Modifier.weight(1f))

                    Button(
                        onClick = { onPlaySeed(item) },
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.inkPrimary,
                            contentColor = colors.bgBoard,
                        ),
                        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                    ) {
                        Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(
                            text = "开始挑战",
                            style = MaterialTheme.typography.labelLarge,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun HistoryTabContent(
    uiState: ArchiveUiState,
    onSelectVariant: (VariantKind?) -> Unit,
    onSelectStatus: (ArchiveStatusFilter) -> Unit,
    onResetFilters: () -> Unit,
    onToggleBookmark: (MatchRecord) -> Unit,
    onCopySeed: (Long) -> Unit,
    onReplay: (MatchRecord) -> Unit,
) {
    val colors = LocalPaperInkColors.current
    var variantMenuExpanded by remember { mutableStateOf(false) }

    Column(modifier = Modifier.fillMaxSize()) {
        // Single unified filter row (variant dropdown pill + status pills) — eliminates "double forehead"
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box {
                val variantSelected = uiState.variantFilter != null
                val dropdownShape = RoundedCornerShape(999.dp)
                Row(
                    modifier = Modifier
                        .clip(dropdownShape)
                        .background(if (variantSelected) colors.inkPrimary else colors.bgSurface)
                        .border(
                            width = 1.dp,
                            color = if (variantSelected) colors.inkPrimary else colors.borderSubtle,
                            shape = dropdownShape,
                        )
                        .clickable { variantMenuExpanded = true }
                        .padding(start = 12.dp, end = 8.dp, top = 6.dp, bottom = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Text(
                        text = uiState.variantFilter?.let { VariantMetaCatalog.meta(it).shortName } ?: "全部玩法",
                        style = MaterialTheme.typography.labelMedium.copy(
                            fontWeight = if (variantSelected) FontWeight.SemiBold else FontWeight.Medium,
                        ),
                        color = if (variantSelected) colors.bgBoard else colors.inkPrimary,
                    )
                    Icon(
                        imageVector = Icons.Rounded.KeyboardArrowDown,
                        contentDescription = "筛选玩法",
                        tint = if (variantSelected) colors.bgBoard else colors.inkMuted,
                        modifier = Modifier.size(16.dp),
                    )
                }

                DropdownMenu(
                    expanded = variantMenuExpanded,
                    onDismissRequest = { variantMenuExpanded = false },
                    containerColor = colors.bgSurface,
                ) {
                    DropdownMenuItem(
                        text = { Text("全部玩法") },
                        onClick = {
                            onSelectVariant(null)
                            variantMenuExpanded = false
                        },
                    )
                    for (meta in VariantMetaCatalog.variants) {
                        DropdownMenuItem(
                            text = { Text(meta.name) },
                            onClick = {
                                onSelectVariant(meta.kind)
                                variantMenuExpanded = false
                            },
                        )
                    }
                }
            }

            Box(
                modifier = Modifier
                    .width(1.dp)
                    .height(16.dp)
                    .background(colors.borderSubtle),
            )

            for (status in ArchiveStatusFilter.entries) {
                val selected = uiState.statusFilter == status
                val pillShape = RoundedCornerShape(999.dp)
                val shortLabel = when (status) {
                    ArchiveStatusFilter.All -> "全部"
                    ArchiveStatusFilter.Won -> "已通关"
                    ArchiveStatusFilter.Abandoned -> "未完成"
                    ArchiveStatusFilter.Daily -> "每日"
                }

                Box(
                    modifier = Modifier
                        .clip(pillShape)
                        .background(if (selected) colors.inkPrimary else colors.bgSurface)
                        .border(
                            width = 1.dp,
                            color = if (selected) colors.inkPrimary else colors.borderSubtle,
                            shape = pillShape,
                        )
                        .clickable { onSelectStatus(status) }
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = shortLabel,
                        style = MaterialTheme.typography.labelMedium.copy(
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                        ),
                        color = if (selected) colors.bgBoard else colors.inkSecondary,
                    )
                }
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
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            items(uiState.filteredHistory, key = { it.id }) { match ->
                val shape = RoundedCornerShape(14.dp)
                val starred = BookmarkedPuzzle.keyOf(match.variant, match.difficulty, match.seed) in uiState.bookmarkedKeys
                val finishedLabel = remember(match.finishedAt, match.date) {
                    if (match.finishedAt > 0L) formatArchiveTimestamp(match.finishedAt) else DailySeed.formatShortDate(match.date)
                }

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(shape)
                        .background(colors.bgSurface)
                        .border(1.dp, colors.borderSubtle, shape)
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    // Row 1: Variant & difficulty on left, prominent outcome + clock on right
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        VariantArtwork(variant = match.variant, size = 32.dp)

                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Text(
                                    text = "${VariantMetaCatalog.meta(match.variant).name} · ${VariantMetaCatalog.difficultyLabel(match.difficulty)}",
                                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.inkPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                if (match.isDaily) {
                                    NineGridBadge(text = "每日", tone = BadgeTone.Gold)
                                }
                            }

                            Text(
                                text = "$finishedLabel  ·  失误 ${match.mistakes}  ·  提示 ${match.hintsUsed}",
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.inkMuted,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }

                        Column(
                            horizontalAlignment = Alignment.End,
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            Text(
                                text = DailySeed.formatClock(match.seconds),
                                style = MonoTabularStyle.copy(
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold,
                                ),
                                color = if (match.outcome == MatchOutcome.Won) colors.accentJade else colors.inkSecondary,
                            )
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(6.dp)
                                        .clip(CircleShape)
                                        .background(
                                            if (match.outcome == MatchOutcome.Won) colors.accentJade else colors.inkMuted,
                                        ),
                                )
                                Text(
                                    text = if (match.outcome == MatchOutcome.Won) {
                                        "已通关"
                                    } else {
                                        "进度 ${match.progressPct ?: 0}%"
                                    },
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (match.outcome == MatchOutcome.Won) colors.accentJade else colors.inkMuted,
                                )
                            }
                        }
                    }

                    HorizontalDivider(thickness = 1.dp, color = colors.borderSubtle)

                    // Row 2: quiet tappable seed on left, bookmark + Replay actions on right
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .clickable { onCopySeed(match.seed) }
                                .padding(horizontal = 4.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Text(
                                text = "#${match.seed}",
                                style = MonoTabularStyle.copy(fontSize = 12.sp),
                                color = colors.inkMuted,
                            )
                            Icon(
                                imageVector = Icons.Rounded.ContentCopy,
                                contentDescription = "复制种子",
                                tint = colors.inkMuted,
                                modifier = Modifier.size(13.dp),
                            )
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            IconButton(
                                onClick = { onToggleBookmark(match) },
                                modifier = Modifier.size(34.dp),
                            ) {
                                Icon(
                                    imageVector = if (starred) Icons.Rounded.Star else Icons.Outlined.StarBorder,
                                    contentDescription = if (starred) "取消收藏" else "收藏此题",
                                    tint = if (starred) colors.accentGold else colors.inkSecondary,
                                    modifier = Modifier.size(20.dp),
                                )
                            }

                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(9.dp))
                                    .background(colors.bgSurfaceAlt)
                                    .border(1.dp, colors.borderSubtle, RoundedCornerShape(9.dp))
                                    .clickable { onReplay(match) }
                                    .padding(horizontal = 12.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Replay,
                                    contentDescription = null,
                                    tint = colors.inkPrimary,
                                    modifier = Modifier.size(14.dp),
                                )
                                Text(
                                    text = "重玩",
                                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.inkPrimary,
                                )
                            }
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
