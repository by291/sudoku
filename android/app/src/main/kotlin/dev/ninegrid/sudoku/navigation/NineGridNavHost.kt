package dev.ninegrid.sudoku.navigation

import androidx.compose.animation.ContentTransform
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.ui.NavDisplay
import androidx.navigationevent.NavigationEvent
import dev.ninegrid.sudoku.feature.academy.AcademyCatalogScreen
import dev.ninegrid.sudoku.feature.academy.LessonDetailScreen
import dev.ninegrid.sudoku.feature.archive.ArchiveScreen
import dev.ninegrid.sudoku.feature.home.HomeScreen
import dev.ninegrid.sudoku.feature.play.PlayScreen
import dev.ninegrid.sudoku.feature.records.RecordsScreen

/** Material 3 Emphasized Decelerate curve for crisp, weighted paper motion. */
private val PaperDecelerate = CubicBezierEasing(0.05f, 0.7f, 0.1f, 1.0f)

/** Material 3 Emphasized Accelerate curve for prompt exits without linger. */
private val PaperAccelerate = CubicBezierEasing(0.3f, 0.0f, 0.8f, 0.15f)

private const val SUBPAGE_ENTER_MS = 280
private const val SUBPAGE_POP_MS = 250
private const val PLAY_ENTER_MS = 300
private const val PLAY_POP_MS = 230

/**
 * Per-entry transition metadata for [PlayRoute]: a calm tactile scale-and-fade unfold
 * (0.95 → 1.0) that sets the Play canvas apart from horizontal subpage navigation.
 */
private val PlayRouteTransitions: Map<String, Any> =
    NavDisplay.transitionSpec {
        ContentTransform(
            targetContentEnter =
                scaleIn(
                    initialScale = 0.95f,
                    animationSpec = tween(PLAY_ENTER_MS, easing = PaperDecelerate)
                ) +
                    fadeIn(
                        animationSpec = tween(210, easing = PaperDecelerate)
                    ),
            initialContentExit =
                scaleOut(
                    targetScale = 1.03f,
                    animationSpec = tween(260, easing = PaperDecelerate)
                ) +
                    fadeOut(
                        animationSpec = tween(170, easing = PaperAccelerate)
                    ),
            targetContentZIndex = 1f
        )
    } +
        NavDisplay.popTransitionSpec {
            ContentTransform(
                targetContentEnter =
                    scaleIn(
                        initialScale = 1.03f,
                        animationSpec = tween(PLAY_POP_MS + 30, easing = PaperDecelerate)
                    ) +
                        fadeIn(
                            animationSpec = tween(190, easing = PaperDecelerate)
                        ),
                initialContentExit =
                    scaleOut(
                        targetScale = 0.95f,
                        animationSpec = tween(PLAY_POP_MS, easing = PaperAccelerate)
                    ) +
                        fadeOut(
                            animationSpec = tween(160, easing = PaperAccelerate)
                        ),
                targetContentZIndex = 0f
            )
        } +
        NavDisplay.predictivePopTransitionSpec { swipeEdge ->
            val driftSign = if (swipeEdge == NavigationEvent.EDGE_RIGHT) -1 else 1
            ContentTransform(
                targetContentEnter =
                    scaleIn(
                        initialScale = 0.97f,
                        animationSpec = tween(240, easing = PaperDecelerate)
                    ) +
                        fadeIn(
                            animationSpec = tween(200, easing = PaperDecelerate)
                        ),
                initialContentExit =
                    scaleOut(
                        targetScale = 0.90f,
                        animationSpec = tween(240, easing = PaperDecelerate)
                    ) +
                        slideOutHorizontally(
                            targetOffsetX = { fullWidth -> driftSign * (fullWidth / 14) },
                            animationSpec = tween(240, easing = PaperDecelerate)
                        ) +
                        fadeOut(
                            animationSpec = tween(180, easing = PaperAccelerate)
                        ),
                targetContentZIndex = 0f
            )
        }

/**
 * Pushes [route] onto a Navigation 3 back stack only when the current top entry does not already
 * represent the same destination, preventing rapid double-taps from stacking duplicate screens.
 *
 * For [PlayRoute], equivalence compares [PlayRoute.intent] rather than [PlayRoute.launchNonce]
 * because two taps of the same CTA generate distinct nonces for the same destination.
 */
internal fun MutableList<NavKey>.pushGuarded(route: NavKey): Boolean {
    val top = lastOrNull()
    val isDuplicate = when {
        top is PlayRoute && route is PlayRoute -> top.intent == route.intent
        else -> top == route
    }
    if (isDuplicate) return false

    add(route)
    return true
}

/**
 * Replaces the top back-stack entry only if [expectedTop] is still on top and differs from
 * [replacement], preventing a late tap during Predictive Back pop from overwriting the parent route.
 */
internal fun MutableList<NavKey>.replaceTopGuarded(
    expectedTop: NavKey,
    replacement: NavKey
): Boolean {
    if (lastOrNull() != expectedTop || expectedTop == replacement) return false
    this[lastIndex] = replacement
    return true
}

/**
 * Top-level game-style Hub-and-Spoke Navigation 3 graph (strictly no bottom navigation bar).
 *
 * Uses [rememberViewModelStoreNavEntryDecorator] so every pushed Play or Lesson entry gets an
 * isolated Hilt ViewModel lifecycle that clears cleanly upon Predictive Back pop, paired with
 * Paper & Ink shared-axis subpage slides and a dedicated zoom-unfold transition for [PlayRoute].
 */
