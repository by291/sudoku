package dev.ninegrid.sudoku.core.model

/**
 * Pure multi-variant Sudoku geometry, peer derivation, conflict detection, and candidate math.
 *
 * Mirrors `web/src/lib/conflicts.ts` so cell highlights, auto-pruned pencil notes, conflict
 * indicators, and Academy candidate masks match the Web client identically across all 5 variants.
 */
object BoardGeometry {

    private val KNIGHT_OFFSETS: Array<IntArray> = arrayOf(
        intArrayOf(-2, -1),
        intArrayOf(-2, 1),
        intArrayOf(-1, -2),
        intArrayOf(-1, 2),
        intArrayOf(1, -2),
        intArrayOf(1, 2),
        intArrayOf(2, -1),
        intArrayOf(2, 1),
    )

    /** Returns the 0..8 region index for [cell], honoring irregular [regions] on Jigsaw boards. */
    fun regionOf(cell: Int, regions: List<Int>?): Int {
        if (regions != null && regions.size == 81) {
            return regions[cell]
        }

        val row = cell / 9
        val col = cell % 9
        return (row / 3) * 3 + (col / 3)
    }

    /** Returns all cells reachable via a single chess knight jump from [cell]. */
    fun getKnightPeers(cell: Int): Set<Int> {
        val row = cell / 9
        val col = cell % 9
        val out = LinkedHashSet<Int>(8)

        for (offset in KNIGHT_OFFSETS) {
            val nr = row + offset[0]
            val nc = col + offset[1]
            if (nr in 0..8 && nc in 0..8) {
                out.add(nr * 9 + nc)
            }
        }

        return out
    }

    /**
     * Returns all distinct peer cells constrained against [cell] under [variant], excluding [cell]
     * itself (rows, columns, 3×3 or Jigsaw regions, diagonals, Killer cages, and Anti-Knight jumps).
     */
    fun getPeerCells(
        variant: VariantKind,
        cell: Int,
        regions: List<Int>? = null,
        cages: List<Cage> = emptyList(),
    ): Set<Int> {
        val peers = LinkedHashSet<Int>(32)
        val row = cell / 9
        val col = cell % 9

        // Row and column peers.
        for (i in 0 until 9) {
            peers.add(row * 9 + i)
            peers.add(i * 9 + col)
        }

        // Standard 3×3 box or irregular Jigsaw region peers.
        if (variant == VariantKind.Jigsaw && regions != null && regions.size == 81) {
            val targetRegion = regions[cell]
            for (i in 0 until 81) {
                if (regions[i] == targetRegion) {
                    peers.add(i)
                }
            }
        } else {
            val boxRow = (row / 3) * 3
            val boxCol = (col / 3) * 3
            for (dr in 0 until 3) {
                for (dc in 0 until 3) {
                    peers.add((boxRow + dr) * 9 + (boxCol + dc))
                }
            }
        }

        // Main diagonal and anti-diagonal peers.
        if (variant == VariantKind.Diagonal) {
            if (row == col) {
                for (i in 0 until 9) {
                    peers.add(i * 9 + i)
                }
            }
            if (row + col == 8) {
                for (i in 0 until 9) {
                    peers.add(i * 9 + (8 - i))
                }
            }
        }

        // Chess knight peers.
        if (variant == VariantKind.AntiKnight) {
            peers.addAll(getKnightPeers(cell))
        }

        // Killer cage intra-cage uniqueness peers.
        if (variant == VariantKind.Killer) {
            for (cage in cages) {
                if (cell in cage.cells) {
                    peers.addAll(cage.cells)
                }
            }
        }

        peers.remove(cell)
        return peers
    }

    /** Convenience overload deriving variant geometry directly from a [Puzzle]. */
    fun getPeerCells(puzzle: Puzzle, cell: Int): Set<Int> {
        return getPeerCells(
            variant = puzzle.variant,
            cell = cell,
            regions = puzzle.regions,
            cages = puzzle.cages,
        )
    }

