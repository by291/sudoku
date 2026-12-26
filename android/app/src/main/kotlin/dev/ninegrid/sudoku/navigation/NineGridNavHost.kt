package dev.ninegrid.sudoku.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.ui.NavDisplay
import dev.ninegrid.sudoku.feature.academy.AcademyCatalogScreen
import dev.ninegrid.sudoku.feature.academy.LessonDetailScreen
import dev.ninegrid.sudoku.feature.archive.ArchiveScreen
import dev.ninegrid.sudoku.feature.home.HomeScreen
import dev.ninegrid.sudoku.feature.play.PlayScreen
import dev.ninegrid.sudoku.feature.records.RecordsScreen

/**
 * Top-level game-style Hub-and-Spoke Navigation 3 graph (strictly no bottom navigation bar).
 *
 * Uses [rememberViewModelStoreNavEntryDecorator] so every pushed Play or Lesson entry gets an
 * isolated Hilt ViewModel lifecycle that clears cleanly upon Predictive Back pop.
 */
@Composable
fun NineGridNavHost(
    onPlayScreenActiveChanged: (Boolean) -> Unit,
) {
    val backStack = rememberNavBackStack(HomeRoute)
    val isPlayTop = backStack.lastOrNull() is PlayRoute

    LaunchedEffect(isPlayTop) {
        onPlayScreenActiveChanged(isPlayTop)
    }

    val popBack: () -> Unit = {
        if (backStack.size > 1) {
            backStack.removeLastOrNull()
        }
    }

    NavDisplay(
        backStack = backStack,
        onBack = popBack,
        entryDecorators = listOf(
            rememberSaveableStateHolderNavEntryDecorator(),
            rememberViewModelStoreNavEntryDecorator(),
        ),
        entryProvider = entryProvider {
            entry<HomeRoute> {
                HomeScreen(
                    onLaunchPlay = { intent -> backStack.add(PlayRoute.from(intent)) },
                    onOpenAcademy = { backStack.add(AcademyRoute) },
                    onOpenArchive = { tabIdx -> backStack.add(ArchiveRoute(initialTabIndex = tabIdx)) },
                    onOpenRecords = { backStack.add(RecordsRoute) },
                )
            }

            entry<PlayRoute> { route ->
                PlayScreen(
                    launchIntent = route.toLaunchIntent(),
                    onNavigateBack = popBack,
                )
            }

            entry<ArchiveRoute> { route ->
                ArchiveScreen(
                    initialTabIndex = route.initialTabIndex,
                    onNavigateBack = popBack,
                    onLaunchPlay = { intent -> backStack.add(PlayRoute.from(intent)) },
                )
            }

            entry<RecordsRoute> {
                RecordsScreen(
                    onNavigateBack = popBack,
                    onOpenAcademy = { backStack.add(AcademyRoute) },
                )
            }

            entry<AcademyRoute> {
                AcademyCatalogScreen(
                    onNavigateBack = popBack,
                    onOpenLesson = { lessonId -> backStack.add(LessonDetailRoute(lessonId)) },
                )
            }

            entry<LessonDetailRoute> { route ->
                LessonDetailScreen(
                    lessonId = route.lessonId,
                    onNavigateBack = popBack,
                    onOpenNextLesson = { nextId ->
                        if (backStack.isNotEmpty()) {
                            backStack[backStack.lastIndex] = LessonDetailRoute(nextId)
                        }
                    },
                )
            }
        },
    )
}
