package dev.ninegrid.sudoku.feature.play

import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TestTimeSource
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class MonotonicGameClockTest {
    @Test
    fun `preserves sub-second elapsed fractions across multiple pause and resume cycles`() = runTest {
        val timeSource = TestTimeSource()
        val clock = MonotonicGameClock(timeSource)

        clock.reset(0)

        // Three 400ms bursts = 1,200ms total -> must advance to 1 full second instead of truncating to 0.
        repeat(3) {
            clock.start(backgroundScope)
            timeSource += 400.milliseconds
            clock.pause()
        }

        assertEquals(1, clock.currentSeconds())
        assertEquals(1, clock.elapsedSeconds.value)
    }

    @Test
    fun `reset sets initial offset and stops any previously running loop`() = runTest {
        val clock = MonotonicGameClock(testScheduler.timeSource)

        clock.reset(12)
        assertEquals(12, clock.elapsedSeconds.value)

        clock.start(backgroundScope)
        advanceTimeBy(3_000L)
        runCurrent()
        assertEquals(15, clock.elapsedSeconds.value)

        clock.reset(5)
        advanceTimeBy(4_000L)
        runCurrent()
        // Must remain frozen at 5 until start() is called again.
        assertEquals(5, clock.elapsedSeconds.value)
    }

    @Test
    fun `tracks 60 seconds cleanly without cumulative delay drift`() = runTest {
        val timeSource = TestTimeSource()
        val clock = MonotonicGameClock(timeSource)

        clock.reset(0)
        clock.start(backgroundScope)

        // Simulate 60 seconds elapsed on monotonic clock.
        timeSource += 60.seconds
        assertEquals(60, clock.pause())
        assertEquals(60, clock.elapsedSeconds.value)
    }
}
