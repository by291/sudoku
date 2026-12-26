package dev.ninegrid.sudoku.feature.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dev.ninegrid.sudoku.core.data.preferences.UserPreferencesDataSource
import dev.ninegrid.sudoku.core.data.repository.AcademyProgressRepository
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.data.repository.SessionRepository
import dev.ninegrid.sudoku.core.data.time.LocalDateMonitor
import dev.ninegrid.sudoku.core.model.DailyChallengeInfo
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.SavedSessionSummary
import dev.ninegrid.sudoku.core.model.StatBucket
import dev.ninegrid.sudoku.core.model.ThemeMode
import dev.ninegrid.sudoku.core.model.UserPreferences
import dev.ninegrid.sudoku.core.model.VariantKind
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** Reactive UI state rendered by the editorial Home screen and launch sheet. */
data class HomeUiState(
    val todayInfo: DailyChallengeInfo = DailySeed.dailyInfo(DailySeed.todayDateString()),
    val dailyCompleted: Boolean = false,
    val hasDailyInProgress: Boolean = false,
    val dailySessionElapsedSeconds: Int? = null,
    val primarySession: SavedSessionSummary? = null,
    val sessionsByVariant: Map<VariantKind, SavedSessionSummary> = emptyMap(),
    val statsByKey: Map<String, StatBucket> = emptyMap(),
    val bookmarkCount: Int = 0,
    val masteredLessonCount: Int = 0,
    val preferences: UserPreferences = UserPreferences()
)

/**
 * ViewModel powering the game-style Home Hub: aggregates lightweight active session summaries,
 * today's Daily Challenge seal (reactively refreshed across midnight via [LocalDateMonitor]),
 * 5×4 personal bests, archive/academy progress previews, and user preferences.
 */
@HiltViewModel
class HomeViewModel @Inject constructor(
    sessionRepository: SessionRepository,
    recordsRepository: RecordsRepository,
    academyProgressRepository: AcademyProgressRepository,
    dateMonitor: LocalDateMonitor,
    private val preferencesDataSource: UserPreferencesDataSource
) : ViewModel() {
    private val initialTodayInfo: DailyChallengeInfo = DailySeed.dailyInfo(dateMonitor.todayDateFlow.value)

    // Single coalesced lightweight summary observation (zero Puzzle JSON decoding on Play edits).
    private val sessionOverview = sessionRepository.observeSessionOverview(dateMonitor.todayDateFlow)

    private val archiveSlice = combine(
        recordsRepository.observeStats(),
        recordsRepository.observeBookmarks(),
        academyProgressRepository.observeCompletedLessons()
    ) { stats, bookmarks, lessons ->
        ArchiveSummary(
            stats = stats,
            bookmarkCount = bookmarks.size,
            masteredLessonCount = lessons.size
        )
    }

    val uiState: StateFlow<HomeUiState> = combine(
        dateMonitor.todayDateFlow,
        sessionOverview,
        archiveSlice,
        preferencesDataSource.preferencesFlow
    ) { todayDate, session, archive, prefs ->
        HomeUiState(
            todayInfo = DailySeed.dailyInfo(todayDate),
            dailyCompleted = session.dailyCompleted,
            hasDailyInProgress = !session.dailyCompleted && session.todayDailySession != null,
            dailySessionElapsedSeconds = if (!session.dailyCompleted) session.todayDailySession?.elapsedSeconds else null,
            primarySession = session.primarySession,
            sessionsByVariant = session.sessionsByVariant,
            statsByKey = archive.stats,
            bookmarkCount = archive.bookmarkCount,
            masteredLessonCount = archive.masteredLessonCount,
            preferences = prefs
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000L),
        initialValue = HomeUiState(todayInfo = initialTodayInfo)
    )

    fun setThemeMode(mode: ThemeMode) {
        viewModelScope.launch { preferencesDataSource.setThemeMode(mode) }
    }

    fun setHapticsEnabled(enabled: Boolean) {
        viewModelScope.launch { preferencesDataSource.setHapticsEnabled(enabled) }
    }

    fun setKeepScreenOn(enabled: Boolean) {
        viewModelScope.launch { preferencesDataSource.setKeepScreenOn(enabled) }
    }

    fun setConflictHighlightEnabled(enabled: Boolean) {
        viewModelScope.launch { preferencesDataSource.setConflictHighlightEnabled(enabled) }
    }

    fun setDigitLockEnabled(enabled: Boolean) {
        viewModelScope.launch { preferencesDataSource.setDigitLockEnabled(enabled) }
    }

    private data class ArchiveSummary(
        val stats: Map<String, StatBucket>,
        val bookmarkCount: Int,
        val masteredLessonCount: Int
    )
}
