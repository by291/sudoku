package dev.ninegrid.sudoku.feature.archive.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.rememberVectorPainter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.model.BookmarkedPuzzle
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.components.NineGridCard
import dev.ninegrid.sudoku.core.ui.components.NineGridEmptyState
import dev.ninegrid.sudoku.core.ui.components.VariantArtwork
import dev.ninegrid.sudoku.core.ui.icons.NineGridIcons
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors

/** Bookmarks tab listing starred puzzles with editable notes, best solve times, and instant replay. */
@Composable
internal fun BookmarksTabContent(
    bookmarks: List<BookmarkedPuzzle>,
    formatTimestamp: (Long) -> String,
    onEditNote: (BookmarkedPuzzle) -> Unit,
    onRemove: (BookmarkedPuzzle) -> Unit,
    onCopySeed: (Long) -> Unit,
    onShareSeed: (BookmarkedPuzzle) -> Unit,
    onPlaySeed: (BookmarkedPuzzle) -> Unit
) {
    val colors = LocalPaperInkColors.current

    if (bookmarks.isEmpty()) {
        NineGridEmptyState(
            icon = painterResource(NineGridIcons.StarOutline),
            title = "还没有收藏的题目",
            subtitle = "在对局顶栏、通关结算或历史记录中点一下星标，就能把好题收进这里随时重刷。",
            modifier = Modifier.padding(24.dp)
        )
        return
    }

    LazyColumn(
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        items(bookmarks, key = { it.key }) { item ->
            val savedTime = remember(item.createdAt) { formatTimestamp(item.createdAt) }
            val bestSeconds = item.bestSeconds

            NineGridCard(
                shape = MaterialTheme.shapes.medium,
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
                verticalSpacing = 10.dp
            ) {
                // Row 1: Variant & timestamp on left, personal-best readout on right
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    VariantArtwork(variant = item.variant, size = 32.dp)

                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        Text(
                            text = "${VariantMetaCatalog.meta(item.variant).name} · ${VariantMetaCatalog.difficultyLabel(item.difficulty)}",
                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                            color = colors.inkPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = if (savedTime.isNotEmpty()) "收藏于 $savedTime" else "已收藏",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.inkMuted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    ArchiveStatusMetric(
                        primaryText = bestSeconds?.let { DailySeed.formatClock(it) } ?: "—",
                        statusLabel = if (bestSeconds != null) "最佳成绩" else "尚未通关",
                        highlighted = bestSeconds != null
                    )
                }

                // Editable note strip (>= 48dp touch height for accessible thumb tapping)
                Row(
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp)
                            .clip(RoundedCornerShape(9.dp))
                            .background(colors.bgSurfaceAlt)
                            .clickable(role = Role.Button, onClickLabel = "编辑题目备注") { onEditNote(item) }
                            .padding(horizontal = 10.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Edit,
                        contentDescription = null,
                        tint = colors.inkMuted,
                        modifier = Modifier.size(13.dp)
                    )
                    Text(
                        text = item.note.ifBlank { "添加一句话备注…" },
                        style = MaterialTheme.typography.bodySmall,
                        color = if (item.note.isBlank()) colors.inkMuted else colors.inkPrimary,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                HorizontalDivider(thickness = 1.dp, color = colors.borderSubtle)

                // Row 2: Tappable #seed on left, Share / Remove / Play actions on right
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    ArchiveSeedCopyPill(
                        seed = item.seed,
                        onCopySeed = { onCopySeed(item.seed) }
                    )

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        IconButton(onClick = { onShareSeed(item) }) {
                            Icon(
                                imageVector = Icons.Rounded.Share,
                                contentDescription = "分享种子",
                                tint = colors.inkSecondary,
                                modifier = Modifier.size(18.dp)
                            )
                        }

                        IconButton(onClick = { onRemove(item) }) {
                            Icon(
                                painter = painterResource(NineGridIcons.DeleteOutline),
                                contentDescription = "取消收藏",
                                tint = colors.inkMuted,
                                modifier = Modifier.size(19.dp)
                            )
                        }

                        ArchiveActionPill(
                            painter = rememberVectorPainter(Icons.Rounded.PlayArrow),
                            label = "挑战",
                            onClick = { onPlaySeed(item) }
                        )
                    }
                }
            }
        }
    }
}
