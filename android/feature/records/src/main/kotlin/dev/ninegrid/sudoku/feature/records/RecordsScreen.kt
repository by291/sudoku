package dev.ninegrid.sudoku.feature.records

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.ninegrid.sudoku.core.model.ACADEMY_LESSON_COUNT
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.StatBucket
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.components.BadgeTone
import dev.ninegrid.sudoku.core.ui.components.NineGridBadge
import dev.ninegrid.sudoku.core.ui.components.VariantArtwork
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle

/**
 * Full-screen Personal Records & Mastery Ledger displaying dual mastery rings, solve KPIs,
 * a 28-day Daily Challenge ink-stamp calendar, and the 5×4 Variant Conquest Matrix.
 *
 * Every paired card row uses `IntrinsicSize.Max` and every 5×4 conquest slot uses a uniform
 * fixed height (`74.dp`) so solved and unsolved cells stay strictly aligned.
 */
@Composable
fun RecordsScreen(
    onNavigateBack: () -> Unit,
    onOpenAcademy: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: RecordsViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current
    var inspectedDate by remember { mutableStateOf<String?>(null) }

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
                    .widthIn(max = 720.dp)
                    .verticalScroll(rememberScrollState())
                    .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                modifier =
                    Modifier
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
                    text = "我的纪录",
                    style = MaterialTheme.typography.titleLarge,
                    color = colors.inkPrimary,
                )
            }

            // Dual Mastery Rings Row (equal height via IntrinsicSize.Max)
            Row(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .height(IntrinsicSize.Max)
                        .padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                MasteryRingCard(
                    label = "模式征服",
                    current = uiState.conqueredSlots,
                    total = 20,
                    ringColor = colors.accentPrimary,
                    modifier =
                        Modifier
                            .weight(1f)
                            .fillMaxHeight(),
                )
                MasteryRingCard(
                    label = "技巧掌握",
                    current = uiState.masteredLessons,
                    total = ACADEMY_LESSON_COUNT,
                    ringColor = colors.accentJade,
                    onClick = onOpenAcademy,
                    modifier =
                        Modifier
                            .weight(1f)
                            .fillMaxHeight(),
                )
            }

            // KPI Metrics Row (equal height and baseline-aligned numeric values)
            Row(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .height(IntrinsicSize.Max)
                        .padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                MetricTile(
                    label = "累计通关",
                    value = uiState.totalSolved.toString(),
                    badgeText = null,
                    modifier =
                        Modifier
                            .weight(1f)
                            .fillMaxHeight(),
                )
                MetricTile(
                    label = "最快通关",
                    value = uiState.fastestSeconds?.let { DailySeed.formatClock(it) } ?: "—",
                    badgeText = uiState.fastestVariant?.let { VariantMetaCatalog.meta(it).shortName },
                    modifier =
                        Modifier
                            .weight(1f)
                            .fillMaxHeight(),
                )
            }

            // 28-Day Daily Challenge Stamp Footprint
            Column(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(colors.bgSurface)
                        .border(1.dp, colors.borderSubtle, RoundedCornerShape(16.dp))
                        .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text("每日挑战足迹", style = MaterialTheme.typography.titleMedium, color = colors.inkPrimary)
                        Text(
                            text =
                                inspectedDate?.let { d ->
                                    "$d · ${if (d in uiState.dailyCompletedSet) {
                                        "已完成"
                                    } else if (d == uiState.todayDate) {
                                        "今日待挑战"
                                    } else {
                                        "未挑战"
                                    }}"
                                } ?: "近 28 天 · 点击印章查看日期",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.inkSecondary,
                        )
                    }
                    NineGridBadge(text = "${uiState.dailyCompletedInWindow} / 28 天", tone = BadgeTone.Gold)
                }

                // 4 rows × 7 columns stamp grid
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    for (row in 0 until 4) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            for (col in 0 until 7) {
                                val dateStr = uiState.last28Days[row * 7 + col]
                                val isDone = dateStr in uiState.dailyCompletedSet
                                val isToday = dateStr == uiState.todayDate
                                val isInspected = dateStr == inspectedDate
                                val cellShape = RoundedCornerShape(7.dp)

                                Box(
                                    modifier =
                                        Modifier
                                            .weight(1f)
                                            .aspectRatio(1f)
                                            .clip(cellShape)
                                            .background(if (isDone) colors.accentGold else colors.bgSurfaceAlt)
                                            .border(
                                                width = if (isToday || isInspected) 1.5.dp else 0.75.dp,
                                                color =
                                                    when {
                                                        isInspected -> colors.accentPrimary
                                                        isToday -> colors.accentGold
                                                        else -> colors.borderSubtle
                                                    },
                                                shape = cellShape,
                                            ).clickable { inspectedDate = dateStr },
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Text(
                                        text = dateStr.takeLast(2),
                                        style = MonoTabularStyle.copy(fontSize = 11.sp),
                                        color = if (isDone) MaterialTheme.colorScheme.onSecondary else colors.inkMuted,
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // 5×4 Variant Conquest Matrix (uniform 74.dp slot height across solved & unsolved tiers)
            Column(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(colors.bgSurface)
                        .border(1.dp, colors.borderSubtle, RoundedCornerShape(16.dp))
                        .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                Text("五变体征服图鉴", style = MaterialTheme.typography.titleMedium, color = colors.inkPrimary)

                for (meta in VariantMetaCatalog.variants) {
                    val conquered =
                        VariantMetaCatalog.difficulties.count { d ->
                            (uiState.statsByKey[StatBucket.keyOf(meta.kind, d)]?.completedCount ?: 0) > 0
                        }

                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            VariantArtwork(variant = meta.kind, size = 26.dp)
                            Text(
                                text = meta.name,
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.inkPrimary,
                            )
                            Spacer(Modifier.weight(1f))
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                for (d in VariantMetaCatalog.difficulties) {
                                    val done = (uiState.statsByKey[StatBucket.keyOf(meta.kind, d)]?.completedCount ?: 0) > 0
                                    Box(
                                        modifier =
                                            Modifier
                                                .size(7.dp)
                                                .clip(CircleShape)
                                                .background(if (done) colors.accentJade else colors.gridThin),
                                    )
                                }
                                Text(
                                    text = "$conquered/4",
                                    style = MonoTabularStyle.copy(fontSize = 11.sp),
                                    color = colors.inkMuted,
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            for (diff in VariantMetaCatalog.difficulties) {
                                val bucket = uiState.statsByKey[StatBucket.keyOf(meta.kind, diff)]
                                val done = bucket != null && bucket.completedCount > 0
                                val tileShape = RoundedCornerShape(10.dp)

                                Column(
                                    modifier =
                                        Modifier
                                            .weight(1f)
                                            .height(74.dp)
                                            .clip(tileShape)
                                            .background(if (done) colors.accentJadeSoft else colors.bgSurfaceAlt)
                                            .border(
                                                width = 0.75.dp,
                                                color = if (done) colors.accentJade.copy(alpha = 0.35f) else colors.borderSubtle,
                                                shape = tileShape,
                                            ).padding(horizontal = 4.dp, vertical = 6.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.Center,
                                ) {
                                    Text(
                                        text = VariantMetaCatalog.difficultyLabel(diff),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = colors.inkSecondary,
                                    )
                                    Spacer(modifier = Modifier.height(3.dp))
                                    Text(
                                        text = if (done) DailySeed.formatClock(bucket.bestSeconds ?: 0) else "—",
                                        style =
                                            MonoTabularStyle.copy(
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 12.sp,
                                            ),
                                        color = if (done) colors.accentJade else colors.inkMuted,
                                    )
                                    Spacer(modifier = Modifier.height(2.dp))
                                    Text(
                                        text = if (done) "${bucket.completedCount} 局" else "未通关",
                                        style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp),
                                        color = colors.inkMuted,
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

@Composable
private fun MasteryRingCard(
    label: String,
    current: Int,
    total: Int,
    ringColor: Color,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
) {
    val colors = LocalPaperInkColors.current
    // Defer state read into Canvas onDraw so the 500ms ring animation runs purely in Draw phase.
    val ratioState =
        animateFloatAsState(
            targetValue = if (total > 0) (current.toFloat() / total).coerceIn(0f, 1f) else 0f,
            animationSpec = tween(durationMillis = 500),
            label = "masteryRing",
        )
    val shape = RoundedCornerShape(16.dp)

    Row(
        modifier =
            modifier
                .clip(shape)
                .background(colors.bgSurface)
                .border(1.dp, colors.borderSubtle, shape)
                .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
                .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Canvas(modifier = Modifier.size(48.dp)) {
            val stroke = Stroke(width = 5.dp.toPx(), cap = StrokeCap.Round)
            drawArc(
                color = colors.bgSurfaceAlt,
                startAngle = 0f,
                sweepAngle = 360f,
                useCenter = false,
                style = stroke,
            )
            drawArc(
                color = ringColor,
                startAngle = -90f,
                sweepAngle = 360f * ratioState.value,
                useCenter = false,
                style = stroke,
            )
        }

        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(verticalAlignment = Alignment.Bottom) {
                Text(
                    text = current.toString(),
                    style =
                        MaterialTheme.typography.titleLarge.copy(
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            fontFeatureSettings = "tnum",
                        ),
                    color = colors.inkPrimary,
                    modifier = Modifier.alignByBaseline(),
                )
                Text(
                    text = " / $total",
                    style = MonoTabularStyle.copy(fontSize = 12.sp),
                    color = colors.inkMuted,
                    modifier = Modifier.alignByBaseline(),
                )
            }
            Text(label, style = MaterialTheme.typography.labelMedium, color = colors.inkSecondary)
        }
    }
}

@Composable
private fun MetricTile(
    label: String,
    value: String,
    badgeText: String?,
    modifier: Modifier = Modifier,
) {
    val colors = LocalPaperInkColors.current
    val shape = RoundedCornerShape(16.dp)

    Column(
        modifier =
            modifier
                .clip(shape)
                .background(colors.bgSurface)
                .border(1.dp, colors.borderSubtle, shape)
                .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        // Reserve uniform header height whether or not a variant badge is displayed.
        Row(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = 22.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(label, style = MaterialTheme.typography.labelMedium, color = colors.inkSecondary)
            if (badgeText != null) {
                NineGridBadge(text = badgeText, tone = BadgeTone.Gold)
            }
        }
        Text(
            text = value,
            style =
                MaterialTheme.typography.headlineSmall.copy(
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold,
                    fontFeatureSettings = "tnum",
                ),
            color = colors.inkPrimary,
        )
    }
}
