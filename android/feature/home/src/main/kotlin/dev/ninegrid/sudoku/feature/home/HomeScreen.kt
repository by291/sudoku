package dev.ninegrid.sudoku.feature.home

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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoStories
import androidx.compose.material.icons.rounded.BookmarkBorder
import androidx.compose.material.icons.rounded.CalendarToday
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.ninegrid.sudoku.core.model.ACADEMY_LESSON_COUNT
import dev.ninegrid.sudoku.core.model.BoardGeometry
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMeta
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.board.SudokuBoard
import dev.ninegrid.sudoku.core.ui.components.BadgeTone
import dev.ninegrid.sudoku.core.ui.components.NineGridBadge
import dev.ninegrid.sudoku.core.ui.components.VariantArtwork
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle
import dev.ninegrid.sudoku.feature.home.components.LaunchConfigBottomSheet
import dev.ninegrid.sudoku.feature.home.components.PreferencesBottomSheet

/**
 * Game-style Hub-and-Spoke Home Screen (intentionally free of any bottom navigation bar).
 *
 * Presents:
 * 1. Editorial header with settings trigger;
 * 2. Conditional "继续上次对局" resume hero banner;
 * 3. Today's Daily Challenge focal card (disabled with completed seal once solved, matching Web);
 * 4. Horizontal 5-variant tactile gallery with live read-only `SudokuBoard` previews;
 * 5. Direct hub shortcuts into Techniques Academy, Match Archive, and Personal Records.
 */
