package dev.ninegrid.sudoku.feature.play.model

import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.DifficultyReport
import dev.ninegrid.sudoku.core.model.HintKind
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.TechniqueId
import dev.ninegrid.sudoku.core.model.VariantKind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class GameReducerTest {
    private fun twoEmptyPuzzle(seed: Long = 100L): Puzzle {
        // Valid classic completed board (standard shifted latin blocks).
        val sol =
            listOf(
                5,
                3,
                4,
                6,
                7,
                8,
                9,
                1,
                2,
                6,
                7,
                2,
                1,
                9,
                5,
                3,
                4,
                8,
                1,
                9,
                8,
                3,
                4,
                2,
                5,
                6,
                7,
                8,
                5,
                9,
                7,
                6,
                1,
                4,
                2,
                3,
                4,
                2,
                6,
                8,
                5,
                3,
                7,
                9,
                1,
                7,
                1,
                3,
                9,
                2,
                4,
                8,
                5,
                6,
                9,
                6,
                1,
                5,
                3,
                7,
                2,
                8,
                4,
                2,
                8,
                7,
                4,
                1,
                9,
                6,
                3,
                5,
                3,
                4,
                5,
                2,
                8,
                6,
                1,
                7,
                9
            )
        val givens =
            sol.toMutableList().apply {
                this[0] = 0 // true = 5
                this[1] = 0 // true = 3
            }
        return Puzzle(
            variant = VariantKind.Classic,
            difficulty = Difficulty.Easy,
            seed = seed,
            givens = givens,
            solution = sol,
            regions = null,
            cages = emptyList(),
            report = DifficultyReport(Difficulty.Easy, 80, 1, false, 0, 0)
        )
    }

    @Test
    fun `places digit, auto-prunes peer pencil marks, counts mistakes, and supports undo redo`() {
        val puzzle = twoEmptyPuzzle()
        var state = GameReducer.reduce(GameState.initial(), GameAction.LoadPuzzle(puzzle, isDaily = false))
        assertEquals(0, state.selectedCell)
        assertEquals(GameStatus.Playing, state.status)

        // Add note '5' on cell 1 (same row as cell 0).
        state = GameReducer.reduce(state, GameAction.SelectCell(1))
        state = GameReducer.reduce(state, GameAction.InputDigit(5, asNote = true))
        assertTrue((state.notes[1] and (1 shl 4)) != 0)

        // Placing wrong digit '9' in cell 0 increments mistakes.
        state = GameReducer.reduce(state, GameAction.SelectCell(0))
        state = GameReducer.reduce(state, GameAction.InputDigit(9))
        assertEquals(1, state.mistakes)
        assertEquals(9, state.values[0])

        // Placing correct digit '5' in cell 0 prunes peer note '5' from cell 1.
        state = GameReducer.reduce(state, GameAction.InputDigit(5))
        assertEquals(5, state.values[0])
        assertEquals(0, state.notes[1] and (1 shl 4))

        // Undo restores '9' and peer note '5'; Redo reapplies '5'.
        state = GameReducer.reduce(state, GameAction.Undo)
        assertEquals(9, state.values[0])
        assertTrue((state.notes[1] and (1 shl 4)) != 0)

        state = GameReducer.reduce(state, GameAction.Redo)
        assertEquals(5, state.values[0])
        assertEquals(0, state.notes[1] and (1 shl 4))
    }

    @Test
    fun `locked digit rapid entry places or toggles note directly on cell tap`() {
        val puzzle = twoEmptyPuzzle()
        var state = GameReducer.reduce(GameState.initial(), GameAction.LoadPuzzle(puzzle, isDaily = false))

        // Lock digit 5 via long press.
        state = GameReducer.reduce(state, GameAction.ToggleDigitLock(5))
        assertEquals(5, state.lockedDigit)

        // Tapping empty cell 0 immediately fills 5 while keeping digit 5 locked.
        state = GameReducer.reduce(state, GameAction.TapCellWithLock(0))
        assertEquals(5, state.values[0])
        assertEquals(5, state.lockedDigit)

        // Tapping locked digit 5 again unlocks rapid entry.
        state = GameReducer.reduce(state, GameAction.ToggleDigitLock(5))
        assertNull(state.lockedDigit)
    }

    @Test
    fun `two-stage logical hint applies target placement and transitions to Won`() {
        val puzzle = twoEmptyPuzzle()
        var state = GameReducer.reduce(GameState.initial(), GameAction.LoadPuzzle(puzzle, isDaily = false))

        // Fill cell 0 correctly first; cell 1 remains empty (true = 3).
        state = GameReducer.reduce(state, GameAction.InputDigit(5))

        val hint =
            HintKind.LogicalPlacement(
                primaryTechnique = TechniqueId.NakedSingle,
                targetCell = 1,
                value = 3
            )
        state = GameReducer.reduce(state, GameAction.SetHint(hint))
        assertEquals(1, state.hintsUsed)
        assertEquals(hint, state.activeHint)

        // Stage 2: Apply hint is blocked while paused (anti-cheat veil invariant).
        val pausedState = GameReducer.reduce(state, GameAction.SetPaused(true))
        val blocked = GameReducer.reduce(pausedState, GameAction.ApplyHint)
        assertEquals(0, blocked.values[1])
        assertEquals(GameStatus.Playing, blocked.status)

        // Unpaused Stage 2: Apply hint solves the board.
        state = GameReducer.reduce(state, GameAction.ApplyHint)
        assertEquals(3, state.values[1])
        assertEquals(GameStatus.Won, state.status)
        assertNull(state.activeHint)
    }

    @Test
    fun `history stack caps strictly at 200 snapshots and toggle all notes fills then clears`() {
        val puzzle = twoEmptyPuzzle()
        var state = GameReducer.reduce(GameState.initial(), GameAction.LoadPuzzle(puzzle, isDaily = false))

        state = GameReducer.reduce(state, GameAction.ToggleAllNotes)
        assertTrue(state.notes[0] != 0)
        assertTrue(state.notes[1] != 0)

        state = GameReducer.reduce(state, GameAction.ToggleAllNotes)
        assertEquals(0, state.notes[0])
        assertEquals(0, state.notes[1])

        repeat(215) { i ->
            state = GameReducer.reduce(state, GameAction.InputDigit((i % 9) + 1, asNote = true))
        }
        assertEquals(GameReducer.MAX_HISTORY, state.history.size)
        assertFalse(state.paused)
    }

    @Test
    fun `undo and redo are blocked while paused`() {
        val puzzle = twoEmptyPuzzle()
        var state = GameReducer.reduce(GameState.initial(), GameAction.LoadPuzzle(puzzle, isDaily = false))
        state = GameReducer.reduce(state, GameAction.InputDigit(9))
        assertEquals(9, state.values[0])

        val pausedAfterEdit = GameReducer.reduce(state, GameAction.SetPaused(true))
        assertTrue(GameReducer.reduce(pausedAfterEdit, GameAction.Undo) === pausedAfterEdit)
        assertEquals(9, GameReducer.reduce(pausedAfterEdit, GameAction.Undo).values[0])

        // Undo while unpaused to populate future stack, then verify Redo is blocked while paused.
        val undone = GameReducer.reduce(state, GameAction.Undo)
        assertEquals(0, undone.values[0])
        val pausedAfterUndo = GameReducer.reduce(undone, GameAction.SetPaused(true))
        assertTrue(GameReducer.reduce(pausedAfterUndo, GameAction.Redo) === pausedAfterUndo)
        assertEquals(0, GameReducer.reduce(pausedAfterUndo, GameAction.Redo).values[0])
    }

    @Test
    fun `toggleAllNotes is a no-op when candidate masks are unchanged and preserves redo stack`() {
        val puzzle = twoEmptyPuzzle()
        var state = GameReducer.reduce(GameState.initial(), GameAction.LoadPuzzle(puzzle, isDaily = false))

        // Populate a redo entry first by making an edit and undoing it.
        state = GameReducer.reduce(state, GameAction.InputDigit(9))
        state = GameReducer.reduce(state, GameAction.Undo)
        assertEquals(1, state.future.size)

        // Fill cell 0 with '3' (same row as cell 1) and cell 1 with '5' so every empty cell is filled
        // (wait: use a board where cell 0 has 0 legal candidates by putting '5' in cell 1).
        val zeroCandidateState =
            state.copy(
                values = state.values.toMutableList().apply { this[1] = 5 },
                notes = List(81) { 0 }
            )
        // Cell 0's only legal digit '5' is now blocked in its row -> computed mask is 0 == existing notes.
        val afterToggle = GameReducer.reduce(zeroCandidateState, GameAction.ToggleAllNotes)
        assertTrue(afterToggle === zeroCandidateState)
        assertEquals(zeroCandidateState.history, afterToggle.history)
        assertEquals(1, afterToggle.future.size)
    }

    @Test
    fun `tapCellWithLock on a given cell updates selection only and returns identical instance when already selected`() {
        val puzzle = twoEmptyPuzzle()
        var state = GameReducer.reduce(GameState.initial(), GameAction.LoadPuzzle(puzzle, isDaily = false))
        state = GameReducer.reduce(state, GameAction.ToggleDigitLock(5))

        // Cell 2 is a fixed given ('4'): tapping it must NOT mutate values, notes, or history.
        val tappedGiven = GameReducer.reduce(state, GameAction.TapCellWithLock(2))
        assertEquals(2, tappedGiven.selectedCell)
        assertEquals(state.values, tappedGiven.values)
        assertEquals(state.notes, tappedGiven.notes)
        assertTrue(tappedGiven.history.isEmpty())

        // Tapping the same already-selected given cell returns the exact same reference.
        val tappedSameGiven = GameReducer.reduce(tappedGiven, GameAction.TapCellWithLock(2))
        assertTrue(tappedSameGiven === tappedGiven)
    }

    @Test
    fun `setHint does not increment hintsUsed for AlreadySolved or duplicate active hint`() {
        val puzzle = twoEmptyPuzzle()
        var state = GameReducer.reduce(GameState.initial(), GameAction.LoadPuzzle(puzzle, isDaily = false))

        state = GameReducer.reduce(state, GameAction.SetHint(HintKind.AlreadySolved))
        assertEquals(0, state.hintsUsed)
        assertEquals(HintKind.AlreadySolved, state.activeHint)

        val mistakeHint = HintKind.MistakeFound(wrongCells = listOf(0))
        state = GameReducer.reduce(state, GameAction.SetHint(mistakeHint))
        assertEquals(1, state.hintsUsed)

        // Setting the exact same MistakeFound hint again must not double-count hintsUsed.
        state = GameReducer.reduce(state, GameAction.SetHint(mistakeHint))
        assertEquals(1, state.hintsUsed)
    }
}
