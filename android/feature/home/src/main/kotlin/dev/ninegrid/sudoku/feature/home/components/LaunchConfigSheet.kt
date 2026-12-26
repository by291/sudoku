package dev.ninegrid.sudoku.feature.home.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.model.BoardGeometry
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.StatBucket
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.components.BadgeTone
import dev.ninegrid.sudoku.core.ui.components.NineGridBadge
import dev.ninegrid.sudoku.core.ui.components.SeedShareHelper
import dev.ninegrid.sudoku.core.ui.components.VariantArtwork
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle
import dev.ninegrid.sudoku.feature.home.SeedValidationResult

/**
 * Tactile bottom sheet opened when tapping any of the 5 variants in the Home gallery.
 *
 * Displays variant rules, resume shortcut when a saved slot exists, a 4-tier difficulty selector
 * showing personal best times, and a collapsible Custom Seed field with clipboard paste support.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LaunchConfigBottomSheet(
    variant: VariantKind,
    savedSession: SavedSession?,
    statsByKey: Map<String, StatBucket>,
    validateCustomSeed: (String) -> SeedValidationResult,
    onLaunch: (PlayLaunchIntent) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalPaperInkColors.current
    val context = LocalContext.current
    val meta = VariantMetaCatalog.meta(variant)

    var selectedDifficulty by remember(variant) {
        mutableStateOf(savedSession?.puzzle?.difficulty ?: Difficulty.Medium)
    }
    var showSeedInput by remember { mutableStateOf(false) }
    var seedDraft by remember { mutableStateOf("") }
    var seedError by remember { mutableStateOf<String?>(null) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = colors.bgSurface,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                VariantArtwork(variant = variant, size = 40.dp)
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(meta.name, style = MaterialTheme.typography.titleLarge, color = colors.inkPrimary)
                    Text(meta.shortRule, style = MaterialTheme.typography.bodySmall, color = colors.inkSecondary)
                }
            }

            if (savedSession != null) {
                val pct = BoardGeometry.computeProgressPct(savedSession.puzzle.givens, savedSession.values)
                FilledTonalButton(
                    onClick = {
                        onDismiss()
                        onLaunch(
                            PlayLaunchIntent(
                                variant = savedSession.puzzle.variant,
                                difficulty = savedSession.puzzle.difficulty,
                                resumeSaved = true,
                            ),
                        )
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.size(6.dp))
                    Text(
                        text = "继续上次进度 · ${VariantMetaCatalog.difficultyLabel(savedSession.puzzle.difficulty)} · $pct% · ${DailySeed.formatClock(savedSession.elapsedSeconds)}",
                    )
                }
            }

            Text(
                text = "选择难度",
                style = MaterialTheme.typography.labelLarge,
                color = colors.inkSecondary,
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                for (diff in VariantMetaCatalog.difficulties) {
                    val bucket = statsByKey[StatBucket.keyOf(variant, diff)]
                    val selected = selectedDifficulty == diff
                    val shape = RoundedCornerShape(12.dp)

                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .clip(shape)
                            .background(if (selected) colors.accentPrimarySoft else colors.bgSurfaceAlt)
                            .border(
                                width = if (selected) 1.5.dp else 1.dp,
                                color = if (selected) colors.accentPrimary else colors.borderSubtle,
                                shape = shape,
                            )
                            .clickable { selectedDifficulty = diff }
                            .padding(vertical = 10.dp, horizontal = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Text(
                            text = VariantMetaCatalog.difficultyLabel(diff),
                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                            color = if (selected) colors.accentPrimary else colors.inkPrimary,
                        )
                        Text(
                            text = bucket?.bestSeconds?.let { DailySeed.formatClock(it) } ?: "未通关",
                            style = MonoTabularStyle.copy(fontSize = MaterialTheme.typography.labelSmall.fontSize),
                            color = if (bucket?.bestSeconds != null) colors.accentJade else colors.inkMuted,
                        )
                    }
                }
            }

            // Collapsible optional Custom Seed input (parity with Web ModesView).
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .clickable { showSeedInput = !showSeedInput }
                    .padding(vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = "指定种子（可选）",
                        style = MaterialTheme.typography.labelLarge,
                        color = colors.inkSecondary,
                    )
                    if (seedDraft.isNotBlank() && seedError == null) {
                        NineGridBadge(text = "已填", tone = BadgeTone.Gold)
                    }
                }
                Icon(
                    imageVector = if (showSeedInput) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                    contentDescription = null,
                    tint = colors.inkMuted,
                )
            }

            AnimatedVisibility(visible = showSeedInput) {
                OutlinedTextField(
                    value = seedDraft,
                    onValueChange = {
                        seedDraft = it
                        seedError = validateCustomSeed(it).error
                    },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    placeholder = { Text("留空随机，或输入/粘贴 #种子") },
                    isError = seedError != null,
                    supportingText = seedError?.let { msg -> { Text(msg) } },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Text),
                    trailingIcon = {
                        IconButton(
                            onClick = {
                                val pasted = SeedShareHelper.readSeedFromClipboard(context)
                                if (pasted != null) {
                                    seedDraft = pasted.toString()
                                    seedError = null
                                } else {
                                    seedError = "剪贴板中未找到有效种子"
                                }
                            },
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ContentPaste,
                                contentDescription = "粘贴剪贴板种子",
                                tint = colors.accentPrimary,
                            )
                        }
                    },
                )
            }

            Spacer(modifier = Modifier.height(2.dp))

            Button(
                onClick = {
                    val checked = validateCustomSeed(seedDraft)
                    if (checked.error != null) {
                        seedError = checked.error
                        showSeedInput = true
                        return@Button
                    }

                    onDismiss()
                    onLaunch(
                        PlayLaunchIntent(
                            variant = variant,
                            difficulty = selectedDifficulty,
                            seed = checked.seed,
                            isDaily = false,
                            resumeSaved = false,
                        ),
                    )
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp),
            ) {
                Text(
                    text = if (seedDraft.isBlank()) "开始新局" else "按指定种子开局",
                    style = MaterialTheme.typography.labelLarge,
                )
            }
        }
    }
}
