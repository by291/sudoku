package dev.ninegrid.sudoku.feature.academy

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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle

/**
 * Editorial Paper & Ink Techniques Academy catalog (mirrors Web `AcademyHubView`).
 *
 * Keeps the 23-lesson curriculum light and effortless to scan by pairing compact tier filter pills
 * with airy hairline-divided table-of-contents rows (order index, Chinese title, English subtitle,
 * optional variant tag, and mastery indicator — reserving prose explanations for Lesson Detail).
 */
@Composable
fun AcademyCatalogScreen(
    onNavigateBack: () -> Unit,
    onOpenLesson: (String) -> Unit,
    modifier: Modifier = Modifier,
    viewModel: AcademyCatalogViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current

    Box(
        modifier =
            modifier
                .fillMaxSize()
                .background(colors.bgCanvas)
                .safeDrawingPadding(),
        contentAlignment = Alignment.TopCenter,
    ) {
        Column(
            modifier =
                Modifier
                    .fillMaxSize()
                    .widthIn(max = 720.dp),
        ) {
            // Minimal header with inline tabular mastery counter & thin progress bar
            Row(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .padding(start = 8.dp, end = 20.dp, top = 8.dp, bottom = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onNavigateBack) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                            contentDescription = "返回首页",
                            tint = colors.inkPrimary,
                        )
                    }
                    Text(
                        text = "技巧学院",
                        style = MaterialTheme.typography.titleLarge,
                        color = colors.inkPrimary,
                    )
                }

                val progress = (uiState.completedLessonIds.size.toFloat() / ACADEMY_LESSON_COUNT).coerceIn(0f, 1f)
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = "${uiState.completedLessonIds.size} / $ACADEMY_LESSON_COUNT",
                        style = MonoTabularStyle.copy(fontSize = 12.sp),
                        color = colors.inkSecondary,
                    )
                    Box(
                        modifier =
                            Modifier
                                .width(44.dp)
                                .height(4.dp)
                                .clip(RoundedCornerShape(999.dp))
                                .background(colors.bgSurfaceAlt),
                    ) {
                        Box(
                            modifier =
                                Modifier
                                    .fillMaxWidth(progress)
                                    .height(4.dp)
                                    .clip(RoundedCornerShape(999.dp))
                                    .background(colors.accentJade),
                        )
                    }
                }
            }

            // Quiet ink-pill tier filter strip (no noisy counts in parentheses)
            LazyRow(
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                item(key = "tier_all") {
                    TierFilterPill(
                        label = "全部",
                        selected = uiState.selectedTier == null,
                        onClick = { viewModel.selectTier(null) },
                    )
                }
                items(LessonTier.entries, key = { it.name }) { tier ->
                    TierFilterPill(
                        label = tier.shortLabel,
                        selected = uiState.selectedTier == tier,
                        onClick = { viewModel.selectTier(tier) },
                    )
                }
            }

            if (uiState.loading) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = colors.accentPrimary)
                }
            } else {
                val grouped =
                    remember(uiState.filteredLessons) {
                        LessonTier.entries.mapNotNull { tier ->
                            val inTier = uiState.filteredLessons.filter { it.tier == tier }
                            if (inTier.isEmpty()) null else tier to inTier
                        }
                    }

                LazyColumn(
                    contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 36.dp),
                ) {
                    grouped.forEachIndexed { groupIdx, (tier, lessons) ->
                        item(key = "header_${tier.name}") {
                            Row(
                                modifier =
                                    Modifier
                                        .fillMaxWidth()
                                        .padding(
                                            top = if (groupIdx == 0) 6.dp else 28.dp,
                                            bottom = 10.dp,
                                        ),
                                verticalAlignment = Alignment.Bottom,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Text(
                                    text = tier.label,
                                    style =
                                        MaterialTheme.typography.titleMedium.copy(
                                            fontWeight = FontWeight.Bold,
                                        ),
                                    color = colors.inkPrimary,
                                    modifier = Modifier.alignByBaseline(),
                                )
                                Text(
                                    text = tier.subtitle,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colors.inkMuted,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.alignByBaseline(),
                                )
                            }
                        }

                        itemsIndexed(lessons, key = { _, lesson -> lesson.id }) { index, lesson ->
                            LessonIndexRow(
                                lesson = lesson,
                                mastered = lesson.id in uiState.completedLessonIds,
                                showBottomDivider = index < lessons.lastIndex,
                                onClick = { onOpenLesson(lesson.id) },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TierFilterPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
) {
    val colors = LocalPaperInkColors.current
    val shape = RoundedCornerShape(999.dp)

    Box(
        modifier =
            Modifier
                .clip(shape)
                .background(if (selected) colors.inkPrimary else colors.bgSurface)
                .border(
                    width = 1.dp,
                    color = if (selected) colors.inkPrimary else colors.borderSubtle,
                    shape = shape,
                ).clickable(onClick = onClick)
                .padding(horizontal = 14.dp, vertical = 7.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style =
                MaterialTheme.typography.labelMedium.copy(
                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                ),
            color = if (selected) colors.bgBoard else colors.inkSecondary,
        )
    }
}

/**
 * Airy hairline-divided lesson index row matching the book-cover aesthetic of `HomeScreen`.
 */
@Composable
private fun LessonIndexRow(
    lesson: TechniqueLesson,
    mastered: Boolean,
    showBottomDivider: Boolean,
    onClick: () -> Unit,
) {
    val colors = LocalPaperInkColors.current

    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .clickable(onClick = onClick)
                    .padding(vertical = 15.dp, horizontal = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = "%02d".format(lesson.order),
                style =
                    MonoTabularStyle.copy(
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                    ),
                color = if (mastered) colors.accentJade else colors.inkMuted,
                modifier = Modifier.width(26.dp),
            )

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(3.dp),
            ) {
                Text(
                    text = lesson.name,
                    style =
                        MaterialTheme.typography.titleSmall.copy(
                            fontSize = 15.5.sp,
                            fontWeight = FontWeight.SemiBold,
                        ),
                    color = colors.inkPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = lesson.englishName,
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.inkMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            if (lesson.variant != VariantKind.Classic) {
                NineGridBadge(
                    text = VariantMetaCatalog.meta(lesson.variant).shortName,
                    tone = BadgeTone.Gold,
                )
            }

            if (mastered) {
                Icon(
                    imageVector = Icons.Rounded.CheckCircle,
                    contentDescription = "已掌握",
                    tint = colors.accentJade,
                    modifier = Modifier.size(18.dp),
                )
            } else {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                    contentDescription = null,
                    tint = colors.inkMuted.copy(alpha = 0.7f),
                    modifier = Modifier.size(18.dp),
                )
            }
        }

        if (showBottomDivider) {
            HorizontalDivider(
                thickness = 1.dp,
                color = colors.borderSubtle,
                modifier = Modifier.padding(start = 38.dp),
            )
        }
    }
}