@Composable
fun HomeScreen(
    onLaunchPlay: (PlayLaunchIntent) -> Unit,
    onOpenAcademy: () -> Unit,
    onOpenArchive: (initialTabIndex: Int) -> Unit,
    onOpenRecords: () -> Unit,
    viewModel: HomeViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current

    var launchSheetVariant by remember { mutableStateOf<VariantKind?>(null) }
    var showPreferences by remember { mutableStateOf(false) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bgCanvas)
            .safeDrawingPadding(),
        contentAlignment = Alignment.TopCenter,
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .widthIn(max = 720.dp)
                .verticalScroll(rememberScrollState())
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            // Editorial header
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 20.dp, end = 12.dp, top = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Column {
                    Text(
                        text = "NineGrid",
                        style = MaterialTheme.typography.displaySmall,
                        color = colors.inkPrimary,
                    )
                    Text(
                        text = "九宫纸墨 · 离线多变体数独",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.inkSecondary,
                    )
                }

                IconButton(onClick = { showPreferences = true }) {
                    Icon(
                        imageVector = Icons.Rounded.Settings,
                        contentDescription = "偏好设置",
                        tint = colors.inkPrimary,
                    )
                }
            }

            // Conditional Resume Active Game Banner
            val primary = uiState.primarySession
            if (primary != null) {
                ResumeSessionCard(
                    session = primary,
                    onClick = {
                        onLaunchPlay(
                            PlayLaunchIntent(
                                variant = primary.puzzle.variant,
                                difficulty = primary.puzzle.difficulty,
                                seed = if (primary.isDaily) primary.puzzle.seed else null,
                                isDaily = primary.isDaily,
                                resumeSaved = true,
                            ),
                        )
                    },
                    modifier = Modifier.padding(horizontal = 20.dp),
                )
            }

            // Today's Daily Challenge Hero Card
            DailyChallengeCard(
                uiState = uiState,
                onStartDaily = {
                    onLaunchPlay(
                        PlayLaunchIntent(
                            variant = uiState.todayInfo.variant,
                            difficulty = uiState.todayInfo.difficulty,
                            seed = uiState.todayInfo.seed,
                            isDaily = true,
                            resumeSaved = uiState.hasDailyInProgress,
                        ),
                    )
                },
                onOpenArchiveForReplay = { onOpenArchive(1) },
                modifier = Modifier.padding(horizontal = 20.dp),
            )

            // 5-Variant Horizontal Gallery
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = "自由开局 · 五大变体",
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.inkPrimary,
                    )
                    Text(
                        text = "点选变体设定难度",
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.inkMuted,
                    )
                }

                LazyRow(
                    contentPadding = PaddingValues(horizontal = 20.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(VariantMetaCatalog.variants, key = { it.kind.name }) { meta ->
                        val hasSaved = uiState.sessionsByVariant.containsKey(meta.kind)
                        VariantGalleryCard(
                            meta = meta,
                            hasSavedProgress = hasSaved,
                            onClick = { launchSheetVariant = meta.kind },
                        )
                    }
                }
            }

            // Secondary Hub Destinations (Academy, Archive, Records)
            Column(
                modifier = Modifier.padding(horizontal = 20.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    text = "研习与档案",
                    style = MaterialTheme.typography.titleMedium,
                    color = colors.inkPrimary,
                )

                HubShortcutCard(
                    icon = Icons.Rounded.AutoStories,
                    title = "技巧学院",
                    subtitle = "已掌握 ${uiState.masteredLessonCount} / $ACADEMY_LESSON_COUNT 课 · 全变体互动推演",
                    badgeText = "${(uiState.masteredLessonCount * 100) / ACADEMY_LESSON_COUNT}%",
                    badgeTone = BadgeTone.Jade,
                    onClick = onOpenAcademy,
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    HubCompactTile(
                        icon = Icons.Rounded.BookmarkBorder,
                        title = "对局档案",
                        caption = "收藏 ${uiState.bookmarkCount} · 历史 ${uiState.historyCount}",
                        onClick = { onOpenArchive(0) },
                        modifier = Modifier.weight(1f),
                    )

                    HubCompactTile(
                        icon = Icons.Rounded.EmojiEvents,
                        title = "个人记录",
                        caption = "征服 ${uiState.conqueredSlotCount}/20" +
                            (uiState.fastestSeconds?.let { " · ${DailySeed.formatClock(it)}" } ?: ""),
                        onClick = onOpenRecords,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
    }

    val activeVariant = launchSheetVariant
    if (activeVariant != null) {
        LaunchConfigBottomSheet(
            variant = activeVariant,
            savedSession = uiState.sessionsByVariant[activeVariant],
            statsByKey = uiState.statsByKey,
            validateCustomSeed = viewModel::validateCustomSeed,
            onLaunch = onLaunchPlay,
            onDismiss = { launchSheetVariant = null },
        )
    }

    if (showPreferences) {
        PreferencesBottomSheet(
            preferences = uiState.preferences,
            onSetThemeMode = viewModel::setThemeMode,
            onSetHapticsEnabled = viewModel::setHapticsEnabled,
            onSetKeepScreenOn = viewModel::setKeepScreenOn,
            onSetConflictHighlightEnabled = viewModel::setConflictHighlightEnabled,
            onSetDigitLockEnabled = viewModel::setDigitLockEnabled,
            onDismiss = { showPreferences = false },
        )
    }
}

@Composable
private fun ResumeSessionCard(
    session: SavedSession,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalPaperInkColors.current
    val shape = RoundedCornerShape(16.dp)
    val meta = VariantMetaCatalog.meta(session.puzzle.variant)
    val progressPct = BoardGeometry.computeProgressPct(session.puzzle.givens, session.values)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.accentPrimary)
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        VariantArtwork(variant = session.puzzle.variant, size = 36.dp)

        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(
                text = if (session.isDaily) "继续今日每日挑战" else "继续上次对局",
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                color = MaterialTheme.colorScheme.onPrimary,
            )
            Text(
                text = "${meta.name} · ${VariantMetaCatalog.difficultyLabel(session.puzzle.difficulty)} · 进度 $progressPct% · ${DailySeed.formatClock(session.elapsedSeconds)}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.85f),
            )
        }

        Icon(
            imageVector = Icons.Rounded.PlayArrow,
            contentDescription = "继续",
            tint = MaterialTheme.colorScheme.onPrimary,
            modifier = Modifier.size(26.dp),
        )
    }
}

