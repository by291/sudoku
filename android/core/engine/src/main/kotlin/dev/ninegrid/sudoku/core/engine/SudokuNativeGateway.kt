package dev.ninegrid.sudoku.core.engine

import dev.ninegrid.sudoku.core.engine.uniffi.FfiCage
import dev.ninegrid.sudoku.core.engine.uniffi.FfiDailyChallengeInfo
import dev.ninegrid.sudoku.core.engine.uniffi.FfiDifficulty
import dev.ninegrid.sudoku.core.engine.uniffi.FfiDifficultyReport
import dev.ninegrid.sudoku.core.engine.uniffi.FfiException
import dev.ninegrid.sudoku.core.engine.uniffi.FfiHint
import dev.ninegrid.sudoku.core.engine.uniffi.FfiHintKind
import dev.ninegrid.sudoku.core.engine.uniffi.FfiPuzzle
import dev.ninegrid.sudoku.core.engine.uniffi.FfiSolveResponse
import dev.ninegrid.sudoku.core.engine.uniffi.FfiTechniqueId
import dev.ninegrid.sudoku.core.engine.uniffi.FfiVariantKind
import dev.ninegrid.sudoku.core.model.Cage
import dev.ninegrid.sudoku.core.model.DailyChallengeInfo
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.DifficultyReport
import dev.ninegrid.sudoku.core.model.Hint
import dev.ninegrid.sudoku.core.model.HintElimination
import dev.ninegrid.sudoku.core.model.HintKind
import dev.ninegrid.sudoku.core.model.HintLink
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.SolveResult
import dev.ninegrid.sudoku.core.model.TechniqueId
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.engine.uniffi.computeDailyInfo as uniffiComputeDailyInfo
import dev.ninegrid.sudoku.core.engine.uniffi.generatePuzzle as uniffiGeneratePuzzle
import dev.ninegrid.sudoku.core.engine.uniffi.getHint as uniffiGetHint
import dev.ninegrid.sudoku.core.engine.uniffi.solvePuzzle as uniffiSolvePuzzle

/**
 * Strongly-typed synchronous native gateway abstracting the compiled UniFFI Rust bridge.
 *
 * Keeps all cross-language payloads strictly typed with zero JSON serialization, while allowing
 * pure JVM unit tests in `:core:engine` to inject fake gateways without loading Android `.so`s.
 */
interface SudokuNativeGateway {
    fun generatePuzzle(
        variant: VariantKind,
        difficulty: Difficulty,
        seed: Long,
    ): EngineResult<Puzzle>

    fun getHint(
        puzzle: Puzzle,
        currentBoard: List<Int>,
    ): EngineResult<Hint>

    fun solvePuzzle(
        variant: VariantKind,
        board: List<Int>,
        regions: List<Int>?,
        cages: List<Cage>,
    ): EngineResult<SolveResult>

    fun computeDailyInfo(dateStr: String): EngineResult<DailyChallengeInfo>
}

/**
 * Production [SudokuNativeGateway] calling Mozilla UniFFI generated bindings directly over
 * binary `RustBuffer` transport (`libsudoku_ffi.so`).
 */
object UniffiSudokuGateway : SudokuNativeGateway {
    override fun generatePuzzle(
        variant: VariantKind,
        difficulty: Difficulty,
        seed: Long,
    ): EngineResult<Puzzle> =
        runFfiCatching {
            uniffiGeneratePuzzle(
                variant = variant.toFfi(),
                difficulty = difficulty.toFfi(),
                seed = seed.toULong(),
            ).toModel()
        }

    override fun getHint(
        puzzle: Puzzle,
        currentBoard: List<Int>,
    ): EngineResult<Hint> =
        runFfiCatching {
            uniffiGetHint(
                puzzle = puzzle.toFfi(),
                currentBoard = currentBoard.toByteArray(),
            ).toModel()
        }

