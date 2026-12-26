package dev.ninegrid.sudoku.core.data.repository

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
import dev.ninegrid.sudoku.core.model.BoardGeometry
import dev.ninegrid.sudoku.core.model.BookmarkedPuzzle
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.MatchRecord
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.StatBucket
import dev.ninegrid.sudoku.core.model.VariantKind
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Transactional repository owning long-term player records:
 * - 5×4 `(variant, difficulty)` completion counts and best times;
 * - Bounded 100-entry completed and abandoned match history;
 * - Curated puzzle bookmarks with 80-char notes and synced best times;
 * - Completed Daily Challenge calendar dates.
 */
@Singleton
class RecordsRepository
    @Inject
    constructor(
        private val transactionRunner: TransactionRunner,
        private val matchRecordDao: MatchRecordDao,
        private val bookmarkDao: BookmarkDao,
        private val statBucketDao: StatBucketDao,
        private val dailyCompletionDao: DailyCompletionDao,
        private val sessionDao: SessionDao,
    ) {
        companion object {
            const val MAX_HISTORY_ENTRIES = 100

            private val VARIANT_BY_NAME: Map<String, VariantKind> =
                VariantKind.entries.associateBy { it.name }
            private val DIFFICULTY_BY_NAME: Map<String, Difficulty> =
                Difficulty.entries.associateBy { it.name }
            private val OUTCOME_BY_NAME: Map<String, MatchOutcome> =
                MatchOutcome.entries.associateBy { it.name }
        }

        /** Observes all aggregate 5×4 stat buckets keyed by `StatBucket.keyOf(variant, difficulty)`. */
        fun observeStats(): Flow<Map<String, StatBucket>> =
            statBucketDao
                .observeAll()
                .map { rows ->
                    buildMap(rows.size) {
                        for (row in rows) {
                            val variant = VARIANT_BY_NAME[row.variant] ?: continue
                            val difficulty = DIFFICULTY_BY_NAME[row.difficulty] ?: continue
                            put(
                                row.key,
                                StatBucket(
                                    variant = variant,
                                    difficulty = difficulty,
                                    completedCount = row.completedCount,
                                    bestSeconds = row.bestSeconds,
                                ),
                            )
                        }
                    }
                }.flowOn(Dispatchers.Default)

        /** Observes up to 100 most recent match records ordered newest-first off the Main thread. */
        fun observeHistory(): Flow<List<MatchRecord>> =
            matchRecordDao
                .observeAll()
                .map { rows ->
                    rows.mapNotNull { it.toModelOrNull() }
                }.flowOn(Dispatchers.Default)

        /** Observes all curated bookmarks ordered newest-first off the Main thread. */
        fun observeBookmarks(): Flow<List<BookmarkedPuzzle>> =
            bookmarkDao
                .observeAll()
                .map { rows ->
                    rows.mapNotNull { it.toModelOrNull() }
                }.flowOn(Dispatchers.Default)

        /** Observes whether a specific `(variant, difficulty, seed)` puzzle is currently bookmarked. */
        fun observeIsBookmarked(
            variant: VariantKind,
            difficulty: Difficulty,
            seed: Long,
        ): Flow<Boolean> = bookmarkDao.observeExists(BookmarkedPuzzle.keyOf(variant, difficulty, seed))

        /** Observes sorted `YYYY-MM-DD` dates on which the Daily Challenge was completed. */
        fun observeDailyCompletedDates(): Flow<List<String>> = dailyCompletionDao.observeDates()

        /**
         * Atomically settles a won match in one SQLite transaction:
         * 1. Updates the 5×4 stat bucket (`completedCount` + `bestSeconds`);
         * 2. Inserts the `Won` history entry and trims history to 100 entries;
         * 3. Records [dateStr] in `daily_completions` when [isDaily] is true;
         * 4. Tightens `bestSeconds` on any matching bookmark;
         * 5. Clears the corresponding active session slot.
         */
        suspend fun recordCompletion(
            variant: VariantKind,
            difficulty: Difficulty,
            seconds: Int,
            seed: Long,
            mistakes: Int,
            hintsUsed: Int,
            isDaily: Boolean,
            dateStr: String = DailySeed.todayDateString(),
            nowMillis: Long = System.currentTimeMillis(),
        ) {
            val cleanSeconds = seconds.coerceAtLeast(0)
            val cleanMistakes = mistakes.coerceAtLeast(0)
            val cleanHints = hintsUsed.coerceAtLeast(0)

            transactionRunner.runInTransaction {
                // 1. Update aggregate 5×4 slot stats.
                val bucketKey = StatBucket.keyOf(variant, difficulty)
                val prevBucket = statBucketDao.getByKey(bucketKey)
                val nextBest =
                    if (prevBucket?.bestSeconds == null) {
                        cleanSeconds
                    } else {
                        minOf(prevBucket.bestSeconds, cleanSeconds)
                    }
                statBucketDao.upsert(
                    StatBucketEntity(
                        key = bucketKey,
                        variant = variant.name,
                        difficulty = difficulty.name,
                        completedCount = (prevBucket?.completedCount ?: 0) + 1,
                        bestSeconds = nextBest,
                    ),
                )

                // 2. Append match record and enforce 100-entry retention cap.
                matchRecordDao.insert(
                    MatchRecordEntity(
                        id = UUID.randomUUID().toString(),
                        date = dateStr,
                        finishedAt = nowMillis,
                        variant = variant.name,
                        difficulty = difficulty.name,
                        seed = seed,
                        outcome = MatchOutcome.Won.name,
                        seconds = cleanSeconds,
                        mistakes = cleanMistakes,
                        hintsUsed = cleanHints,
                        progressPct = null,
                        isDaily = isDaily,
                    ),
                )
                matchRecordDao.trimToLatest(MAX_HISTORY_ENTRIES)

                // 3. Stamp Daily Challenge completion date when applicable.
                if (isDaily) {
                    dailyCompletionDao.upsert(DailyCompletionEntity(date = dateStr, completedAt = nowMillis))
                }

                // 4. Tighten personal best on any matching bookmark.
                val bmKey = BookmarkedPuzzle.keyOf(variant, difficulty, seed)
                val existingBookmark = bookmarkDao.getByKey(bmKey)
                if (existingBookmark != null) {
                    val tightenedBest =
                        if (existingBookmark.bestSeconds == null) {
                            cleanSeconds
                        } else {
                            minOf(existingBookmark.bestSeconds, cleanSeconds)
                        }
                    if (tightenedBest != existingBookmark.bestSeconds) {
                        bookmarkDao.upsert(existingBookmark.copy(bestSeconds = tightenedBest))
                    }
                }

                // 5. Clear the finished active session slot.
                val slotKey =
                    if (isDaily) {
                        SavedSession.DAILY_SLOT_KEY
                    } else {
                        SavedSession.variantSlotKey(variant)
                    }
                sessionDao.deleteBySlot(slotKey)
            }
        }

        /**
         * Archives an abandoned game only when the player entered at least one digit or pencil mark.
         * Returns the inserted [MatchRecord], or `null` when the board had zero progress.
         */
        suspend fun recordAbandonedGame(
            variant: VariantKind,
            difficulty: Difficulty,
            seed: Long,
            seconds: Int,
            mistakes: Int,
            hintsUsed: Int,
            givens: List<Int>,
            values: List<Int>,
            notes: List<Int>,
            isDaily: Boolean,
            dateStr: String = DailySeed.todayDateString(),
            nowMillis: Long = System.currentTimeMillis(),
        ): MatchRecord? {
            if (!BoardGeometry.hasSessionProgress(givens, values, notes)) {
                return null
            }

            val progress = BoardGeometry.computeProgressPct(givens, values)
            val record =
                MatchRecord(
                    id = UUID.randomUUID().toString(),
                    date = dateStr,
                    finishedAt = nowMillis,
                    variant = variant,
                    difficulty = difficulty,
                    seed = seed,
                    outcome = MatchOutcome.Abandoned,
                    seconds = seconds.coerceAtLeast(0),
                    mistakes = mistakes.coerceAtLeast(0),
                    hintsUsed = hintsUsed.coerceAtLeast(0),
                    progressPct = progress,
                    isDaily = isDaily,
                )

            transactionRunner.runInTransaction {
                matchRecordDao.insert(
                    MatchRecordEntity(
                        id = record.id,
                        date = record.date,
                        finishedAt = record.finishedAt,
                        variant = record.variant.name,
                        difficulty = record.difficulty.name,
                        seed = record.seed,
                        outcome = record.outcome.name,
                        seconds = record.seconds,
                        mistakes = record.mistakes,
                        hintsUsed = record.hintsUsed,
                        progressPct = record.progressPct,
                        isDaily = record.isDaily,
                    ),
                )
                matchRecordDao.trimToLatest(MAX_HISTORY_ENTRIES)
            }

            return record
        }

        /**
         * Toggles bookmark state for `(variant, difficulty, seed)`.
         *
         * When creating a bookmark, automatically backfills `bestSeconds` from any prior won match
         * matching this exact puzzle seed. Returns `true` if now bookmarked, `false` if removed.
         */
        suspend fun toggleBookmark(
            variant: VariantKind,
            difficulty: Difficulty,
            seed: Long,
            nowMillis: Long = System.currentTimeMillis(),
        ): Boolean {
            val key = BookmarkedPuzzle.keyOf(variant, difficulty, seed)

            return transactionRunner.runInTransaction {
                val existing = bookmarkDao.getByKey(key)
                if (existing != null) {
                    bookmarkDao.deleteByKey(key)
                    return@runInTransaction false
                }

                val historicalBest = matchRecordDao.findBestWonSeconds(variant.name, difficulty.name, seed)
                bookmarkDao.upsert(
                    BookmarkEntity(
                        key = key,
                        variant = variant.name,
                        difficulty = difficulty.name,
                        seed = seed,
                        note = "",
                        createdAt = nowMillis,
                        bestSeconds = historicalBest,
                    ),
                )
                true
            }
        }

        /** Trims and saves a bookmark note (capped at [BookmarkedPuzzle.MAX_NOTE_LENGTH] chars). */
        suspend fun updateBookmarkNote(
            key: String,
            rawNote: String,
        ) {
            val cleaned = rawNote.trim().take(BookmarkedPuzzle.MAX_NOTE_LENGTH)
            val existing = bookmarkDao.getByKey(key) ?: return
            bookmarkDao.upsert(existing.copy(note = cleaned))
        }

        /** Removes a bookmark by [key]. */
        suspend fun removeBookmark(key: String) {
            bookmarkDao.deleteByKey(key)
        }

        /** Restores a previously deleted bookmark (used by Archive's Undo Snackbar). */
        suspend fun restoreBookmark(bookmark: BookmarkedPuzzle) {
            bookmarkDao.upsert(
                BookmarkEntity(
                    key = bookmark.key,
                    variant = bookmark.variant.name,
                    difficulty = bookmark.difficulty.name,
                    seed = bookmark.seed,
                    note = bookmark.note.take(BookmarkedPuzzle.MAX_NOTE_LENGTH),
                    createdAt = bookmark.createdAt,
                    bestSeconds = bookmark.bestSeconds,
                ),
            )
        }

        private fun MatchRecordEntity.toModelOrNull(): MatchRecord? {
            val v = VARIANT_BY_NAME[variant] ?: return null
            val d = DIFFICULTY_BY_NAME[difficulty] ?: return null
            val out = OUTCOME_BY_NAME[outcome] ?: return null

            return MatchRecord(
                id = id,
                date = date,
                finishedAt = finishedAt,
                variant = v,
                difficulty = d,
                seed = seed,
                outcome = out,
                seconds = seconds,
                mistakes = mistakes,
                hintsUsed = hintsUsed,
                progressPct = progressPct,
                isDaily = isDaily,
            )
        }

        private fun BookmarkEntity.toModelOrNull(): BookmarkedPuzzle? {
            val v = VARIANT_BY_NAME[variant] ?: return null
            val d = DIFFICULTY_BY_NAME[difficulty] ?: return null

            return BookmarkedPuzzle(
                key = key,
                variant = v,
                difficulty = d,
                seed = seed,
                note = note,
                createdAt = createdAt,
                bestSeconds = bestSeconds,
            )
        }
    }
