package dev.ninegrid.sudoku.core.ui.board

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.model.BoardOverlaySpec
import dev.ninegrid.sudoku.core.model.CandidateHighlight
import dev.ninegrid.sudoku.core.model.CandidateTone
import dev.ninegrid.sudoku.core.model.CellHighlightTone
import dev.ninegrid.sudoku.core.model.ChainLink
import dev.ninegrid.sudoku.core.model.ChainLinkStyle
import dev.ninegrid.sudoku.core.model.ThemeMode
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.NineGridTheme

@Preview(name = "Classic Light + Hint Overlay", showBackground = true, widthDp = 380)
@Composable
private fun PreviewClassicLightBoard() {
    NineGridTheme(themeMode = ThemeMode.Light) {
        val notes =
            MutableList(81) { 0 }.apply {
                this[3] = (1 shl 1) or (1 shl 5)
                this[11] = (1 shl 1) or (1 shl 6)
            }
        Box(
            modifier =
                Modifier
                    .background(LocalPaperInkColors.current.bgCanvas)
                    .padding(16.dp),
        ) {
            SudokuBoard(
                variant = VariantKind.Classic,
                givens = VariantMetaCatalog.SAMPLE_CLASSIC_BOARD,
                values = VariantMetaCatalog.SAMPLE_CLASSIC_BOARD,
                notes = notes,
                selectedCell = 40,
                overlay =
                    BoardOverlaySpec(
                        highlightCells = mapOf(3 to CellHighlightTone.Focus, 11 to CellHighlightTone.Target),
                        highlightCandidates =
                            listOf(
                                CandidateHighlight(cell = 3, digit = 2, tone = CandidateTone.Eliminate),
                                CandidateHighlight(cell = 11, digit = 2, tone = CandidateTone.Target),
                            ),
                        links =
                            listOf(
                                ChainLink(3, 2, 11, 2, ChainLinkStyle.Strong),
                            ),
                    ),
            )
        }
    }
}

@Preview(name = "Killer Dark", showBackground = true, widthDp = 380)
@Composable
private fun PreviewKillerDarkBoard() {
    NineGridTheme(themeMode = ThemeMode.Dark) {
        Box(
            modifier =
                Modifier
                    .background(LocalPaperInkColors.current.bgCanvas)
                    .padding(16.dp),
        ) {
            SudokuBoard(
                variant = VariantKind.Killer,
                givens = VariantMetaCatalog.SAMPLE_CLASSIC_BOARD,
                values = VariantMetaCatalog.SAMPLE_CLASSIC_BOARD,
                cages = VariantMetaCatalog.PREVIEW_KILLER_CAGES,
                selectedCell = 0,
            )
        }
    }
}

@Preview(name = "Jigsaw Light", showBackground = true, widthDp = 380)
@Composable
private fun PreviewJigsawLightBoard() {
    NineGridTheme(themeMode = ThemeMode.Light) {
        Box(
            modifier =
                Modifier
                    .background(LocalPaperInkColors.current.bgCanvas)
                    .padding(16.dp),
        ) {
            SudokuBoard(
                variant = VariantKind.Jigsaw,
                givens = VariantMetaCatalog.SAMPLE_CLASSIC_BOARD,
                values = VariantMetaCatalog.SAMPLE_CLASSIC_BOARD,
                regions = VariantMetaCatalog.PREVIEW_JIGSAW_REGIONS,
                selectedCell = 12,
            )
        }
    }
}
