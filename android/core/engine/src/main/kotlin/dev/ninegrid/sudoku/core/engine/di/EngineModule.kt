package dev.ninegrid.sudoku.core.engine.di

import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dev.ninegrid.sudoku.core.engine.NativeSudokuBridge
import dev.ninegrid.sudoku.core.engine.RustSudokuEngine
import dev.ninegrid.sudoku.core.engine.SudokuEngine
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob

/**
 * Hilt DI module wiring the singleton [RustSudokuEngine] with isolated generation and hint lanes.
 */
@Module
@InstallIn(SingletonComponent::class)
object EngineModule {

    @OptIn(ExperimentalCoroutinesApi::class)
    @Provides
    @Singleton
    fun provideSudokuEngine(): SudokuEngine {
        val generationLane = Dispatchers.Default.limitedParallelism(2)
        val hintLane = Dispatchers.Default.limitedParallelism(1)
        val prefetchLane = Dispatchers.Default.limitedParallelism(1)
        val prefetchScope = CoroutineScope(SupervisorJob() + prefetchLane)

        return RustSudokuEngine(
            invoker = NativeSudokuBridge,
            generationDispatcher = generationLane,
            hintDispatcher = hintLane,
            prefetchScope = prefetchScope,
            prefetchDispatcher = prefetchLane,
        )
    }
}
