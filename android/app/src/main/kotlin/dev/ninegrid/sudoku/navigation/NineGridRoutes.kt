package dev.ninegrid.sudoku.navigation

import androidx.navigation3.runtime.NavKey
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import dev.ninegrid.sudoku.core.model.VariantKind
import kotlinx.serialization.Serializable

/** Type-safe Navigation 3 destination keys forming the Hub-and-Spoke navigation graph. */
@Serializable
data object HomeRoute : NavKey

@Serializable
data class PlayRoute(
    val variant: VariantKind,
    val difficulty: Difficulty,
    val seed: Long? = null,
    val isDaily: Boolean = false,
    val resumeSaved: Boolean = false,
    val launchNonce: Long = System.nanoTime(),
) : NavKey {
    fun toLaunchIntent(): PlayLaunchIntent =
        PlayLaunchIntent(
            variant = variant,
            difficulty = difficulty,
            seed = seed,
            isDaily = isDaily,
            resumeSaved = resumeSaved,
        )

    companion object {
        fun from(intent: PlayLaunchIntent): PlayRoute =
            PlayRoute(
                variant = intent.variant,
                difficulty = intent.difficulty,
                seed = intent.seed,
                isDaily = intent.isDaily,
                resumeSaved = intent.resumeSaved,
            )
    }
}

@Serializable
data class ArchiveRoute(
    val initialTabIndex: Int = 0,
) : NavKey

@Serializable
data object RecordsRoute : NavKey

@Serializable
data object AcademyRoute : NavKey

@Serializable
data class LessonDetailRoute(
    val lessonId: String,
) : NavKey