    /**
     * Finds every cell currently violating any rule of [variant] on [values]:
     * - Duplicate non-zero digits among any pair of peers;
     * - Killer cage sum overflow (partial sum > target) or mismatched full-cage sum.
     */
    fun findConflictCells(
        variant: VariantKind,
        values: IntArray,
        regions: List<Int>? = null,
        cages: List<Cage> = emptyList(),
    ): Set<Int> {
        val conflicts = HashSet<Int>()

        for (cell in 0 until 81) {
            val digit = values[cell]
            if (digit == 0) continue

            for (peer in getPeerCells(variant, cell, regions, cages)) {
                if (values[peer] == digit) {
                    conflicts.add(cell)
                    conflicts.add(peer)
                }
            }
        }

        if (variant == VariantKind.Killer) {
            for (cage in cages) {
                var sum = 0
                var filledCount = 0
                val seenDigits = HashMap<Int, MutableList<Int>>()

                for (idx in cage.cells) {
                    val digit = values[idx]
                    if (digit != 0) {
                        sum += digit
                        filledCount += 1
                        seenDigits.getOrPut(digit) { mutableListOf() }.add(idx)
                    }
                }

                for (dupCells in seenDigits.values) {
                    if (dupCells.size > 1) {
                        conflicts.addAll(dupCells)
                    }
                }

                val isFull = filledCount == cage.cells.size
                if (sum > cage.sum || (isFull && sum != cage.sum)) {
                    for (idx in cage.cells) {
                        if (values[idx] != 0) {
                            conflicts.add(idx)
                        }
                    }
                }
            }
        }

        return conflicts
    }

    /** Convenience overload accepting `List<Int>` values and a [Puzzle]. */
    fun findConflictCells(puzzle: Puzzle, values: List<Int>): Set<Int> {
        return findConflictCells(
            variant = puzzle.variant,
            values = values.toIntArray(),
            regions = puzzle.regions,
            cages = puzzle.cages,
        )
    }

    /**
     * Computes 9-bit candidate masks (`bit (d - 1)` for digit `d in 1..9`) for every empty cell
     * under [variant], optionally substituting explicit [overrides] for narrowed Academy states.
     */
    fun computeCandidateMasks(
        variant: VariantKind,
        board: IntArray,
        regions: List<Int>? = null,
        cages: List<Cage> = emptyList(),
        overrides: Map<Int, List<Int>> = emptyMap(),
    ): IntArray {
        val masks = IntArray(81)

        for (cell in 0 until 81) {
            if (board[cell] != 0) continue

            val customDigits = overrides[cell]
            if (customDigits != null) {
                var mask = 0
                for (digit in customDigits) {
                    if (digit in 1..9) {
                        mask = mask or (1 shl (digit - 1))
                    }
                }
                masks[cell] = mask
                continue
            }

            var used = 0
            for (peer in getPeerCells(variant, cell, regions, cages)) {
                val digit = board[peer]
                if (digit in 1..9) {
                    used = used or (1 shl (digit - 1))
                }
            }

            masks[cell] = 0x1FF and used.inv()
        }

        return masks
    }

    /** Convenience overload accepting a [Puzzle] and `List<Int>` board values. */
    fun computeCandidateMasks(puzzle: Puzzle, values: List<Int>): List<Int> {
        return computeCandidateMasks(
            variant = puzzle.variant,
            board = values.toIntArray(),
            regions = puzzle.regions,
            cages = puzzle.cages,
        ).toList()
    }

    /** Parses an 81-character Sudoku board string (`0` or `.` for empty cells) into `List<Int>`. */
    fun parseBoardString(raw: String): List<Int> {
        val digits = ArrayList<Int>(81)

        for (ch in raw) {
            when {
                ch in '1'..'9' -> digits.add(ch - '0')
                ch == '0' || ch == '.' -> digits.add(0)
            }
        }

        require(digits.size == 81) { "Expected 81 board cells, got ${digits.size}" }
        return digits
    }

    /** Returns true when a session contains at least one player-entered digit or pencil mark. */
    fun hasSessionProgress(givens: List<Int>, values: List<Int>, notes: List<Int>): Boolean {
        for (i in 0 until 81) {
            if ((givens[i] == 0 && values[i] != 0) || notes[i] != 0) {
                return true
            }
        }

        return false
    }

    /** Computes rounded completion percentage (`0..100`) of player-filled empty cells. */
    fun computeProgressPct(givens: List<Int>, values: List<Int>): Int {
        var emptyTotal = 0
        var filledCount = 0

        for (i in 0 until 81) {
            if (givens[i] == 0) {
                emptyTotal += 1
                if (values[i] != 0) {
                    filledCount += 1
                }
            }
        }

        if (emptyTotal == 0) return 100
        return ((filledCount * 100.0) / emptyTotal).toInt().coerceIn(0, 100)
    }
}
