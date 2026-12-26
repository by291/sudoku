/**
 * Declarative keyboard shortcut bindings for Play Mode via `react-hotkeys-hook`.
 *
 * Automatically disables all shortcuts while the view is inactive, loading, paused, solved,
 * or covered by an open popover/dialog.
 */

import type { Dispatch } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import type { GameAction } from '../model/gameState';

interface UsePlayHotkeysOptions {
  enabled: boolean;
  selectedCell: number | null;
  dispatch: Dispatch<GameAction>;
  onRequestHint: () => void;
}

export function usePlayHotkeys({
  enabled,
  selectedCell,
  dispatch,
  onRequestHint,
}: UsePlayHotkeysOptions) {
  const hotkeyOpts = { enabled, preventDefault: true, enableOnFormTags: false };

  const moveSelection = (dr: number, dc: number) => {
    const cur = selectedCell ?? 0;
    const r = (Math.floor(cur / 9) + dr + 9) % 9;
    const c = ((cur % 9) + dc + 9) % 9;
    dispatch({ type: 'SELECT_CELL', cell: r * 9 + c });
  };

  useHotkeys('mod+z', () => dispatch({ type: 'UNDO' }), hotkeyOpts);
  useHotkeys('mod+shift+z', () => dispatch({ type: 'REDO' }), hotkeyOpts);

  useHotkeys(
    '1,2,3,4,5,6,7,8,9',
    (ev) => {
      const digit = Number(ev.key);
      if (digit >= 1 && digit <= 9) {
        dispatch({ type: 'INPUT_DIGIT', digit });
      }
    },
    hotkeyOpts,
  );

  useHotkeys(
    'shift+1,shift+2,shift+3,shift+4,shift+5,shift+6,shift+7,shift+8,shift+9',
    (ev) => {
      const codeDigit = Number(ev.code.replace('Digit', ''));
      if (codeDigit >= 1 && codeDigit <= 9) {
        dispatch({ type: 'INPUT_DIGIT', digit: codeDigit, asNote: true });
      }
    },
    hotkeyOpts,
  );

  useHotkeys('n', () => dispatch({ type: 'TOGGLE_NOTES_MODE' }), hotkeyOpts);
  useHotkeys('h', () => onRequestHint(), hotkeyOpts, [onRequestHint]);
  useHotkeys('backspace,delete,0', () => dispatch({ type: 'ERASE_CELL' }), hotkeyOpts);

  useHotkeys('up,w', () => moveSelection(-1, 0), hotkeyOpts, [moveSelection]);
  useHotkeys('down,s', () => moveSelection(1, 0), hotkeyOpts, [moveSelection]);
  useHotkeys('left,a', () => moveSelection(0, -1), hotkeyOpts, [moveSelection]);
  useHotkeys('right,d', () => moveSelection(0, 1), hotkeyOpts, [moveSelection]);
}
