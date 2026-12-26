package dev.ninegrid.sudoku.feature.play

import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeMark
import kotlin.time.TimeSource
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * Drift-free monotonic elapsed-seconds clock for Zen Play.
 *
 * Unlike `while (isActive) { delay(1_000L); count++ }`, this clock measures elapsed intervals
 * against [timeSource] and banks sub-second remainders across pause/resume cycles so rapid
 * pausing never loses partial seconds and long sessions never accumulate coroutine scheduling drift.
 */
class MonotonicGameClock(
    private val timeSource: TimeSource = TimeSource.Monotonic
) {
    private val _elapsedSeconds = MutableStateFlow(0)

    /** Whole elapsed seconds stream observed solely by the leaf clock label in `PlayTopBar`. */
    val elapsedSeconds: StateFlow<Int> = _elapsedSeconds.asStateFlow()

    private var accumulatedDuration: Duration = Duration.ZERO
    private var runningSince: TimeMark? = null
    private var tickJob: Job? = null

    /** Resets the clock to [initialSeconds] and stops any running tick loop. */
    fun reset(initialSeconds: Int) {
        tickJob?.cancel()
        tickJob = null
        runningSince = null
        val clean = initialSeconds.coerceAtLeast(0)
        accumulatedDuration = clean.seconds
        _elapsedSeconds.value = clean
    }

    /** Starts ticking on [scope] if not already running, waking cleanly on whole-second boundaries. */
    fun start(scope: CoroutineScope) {
        if (runningSince != null && tickJob?.isActive == true) return

        if (runningSince == null) {
            runningSince = timeSource.markNow()
        }
        publishCurrentSeconds()

        tickJob?.cancel()
        tickJob = scope.launch {
            while (isActive && runningSince != null) {
                val totalMillis = totalDuration().inWholeMilliseconds
                val delayToNextSecond = (1_000L - (totalMillis % 1_000L)).coerceIn(16L, 1_000L)
                delay(delayToNextSecond)
                publishCurrentSeconds()
            }
        }
    }

    /**
     * Pauses the clock, banking the exact monotonic duration elapsed since [start], and returns
     * the updated whole-second total.
     */
    fun pause(): Int {
        tickJob?.cancel()
        tickJob = null
        val mark = runningSince
        if (mark != null) {
            accumulatedDuration += mark.elapsedNow()
            runningSince = null
        }
        return publishCurrentSeconds()
    }

    /** Returns the live elapsed whole seconds without mutating running state. */
    fun currentSeconds(): Int = totalDuration().inWholeSeconds.toInt().coerceAtLeast(0)

    private fun totalDuration(): Duration {
        val mark = runningSince
        return if (mark != null) accumulatedDuration + mark.elapsedNow() else accumulatedDuration
    }

    private fun publishCurrentSeconds(): Int {
        val seconds = currentSeconds()
        if (_elapsedSeconds.value != seconds) {
            _elapsedSeconds.value = seconds
        }
        return seconds
    }
}
