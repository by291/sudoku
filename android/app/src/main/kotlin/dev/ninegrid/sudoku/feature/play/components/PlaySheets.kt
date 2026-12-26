package dev.ninegrid.sudoku.feature.play.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.rememberVectorPainter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.components.BadgeTone
import dev.ninegrid.sudoku.core.ui.components.NineGridBadge
import dev.ninegrid.sudoku.core.ui.components.VariantArtwork
import dev.ninegrid.sudoku.core.ui.icons.NineGridIcons
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle

/**
 * Bottom sheet presenting variant rules, difficulty grade report, seed copy/share actions,
 * and a safe "换一题" trigger.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GameInfoBottomSheet(
    puzzle: Puzzle,
    isDaily: Boolean,
    mistakes: Int,
    hintsUsed: Int,
    onCopySeed: () -> Unit,
    onShareSeed: () -> Unit,
    onNewGame: () -> Unit,
    onDismiss: () -> Unit
) {
    val colors = LocalPaperInkColors.current
    val meta = VariantMetaCatalog.meta(puzzle.variant)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colors.bgSurface
    ) {
        Column(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                VariantArtwork(variant = puzzle.variant, size = 38.dp)
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = meta.name,
                            style = MaterialTheme.typography.titleLarge,
                            color = colors.inkPrimary
                        )
                        NineGridBadge(
                            text = VariantMetaCatalog.difficultyLabel(puzzle.difficulty),
                            tone = BadgeTone.Primary
                        )
                        if (isDaily) {
                            NineGridBadge(text = "每日挑战", tone = BadgeTone.Gold)
                        }
                    }
                    Text(
                        text = "种子 #${puzzle.seed} · 难度评分 ${puzzle.report.score}",
                        style = MonoTabularStyle,
                        color = colors.inkSecondary
                    )
                }
            }

            Text(
                text = meta.fullRule,
                style = MaterialTheme.typography.bodyMedium,
                color = colors.inkSecondary
            )

            Row(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(colors.bgSurfaceAlt)
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("本局失误：$mistakes", style = MaterialTheme.typography.bodySmall, color = colors.inkPrimary)
                Text("逻辑提示：$hintsUsed", style = MaterialTheme.typography.bodySmall, color = colors.inkPrimary)
                Text(
                    text = "逻辑层级 L${puzzle.report.maxLogicTier}",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.inkPrimary
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = onCopySeed,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(painterResource(NineGridIcons.ContentCopy), contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.size(6.dp))
                    Text("复制种子")
                }

                OutlinedButton(
                    onClick = onShareSeed,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.size(6.dp))
                    Text("分享题目")
                }
            }

            HorizontalDivider(color = colors.borderSubtle)

            FilledTonalButton(
                onClick = {
                    onDismiss()
                    onNewGame()
                },
                modifier = Modifier.fillMaxWidth(),
                colors =
                    ButtonDefaults.filledTonalButtonColors(
                        containerColor = colors.accentCrimsonSoft,
                        contentColor = colors.accentCrimson
                    )
            ) {
                Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.size(6.dp))
                Text("放弃本局并换一题", fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

/**
 * Celebratory Paper & Ink victory bottom sheet displaying solve stats, bookmark toggle,
 * seed sharing, and quick next-game or return-to-hub CTAs.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VictoryBottomSheet(
    puzzle: Puzzle,
    isDaily: Boolean,
    elapsedSeconds: Int,
    mistakes: Int,
    hintsUsed: Int,
    isBookmarked: Boolean,
    onToggleBookmark: () -> Unit,
    onCopySeed: () -> Unit,
    onShareSeed: () -> Unit,
    onPlayAnother: () -> Unit,
    onBackHome: () -> Unit,
    onDismiss: () -> Unit
) {
    val colors = LocalPaperInkColors.current

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colors.bgSurface
    ) {
        Column(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 22.dp)
                    .padding(bottom = 30.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Icon(
                painter = painterResource(NineGridIcons.Trophy),
                contentDescription = null,
                tint = colors.accentGold,
                modifier = Modifier.size(44.dp)
            )

            Text(
                text = if (isDaily) "今日挑战完成！" else "解谜通关！",
                style = MaterialTheme.typography.headlineSmall,
                color = colors.inkPrimary
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                NineGridBadge(text = VariantMetaCatalog.meta(puzzle.variant).name, tone = BadgeTone.Primary)
                NineGridBadge(text = VariantMetaCatalog.difficultyLabel(puzzle.difficulty), tone = BadgeTone.Neutral)
                if (isDaily) NineGridBadge(text = "每日印章 +1", tone = BadgeTone.Gold)
            }

            Row(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(colors.bgSurfaceAlt)
                        .border(1.dp, colors.borderSubtle, RoundedCornerShape(14.dp))
                        .padding(vertical = 14.dp),
                horizontalArrangement = Arrangement.SpaceEvenly
            ) {
                VictoryStat("用时", DailySeed.formatClock(elapsedSeconds))
                VictoryStat("失误", mistakes.toString())
                VictoryStat("提示", hintsUsed.toString())
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onToggleBookmark,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(
                        painter = if (isBookmarked) rememberVectorPainter(Icons.Rounded.Star) else painterResource(NineGridIcons.StarOutline),
                        contentDescription = null,
                        tint = if (isBookmarked) colors.accentGold else colors.inkSecondary,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(Modifier.size(4.dp))
                    Text(if (isBookmarked) "已收藏" else "收藏")
                }

                OutlinedButton(
                    onClick = onCopySeed,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(painterResource(NineGridIcons.ContentCopy), contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.size(4.dp))
                    Text("复制")
                }

                OutlinedButton(
                    onClick = onShareSeed,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.size(4.dp))
                    Text("分享")
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = onBackHome,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("返回大厅")
                }

                Button(
                    onClick = onPlayAnother,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("再来一局")
                }
            }
        }
    }
}

@Composable
private fun VictoryStat(
    label: String,
    value: String
) {
    val colors = LocalPaperInkColors.current
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            text = value,
            // Preserve titleLarge's 19.sp scale while applying tabular monospace numerals.
            style =
                MaterialTheme.typography.titleLarge.copy(
                    fontFamily = FontFamily.Monospace,
                    fontFeatureSettings = "tnum"
                ),
            color = colors.inkPrimary
        )
        Spacer(Modifier.height(2.dp))
        Text(text = label, style = MaterialTheme.typography.labelSmall, color = colors.inkMuted)
    }
}
