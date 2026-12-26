package dev.ninegrid.sudoku.feature.academy

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import dev.ninegrid.sudoku.core.data.di.ApplicationScope
import dev.ninegrid.sudoku.core.data.repository.AcademyProgressRepository
import dev.ninegrid.sudoku.core.model.BoardGeometry
import dev.ninegrid.sudoku.core.model.BoardOverlaySpec
import dev.ninegrid.sudoku.core.model.CandidateHighlight
import dev.ninegrid.sudoku.core.model.CandidateTone
import dev.ninegrid.sudoku.core.model.CellDigitTarget
import dev.ninegrid.sudoku.core.model.DrillMode
import dev.ninegrid.sudoku.core.model.TechniqueLesson
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Mode toggle inside [LessonDetailScreen]. */
enum class LessonViewMode {
    Demo,
    Drill
}

/** Rendered board snapshot derived from either Demo step index or Drill interaction state. */
data class AcademyBoardSnapshot(
    val givens: List<Int> = List(81) { 0 },
    val values: List<Int> = List(81) { 0 },
    val notes: List<Int> = List(81) { 0 },
    val overlay: BoardOverlaySpec = BoardOverlaySpec()
)

/** Reactive UI state for one interactive lesson walkthrough + single-step practice drill. */
data class LessonDetailUiState(
    val loading: Boolean = true,
    val errorMessage: String? = null,
    val lesson: TechniqueLesson? = null,
    val nextLessonId: String? = null,
    val isMastered: Boolean = false,
    val mode: LessonViewMode = LessonViewMode.Demo,
    val stepIndex: Int = 0,
    val selectedDrillCell: Int? = null,
    val drillSolved: Boolean = false,
    val drillWinningHit: CellDigitTarget? = null,
    val drillFeedbackError: String? = null,
    val board: AcademyBoardSnapshot = AcademyBoardSnapshot()
)

/**
 * ViewModel managing one Techniques Academy lesson's step-by-step animated demo and
 * single-step interactive drill.
 *
 * Parity rule (spec §8.6): hitting ANY single valid target in `lesson.drill.targets` completes
 * the drill and records mastery in [AcademyProgressRepository].
 */
