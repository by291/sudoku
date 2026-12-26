package dev.ninegrid.sudoku.feature.archive.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.rememberVectorPainter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.model.BookmarkedPuzzle
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.MatchRecord
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.components.BadgeTone
import dev.ninegrid.sudoku.core.ui.components.NineGridBadge
import dev.ninegrid.sudoku.core.ui.components.NineGridCard
import dev.ninegrid.sudoku.core.ui.components.NineGridEmptyState
import dev.ninegrid.sudoku.core.ui.components.NineGridFilterPill
import dev.ninegrid.sudoku.core.ui.components.VariantArtwork
import dev.ninegrid.sudoku.core.ui.icons.NineGridIcons
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.feature.archive.ArchiveStatusFilter
import dev.ninegrid.sudoku.feature.archive.ArchiveUiState

/** Filterable 100-entry match history tab with single-row variant dropdown + status filter pills. */
@Composable
internal fun HistoryTabContent(
    uiState: ArchiveUiState,
    formatTimestamp: (Long) -> String,
    onSelectVariant: (VariantKind?) -> Unit,
    onSelectStatus: (ArchiveStatusFilter) -> Unit,
    onResetFilters: () -> Unit,
    onToggleBookmark: (MatchRecord) -> Unit,
    onCopySeed: (Long) -> Unit,
    onReplay: (MatchRecord) -> Unit
) {
    val colors = LocalPaperInkColors.current
    var variantMenuExpanded by remember { mutableStateOf(false) }

    Column(modifier = Modifier.fillMaxSize()) {
        // Single unified filter row (variant dropdown pill + status pills)
        Row(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Box {
                val variantSelected = uiState.variantFilter != null
                val dropdownShape = MaterialTheme.shapes.small

                Box(
                    modifier =
                        Modifier
                            .minimumInteractiveComponentSize()
                            .semantics(mergeDescendants = true) {}
                            .clickable(role = Role.DropdownList) { variantMenuExpanded = true },
                    contentAlignment = Alignment.Center
                ) {
                    Row(
                        modifier =
                            Modifier
                                .heightIn(min = 38.dp)
                                .clip(dropdownShape)
                                .background(if (variantSelected) colors.inkPrimary else colors.bgSurfaceAlt)
                                .border(
                                    width = 1.dp,
                                    color = if (variantSelected) colors.inkPrimary else colors.borderSubtle,
                                    shape = dropdownShape
                                ).padding(start = 12.dp, end = 8.dp, top = 8.dp, bottom = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        Text(
                            text = uiState.variantFilter?.let { VariantMetaCatalog.meta(it).shortName } ?: "全部玩法",
                            style = MaterialTheme.typography.labelLarge,
                            color = if (variantSelected) colors.onInkPrimary else colors.inkPrimary
                        )
                        Icon(
                            imageVector = Icons.Rounded.KeyboardArrowDown,
                            contentDescription = "筛选玩法",
                            tint = if (variantSelected) colors.onInkPrimary else colors.inkMuted,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }

                DropdownMenu(
                    expanded = variantMenuExpanded,
                    onDismissRequest = { variantMenuExpanded = false },
                    containerColor = colors.bgSurface
                ) {
                    DropdownMenuItem(
                        text = { Text("全部玩法") },
                        onClick = {
                            onSelectVariant(null)
                            variantMenuExpanded = false
                        }
                    )
                    for (meta in VariantMetaCatalog.variants) {
                        DropdownMenuItem(
                            text = { Text(meta.name) },
                            onClick = {
                                onSelectVariant(meta.kind)
                                variantMenuExpanded = false
                            }
                        )
                    }
                }
            }

            Box(
                modifier =
                    Modifier
                        .width(1.dp)
                        .height(16.dp)
                        .background(colors.borderSubtle)
            )

            for (status in ArchiveStatusFilter.entries) {
                NineGridFilterPill(
                    label = status.shortLabel,
                    selected = uiState.statusFilter == status,
                    role = Role.RadioButton,
                    onClick = { onSelectStatus(status) }
                )
            }
        }

        if (uiState.filteredHistory.isEmpty()) {
            NineGridEmptyState(
                icon = painterResource(NineGridIcons.History),
                title = if (uiState.hasActiveFilter) "当前筛选下没有对局记录" else "还没有历史对局",
                subtitle =
                    if (uiState.hasActiveFilter) {
                        "换个玩法或状态条件看看，或重置全部筛选。"
                    } else {
                        "通关后的对局以及中途放弃的有进度对局，都会自动归档在这里（最多保留近 100 条）。"
                    },
                actionLabel = if (uiState.hasActiveFilter) "重置筛选" else null,
                onAction = if (uiState.hasActiveFilter) onResetFilters else null,
                modifier = Modifier.padding(24.dp)
            )
            return
        }

        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            items(uiState.filteredHistory, key = { it.id }) { match ->
                val starred = BookmarkedPuzzle.keyOf(match.variant, match.difficulty, match.seed) in uiState.bookmarkedKeys
                val finishedLabel =
                    remember(match.finishedAt, match.date) {
                        if (match.finishedAt > 0L) formatTimestamp(match.finishedAt) else DailySeed.formatShortDate(match.date)
                    }

                NineGridCard(
                    shape = MaterialTheme.shapes.medium,
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
                    verticalSpacing = 10.dp
                ) {
                    // Row 1: Variant & difficulty on left, outcome + clock on right
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        VariantArtwork(variant = match.variant, size = 32.dp)

                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = "${VariantMetaCatalog.meta(match.variant).name} · ${VariantMetaCatalog.difficultyLabel(match.difficulty)}",
                                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.inkPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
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
                                overflow = TextOverflow.Ellipsis
                            )
                        }

                        ArchiveStatusMetric(
                            primaryText = DailySeed.formatClock(match.seconds),
                            statusLabel =
                                if (match.outcome == MatchOutcome.Won) {
                                    "已通关"
                                } else {
                                    "进度 ${match.progressPct ?: 0}%"
                                },
                            highlighted = match.outcome == MatchOutcome.Won
                        )
                    }

                    HorizontalDivider(thickness = 1.dp, color = colors.borderSubtle)

                    // Row 2: Tappable seed on left, bookmark + Replay actions on right
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        ArchiveSeedCopyPill(
                            seed = match.seed,
                            onCopySeed = { onCopySeed(match.seed) }
                        )

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            IconButton(onClick = { onToggleBookmark(match) }) {
                                Icon(
                                    painter = if (starred) rememberVectorPainter(Icons.Rounded.Star) else painterResource(NineGridIcons.StarOutline),
                                    contentDescription = if (starred) "取消收藏" else "收藏此题",
                                    tint = if (starred) colors.accentGold else colors.inkSecondary,
                                    modifier = Modifier.size(20.dp)
                                )
                            }

                            ArchiveActionPill(
                                painter = painterResource(NineGridIcons.Replay),
                                label = "重玩",
                                onClick = { onReplay(match) }
                            )
                        }
                    }
                }
            }
        }
    }
}
