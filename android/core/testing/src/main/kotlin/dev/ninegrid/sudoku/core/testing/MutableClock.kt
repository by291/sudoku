package dev.ninegrid.sudoku.core.testing

import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset

/**
 * Deterministic [Clock] implementation for pure JVM unit tests that can jump across midnight
 * or arbitrary durations without touching system wall time.
 */
class MutableClock(
    initialInstant: Instant = Instant.parse("2026-12-26T12:00:00Z"),
    private val zoneId: ZoneId = ZoneOffset.UTC
) : Clock() {
    @Volatile
    private var currentInstant: Instant = initialInstant

    override fun getZone(): ZoneId = zoneId

    override fun withZone(zone: ZoneId): Clock = MutableClock(currentInstant, zone)

    override fun instant(): Instant = currentInstant

    /** Sets the clock directly to [instant]. */
    fun setInstant(instant: Instant) {
        currentInstant = instant
    }

    /** Advances the clock forward by [duration]. */
    fun advanceBy(duration: Duration) {
        currentInstant = currentInstant.plus(duration)
    }
}
