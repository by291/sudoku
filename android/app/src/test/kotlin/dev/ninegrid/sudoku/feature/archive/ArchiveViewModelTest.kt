package dev.ninegrid.sudoku.feature.archive

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.viewModelScope
import dev.ninegrid.sudoku.core.model.BookmarkedPuzzle
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.testing.InMemoryDataFixtures
import dev.ninegrid.sudoku.core.testing.MutableClock
import java.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.isActive
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ArchiveViewModelTest {
    private val mainDispatcher = StandardTestDispatcher()

    @Before
    fun setUp() {
        Dispatchers.setMain(mainDispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    @Test
    fun `filters history by variant and status and supports undoable bookmark removal`() = runTest(mainDispatcher) {
        val fixtures = InMemoryDataFixtures()
        val repo = fixtures.recordsRepo

        repo.recordCompletion(VariantKind.Killer, Difficulty.Hard, 180, 101L, 1, 0, isDaily = true, dateStr = "2026-12-26")
        repo.recordAbandonedGame(
            variant = VariantKind.Classic,
            difficulty = Difficulty.Easy,
            seed = 202L,
            seconds = 40,
            mistakes = 0,
            hintsUsed = 0,
            givens = List(81) { if (it == 0) 0 else 1 },
            values = List(81) { 1 },
            notes = List(81) { 0 },
            isDaily = false,
            dateStr = "2026-12-26"
        )
        repo.toggleBookmark(VariantKind.Killer, Difficulty.Hard, 101L)

        val vm = ArchiveViewModel(repo, backgroundScope, fixtures.clock)
        val initial = vm.uiState.first { it.history.size == 2 && it.bookmarks.size == 1 }
        assertEquals(2, initial.filteredHistory.size)

        vm.setVariantFilter(VariantKind.Killer)
        vm.setStatusFilter(ArchiveStatusFilter.Daily)
        val filtered = vm.uiState.first { it.filteredHistory.size == 1 }
        assertEquals(101L, filtered.filteredHistory.single().seed)
        assertEquals(MatchOutcome.Won, filtered.filteredHistory.single().outcome)

        vm.resetFilters()
        assertEquals(
            2,
            vm.uiState
                .first { it.filteredHistory.size == 2 }
                .filteredHistory.size
        )

        // Remove bookmark, then restore it cleanly.
        val bm = initial.bookmarks.single()
        vm.removeBookmark(bm)
        runCurrent()
        assertTrue(
            vm.uiState
                .first { it.bookmarks.isEmpty() }
                .bookmarks
                .isEmpty()
        )

        vm.restoreBookmark(bm)
        runCurrent()
        assertEquals(
            BookmarkedPuzzle.keyOf(VariantKind.Killer, Difficulty.Hard, 101L),
            vm.uiState
                .first { it.bookmarks.size == 1 }
                .bookmarks
                .single()
                .key
        )
    }

    @Test
    fun `bookmark mutations run on persistenceScope and survive ViewModelStore clear cancelling viewModelScope`() = runTest(mainDispatcher) {
        val fixtures = InMemoryDataFixtures()
        val appScope = CoroutineScope(SupervisorJob() + mainDispatcher)
        val store = ViewModelStore()
        try {
            val factory =
                object : ViewModelProvider.Factory {
                    @Suppress("UNCHECKED_CAST")
                    override fun <T : ViewModel> create(modelClass: Class<T>): T = ArchiveViewModel(
                        fixtures.recordsRepo,
                        appScope,
                        fixtures.clock
                    ) as T
                }
            val vm = ViewModelProvider(store, factory)[ArchiveViewModel::class.java]

            vm.toggleBookmark(VariantKind.Classic, Difficulty.Medium, 4242L)
            // Clearing ViewModelStore genuinely cancels viewModelScope before the queued coroutine runs.
            store.clear()
            assertFalse("Expected ViewModelStore.clear() to cancel viewModelScope", vm.viewModelScope.isActive)

            runCurrent()

            val saved = fixtures.recordsRepo.observeBookmarks().first()
            assertEquals(1, saved.size)
            assertEquals(4242L, saved.single().seed)
        } finally {
            appScope.cancel()
        }
    }

    @Test
    fun `formatTimestamp delegates deterministically and returns empty string for non-positive epochs`() = runTest(mainDispatcher) {
        val fixedClock = MutableClock(Instant.parse("2026-12-26T12:00:00Z"))
        val fixtures = InMemoryDataFixtures(clock = fixedClock)
        val vm = ArchiveViewModel(fixtures.recordsRepo, backgroundScope, fixedClock)

        val epoch = Instant.parse("2026-12-26T09:30:00Z").toEpochMilli()
        assertEquals(
            DailySeed.formatRelativeTimestamp(epoch, fixedClock),
            vm.formatTimestamp(epoch)
        )
        assertEquals("", vm.formatTimestamp(0L))
        assertEquals("", vm.formatTimestamp(-1L))
    }
}
