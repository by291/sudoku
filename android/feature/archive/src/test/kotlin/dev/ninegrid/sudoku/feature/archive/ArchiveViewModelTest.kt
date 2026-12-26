package dev.ninegrid.sudoku.feature.archive

import dev.ninegrid.sudoku.core.data.db.ActiveSessionEntity
import dev.ninegrid.sudoku.core.data.db.BookmarkDao
import dev.ninegrid.sudoku.core.data.db.BookmarkEntity
import dev.ninegrid.sudoku.core.data.db.DailyCompletionDao
import dev.ninegrid.sudoku.core.data.db.DailyCompletionEntity
import dev.ninegrid.sudoku.core.data.db.MatchRecordDao
import dev.ninegrid.sudoku.core.data.db.MatchRecordEntity
import dev.ninegrid.sudoku.core.data.db.SessionDao
import dev.ninegrid.sudoku.core.data.db.StatBucketDao
import dev.ninegrid.sudoku.core.data.db.StatBucketEntity
import dev.ninegrid.sudoku.core.data.db.TransactionRunner
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.model.BookmarkedPuzzle
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.VariantKind
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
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
    fun `filters history by variant and status and supports undoable bookmark removal`() =
        runTest(mainDispatcher) {
            val matchDao = FakeMatchDao()
            val bookmarkDao = FakeBookmarkDao()
            val tx =
                object : TransactionRunner {
                    override suspend fun <T> runInTransaction(block: suspend () -> T): T = block()
                }
            val repo = RecordsRepository(tx, matchDao, bookmarkDao, FakeStatDao(), FakeDailyDao(), FakeSessionDao())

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
                dateStr = "2026-12-26",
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
                    .filteredHistory.size,
            )

            // Remove bookmark, then restore it cleanly.
            val bm = initial.bookmarks.single()
            vm.removeBookmark(bm)
            runCurrent()
            assertTrue(
                vm.uiState
                    .first { it.bookmarks.isEmpty() }
                    .bookmarks
                    .isEmpty(),
            )

            vm.restoreBookmark(bm)
            runCurrent()
            assertEquals(
                BookmarkedPuzzle.keyOf(VariantKind.Killer, Difficulty.Hard, 101L),
                vm.uiState
                    .first { it.bookmarks.size == 1 }
                    .bookmarks
                    .single()
                    .key,
            )
        }

    private class FakeSessionDao : SessionDao {
        private val items = MutableStateFlow<Map<String, ActiveSessionEntity>>(emptyMap())

        override fun observeAll(): Flow<List<ActiveSessionEntity>> = items.map { it.values.toList() }

        override suspend fun getBySlot(slotKey: String): ActiveSessionEntity? = items.value[slotKey]

        override suspend fun upsert(entity: ActiveSessionEntity) {
            items.value = items.value + (entity.slotKey to entity)
        }

        override suspend fun deleteBySlot(slotKey: String) {
            items.value = items.value - slotKey
        }
    }

    private class FakeMatchDao : MatchRecordDao {
        private val items = MutableStateFlow<List<MatchRecordEntity>>(emptyList())

        override fun observeAll(): Flow<List<MatchRecordEntity>> = items.map { it.sortedByDescending { r -> r.finishedAt } }

        override suspend fun insert(entity: MatchRecordEntity) {
            items.value = listOf(entity) + items.value
        }

        override suspend fun trimToLatest(limit: Int) = Unit

        override suspend fun findBestWonSeconds(
            variant: String,
            difficulty: String,
            seed: Long,
        ): Int? = null
    }

    private class FakeBookmarkDao : BookmarkDao {
        private val items = MutableStateFlow<Map<String, BookmarkEntity>>(emptyMap())

        override fun observeAll(): Flow<List<BookmarkEntity>> = items.map { it.values.sortedByDescending { b -> b.createdAt } }

        override fun observeExists(key: String): Flow<Boolean> = items.map { key in it }

        override suspend fun getByKey(key: String): BookmarkEntity? = items.value[key]

        override suspend fun upsert(entity: BookmarkEntity) {
            items.value = items.value + (entity.key to entity)
        }

        override suspend fun deleteByKey(key: String) {
            items.value = items.value - key
        }
    }

    private class FakeStatDao : StatBucketDao {
        private val items = MutableStateFlow<Map<String, StatBucketEntity>>(emptyMap())

        override fun observeAll(): Flow<List<StatBucketEntity>> = items.map { it.values.toList() }

        override suspend fun getByKey(key: String): StatBucketEntity? = items.value[key]

        override suspend fun upsert(entity: StatBucketEntity) {
            items.value = items.value + (entity.key to entity)
        }
    }

    private class FakeDailyDao : DailyCompletionDao {
        private val items = MutableStateFlow<Map<String, DailyCompletionEntity>>(emptyMap())

        override fun observeDates(): Flow<List<String>> = items.map { it.keys.sorted() }

        override suspend fun upsert(entity: DailyCompletionEntity) {
            items.value = items.value + (entity.date to entity)
        }
    }
}
