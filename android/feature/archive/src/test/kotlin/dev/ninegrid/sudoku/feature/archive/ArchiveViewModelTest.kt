package dev.ninegrid.sudoku.feature.archive

import dev.ninegrid.sudoku.core.model.BookmarkedPuzzle
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.testing.InMemoryDataFixtures
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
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

        val vm = ArchiveViewModel(repo)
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
}