@Composable
fun NineGridNavHost(
    onPlayScreenActiveChange: (Boolean) -> Unit
) {
    val backStack = rememberNavBackStack(HomeRoute)
    val isPlayTop = backStack.lastOrNull() is PlayRoute
    val latestOnPlayScreenActiveChange by rememberUpdatedState(onPlayScreenActiveChange)

    LaunchedEffect(isPlayTop) {
        latestOnPlayScreenActiveChange(isPlayTop)
    }

    val popBack: () -> Unit = {
        if (backStack.size > 1) {
            backStack.removeLastOrNull()
        }
    }

    NavDisplay(
        backStack = backStack,
        onBack = popBack,
        entryDecorators =
            listOf(
                rememberSaveableStateHolderNavEntryDecorator(),
                rememberViewModelStoreNavEntryDecorator()
            ),
        transitionSpec = {
            // Subtle Shared-Axis-X horizontal glide + fade for subpages
            ContentTransform(
                targetContentEnter =
                    slideInHorizontally(
                        initialOffsetX = { fullWidth -> (fullWidth * 0.18f).toInt() },
                        animationSpec = tween(SUBPAGE_ENTER_MS, easing = PaperDecelerate)
                    ) +
                        fadeIn(
                            animationSpec = tween(190, easing = PaperDecelerate)
                        ),
                initialContentExit =
                    slideOutHorizontally(
                        targetOffsetX = { fullWidth -> -(fullWidth * 0.06f).toInt() },
                        animationSpec = tween(SUBPAGE_ENTER_MS, easing = PaperDecelerate)
                    ) +
                        fadeOut(
                            animationSpec = tween(150, easing = PaperAccelerate)
                        ),
                targetContentZIndex = 1f
            )
        },
        popTransitionSpec = {
            // Mirror reverse horizontal parallax pop
            ContentTransform(
                targetContentEnter =
                    slideInHorizontally(
                        initialOffsetX = { fullWidth -> -(fullWidth * 0.06f).toInt() },
                        animationSpec = tween(SUBPAGE_POP_MS, easing = PaperDecelerate)
                    ) +
                        fadeIn(
                            animationSpec = tween(170, easing = PaperDecelerate)
                        ),
                initialContentExit =
                    slideOutHorizontally(
                        targetOffsetX = { fullWidth -> (fullWidth * 0.18f).toInt() },
                        animationSpec = tween(SUBPAGE_POP_MS, easing = PaperAccelerate)
                    ) +
                        fadeOut(
                            animationSpec = tween(150, easing = PaperAccelerate)
                        ),
                targetContentZIndex = 0f
            )
        },
        predictivePopTransitionSpec = { swipeEdge ->
            // Responsive Predictive Back scale + directional edge drift
            val driftSign = if (swipeEdge == NavigationEvent.EDGE_RIGHT) -1 else 1
            ContentTransform(
                targetContentEnter =
                    scaleIn(
                        initialScale = 0.97f,
                        animationSpec = tween(240, easing = PaperDecelerate)
                    ) +
                        fadeIn(
                            animationSpec = tween(200, easing = PaperDecelerate)
                        ),
                initialContentExit =
                    scaleOut(
                        targetScale = 0.92f,
                        animationSpec = tween(240, easing = PaperDecelerate)
                    ) +
                        slideOutHorizontally(
                            targetOffsetX = { fullWidth -> driftSign * (fullWidth / 10) },
                            animationSpec = tween(240, easing = PaperDecelerate)
                        ) +
                        fadeOut(
                            animationSpec = tween(190, easing = PaperAccelerate)
                        ),
                targetContentZIndex = 0f
            )
        },
        entryProvider =
            entryProvider {
                entry<HomeRoute> {
                    HomeScreen(
                        onLaunchPlay = { intent -> backStack.pushGuarded(PlayRoute(intent = intent)) },
                        onOpenAcademy = { backStack.pushGuarded(AcademyRoute) },
                        onOpenArchive = { tabIdx -> backStack.pushGuarded(ArchiveRoute(initialTabIndex = tabIdx)) },
                        onOpenRecords = { backStack.pushGuarded(RecordsRoute) }
                    )
                }

                entry<PlayRoute>(metadata = PlayRouteTransitions) { route ->
                    PlayScreen(
                        launchIntent = route.intent,
                        onNavigateBack = popBack
                    )
                }

                entry<ArchiveRoute> { route ->
                    ArchiveScreen(
                        initialTabIndex = route.initialTabIndex,
                        onNavigateBack = popBack,
                        onLaunchPlay = { intent -> backStack.pushGuarded(PlayRoute(intent = intent)) }
                    )
                }

                entry<RecordsRoute> {
                    RecordsScreen(
                        onNavigateBack = popBack,
                        onOpenAcademy = { backStack.pushGuarded(AcademyRoute) }
                    )
                }

                entry<AcademyRoute> {
                    AcademyCatalogScreen(
                        onNavigateBack = popBack,
                        onOpenLesson = { lessonId -> backStack.pushGuarded(LessonDetailRoute(lessonId)) }
                    )
                }

                entry<LessonDetailRoute> { route ->
                    LessonDetailScreen(
                        lessonId = route.lessonId,
                        onNavigateBack = popBack,
                        onOpenNextLesson = { nextId ->
                            backStack.replaceTopGuarded(
                                expectedTop = route,
                                replacement = LessonDetailRoute(nextId)
                            )
                        }
                    )
                }
            }
    )
}
