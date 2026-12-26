package dev.ninegrid.sudoku.feature.academy

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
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
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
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

/**
 * Full-screen Techniques Academy catalog listing all 23 verified lessons grouped by 5 tiers.
 */
@Composable
fun AcademyCatalogScreen(
    onNavigateBack: () -> Unit,
    onOpenLesson: (String) -> Unit,
    viewModel: AcademyCatalogViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current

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
                .widthIn(max = 720.dp),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onNavigateBack) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                            contentDescription = "返回大厅",
                            tint = colors.inkPrimary,
                        )
                    }
                    Text(
                        text = "技巧学院",
                        style = MaterialTheme.typography.titleLarge,
                        color = colors.inkPrimary,
                    )
                }

                NineGridBadge(
                    text = "${uiState.completedLessonIds.size} / $ACADEMY_LESSON_COUNT 课",
                    tone = BadgeTone.Jade,
                    modifier = Modifier.padding(end = 14.dp),
                )
            }

            // Mastery progress bar
            val progress = (uiState.completedLessonIds.size.toFloat() / ACADEMY_LESSON_COUNT).coerceIn(0f, 1f)
            LinearProgressIndicator(
                progress = { progress },
                color = colors.accentJade,
                trackColor = colors.bgSurfaceAlt,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .height(6.dp)
                    .clip(RoundedCornerShape(999.dp)),
            )

            // Tier filter chips
            LazyRow(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                item {
                    FilterChip(
                        selected = uiState.selectedTier == null,
                        onClick = { viewModel.selectTier(null) },
                        label = { Text("全部 ($ACADEMY_LESSON_COUNT)") },
                    )
                }
                items(LessonTier.entries, key = { it.name }) { tier ->
                    val count = uiState.allLessons.count { it.tier == tier }
                    FilterChip(
                        selected = uiState.selectedTier == tier,
                        onClick = { viewModel.selectTier(tier) },
                        label = { Text("${tier.shortLabel} ($count)") },
                    )
                }
            }

            if (uiState.loading) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = colors.accentPrimary)
                }
            } else {
                val grouped = LessonTier.entries.mapNotNull { tier ->
                    val inTier = uiState.filteredLessons.filter { it.tier == tier }
                    if (inTier.isEmpty()) null else tier to inTier
                }

                LazyColumn(
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    for ((tier, lessons) in grouped) {
                        item(key = "header_${tier.name}") {
                            Column(modifier = Modifier.padding(top = 6.dp, bottom = 2.dp)) {
                                Text(
                                    text = tier.label,
                                    style = MaterialTheme.typography.titleMedium,
                                    color = colors.inkPrimary,
                                )
                                Text(
                                    text = tier.subtitle,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.inkSecondary,
                                )
                            }
                        }

                        items(lessons, key = { it.id }) { lesson ->
                            LessonCatalogCard(
                                lesson = lesson,
                                mastered = lesson.id in uiState.completedLessonIds,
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
private fun LessonCatalogCard(
    lesson: TechniqueLesson,
    mastered: Boolean,
    onClick: () -> Unit,
) {
    val colors = LocalPaperInkColors.current
    val shape = RoundedCornerShape(14.dp)

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.bgSurface)
            .border(
                width = 1.dp,
                color = if (mastered) colors.accentJade.copy(alpha = 0.4f) else colors.borderSubtle,
                shape = shape,
            )
            .clickable(onClick = onClick)
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            NineGridBadge(
                text = "%02d".format(lesson.order),
                tone = if (mastered) BadgeTone.Jade else BadgeTone.Neutral,
            )

            Text(
                text = lesson.name,
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                color = colors.inkPrimary,
                modifier = Modifier.weight(1f),
            )

            if (lesson.variant != VariantKind.Classic) {
                NineGridBadge(
                    text = VariantMetaCatalog.meta(lesson.variant).shortName,
                    tone = BadgeTone.Violet,
                )
            }

            if (mastered) {
                Icon(
                    imageVector = Icons.Rounded.CheckCircle,
                    contentDescription = "已掌握",
                    tint = colors.accentJade,
                    modifier = Modifier.size(18.dp),
                )
            }
        }

        Text(
            text = lesson.englishName,
            style = MaterialTheme.typography.labelSmall,
            color = colors.inkMuted,
        )

        Text(
            text = lesson.coreIdea,
            style = MaterialTheme.typography.bodySmall,
            color = colors.inkSecondary,
            maxLines = 2,
        )
    }
}
