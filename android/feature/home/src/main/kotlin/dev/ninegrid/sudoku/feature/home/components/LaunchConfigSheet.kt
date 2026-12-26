package dev.ninegrid.sudoku.feature.home.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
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
 * All-in-one Mode & Difficulty Bottom Sheet opened from the Home screen's primary CTA.
 *
 * Replaces a separate `/modes` route with a native Android modal sheet containing:
 * 1. Horizontal 5-variant pill strip (with saved-progress indicator dots);
 * 2. Active variant artwork + rule summary and optional variant-specific resume shortcut;
 * 3. 4-tier difficulty selector displaying personal best times;
 * 4. Collapsible custom seed input with clipboard paste support.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LaunchConfigBottomSheet(
    initialVariant: VariantKind = VariantKind.Classic,
    sessionsByVariant: Map<VariantKind, SavedSession>,
    statsByKey: Map<String, StatBucket>,
    validateCustomSeed: (String) -> SeedValidationResult,
    onLaunch: (PlayLaunchIntent) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalPaperInkColors.current
    val context = LocalContext.current

    var selectedVariant by remember(initialVariant) { mutableStateOf(initialVariant) }
    val savedSession = sessionsByVariant[selectedVariant]
    val meta = VariantMetaCatalog.meta(selectedVariant)

    var selectedDifficulty by remember(selectedVariant) {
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
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            // 5-variant horizontal pill strip with subtle dot when a saved game exists
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                for (item in VariantMetaCatalog.variants) {
                    val isSelected = item.kind == selectedVariant
                    val hasSaved = sessionsByVariant.containsKey(item.kind)
                    val chipShape = RoundedCornerShape(10.dp)

                    Row(
                        modifier = Modifier
                            .clip(chipShape)
                            .background(if (isSelected) colors.inkPrimary else colors.bgSurfaceAlt)
                            .border(
                                width = 1.dp,
                                color = if (isSelected) colors.inkPrimary else colors.borderSubtle,
                                shape = chipShape,
                            )
                            .clickable { selectedVariant = item.kind }
                            .padding(horizontal = 13.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text(
                            text = item.shortName,
                            style = MaterialTheme.typography.labelLarge,
                            color = if (isSelected) colors.bgBoard else colors.inkPrimary,
                        )
                        if (hasSaved) {
                            Box(
                                modifier = Modifier
                                    .size(6.dp)
                                    .clip(CircleShape)
                                    .background(if (isSelected) colors.accentGold else colors.accentPrimary),
                            )
                        }
                    }
                }
            }

            // Active variant header & concise rule description
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                VariantArtwork(variant = selectedVariant, size = 40.dp)
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(meta.name, style = MaterialTheme.typography.titleLarge, color = colors.inkPrimary)
                    Text(meta.shortRule, style = MaterialTheme.typography.bodySmall, color = colors.inkSecondary)
                }
            }

            // Optional resume shortcut if this variant already has an unfinished board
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
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.size(6.dp))
                    Text(
                        text = "继续${meta.shortName}进度 · ${VariantMetaCatalog.difficultyLabel(savedSession.puzzle.difficulty)} · $pct% · ${DailySeed.formatClock(savedSession.elapsedSeconds)}",
                    )
                }
            }

            // 4-tier difficulty selector with mono personal-best readouts
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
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
                        val bucket = statsByKey[StatBucket.keyOf(selectedVariant, diff)]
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
            }

            // Collapsible optional Custom Seed input (parity with Web ModesView)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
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
            }

            // Ink-black primary launch CTA matching the Home editorial button style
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
                            variant = selectedVariant,
                            difficulty = selectedDifficulty,
                            seed = checked.seed,
                            isDaily = false,
                            resumeSaved = false,
                        ),
                    )
                },
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = colors.inkPrimary,
                    contentColor = colors.bgBoard,
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = if (seedDraft.isBlank()) "开始新局" else "按指定种子开局",
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    )
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }
        }
    }
}
