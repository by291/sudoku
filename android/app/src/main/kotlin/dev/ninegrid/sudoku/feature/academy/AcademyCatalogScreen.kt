package dev.ninegrid.sudoku.feature.academy

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.ninegrid.sudoku.core.model.ACADEMY_LESSON_COUNT
import dev.ninegrid.sudoku.core.model.LessonTier
import dev.ninegrid.sudoku.core.model.TechniqueLesson
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.components.BadgeTone
import dev.ninegrid.sudoku.core.ui.components.NineGridBadge
import dev.ninegrid.sudoku.core.ui.components.NineGridEmptyState
import dev.ninegrid.sudoku.core.ui.components.NineGridFilterPill
import dev.ninegrid.sudoku.core.ui.components.NineGridSubpageScaffold
import dev.ninegrid.sudoku.core.ui.icons.NineGridIcons
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle

/**
 * Editorial Paper & Ink Techniques Academy catalog (mirrors Web `AcademyHubView`).
 *
 * Uses [NineGridSubpageScaffold], [NineGridFilterPill], and airy hairline-divided table-of-contents
 * rows so the 23-lesson curriculum stays effortless to scan while handling error/empty states cleanly.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AcademyCatalogScreen(
    onNavigateBack: () -> Unit,
    onOpenLesson: (String) -> Unit,
    modifier: Modifier = Modifier,
    viewModel: AcademyCatalogViewModel = hiltViewModel()
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current
    val scrollBehavior = TopAppBarDefaults.pinnedScrollBehavior()
    val progress = (uiState.completedLessonIds.size.toFloat() / ACADEMY_LESSON_COUNT).coerceIn(0f, 1f)

    NineGridSubpageScaffold(
        title = "技巧学院",
        onBack = onNavigateBack,
        modifier = modifier,
        scrollBehavior = scrollBehavior,
        actions = {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier =
                    Modifier
                        .padding(end = 16.dp)
                        .semantics(mergeDescendants = true) {
                            contentDescription = "已掌握 ${uiState.completedLessonIds.size} 门，共 $ACADEMY_LESSON_COUNT 门"
                        }
            ) {
                Text(
                    text = "${uiState.completedLessonIds.size} / $ACADEMY_LESSON_COUNT",
                    style = MonoTabularStyle.copy(fontSize = 12.sp),
                    color = colors.inkSecondary,
                    modifier = Modifier.clearAndSetSemantics {}
                )
                Box(
                    modifier =
                        Modifier
                            .width(44.dp)
                            .height(4.dp)
                            .clip(RoundedCornerShape(999.dp))
                            .background(colors.bgSurfaceAlt)
                ) {
                    Box(
                        modifier =
                            Modifier
                                .fillMaxWidth(progress)
                                .height(4.dp)
                                .clip(RoundedCornerShape(999.dp))
                                .background(colors.accentJade)
                    )
                }
            }
        }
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
                // Quiet ink-pill tier filter strip with 48dp accessible hit targets
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 20.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    item(key = "tier_all") {
                        NineGridFilterPill(
                            label = "全部",
                            selected = uiState.selectedTier == null,
                            onClick = { viewModel.selectTier(null) }
                        )
                    }
                    items(LessonTier.entries, key = { it.name }) { tier ->
                        NineGridFilterPill(
                            label = tier.shortLabel,
                            selected = uiState.selectedTier == tier,
                            onClick = { viewModel.selectTier(tier) }
                        )
                    }
                }

                when {
                    uiState.loading -> {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator(color = colors.accentPrimary)
                        }
                    }

                    uiState.errorMessage != null -> {
                        NineGridEmptyState(
                            icon = painterResource(NineGridIcons.ErrorOutline),
                            title = "无法加载课程目录",
                            subtitle = uiState.errorMessage ?: "请检查课程资源后重试",
                            actionLabel = "重新加载",
                            onAction = viewModel::retry,
                            modifier = Modifier.padding(20.dp)
                        )
                    }

                    uiState.allLessons.isEmpty() -> {
                        NineGridEmptyState(
                            icon = painterResource(NineGridIcons.Lightbulb),
                            title = "暂无可用课程",
                            subtitle = "未能读取到技巧课程内容，请重试加载。",
                            actionLabel = "重新加载",
                            onAction = viewModel::retry,
                            modifier = Modifier.padding(20.dp)
                        )
                    }

                    uiState.filteredLessons.isEmpty() -> {
                        NineGridEmptyState(
                            icon = painterResource(NineGridIcons.Lightbulb),
                            title = "当前分类暂无课程",
                            subtitle = "切换其他阶梯分类查看全部 23 门数独技巧课程。",
                            actionLabel = if (uiState.selectedTier != null) "查看全部" else null,
                            onAction = { viewModel.selectTier(null) },
                            modifier = Modifier.padding(20.dp)
                        )
                    }

                    else -> {
                        val grouped =
                            remember(uiState.filteredLessons) {
                                LessonTier.entries.mapNotNull { tier ->
                                    val inTier = uiState.filteredLessons.filter { it.tier == tier }
                                    if (inTier.isEmpty()) null else tier to inTier
                                }
                            }

                        LazyColumn(
                            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 36.dp)
                        ) {
                            grouped.forEachIndexed { groupIdx, (tier, lessons) ->
                                item(key = "header_${tier.name}") {
                                    Row(
                                        modifier =
                                            Modifier
                                                .fillMaxWidth()
                                                .padding(
                                                    top = if (groupIdx == 0) 6.dp else 28.dp,
                                                    bottom = 10.dp
                                                ),
                                        verticalAlignment = Alignment.Bottom,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text(
                                            text = tier.label,
                                            style =
                                                MaterialTheme.typography.titleMedium.copy(
                                                    fontWeight = FontWeight.Bold
                                                ),
                                            color = colors.inkPrimary,
                                            modifier = Modifier.alignByBaseline()
                                        )
                                        Text(
                                            text = tier.subtitle,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = colors.inkMuted,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.alignByBaseline()
                                        )
                                    }
                                }

                                itemsIndexed(lessons, key = { _, lesson -> lesson.id }) { index, lesson ->
                                    LessonIndexRow(
                                        lesson = lesson,
                                        mastered = lesson.id in uiState.completedLessonIds,
                                        showBottomDivider = index < lessons.lastIndex,
                                        onClick = { onOpenLesson(lesson.id) }
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Airy hairline-divided lesson index row matching the editorial aesthetic of `HomeScreen`.
 */
