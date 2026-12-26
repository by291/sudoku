package dev.ninegrid.sudoku.core.data.di

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.preferencesDataStoreFile
import androidx.room.Room
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import dev.ninegrid.sudoku.core.data.db.BookmarkDao
import dev.ninegrid.sudoku.core.data.db.DailyCompletionDao
import dev.ninegrid.sudoku.core.data.db.LessonProgressDao
import dev.ninegrid.sudoku.core.data.db.MatchRecordDao
import dev.ninegrid.sudoku.core.data.db.NineGridDatabase
import dev.ninegrid.sudoku.core.data.db.RoomTransactionRunner
import dev.ninegrid.sudoku.core.data.db.SessionDao
import dev.ninegrid.sudoku.core.data.db.StatBucketDao
import dev.ninegrid.sudoku.core.data.db.TransactionRunner
import javax.inject.Qualifier
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

/**
 * Qualifier for an application-lifetime [CoroutineScope] used by fire-and-forget persistence
 * commits (session flushes, victory settlements, lesson mastery) that must survive ViewModel teardown.
 */
@Qualifier
@Retention(AnnotationRetention.BINARY)
annotation class ApplicationScope

/**
 * Hilt DI module providing the Room database, DAOs, transaction runner, and Preferences DataStore.
 */
@Module
@InstallIn(SingletonComponent::class)
object DataModule {

    private const val PREFERENCES_FILE_NAME = "ninegrid_preferences"

    @Provides
    @Singleton
    @ApplicationScope
    fun provideApplicationScope(): CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    @Provides
    @Singleton
    fun provideDatabase(@ApplicationContext context: Context): NineGridDatabase {
        return Room.databaseBuilder(
            context,
            NineGridDatabase::class.java,
            NineGridDatabase.DATABASE_NAME,
        ).build()
    }

    @Provides
    @Singleton
    fun provideTransactionRunner(database: NineGridDatabase): TransactionRunner {
        return RoomTransactionRunner(database)
    }

    @Provides
    fun provideSessionDao(database: NineGridDatabase): SessionDao = database.sessionDao()

    @Provides
    fun provideMatchRecordDao(database: NineGridDatabase): MatchRecordDao = database.matchRecordDao()

    @Provides
    fun provideBookmarkDao(database: NineGridDatabase): BookmarkDao = database.bookmarkDao()

    @Provides
    fun provideStatBucketDao(database: NineGridDatabase): StatBucketDao = database.statBucketDao()

    @Provides
    fun provideDailyCompletionDao(database: NineGridDatabase): DailyCompletionDao =
        database.dailyCompletionDao()

    @Provides
    fun provideLessonProgressDao(database: NineGridDatabase): LessonProgressDao =
        database.lessonProgressDao()

    @Provides
    @Singleton
    fun providePreferencesDataStore(@ApplicationContext context: Context): DataStore<Preferences> {
        return PreferenceDataStoreFactory.create(
            produceFile = { context.preferencesDataStoreFile(PREFERENCES_FILE_NAME) },
        )
    }
}