    override fun solvePuzzle(
        variant: VariantKind,
        board: List<Int>,
        regions: List<Int>?,
        cages: List<Cage>,
    ): EngineResult<SolveResult> =
        runFfiCatching {
            uniffiSolvePuzzle(
                variant = variant.toFfi(),
                board = board.toByteArray(),
                regions = regions?.toByteArray(),
                cages = cages.map { it.toFfi() },
            ).toModel()
        }

    override fun computeDailyInfo(dateStr: String): EngineResult<DailyChallengeInfo> =
        runFfiCatching {
            uniffiComputeDailyInfo(dateStr).toModel()
        }

    private inline fun <T> runFfiCatching(block: () -> T): EngineResult<T> =
        try {
            EngineResult.Success(block())
        } catch (e: FfiException) {
            EngineResult.Error(e.message ?: "Native UniFFI error")
        } catch (t: Throwable) {
            EngineResult.Error(t.message ?: "Unexpected native FFI failure")
        }

    // ── Compile-time verified mappers between UniFFI generated types and `:core:model` ──

    private fun VariantKind.toFfi(): FfiVariantKind =
        when (this) {
            VariantKind.Classic -> FfiVariantKind.CLASSIC
            VariantKind.Diagonal -> FfiVariantKind.DIAGONAL
            VariantKind.Killer -> FfiVariantKind.KILLER
            VariantKind.Jigsaw -> FfiVariantKind.JIGSAW
            VariantKind.AntiKnight -> FfiVariantKind.ANTI_KNIGHT
        }

    private fun FfiVariantKind.toModel(): VariantKind =
        when (this) {
            FfiVariantKind.CLASSIC -> VariantKind.Classic
            FfiVariantKind.DIAGONAL -> VariantKind.Diagonal
            FfiVariantKind.KILLER -> VariantKind.Killer
            FfiVariantKind.JIGSAW -> VariantKind.Jigsaw
            FfiVariantKind.ANTI_KNIGHT -> VariantKind.AntiKnight
        }

    private fun Difficulty.toFfi(): FfiDifficulty =
        when (this) {
            Difficulty.Easy -> FfiDifficulty.EASY
            Difficulty.Medium -> FfiDifficulty.MEDIUM
            Difficulty.Hard -> FfiDifficulty.HARD
            Difficulty.Expert -> FfiDifficulty.EXPERT
        }

    private fun FfiDifficulty.toModel(): Difficulty =
        when (this) {
            FfiDifficulty.EASY -> Difficulty.Easy
            FfiDifficulty.MEDIUM -> Difficulty.Medium
            FfiDifficulty.HARD -> Difficulty.Hard
            FfiDifficulty.EXPERT -> Difficulty.Expert
        }

    private fun FfiTechniqueId.toModel(): TechniqueId =
        when (this) {
            FfiTechniqueId.NAKED_SINGLE -> TechniqueId.NakedSingle
            FfiTechniqueId.HIDDEN_SINGLE -> TechniqueId.HiddenSingle
            FfiTechniqueId.KILLER_CAGE_SINGLE -> TechniqueId.KillerCageSingle
            FfiTechniqueId.KILLER_CAGE_PRUNING -> TechniqueId.KillerCagePruning
            FfiTechniqueId.POINTING_CLAIMING -> TechniqueId.PointingClaiming
            FfiTechniqueId.NAKED_PAIR -> TechniqueId.NakedPair
            FfiTechniqueId.HIDDEN_PAIR -> TechniqueId.HiddenPair
            FfiTechniqueId.KILLER_RULE_OF45 -> TechniqueId.KillerRuleOf45
            FfiTechniqueId.NAKED_TRIPLE -> TechniqueId.NakedTriple
            FfiTechniqueId.HIDDEN_TRIPLE -> TechniqueId.HiddenTriple
            FfiTechniqueId.X_WING -> TechniqueId.XWing
            FfiTechniqueId.XY_WING -> TechniqueId.XYWing
            FfiTechniqueId.SWORDFISH -> TechniqueId.Swordfish
            FfiTechniqueId.SKYSCRAPER -> TechniqueId.Skyscraper
            FfiTechniqueId.UNIQUE_RECTANGLE -> TechniqueId.UniqueRectangle
            FfiTechniqueId.XY_CHAIN -> TechniqueId.XYChain
        }

