package dev.ninegrid.sudoku.feature.academy

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dev.ninegrid.sudoku.core.data.repository.AcademyProgressRepository
import dev.ninegrid.sudoku.core.model.LessonTier
import dev.ninegrid.sudoku.core.model.TechniqueLesson
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

/** Reactive UI state for the 23-lesson Techniques Academy catalog. */
data class AcademyCatalogUiState(
    val loading: Boolean = true,
    val allLessons: List<TechniqueLesson> = emptyList(),
    val filteredLessons: List<TechniqueLesson> = emptyList(),
    val selectedTier: LessonTier? = null,
    val completedLessonIds: Set<String> = emptySet(),
)

/**
 * ViewModel loading the 23-lesson catalog and combining it with Room mastery progress.
 */
@HiltViewModel
class AcademyCatalogViewModel
    @Inject
    constructor(
        private val curriculumSource: AcademyCurriculumSource,
        academyProgressRepository: AcademyProgressRepository,
    ) : ViewModel() {
        private val lessonsFlow = MutableStateFlow<List<TechniqueLesson>>(emptyList())
        private val loadedFlow = MutableStateFlow(false)
        private val tierFilterFlow = MutableStateFlow<LessonTier?>(null)

        val uiState: StateFlow<AcademyCatalogUiState> =
            combine(
                lessonsFlow,
                loadedFlow,
                tierFilterFlow,
                academyProgressRepository.observeCompletedLessons(),
            ) { lessons, loaded, selectedTier, completedIds ->
                val filtered =
                    if (selectedTier == null) {
                        lessons
                    } else {
                        lessons.filter { it.tier == selectedTier }
                    }

                AcademyCatalogUiState(
                    loading = !loaded,
                    allLessons = lessons,
                    filteredLessons = filtered,
                    selectedTier = selectedTier,
                    completedLessonIds = completedIds,
                )
            }.stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(5_000L),
                initialValue = AcademyCatalogUiState(),
            )

        init {
            viewModelScope.launch {
                lessonsFlow.value = curriculumSource.loadLessons()
                loadedFlow.value = true
            }
        }

        fun selectTier(tier: LessonTier?) {
            tierFilterFlow.value = tier
        }
    }
