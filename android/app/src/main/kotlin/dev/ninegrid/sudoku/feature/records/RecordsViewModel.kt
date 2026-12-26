package dev.ninegrid.sudoku.feature.records

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dev.ninegrid.sudoku.core.data.repository.AcademyProgressRepository
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.data.time.LocalDateMonitor
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.StatBucket
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import java.time.LocalDate
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn

/** Reactive Personal Records dashboard state mirroring Web `RecordsView.tsx`. */
data class RecordsUiState(
    val conqueredSlots: Int = 0,
    val totalConquestSlots: Int = VariantMetaCatalog.variants.size * VariantMetaCatalog.difficulties.size,
    val masteredLessons: Int = 0,
    val totalSolved: Int = 0,
    val fastestSeconds: Int? = null,
    val fastestVariant: VariantKind? = null,
    val todayDate: String = DailySeed.todayDateString(),
    val last28Days: List<String> = DailySeed.recentDateStrings(28),
    val dailyCompletedSet: Set<String> = emptySet(),
    val dailyCompletedInWindow: Int = 0,
    val statsByKey: Map<String, StatBucket> = emptyMap()
)

/**
 * ViewModel aggregating mastery rings, 28-day daily challenge footprint (reactively refreshed
 * across midnight via [LocalDateMonitor]), and the 5×4 conquest matrix.
 */
@HiltViewModel
class RecordsViewModel @Inject constructor(
    recordsRepository: RecordsRepository,
    academyProgressRepository: AcademyProgressRepository,
    dateMonitor: LocalDateMonitor
) : ViewModel() {
    private val initialToday = dateMonitor.todayDateFlow.value
    private val initial28Days = DailySeed.recentDateStrings(28, LocalDate.parse(initialToday))

    val uiState: StateFlow<RecordsUiState> = combine(
        dateMonitor.todayDateFlow,
        recordsRepository.observeStats(),
        recordsRepository.observeDailyCompletedDates(),
        academyProgressRepository.observeCompletedLessons()
    ) { todayDate, stats, dailyDates, completedLessons ->
        val last28Days = DailySeed.recentDateStrings(28, LocalDate.parse(todayDate))
        val dailySet = dailyDates.toSet()
        var totalSolved = 0
        var conqueredSlots = 0
        var fastestSeconds: Int? = null
        var fastestVariant: VariantKind? = null

        for (meta in VariantMetaCatalog.variants) {
            for (diff in VariantMetaCatalog.difficulties) {
                val bucket = stats[StatBucket.keyOf(meta.kind, diff)] ?: continue
                if (bucket.completedCount <= 0) continue

                totalSolved += bucket.completedCount
                conqueredSlots += 1

                val best = bucket.bestSeconds
                if (best != null && (fastestSeconds == null || best < fastestSeconds)) {
                    fastestSeconds = best
                    fastestVariant = meta.kind
                }
            }
        }

        RecordsUiState(
            conqueredSlots = conqueredSlots,
            masteredLessons = completedLessons.size,
            totalSolved = totalSolved,
            fastestSeconds = fastestSeconds,
            fastestVariant = fastestVariant,
            todayDate = todayDate,
            last28Days = last28Days,
            dailyCompletedSet = dailySet,
            dailyCompletedInWindow = last28Days.count { it in dailySet },
            statsByKey = stats
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000L),
        initialValue = RecordsUiState(todayDate = initialToday, last28Days = initial28Days)
    )
}