@Composable
private fun DailyChallengeCard(
    uiState: HomeUiState,
    onStartDaily: () -> Unit,
    onOpenArchiveForReplay: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalPaperInkColors.current
    val info = uiState.todayInfo
    val meta = VariantMetaCatalog.meta(info.variant)
    val shape = RoundedCornerShape(18.dp)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.bgSurface)
            .border(1.25.dp, colors.accentGold.copy(alpha = 0.45f), shape)
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.CalendarToday,
                    contentDescription = null,
                    tint = colors.accentGold,
                    modifier = Modifier.size(16.dp),
                )
                Text(
                    text = "今日每日挑战 · ${DailySeed.formatShortDate(info.date)}",
                    style = MaterialTheme.typography.labelLarge,
                    color = colors.accentGold,
                )
            }

            if (uiState.dailyCompleted) {
                NineGridBadge(text = "今日已完成", tone = BadgeTone.Jade)
            } else {
                NineGridBadge(text = VariantMetaCatalog.difficultyLabel(info.difficulty), tone = BadgeTone.Gold)
            }
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            VariantArtwork(variant = info.variant, size = 38.dp)
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(meta.name, style = MaterialTheme.typography.titleLarge, color = colors.inkPrimary)
                Text(meta.shortRule, style = MaterialTheme.typography.bodySmall, color = colors.inkSecondary)
            }
        }

        if (uiState.dailyCompleted) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.CheckCircle,
                        contentDescription = null,
                        tint = colors.accentJade,
                        modifier = Modifier.size(18.dp),
                    )
                    Text(
                        text = "印章已盖下 · 可在历史记录中重玩",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.inkSecondary,
                    )
                }
                Text(
                    text = "去档案 →",
                    style = MaterialTheme.typography.labelMedium,
                    color = colors.accentPrimary,
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .clickable(onClick = onOpenArchiveForReplay)
                        .padding(horizontal = 6.dp, vertical = 4.dp),
                )
            }
        } else {
            Button(
                onClick = onStartDaily,
                colors = ButtonDefaults.buttonColors(
                    containerColor = colors.accentGold,
                    contentColor = MaterialTheme.colorScheme.onSecondary,
                ),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = if (uiState.hasDailyInProgress) "继续今日挑战" else "开始今日挑战",
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }
    }
}

@Composable
private fun VariantGalleryCard(
    meta: VariantMeta,
    hasSavedProgress: Boolean,
    onClick: () -> Unit,
) {
    val colors = LocalPaperInkColors.current
    val shape = RoundedCornerShape(16.dp)

    Column(
        modifier = Modifier
            .width(172.dp)
            .clip(shape)
            .background(colors.bgSurface)
            .border(1.dp, colors.borderSubtle, shape)
            .clickable(onClick = onClick)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        SudokuBoard(
            variant = meta.kind,
            givens = VariantMetaCatalog.SAMPLE_CLASSIC_BOARD,
            values = VariantMetaCatalog.SAMPLE_CLASSIC_BOARD,
            regions = if (meta.kind == VariantKind.Jigsaw) VariantMetaCatalog.PREVIEW_JIGSAW_REGIONS else null,
            cages = if (meta.kind == VariantKind.Killer) VariantMetaCatalog.PREVIEW_KILLER_CAGES else emptyList(),
            readOnly = true,
            modifier = Modifier.fillMaxWidth(),
        )

        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = meta.name,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.inkPrimary,
                )
                if (hasSavedProgress) {
                    NineGridBadge(text = "进行中", tone = BadgeTone.Primary)
                }
            }
            Text(
                text = meta.shortRule,
                style = MaterialTheme.typography.bodySmall,
                color = colors.inkSecondary,
                maxLines = 2,
            )
        }
    }
}

@Composable
private fun HubShortcutCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    badgeText: String,
    badgeTone: BadgeTone,
    onClick: () -> Unit,
) {
    val colors = LocalPaperInkColors.current
    val shape = RoundedCornerShape(16.dp)

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.bgSurface)
            .border(1.dp, colors.borderSubtle, shape)
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(icon, contentDescription = null, tint = colors.accentJade, modifier = Modifier.size(24.dp))

        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold), color = colors.inkPrimary)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = colors.inkSecondary)
        }

        NineGridBadge(text = badgeText, tone = badgeTone)
    }
}

@Composable
private fun HubCompactTile(
    icon: ImageVector,
    title: String,
    caption: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalPaperInkColors.current
    val shape = RoundedCornerShape(16.dp)

    Column(
        modifier = modifier
            .clip(shape)
            .background(colors.bgSurface)
            .border(1.dp, colors.borderSubtle, shape)
            .clickable(onClick = onClick)
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Icon(icon, contentDescription = null, tint = colors.accentPrimary, modifier = Modifier.size(22.dp))
        Text(title, style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold), color = colors.inkPrimary)
        Text(caption, style = MaterialTheme.typography.bodySmall, color = colors.inkSecondary, maxLines = 1)
    }
}
