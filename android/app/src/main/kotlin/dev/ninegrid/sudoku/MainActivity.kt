package dev.ninegrid.sudoku

import android.graphics.Color
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dagger.hilt.android.AndroidEntryPoint
import dev.ninegrid.sudoku.core.data.preferences.UserPreferencesDataSource
import dev.ninegrid.sudoku.core.data.time.LocalDateMonitor
import dev.ninegrid.sudoku.core.model.ThemeMode
import dev.ninegrid.sudoku.core.model.UserPreferences
import dev.ninegrid.sudoku.core.ui.theme.NineGridTheme
import dev.ninegrid.sudoku.navigation.NineGridNavHost
import javax.inject.Inject

/**
 * Single-Activity host configuring Edge-to-Edge transparent system bars synced with the active
 * Paper & Ink theme polarity, foreground calendar date refresh across midnight rollovers, and
 * conditional `FLAG_KEEP_SCREEN_ON` during active Play sessions.
 */
@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @Inject
    lateinit var preferencesDataSource: UserPreferencesDataSource

    @Inject
    lateinit var localDateMonitor: LocalDateMonitor

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        setContent {
            val prefs by preferencesDataSource.preferencesFlow.collectAsStateWithLifecycle(
                initialValue = UserPreferences()
            )
            var isPlayActive by remember { mutableStateOf(false) }

            // Refresh calendar day whenever the app returns to foreground so midnight rollovers propagate.
            LifecycleResumeEffect(Unit) {
                localDateMonitor.refreshIfDateChanged()
                onPauseOrDispose {}
            }

            val isDark = when (prefs.themeMode) {
                ThemeMode.System -> isSystemInDarkTheme()
                ThemeMode.Light -> false
                ThemeMode.Dark -> true
            }

            // Sync transparent status & navigation bar icon contrast with active Paper & Ink palette.
            DisposableEffect(isDark) {
                val style = if (isDark) {
                    SystemBarStyle.dark(Color.TRANSPARENT)
                } else {
                    SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
                }
                enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
                onDispose {}
            }

            // Honor user's "对局时保持屏幕常亮" preference exclusively while on PlayScreen.
            DisposableEffect(prefs.keepScreenOn, isPlayActive) {
                if (prefs.keepScreenOn && isPlayActive) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
                onDispose {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
            }

            NineGridTheme(
                themeMode = prefs.themeMode,
                hapticsEnabled = prefs.hapticsEnabled
            ) {
                NineGridNavHost(
                    onPlayScreenActiveChange = { active -> isPlayActive = active }
                )
            }
        }
    }
}