    private fun List<Int>.toByteArray(): ByteArray = ByteArray(size) { idx -> this[idx].toByte() }

    private fun ByteArray.toIntList(): List<Int> = List(size) { idx -> this[idx].toInt() and 0xFF }

    private fun Cage.toFfi(): FfiCage =
        FfiCage(
            cells = cells.map { it.toUInt() },
            sum = sum.toUInt(),
        )

    private fun FfiCage.toModel(): Cage =
        Cage(
            cells = cells.map { it.toInt() },
            sum = sum.toInt(),
        )

    private fun DifficultyReport.toFfi(): FfiDifficultyReport =
        FfiDifficultyReport(
            tier = tier.toFfi(),
            score = score.toUInt(),
            maxLogicTier = maxLogicTier.toUInt(),
            requiresSearch = requiresSearch,
            backtracks = backtracks.toUInt(),
            searchNodes = searchNodes.toUInt(),
        )

    private fun FfiDifficultyReport.toModel(): DifficultyReport =
        DifficultyReport(
            tier = tier.toModel(),
            score = score.toInt(),
            maxLogicTier = maxLogicTier.toInt(),
            requiresSearch = requiresSearch,
            backtracks = backtracks.toInt(),
            searchNodes = searchNodes.toInt(),
        )

    private fun Puzzle.toFfi(): FfiPuzzle =
        FfiPuzzle(
            variant = variant.toFfi(),
            difficulty = difficulty.toFfi(),
            seed = seed.toULong(),
            givens = givens.toByteArray(),
            solution = solution.toByteArray(),
            regions = regions?.toByteArray(),
            cages = cages.map { it.toFfi() },
            report = report.toFfi(),
        )

    private fun FfiPuzzle.toModel(): Puzzle =
        Puzzle(
            variant = variant.toModel(),
            difficulty = difficulty.toModel(),
            seed = seed.toLong(),
            givens = givens.toIntList(),
            solution = solution.toIntList(),
            regions = regions?.toIntList(),
            cages = cages.map { it.toModel() },
            report = report.toModel(),
        )

    private fun FfiHint.toModel(): Hint =
        Hint(
            detail =
                when (val d = detail) {
                    is FfiHintKind.MistakeFound -> {
                        HintKind.MistakeFound(
                            wrongCells = d.wrongCells.map { it.toInt() },
                        )
                    }

                    FfiHintKind.AlreadySolved -> {
                        HintKind.AlreadySolved
                    }

                    is FfiHintKind.LogicalPlacement -> {
                        HintKind.LogicalPlacement(
                            primaryTechnique = d.primaryTechnique.toModel(),
                            prerequisiteTechniques = d.prerequisiteTechniques.map { it.toModel() },
                            focusCells = d.focusCells.map { it.toInt() },
                            targetCell = d.targetCell.toInt(),
                            value = d.value.toInt(),
                            eliminations =
                                d.eliminations.map {
                                    HintElimination(cell = it.cell.toInt(), digit = it.digit.toInt())
                                },
                            links =
                                d.links.map {
                                    HintLink(
                                        fromCell = it.fromCell.toInt(),
                                        fromDigit = it.fromDigit?.toInt(),
                                        toCell = it.toCell.toInt(),
                                        toDigit = it.toDigit?.toInt(),
                                        strong = it.strong,
                                    )
                                },
                        )
                    }

                    is FfiHintKind.RevealCell -> {
                        HintKind.RevealCell(
                            targetCell = d.targetCell.toInt(),
                            value = d.value.toInt(),
                        )
                    }
                },
        )

    private fun FfiSolveResponse.toModel(): SolveResult =
        SolveResult(
            solution = solution?.toIntList(),
            solutionCount = solutionCount.toInt(),
        )

    private fun FfiDailyChallengeInfo.toModel(): DailyChallengeInfo =
        DailyChallengeInfo(
            date = date,
            variant = variant.toModel(),
            difficulty = difficulty.toModel(),
            seed = seed.toLong(),
        )
}
