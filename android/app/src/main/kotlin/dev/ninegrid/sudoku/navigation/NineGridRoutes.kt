package dev.ninegrid.sudoku.navigation

import androidx.navigation3.runtime.NavKey
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import kotlinx.serialization.Serializable

/** Type-safe Navigation 3 destination keys forming the Hub-and-Spoke navigation graph. */
@Serializable
data object HomeRoute : NavKey

/**
 * Play destination carrying a sealed [PlayLaunchIntent] plus a unique [launchNonce] so distinct
 * Play sessions never collide in Navigation 3's `ViewModelStore` decorator.
 */
@Serializable
data class PlayRoute(
    val intent: PlayLaunchIntent,
    val launchNonce: Long = System.nanoTime()
) : NavKey

@Serializable
data class ArchiveRoute(
    val initialTabIndex: Int = 0
) : NavKey

@Serializable
data object RecordsRoute : NavKey

@Serializable
data object AcademyRoute : NavKey

@Serializable
data class LessonDetailRoute(
    val lessonId: String
) : NavKey