@HiltViewModel(assistedFactory = LessonDetailViewModel.Factory::class)
class LessonDetailViewModel
@AssistedInject
constructor(
    @Assisted private val lessonId: String,
    private val curriculumSource: AcademyCurriculumSource,
    private val academyProgressRepository: AcademyProgressRepository,
    @param:ApplicationScope private val persistenceScope: CoroutineScope
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(lessonId: String): LessonDetailViewModel
    }

    private val _uiState = MutableStateFlow(LessonDetailUiState())
    val uiState: StateFlow<LessonDetailUiState> = _uiState.asStateFlow()

    private var completedIds: Set<String> = emptySet()
    private var loadJob: Job? = null

    init {
        viewModelScope.launch {
            academyProgressRepository.observeCompletedLessons().collect { ids ->
                completedIds = ids
                _uiState.update { cur ->
                    val id = cur.lesson?.id
                    cur.copy(isMastered = id != null && id in ids)
                }
            }
        }

        loadLesson(lessonId)
    }

    /** Retries loading the lesson curriculum after an asset/parse failure. */
    fun retry() {
        _uiState.update { it.copy(loading = true, errorMessage = null) }
        loadLesson(lessonId)
    }

    private fun loadLesson(targetLessonId: String) {
        loadJob?.cancel()
        loadJob =
            viewModelScope.launch {
                val all =
                    try {
                        curriculumSource.loadLessons()
                    } catch (ce: CancellationException) {
                        throw ce
                    } catch (_: Exception) {
                        _uiState.update {
                            it.copy(
                                loading = false,
                                lesson = null,
                                errorMessage = "课程内容加载失败，请重试"
                            )
                        }
                        return@launch
                    }

                val idx = all.indexOfFirst { it.id == targetLessonId }
                val lesson = all.getOrNull(idx)
                val nextId = if (idx >= 0 && idx + 1 < all.size) all[idx + 1].id else null

                if (lesson == null) {
                    _uiState.update {
                        it.copy(
                            loading = false,
                            lesson = null,
                            errorMessage = "未找到对应的技巧课程"
                        )
                    }
                    return@launch
                }

                _uiState.value =
                    LessonDetailUiState(
                        loading = false,
                        errorMessage = null,
                        lesson = lesson,
                        nextLessonId = nextId,
                        isMastered = lesson.id in completedIds,
                        mode = LessonViewMode.Demo,
                        stepIndex = 0,
                        selectedDrillCell = null,
                        drillSolved = false,
                        drillWinningHit = null,
                        drillFeedbackError = null,
                        board = buildDemoSnapshot(lesson, stepIndex = 0)
                    )
            }
    }

    fun setMode(mode: LessonViewMode) {
        val lesson = _uiState.value.lesson ?: return
        _uiState.update { cur ->
            val snapshot =
                if (mode == LessonViewMode.Demo) {
                    buildDemoSnapshot(lesson, cur.stepIndex)
                } else {
                    buildDrillSnapshot(lesson, cur.drillSolved, cur.drillWinningHit)
                }
            cur.copy(
                mode = mode,
                drillFeedbackError = null,
                board = snapshot
            )
        }
    }

    fun nextStep() {
        val cur = _uiState.value
        val lesson = cur.lesson ?: return
        val next = (cur.stepIndex + 1).coerceAtMost(lesson.steps.lastIndex)
        if (next == cur.stepIndex) return
        _uiState.update {
            it.copy(stepIndex = next, board = buildDemoSnapshot(lesson, next))
        }
    }

    fun prevStep() {
        val cur = _uiState.value
        val lesson = cur.lesson ?: return
        val prev = (cur.stepIndex - 1).coerceAtLeast(0)
        if (prev == cur.stepIndex) return
        _uiState.update {
            it.copy(stepIndex = prev, board = buildDemoSnapshot(lesson, prev))
        }
    }

    fun resetCurrentMode() {
        val cur = _uiState.value
        val lesson = cur.lesson ?: return
        if (cur.mode == LessonViewMode.Demo) {
            _uiState.update {
                it.copy(stepIndex = 0, board = buildDemoSnapshot(lesson, 0))
            }
        } else {
            _uiState.update {
                it.copy(
                    selectedDrillCell = null,
                    drillSolved = false,
                    drillWinningHit = null,
                    drillFeedbackError = null,
                    board = buildDrillSnapshot(lesson, solved = false, winningHit = null)
                )
            }
        }
    }

    fun onSelectDrillCell(cell: Int) {
        val cur = _uiState.value
        if (cur.mode != LessonViewMode.Drill || cur.drillSolved) return
        _uiState.update { it.copy(selectedDrillCell = cell, drillFeedbackError = null) }
    }

    /**
     * Submits a candidate elimination or digit placement at `(cell, digit)` in Drill mode.
     *
     * Matches ANY target in `lesson.drill.targets` (consistent with Web `PracticeDrill` and
     * shared Chinese prompts instructing the player to tap "任意一个" target).
     */
    fun submitDrillAction(
        cell: Int,
        digit: Int
    ): Boolean {
        val cur = _uiState.value
        val lesson = cur.lesson ?: return false
        if (cur.mode != LessonViewMode.Drill || cur.drillSolved) return false

        val matched = lesson.drill.targets.firstOrNull { it.cell == cell && it.digit == digit }
        if (matched != null) {
            _uiState.update {
                it.copy(
                    selectedDrillCell = cell,
                    drillSolved = true,
                    drillWinningHit = matched,
                    drillFeedbackError = null,
                    isMastered = true,
                    board = buildDrillSnapshot(lesson, solved = true, winningHit = matched)
                )
            }
            persistenceScope.launch {
                academyProgressRepository.markLessonCompleted(lesson.id)
            }
            return true
        }

        val hintMsg =
            if (lesson.drill.mode == DrillMode.Eliminate) {
                "第 ${cell / 9 + 1} 行第 ${cell % 9 + 1} 列的候选数 $digit 不是目标删数，再结合高亮线索观察一下。"
            } else {
                "第 ${cell / 9 + 1} 行第 ${cell % 9 + 1} 列填入 $digit 不对哦，再推理一步看看。"
            }
        _uiState.update { it.copy(drillFeedbackError = hintMsg) }
        return false
    }

    /** Cached parsed demo/drill base boards and candidate masks keyed by loaded lesson id. */
    private var cachedLessonId: String? = null
    private var cachedDemoGivens: List<Int> = emptyList()
    private var cachedDemoBaseMasks: IntArray = IntArray(0)
    private var cachedDrillGivens: List<Int> = emptyList()
    private var cachedDrillBaseMasks: IntArray = IntArray(0)

    private fun ensureLessonBaseCache(lesson: TechniqueLesson) {
        if (cachedLessonId == lesson.id) return

        val demoGivens = BoardGeometry.parseBoardString(lesson.demoBoard)
        val demoMasks =
            BoardGeometry.computeCandidateMasks(
                variant = lesson.variant,
                board = demoGivens.toIntArray(),
                regions = lesson.demoRegions,
                cages = lesson.demoCages,
                overrides = lesson.demoCandidateOverrides
            )

        val drill = lesson.drill
        val drillGivens = BoardGeometry.parseBoardString(drill.board)
        val drillMasks =
            BoardGeometry.computeCandidateMasks(
                variant = lesson.variant,
                board = drillGivens.toIntArray(),
                regions = drill.regions,
                cages = drill.cages,
                overrides = drill.candidateOverrides
            )

        cachedLessonId = lesson.id
        cachedDemoGivens = demoGivens
        cachedDemoBaseMasks = demoMasks
        cachedDrillGivens = drillGivens
        cachedDrillBaseMasks = drillMasks
    }

    private fun buildDemoSnapshot(
        lesson: TechniqueLesson,
        stepIndex: Int
    ): AcademyBoardSnapshot {
        ensureLessonBaseCache(lesson)
        val givens = cachedDemoGivens
        val values = givens.toMutableList()
        val baseMasks = cachedDemoBaseMasks.copyOf()

        // Apply prior steps' placements and eliminations up to `stepIndex`.
        for (i in 0..stepIndex.coerceIn(0, lesson.steps.lastIndex)) {
            val step = lesson.steps[i]
            val isCurrent = (i == stepIndex)

            step.placement?.let { p ->
                values[p.cell] = p.digit
                baseMasks[p.cell] = 0
            }

            // Keep current step's eliminated candidates visible so the red strike-through renders!
            if (!isCurrent) {
                for (e in step.eliminations) {
                    baseMasks[e.cell] = baseMasks[e.cell] and (1 shl (e.digit - 1)).inv()
                }
            }
        }

        val step = lesson.steps[stepIndex.coerceIn(0, lesson.steps.lastIndex)]
        val stepElimHighlights =
            step.eliminations.map {
                CandidateHighlight(cell = it.cell, digit = it.digit, tone = CandidateTone.Eliminate)
            }
        val combinedCandidates = step.highlightCandidates + stepElimHighlights

        // Show full candidate masks ONLY when the lesson opts into `showAllCandidates`;
        // for beginner lessons (`showAllCandidates == false`), display strictly the highlighted /
        // eliminated candidate bits so the board stays clean instead of flooding all 81 cells.
        val notes =
            when {
                lesson.showAllCandidates -> {
                    List(81) { idx -> if (values[idx] == 0) baseMasks[idx] else 0 }
                }

                combinedCandidates.isNotEmpty() -> {
                    val focusedMasks = IntArray(81)
                    for (item in combinedCandidates) {
                        if (item.cell in 0..80 && item.digit in 1..9) {
                            focusedMasks[item.cell] = focusedMasks[item.cell] or (1 shl (item.digit - 1))
                        }
                    }
                    List(81) { idx -> if (values[idx] == 0) focusedMasks[idx] else 0 }
                }

                else -> List(81) { 0 }
            }

        return AcademyBoardSnapshot(
            givens = givens,
            values = values,
            notes = notes,
            overlay =
                BoardOverlaySpec(
                    highlightCells = step.highlightCells,
                    highlightCandidates = combinedCandidates,
                    links = step.links
                )
        )
    }

    private fun buildDrillSnapshot(
        lesson: TechniqueLesson,
        solved: Boolean,
        winningHit: CellDigitTarget?
    ): AcademyBoardSnapshot {
        ensureLessonBaseCache(lesson)
        val drill = lesson.drill
        val givens = cachedDrillGivens
        val values = givens.toMutableList()
        val masks = cachedDrillBaseMasks.copyOf()

        val extraCandidates = mutableListOf<CandidateHighlight>()
        if (solved && winningHit != null) {
            if (drill.mode == DrillMode.Place) {
                values[winningHit.cell] = winningHit.digit
                masks[winningHit.cell] = 0
            } else {
                // Highlight all valid elimination targets once solved so multi-target techniques
                // (X-Wing, Swordfish, etc.) reveal their full elimination impact.
                for (target in drill.targets) {
                    extraCandidates.add(
                        CandidateHighlight(
                            cell = target.cell,
                            digit = target.digit,
                            tone = CandidateTone.Eliminate
                        )
                    )
                }
            }
        }

        val notes =
            if (drill.mode == DrillMode.Eliminate || lesson.showAllCandidates) {
                List(81) { idx -> if (values[idx] == 0) masks[idx] else 0 }
            } else {
                List(81) { 0 }
            }

        return AcademyBoardSnapshot(
            givens = givens,
            values = values,
            notes = notes,
            overlay =
                BoardOverlaySpec(
                    highlightCells = drill.highlightCells,
                    highlightCandidates = drill.highlightCandidates + extraCandidates,
                    links = drill.links
                )
        )
    }
}
