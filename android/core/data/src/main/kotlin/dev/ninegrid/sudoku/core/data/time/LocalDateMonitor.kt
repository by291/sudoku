package dev.ninegrid.sudoku.core.data.time

import dev.ninegrid.sudoku.core.model.DailySeed
import java.time.Clock
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Process-scoped calendar date stream keeping Home, Records, and Session repositories in sync
 * across midnight (`00:00`) rollovers or timezone changes.
 *
 * `MainActivity` invokes [refreshIfDateChanged] on every foreground resume (`ON_RESUME`), avoiding
 * background timers or alarms while guaranteeing zero stale-day UI.
 */
@Singleton
class LocalDateMonitor @Inject constructor(
    private val clock: Clock
) {
    private val _todayDateFlow = MutableStateFlow(DailySeed.todayDateString(clock))

    /** Current local calendar date formatted as canonical `YYYY-MM-DD`. */
    val todayDateFlow: StateFlow<String> = _todayDateFlow.asStateFlow()

    /**
     * Re-evaluates today's date against [clock] and emits a new value when the calendar day has
     * changed. Returns `true` if the date changed, `false` otherwise.
     */
    fun refreshIfDateChanged(): Boolean {
        val current = DailySeed.todayDateString(clock)
        if (current == _todayDateFlow.value) {
            return false
        }

        _todayDateFlow.value = current
        return true
    }
}
