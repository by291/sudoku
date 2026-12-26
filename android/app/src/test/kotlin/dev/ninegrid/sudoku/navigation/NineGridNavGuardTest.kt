package dev.ninegrid.sudoku.navigation

import androidx.navigation3.runtime.NavKey
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import dev.ninegrid.sudoku.core.model.VariantKind
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NineGridNavGuardTest {
    @Test
    fun `pushGuarded prevents duplicate consecutive pushes for singletons and equivalent destinations`() {
        val backStack = mutableListOf<NavKey>(HomeRoute)

        assertTrue(backStack.pushGuarded(RecordsRoute))
        assertFalse(backStack.pushGuarded(RecordsRoute))
        assertEquals(2, backStack.size)

        assertTrue(backStack.pushGuarded(AcademyRoute))
        assertFalse(backStack.pushGuarded(AcademyRoute))
        assertEquals(3, backStack.size)

        assertTrue(backStack.pushGuarded(LessonDetailRoute("x-wing")))
        assertFalse(backStack.pushGuarded(LessonDetailRoute("x-wing")))
        assertTrue(backStack.pushGuarded(LessonDetailRoute("xy-wing")))
        assertEquals(5, backStack.size)

        // Two rapid taps on the same Play CTA generate distinct launchNonces but share the same intent.
        assertTrue(backStack.pushGuarded(PlayRoute(intent = PlayLaunchIntent.Daily, launchNonce = 1L)))
        assertFalse(backStack.pushGuarded(PlayRoute(intent = PlayLaunchIntent.Daily, launchNonce = 2L)))
        assertEquals(6, backStack.size)

        // A genuinely distinct Play intent pushes cleanly.
        assertTrue(
            backStack.pushGuarded(
                PlayRoute(
                    intent = PlayLaunchIntent.NewGame(VariantKind.Classic, Difficulty.Medium),
                    launchNonce = 3L
                )
            )
        )
        assertEquals(7, backStack.size)
    }

    @Test
    fun `PlayRoute serializes sealed PlayLaunchIntent payload losslessly`() {
        val json = Json { encodeDefaults = true }
        val route = PlayRoute(
            intent = PlayLaunchIntent.Seeded(VariantKind.Killer, Difficulty.Hard, 123_456_789L),
            launchNonce = 42L
        )

        val encoded = json.encodeToString(PlayRoute.serializer(), route)
        val decoded = json.decodeFromString(PlayRoute.serializer(), encoded)
        assertEquals(route, decoded)
    }
}
