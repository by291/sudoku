/**
 * Comprehensive unit tests for `usePlayStore` (Zustand + `zundo` temporal history,
 * URL/refresh restoration, Daily Challenge midnight pinning & rematch archival,
 * async concurrency cancellation, and debounced session persistence).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Hint, Puzzle, VariantKind } from '@/lib/types';
import type { EnginePort } from '@/services/engine';
import { usePlayClockStore } from './usePlayClockStore';
import { usePlayStore } from './usePlayStore';
import { useRecordsStore } from './useRecordsStore';
import { useSessionStore } from './useSessionStore';

const SAMPLE_GIVENS = [
  5, 3, 0, 0, 7, 0, 0, 0, 0, 6, 0, 0, 1, 9, 5, 0, 0, 0, 0, 9, 8, 0, 0, 0, 0, 6, 0, 8, 0, 0, 0, 6, 0,
  0, 0, 3, 4, 0, 0, 8, 0, 3, 0, 0, 1, 7, 0, 0, 0, 2, 0, 0, 0, 6, 0, 6, 0, 0, 0, 0, 2, 8, 0, 0, 0, 0,
  4, 1, 9, 0, 0, 5, 0, 0, 0, 0, 8, 0, 0, 7, 9,
];

const SAMPLE_SOLUTION = [
  5, 3, 4, 6, 7, 8, 9, 1, 2, 6, 7, 2, 1, 9, 5, 3, 4, 8, 1, 9, 8, 3, 4, 2, 5, 6, 7, 8, 5, 9, 7, 6, 1,
  4, 2, 3, 4, 2, 6, 8, 5, 3, 7, 9, 1, 7, 1, 3, 9, 2, 4, 8, 5, 6, 9, 6, 1, 5, 3, 7, 2, 8, 4, 2, 8, 7,
  4, 1, 9, 6, 3, 5, 3, 4, 5, 2, 8, 6, 7, 1, 9,
];

function makePuzzle(
  variant: VariantKind = 'Classic',
  difficulty: Puzzle['difficulty'] = 'Easy',
  seed = 1001,
): Puzzle {
  return {
    variant,
    difficulty,
    seed,
    givens: [...SAMPLE_GIVENS],
    solution: [...SAMPLE_SOLUTION],
    regions: variant === 'Jigsaw' ? Array.from({ length: 81 }, (_, i) => Math.floor(i / 9)) : null,
    cages: variant === 'Killer' ? [{ cells: [0, 1], sum: 8 }] : [],
    report: {
      tier: difficulty,
      score: 40,
      maxLogicTier: 1,
      requiresSearch: false,
      backtracks: 0,
      searchNodes: 0,
    },
  };
}

function makeEngineStub(overrides: Partial<EnginePort> = {}): EnginePort {
  return {
    warmup: vi.fn(),
    generatePuzzle: vi.fn(),
    getHint: vi.fn(),
    prefetch: vi.fn(),
    cancelPendingGeneration: vi.fn(),
    dispose: vi.fn(),
    ...overrides,
  };
}

describe('usePlayStore (Zustand + zundo Play runtime controller)', () => {
  beforeEach(() => {
    localStorage.clear();
    usePlayStore.getState().reset();
    usePlayClockStore.getState().reset(0);
    useSessionStore.getState().reset();
    useRecordsStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('tracks only board edits in zundo history, guards pause/won undo, and clears history on puzzle switch', async () => {
    const first = makePuzzle('Classic', 'Easy', 101);
    const second = makePuzzle('Diagonal', 'Medium', 202);
    const engine = makeEngineStub({
      generatePuzzle: vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second),
    });

    await usePlayStore.getState().startNewGame('Classic', 'Easy', undefined, engine);
    expect(usePlayStore.temporal.getState().pastStates).toHaveLength(0);

    // Non-board mutations must never push undo entries.
    usePlayStore.getState().selectCell(3);
    usePlayStore.getState().toggleNotesMode();
    usePlayStore.getState().toggleNotesMode();
    usePlayStore.getState().setPaused(true);
    usePlayStore.getState().setPaused(false);
    expect(usePlayStore.temporal.getState().pastStates).toHaveLength(0);

    // Add notes {4, 6} in cell 3, then place 4 in row-peer cell 2 -> peer bit 4 is cleared.
    usePlayStore.getState().selectCell(3);
    usePlayStore.getState().inputDigit(4, true);
    usePlayStore.getState().inputDigit(6, true);
    usePlayStore.getState().selectCell(2);
    usePlayStore.getState().inputDigit(4);

    expect(usePlayStore.getState().values[2]).toBe(4);
    expect(usePlayStore.getState().notes[3] & (1 << 3)).toBe(0);
    expect(usePlayStore.getState().notes[3] & (1 << 5)).not.toBe(0);

    // Undo while paused must be blocked.
    usePlayStore.getState().setPaused(true);
    usePlayStore.getState().undo();
    expect(usePlayStore.getState().values[2]).toBe(4);
    usePlayStore.getState().setPaused(false);

    // Undo restores both board value and cleared peer note; redo while paused is blocked.
    usePlayStore.getState().undo();
    expect(usePlayStore.getState().values[2]).toBe(0);
    expect(usePlayStore.getState().notes[3] & (1 << 3)).not.toBe(0);

    usePlayStore.getState().setPaused(true);
    usePlayStore.getState().redo();
    expect(usePlayStore.getState().values[2]).toBe(0);
    usePlayStore.getState().setPaused(false);

    // Redo reapplies cleanly; a new edit clears the redo stack.
    usePlayStore.getState().redo();
    expect(usePlayStore.getState().values[2]).toBe(4);
    usePlayStore.getState().undo();
    expect(usePlayStore.temporal.getState().futureStates).toHaveLength(1);
    usePlayStore.getState().selectCell(3);
    usePlayStore.getState().inputDigit(6);
    expect(usePlayStore.temporal.getState().futureStates).toHaveLength(0);

    // Leave a non-empty redo stack before switching puzzles to confirm both stacks clear.
    usePlayStore.getState().undo();
    expect(usePlayStore.temporal.getState().futureStates).toHaveLength(1);

    // Loading a new puzzle clears undo/redo stacks completely.
    await usePlayStore.getState().startNewGame('Diagonal', 'Medium', undefined, engine);
    expect(usePlayStore.temporal.getState().pastStates).toHaveLength(0);
    expect(usePlayStore.temporal.getState().futureStates).toHaveLength(0);
  });

  it('restores the primary saved session on direct #/play refresh and preserves in-memory play on return', async () => {
    const hardPuzzle = makePuzzle('Classic', 'Hard', 404);
    const savedValues = [...hardPuzzle.givens];
    savedValues[2] = 4;

    useSessionStore.getState().saveNormalSession({
      puzzle: hardPuzzle,
      values: savedValues,
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 185,
      mistakes: 2,
      hintsUsed: 1,
      savedAt: 5_000,
    });

    const engine = makeEngineStub();

    // Direct refresh (intent === null, empty memory) restores Classic/Hard without generating or abandoning.
    await usePlayStore.getState().launchFromIntent(null, engine);

    expect(engine.generatePuzzle).not.toHaveBeenCalled();
    expect(usePlayStore.getState().puzzle?.difficulty).toBe('Hard');
    expect(usePlayStore.getState().values[2]).toBe(4);
    expect(usePlayClockStore.getState().displaySeconds).toBe(185);
    expect(useRecordsStore.getState().history).toHaveLength(0);

    // Make an edit so zundo history has an entry, then simulate returning to #/play with null intent.
    usePlayStore.getState().selectCell(3);
    usePlayStore.getState().inputDigit(6);
    expect(usePlayStore.temporal.getState().pastStates).toHaveLength(1);

    await usePlayStore.getState().launchFromIntent(null, engine);
    expect(usePlayStore.getState().values[3]).toBe(6);
    expect(usePlayStore.temporal.getState().pastStates).toHaveLength(1);
  });

  it('archives an existing normal variant save when starting a normal rematch after winning a Daily Challenge', async () => {
    const normalDiagonal = makePuzzle('Diagonal', 'Medium', 111);
    const normalValues = [...normalDiagonal.givens];
    normalValues[2] = 4;

    useSessionStore.getState().saveNormalSession({
      puzzle: normalDiagonal,
      values: normalValues,
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 90,
      mistakes: 1,
      hintsUsed: 0,
    });

    const dailyDiagonal = makePuzzle('Diagonal', 'Medium', 222);
    dailyDiagonal.givens = [...dailyDiagonal.solution];
    dailyDiagonal.givens[80] = 0;

    const freshDiagonal = makePuzzle('Diagonal', 'Medium', 333);
    const engine = makeEngineStub({
      generatePuzzle: vi
        .fn()
        .mockResolvedValueOnce(dailyDiagonal)
        .mockResolvedValueOnce(freshDiagonal),
    });

    // Launch and win today's Daily Challenge.
    await usePlayStore
      .getState()
      .launchFromIntent(
        { variant: 'Diagonal', difficulty: 'Medium', seed: 222, isDaily: true, resumeSaved: true },
        engine,
      );
    usePlayStore.getState().selectCell(80);
    usePlayStore.getState().inputDigit(dailyDiagonal.solution[80]);
    expect(usePlayStore.getState().status).toBe('won');
    expect(useRecordsStore.getState().history).toHaveLength(1);
    expect(useRecordsStore.getState().history[0]?.outcome).toBe('won');

    // Clicking "继续同玩法" starts a normal Diagonal/Medium game and archives the old normal save first.
    await usePlayStore.getState().startNewGame('Diagonal', 'Medium', { isDaily: false }, engine);

    expect(usePlayStore.getState().isDaily).toBe(false);
    expect(usePlayStore.getState().puzzle?.seed).toBe(333);
    expect(useRecordsStore.getState().history[0]).toMatchObject({
      variant: 'Diagonal',
      difficulty: 'Medium',
      seed: 111,
      outcome: 'abandoned',
    });
  });

  it('pins originating dailyDate across midnight rollover and ignores mismatched daily variant/seed on restore', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 25, 23, 59, 50));

    const yesterdayDaily = makePuzzle('Killer', 'Medium', 7777);
    const todayDaily = makePuzzle('Diagonal', 'Medium', 8888);
    const engine = makeEngineStub({
      generatePuzzle: vi
        .fn()
        .mockResolvedValueOnce(yesterdayDaily)
        .mockResolvedValueOnce(todayDaily),
    });

    await usePlayStore
      .getState()
      .launchFromIntent(
        { variant: 'Killer', difficulty: 'Medium', seed: 7777, isDaily: true, resumeSaved: true },
        engine,
      );
    expect(useSessionStore.getState().daily?.date).toBe('2026-12-25');

    // Cross midnight and flush: saved daily date remains '2026-12-25'.
    vi.setSystemTime(new Date(2026, 11, 26, 0, 1, 0));
    usePlayStore.getState().flushSession();
    expect(useSessionStore.getState().daily?.date).toBe('2026-12-25');

    // Even if same-day slot holds a different puzzle, launching today's daily generates fresh.
    useSessionStore.getState().saveDailySession('2026-12-26', {
      puzzle: yesterdayDaily,
      values: [...yesterdayDaily.givens],
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 10,
      mistakes: 0,
      hintsUsed: 0,
    });

    await usePlayStore
      .getState()
      .launchFromIntent(
        { variant: 'Diagonal', difficulty: 'Medium', seed: 8888, isDaily: true, resumeSaved: true },
        engine,
      );
    expect(engine.generatePuzzle).toHaveBeenCalledTimes(2);
    expect(usePlayStore.getState().puzzle?.seed).toBe(8888);
  });

  it('cancels stale generations, discards stale hints, and debounces routine edits by 450ms', async () => {
    vi.useFakeTimers();
    const classic = makePuzzle('Classic', 'Easy', 501);
    const killer = makePuzzle('Killer', 'Easy', 502);

    useSessionStore.getState().saveNormalSession({
      puzzle: classic,
      values: [...classic.givens],
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 15,
      mistakes: 0,
      hintsUsed: 0,
    });

    let resolveSlowKiller!: (p: Puzzle) => void;
    let resolveHint!: (h: Hint) => void;
    const cancelSpy = vi.fn();
    const engine = makeEngineStub({
      generatePuzzle: vi.fn(
        () =>
          new Promise<Puzzle>((resolve) => {
            resolveSlowKiller = resolve;
          }),
      ),
      getHint: vi.fn(
        () =>
          new Promise<Hint>((resolve) => {
            resolveHint = resolve;
          }),
      ),
      cancelPendingGeneration: cancelSpy,
    });

    // Launch slow Killer generation, then supersede with restored Classic session.
    const slowPromise = usePlayStore
      .getState()
      .launchFromIntent({ variant: 'Killer', difficulty: 'Easy', resumeSaved: false }, engine);
    await usePlayStore
      .getState()
      .launchFromIntent({ variant: 'Classic', difficulty: 'Easy', resumeSaved: true }, engine);

    expect(cancelSpy).toHaveBeenCalled();
    resolveSlowKiller(killer);
    await slowPromise;
    expect(usePlayStore.getState().puzzle?.seed).toBe(501);

    // Request a hint, then mutate board before hint arrives -> stale hint must be ignored.
    const hintPromise = usePlayStore.getState().requestHint(engine);
    usePlayStore.getState().selectCell(2);
    usePlayStore.getState().inputDigit(4);
    resolveHint({
      detail: {
        kind: 'RevealCell',
        targetCell: 3,
        value: 6,
      },
    });
    await hintPromise;
    expect(usePlayStore.getState().activeHint).toBeNull();

    // Debounced save: not flushed at 200ms, flushed after 450ms.
    expect(useSessionStore.getState().byVariant.Classic?.values[2]).toBe(0);
    vi.advanceTimersByTime(200);
    expect(useSessionStore.getState().byVariant.Classic?.values[2]).toBe(0);
    vi.advanceTimersByTime(300);
    expect(useSessionStore.getState().byVariant.Classic?.values[2]).toBe(4);
  });

  it('does not resurrect an abandoned puzzle on flush while a new generation is loading, and clears loading when resuming', async () => {
    const first = makePuzzle('Classic', 'Easy', 601);
    const second = makePuzzle('Classic', 'Easy', 602);
    let resolveSecond!: (p: Puzzle) => void;
    const cancelSpy = vi.fn();

    const engine = makeEngineStub({
      generatePuzzle: vi
        .fn()
        .mockResolvedValueOnce(first)
        .mockImplementationOnce(
          () =>
            new Promise<Puzzle>((resolve) => {
              resolveSecond = resolve;
            }),
        ),
      cancelPendingGeneration: cancelSpy,
    });

    await usePlayStore.getState().startNewGame('Classic', 'Easy', undefined, engine);
    usePlayStore.getState().selectCell(2);
    usePlayStore.getState().inputDigit(4);

    // Abandon current game and begin slow generation of the next puzzle.
    const nextPromise = usePlayStore.getState().confirmAbandonAndStartNew(engine);
    expect(usePlayStore.getState().loading).toBe(true);
    expect(usePlayStore.getState().puzzle).toBeNull();
    expect(useSessionStore.getState().byVariant.Classic).toBeUndefined();

    // Flushing while generating must NEVER write the old abandoned puzzle back into byVariant.
    usePlayStore.getState().flushSession();
    expect(useSessionStore.getState().byVariant.Classic).toBeUndefined();

    resolveSecond(second);
    await nextPromise;
    expect(usePlayStore.getState().puzzle?.seed).toBe(602);
  });

  it('preserves fast generation errorMsg across follow-up null-intent launches, records same-seed replays, and guards won undo/clearHint', async () => {
    vi.useFakeTimers();

    // 1. Fast generation failure must not be wiped by a follow-up `launchFromIntent(null, engine)`.
    const failingEngine = makeEngineStub({
      generatePuzzle: vi.fn().mockRejectedValueOnce(new Error('WASM boom')),
    });
    await usePlayStore
      .getState()
      .launchFromIntent(
        { variant: 'Killer', difficulty: 'Hard', resumeSaved: false },
        failingEngine,
      );
    expect(usePlayStore.getState().errorMsg).toContain('WASM boom');

    await usePlayStore.getState().launchFromIntent(null, failingEngine);
    expect(usePlayStore.getState().errorMsg).toContain('WASM boom');
    expect(failingEngine.generatePuzzle).toHaveBeenCalledTimes(1);

    // 2. Winning clears saved slot, blocks undo/redo, and replaying the same seed records a 2nd win.
    const almostSolved = makePuzzle('Classic', 'Easy', 515);
    almostSolved.givens = [...almostSolved.solution];
    almostSolved.givens[80] = 0;

    const replayEngine = makeEngineStub({
      generatePuzzle: vi.fn().mockResolvedValue(almostSolved),
      getHint: vi.fn().mockResolvedValue({
        detail: { kind: 'RevealCell', targetCell: 80, value: almostSolved.solution[80] },
      } satisfies Hint),
    });

    await usePlayStore
      .getState()
      .startNewGame('Classic', 'Easy', { seed: 515, isDaily: false }, replayEngine);
    expect(useSessionStore.getState().byVariant.Classic?.puzzle.seed).toBe(515);

    // Hint + clearHint must not pollute undo history; undo clears activeHint and schedules debounced save.
    await usePlayStore.getState().requestHint(replayEngine);
    expect(usePlayStore.getState().activeHint).not.toBeNull();
    usePlayStore.getState().clearHint();
    expect(usePlayStore.temporal.getState().pastStates).toHaveLength(0);

    // Place final digit -> won, saved slot cleared, undo blocked.
    usePlayStore.getState().selectCell(80);
    usePlayStore.getState().inputDigit(almostSolved.solution[80]);
    expect(usePlayStore.getState().status).toBe('won');
    expect(useSessionStore.getState().byVariant.Classic).toBeUndefined();
    expect(useRecordsStore.getState().history).toHaveLength(1);

    usePlayStore.getState().undo();
    expect(usePlayStore.getState().values[80]).toBe(almostSolved.solution[80]);

    // Replay the exact same seed and win a second time -> recorded as a 2nd match history entry.
    await usePlayStore
      .getState()
      .startNewGame('Classic', 'Easy', { seed: 515, isDaily: false }, replayEngine);
    usePlayStore.getState().selectCell(80);
    usePlayStore.getState().inputDigit(almostSolved.solution[80]);
    expect(useRecordsStore.getState().history).toHaveLength(2);
  });

  it('preserves prior normal saves on failed generation, clears loading on cancel, and avoids transient temporal pushes', async () => {
    const existing = makePuzzle('Killer', 'Hard', 901);
    const progressed = [...existing.givens];
    progressed[2] = 4;

    useSessionStore.getState().saveNormalSession({
      puzzle: existing,
      values: progressed,
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 40,
      mistakes: 0,
      hintsUsed: 0,
    });

    const seenPastLengths: number[] = [];
    const unsub = usePlayStore.temporal.subscribe((state) => {
      seenPastLengths.push(state.pastStates.length);
    });

    const failingEngine = makeEngineStub({
      generatePuzzle: vi
        .fn()
        .mockRejectedValueOnce(new Error('network fail'))
        .mockRejectedValueOnce(new Error('Generation cancelled')),
    });

    await usePlayStore.getState().startNewGame('Killer', 'Hard', { isDaily: false }, failingEngine);

    // Failed generation must NOT erase or prematurely archive the existing saved Killer game.
    expect(useSessionStore.getState().byVariant.Killer?.puzzle.seed).toBe(901);
    expect(useRecordsStore.getState().history).toHaveLength(0);
    expect(usePlayStore.getState().loading).toBe(false);

    // Un-superseded cancellation error still clears `loading` cleanly without showing an error banner.
    await usePlayStore.getState().startNewGame('Killer', 'Hard', { isDaily: false }, failingEngine);
    expect(usePlayStore.getState().loading).toBe(false);
    expect(usePlayStore.getState().errorMsg).toBeNull();

    // Temporal subscribers never observed a transient non-empty `pastStates` push during startNewGame.
    expect(seenPastLengths.every((len) => len === 0)).toBe(true);
    unsub();
  });
});
