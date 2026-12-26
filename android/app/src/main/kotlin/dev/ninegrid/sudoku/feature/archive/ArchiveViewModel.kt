package dev.ninegrid.sudoku.feature.archive

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dev.ninegrid.sudoku.core.data.di.ApplicationScope
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.model.BookmarkedPuzzle
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.MatchRecord
import dev.ninegrid.sudoku.core.model.VariantKind
import java.time.Clock
import javax.inject.Inject
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** Filter axis over match outcome / Daily Challenge status in the History tab. */
enum class ArchiveStatusFilter(
    val shortLabel: String
) {
    All("全部"),
    Won("已通关"),
    Abandoned("未完成"),
    Daily("每日")
}

/** Reactive UI state rendered by [ArchiveScreen]. */
data class ArchiveUiState(
    val bookmarks: List<BookmarkedPuzzle> = emptyList(),
    val history: List<MatchRecord> = emptyList(),
    val filteredHistory: List<MatchRecord> = emptyList(),
    val bookmarkedKeys: Set<String> = emptySet(),
    val variantFilter: VariantKind? = null,
    val statusFilter: ArchiveStatusFilter = ArchiveStatusFilter.All
) {
    val hasActiveFilter: Boolean
        get() = variantFilter != null || statusFilter != ArchiveStatusFilter.All
}

/**
 * ViewModel powering the Match Archive screen (`收藏夹` + filterable 100-entry `历史记录`).
 *
 * Runs bookmark mutations on [persistenceScope] (`@ApplicationScope`) so navigating back
 * immediately after editing, toggling, or deleting a bookmark never cancels SQLite writes.
 */
@HiltViewModel
class ArchiveViewModel
@Inject
constructor(
    private val recordsRepository: RecordsRepository,
    @param:ApplicationScope private val persistenceScope: CoroutineScope,
    private val clock: Clock
) : ViewModel() {
    private val variantFilterFlow = MutableStateFlow<VariantKind?>(null)
    private val statusFilterFlow = MutableStateFlow(ArchiveStatusFilter.All)

    val uiState: StateFlow<ArchiveUiState> =
        combine(
            recordsRepository.observeBookmarks(),
            recordsRepository.observeHistory(),
            variantFilterFlow,
            statusFilterFlow
        ) { bookmarks, history, variantFilter, statusFilter ->
            val filtered =
                history.filter { match ->
                    val variantOk = variantFilter == null || match.variant == variantFilter
                    val statusOk =
                        when (statusFilter) {
                            ArchiveStatusFilter.All -> true
                            ArchiveStatusFilter.Won -> match.outcome == MatchOutcome.Won
                            ArchiveStatusFilter.Abandoned -> match.outcome == MatchOutcome.Abandoned
                            ArchiveStatusFilter.Daily -> match.isDaily
                        }
                    variantOk && statusOk
                }

            ArchiveUiState(
                bookmarks = bookmarks,
                history = history,
                filteredHistory = filtered,
                bookmarkedKeys = bookmarks.mapTo(HashSet(bookmarks.size)) { it.key },
                variantFilter = variantFilter,
                statusFilter = statusFilter
            )
        }.stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000L),
            initialValue = ArchiveUiState()
        )

    /** Formats an archive timestamp deterministically against [clock], returning empty for unset epochs. */
    fun formatTimestamp(epochMillis: Long): String = if (epochMillis <= 0L) "" else DailySeed.formatRelativeTimestamp(epochMillis, clock)

    fun setVariantFilter(variant: VariantKind?) {
        variantFilterFlow.value = variant
    }

    fun setStatusFilter(status: ArchiveStatusFilter) {
        statusFilterFlow.value = status
    }

    fun resetFilters() {
        variantFilterFlow.value = null
        statusFilterFlow.value = ArchiveStatusFilter.All
    }

    fun toggleBookmark(
        variant: VariantKind,
        difficulty: Difficulty,
        seed: Long
    ) {
        persistenceScope.launch {
            recordsRepository.toggleBookmark(variant, difficulty, seed)
        }
    }

    fun updateBookmarkNote(
        key: String,
        note: String
    ) {
        persistenceScope.launch {
            recordsRepository.updateBookmarkNote(key, note)
        }
    }

    fun removeBookmark(bookmark: BookmarkedPuzzle) {
        persistenceScope.launch {
            recordsRepository.removeBookmark(bookmark.key)
        }
    }

    fun restoreBookmark(bookmark: BookmarkedPuzzle) {
        persistenceScope.launch {
            recordsRepository.restoreBookmark(bookmark)
        }
    }
}
