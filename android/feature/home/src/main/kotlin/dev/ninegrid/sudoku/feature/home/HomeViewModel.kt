package dev.ninegrid.sudoku.feature.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dev.ninegrid.sudoku.core.data.preferences.UserPreferencesDataSource
import dev.ninegrid.sudoku.core.data.repository.AcademyProgressRepository
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.data.repository.SessionRepository
import dev.ninegrid.sudoku.core.model.DailyChallengeInfo
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.SeedCodec
import dev.ninegrid.sudoku.core.model.StatBucket
import dev.ninegrid.sudoku.core.model.ThemeMode
import dev.ninegrid.sudoku.core.model.UserPreferences
import dev.ninegrid.sudoku.core.model.VariantKind
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

/** Result of validating the optional custom seed input inside the Launch Config sheet. */
data class SeedValidationResult(
    val seed: Long? = null,
    val error: String? = null,
)

/** Reactive UI state rendered by the editorial Home screen and launch sheet. */
data class HomeUiState(
    val todayInfo: DailyChallengeInfo = DailySeed.dailyInfo(DailySeed.todayDateString()),
    val dailyCompleted: Boolean = false,
    val hasDailyInProgress: Boolean = false,
    val dailySessionElapsedSeconds: Int? = null,
    val primarySession: SavedSession? = null,
    val sessionsByVariant: Map<VariantKind, SavedSession> = emptyMap(),
    val statsByKey: Map<String, StatBucket> = emptyMap(),
    val conqueredSlotCount: Int = 0,
    val fastestSeconds: Int? = null,
    val bookmarkCount: Int = 0,
    val historyCount: Int = 0,
    val masteredLessonCount: Int = 0,
    val preferences: UserPreferences = UserPreferences(),
)

/**
 * ViewModel powering the game-style Home Hub: aggregates active sessions, today's Daily Challenge
 * seal, 5×4 personal bests, archive/academy progress previews, and user preferences.
 */
@HiltViewModel
class HomeViewModel
    @Inject
    constructor(
        sessionRepository: SessionRepository,
        recordsRepository: RecordsRepository,
        academyProgressRepository: AcademyProgressRepository,
        private val preferencesDataSource: UserPreferencesDataSource,
    ) : ViewModel() {
        private val todayDate: String = DailySeed.todayDateString()
        private val todayInfo: DailyChallengeInfo = DailySeed.dailyInfo(todayDate)

        // Single coalesced session observation (1 Room query, decoded once off the Main thread).
        private val sessionOverview = sessionRepository.observeSessionOverview(todayDate)

        private val archiveSlice =
            combine(
                recordsRepository.observeStats(),
                recordsRepository.observeBookmarks(),
                academyProgressRepository.observeCompletedLessons(),
            ) { stats, bookmarks, lessons ->
                ArchiveSummary(
                    stats = stats,
                    bookmarkCount = bookmarks.size,
                    masteredLessonCount = lessons.size,
                )
            }

        val uiState: StateFlow<HomeUiState> =
            combine(
                sessionOverview,
                archiveSlice,
                preferencesDataSource.preferencesFlow,
            ) { session, archive, prefs ->
                val conquered = archive.stats.values.count { it.completedCount > 0 }
                val fastest =
                    archive.stats.values
                        .filter { it.completedCount > 0 }
                        .mapNotNull { it.bestSeconds }
                        .minOrNull()

                HomeUiState(
                    todayInfo = todayInfo,
                    dailyCompleted = session.dailyCompleted,
                    hasDailyInProgress = !session.dailyCompleted && session.todayDailySession != null,
                    dailySessionElapsedSeconds = if (!session.dailyCompleted) session.todayDailySession?.elapsedSeconds else null,
                    primarySession = session.primarySession,
                    sessionsByVariant = session.sessionsByVariant,
                    statsByKey = archive.stats,
                    conqueredSlotCount = conquered,
                    fastestSeconds = fastest,
                    bookmarkCount = archive.bookmarkCount,
                    masteredLessonCount = archive.masteredLessonCount,
                    preferences = prefs,
                )
            }.stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(5_000L),
                initialValue = HomeUiState(todayInfo = todayInfo),
            )

        /**
         * Validates optional custom seed input (plain integer or pasted NineGrid share text).
         * Blank input returns `(seed = null, error = null)` to signal random seed generation.
         */
        fun validateCustomSeed(raw: String): SeedValidationResult {
            if (raw.isBlank()) {
                return SeedValidationResult(seed = null, error = null)
            }

            val parsed = SeedCodec.parseCustomSeed(raw)
            return if (parsed != null) {
                SeedValidationResult(seed = parsed, error = null)
            } else {
                SeedValidationResult(
                    seed = null,
                    error = "请输入 1 至 ${SeedCodec.MAX_SAFE_SEED} 的正整数种子或粘贴 NineGrid 分享文本",
                )
            }
        }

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
            val masteredLessonCount: Int,
        )
    }