@Composable
private fun LessonIndexRow(
    lesson: TechniqueLesson,
    mastered: Boolean,
    showBottomDivider: Boolean,
    onClick: () -> Unit
) {
    val colors = LocalPaperInkColors.current

    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = 56.dp)
                    .semantics(mergeDescendants = true) {}
                    .clickable(role = Role.Button, onClick = onClick)
                    .padding(vertical = 15.dp, horizontal = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "%02d".format(lesson.order),
                style =
                    MonoTabularStyle.copy(
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold
                    ),
                color = if (mastered) colors.accentJade else colors.inkMuted,
                modifier = Modifier.width(26.dp)
            )

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                Text(
                    text = lesson.name,
                    style =
                        MaterialTheme.typography.titleSmall.copy(
                            fontSize = 15.5.sp,
                            fontWeight = FontWeight.SemiBold
                        ),
                    color = colors.inkPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = lesson.englishName,
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.inkMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            if (lesson.variant != VariantKind.Classic) {
                NineGridBadge(
                    text = VariantMetaCatalog.meta(lesson.variant).shortName,
                    tone = BadgeTone.Gold
                )
            }

            if (mastered) {
                Icon(
                    imageVector = Icons.Rounded.CheckCircle,
                    contentDescription = "已掌握",
                    tint = colors.accentJade,
                    modifier = Modifier.size(18.dp)
                )
            } else {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                    contentDescription = null,
                    tint = colors.inkMuted.copy(alpha = 0.7f),
                    modifier = Modifier.size(18.dp)
                )
            }
        }

        if (showBottomDivider) {
            HorizontalDivider(
                thickness = 1.dp,
                color = colors.borderSubtle,
                modifier = Modifier.padding(start = 38.dp)
            )
        }
    }
}
