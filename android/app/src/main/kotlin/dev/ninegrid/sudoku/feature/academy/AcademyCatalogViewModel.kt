package dev.ninegrid.sudoku.feature.academy

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dev.ninegrid.sudoku.core.data.repository.AcademyProgressRepository
import dev.ninegrid.sudoku.core.model.LessonTier
import dev.ninegrid.sudoku.core.model.TechniqueLesson
import javax.inject.Inject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** Reactive UI state for the 23-lesson Techniques Academy catalog. */
data class AcademyCatalogUiState(
    val loading: Boolean = true,
    val errorMessage: String? = null,
    val allLessons: List<TechniqueLesson> = emptyList(),
    val filteredLessons: List<TechniqueLesson> = emptyList(),
    val selectedTier: LessonTier? = null,
    val completedLessonIds: Set<String> = emptySet()
)

/**
 * ViewModel loading the 23-lesson catalog and combining it with Room mastery progress.
 */
@HiltViewModel
class AcademyCatalogViewModel
@Inject
constructor(
    private val curriculumSource: AcademyCurriculumSource,
    academyProgressRepository: AcademyProgressRepository
) : ViewModel() {
    private val lessonsFlow = MutableStateFlow<List<TechniqueLesson>>(emptyList())
    private val loadedFlow = MutableStateFlow(false)
    private val errorFlow = MutableStateFlow<String?>(null)
    private val tierFilterFlow = MutableStateFlow<LessonTier?>(null)
    private var loadJob: Job? = null

    val uiState: StateFlow<AcademyCatalogUiState> =
        combine(
            lessonsFlow,
            loadedFlow,
            errorFlow,
            tierFilterFlow,
            academyProgressRepository.observeCompletedLessons()
        ) { lessons, loaded, errorMessage, selectedTier, completedIds ->
            val filtered =
                if (selectedTier == null) {
                    lessons
                } else {
                    lessons.filter { it.tier == selectedTier }
                }

            AcademyCatalogUiState(
                loading = !loaded,
                errorMessage = errorMessage,
                allLessons = lessons,
                filteredLessons = filtered,
                selectedTier = selectedTier,
                completedLessonIds = completedIds
            )
        }.stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000L),
            initialValue = AcademyCatalogUiState()
        )

    init {
        loadCurriculum()
    }

    fun selectTier(tier: LessonTier?) {
        tierFilterFlow.value = tier
    }

    /** Retries loading the Techniques Academy curriculum after a read/parse error. */
    fun retry() {
        loadCurriculum()
    }

    private fun loadCurriculum() {
        loadJob?.cancel()
        loadedFlow.value = false
        errorFlow.value = null

        loadJob =
            viewModelScope.launch {
                try {
                    lessonsFlow.value = curriculumSource.loadLessons()
                    errorFlow.value = null
                } catch (ce: CancellationException) {
                    throw ce
                } catch (_: Exception) {
                    lessonsFlow.value = emptyList()
                    errorFlow.value = "课程目录加载失败，请重试"
                } finally {
                    loadedFlow.value = true
                }
            }
    }
}
