package dev.ninegrid.sudoku.feature.academy

import android.content.Context
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import dev.ninegrid.sudoku.core.model.TechniqueLesson
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import javax.inject.Inject
import javax.inject.Singleton

/** Pure JSON parser for `shared/academy/lessons.json` / `assets/academy_lessons.json`. */
object AcademyCurriculumParser {
    private val json = Json { ignoreUnknownKeys = true }

    /** Decodes and orders all TechniqueLesson records by ascending [TechniqueLesson.order]. */
    fun parseLessons(rawJson: String): List<TechniqueLesson> = json.decodeFromString<List<TechniqueLesson>>(rawJson).sortedBy { it.order }
}

/** Source of the 23 verified Techniques Academy lessons (mockable in JVM unit tests). */
interface AcademyCurriculumSource {
    suspend fun loadLessons(): List<TechniqueLesson>
}

/**
 * Loads `assets/academy_lessons.json` once on `Dispatchers.IO` and caches the parsed 23-lesson
 * curriculum in memory for instant catalog and lesson detail transitions.
 */
@Singleton
class AssetAcademyCurriculumRepository
    @Inject
    constructor(
        @param:ApplicationContext private val context: Context,
    ) : AcademyCurriculumSource {
        private val mutex = Mutex()
        private var cached: List<TechniqueLesson>? = null

        override suspend fun loadLessons(): List<TechniqueLesson> {
            cached?.let { return it }

            return mutex.withLock {
                cached?.let { return@withLock it }

                val loaded =
                    withContext(Dispatchers.IO) {
                        context.assets.open("academy_lessons.json").bufferedReader(Charsets.UTF_8).use { reader ->
                            AcademyCurriculumParser.parseLessons(reader.readText())
                        }
                    }
                cached = loaded
                loaded
            }
        }
    }

@Module
@InstallIn(SingletonComponent::class)
abstract class AcademyModule {
    @Binds
    @Singleton
    abstract fun bindCurriculumSource(impl: AssetAcademyCurriculumRepository): AcademyCurriculumSource
}
