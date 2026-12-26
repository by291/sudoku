/**
 * Declarative keyboard shortcut bindings for Play Mode via `react-hotkeys-hook`.
 *
 * Dispatches directly against `usePlayStore.getState()` actions so hotkey listeners never
 * re-bind on every cell selection change, and disables automatically while loading, paused,
 * solved, or covered by an open header popover.
 */

import { useHotkeys } from 'react-hotkeys-hook';
import { usePlayStore } from '@/stores';

interface UsePlayHotkeysOptions {
  enabled: boolean;
  onRequestHint: () => void;
}

export function usePlayHotkeys({ enabled, onRequestHint }: UsePlayHotkeysOptions): void {
  const hotkeyOpts = { enabled, preventDefault: true, enableOnFormTags: false };

  useHotkeys('mod+z', () => usePlayStore.getState().undo(), hotkeyOpts);
  useHotkeys('mod+shift+z', () => usePlayStore.getState().redo(), hotkeyOpts);

  useHotkeys(
    '1,2,3,4,5,6,7,8,9',
    (ev) => {
      const digit = Number(ev.key);
      if (digit >= 1 && digit <= 9) {
        usePlayStore.getState().inputDigit(digit);
      }
    },
    hotkeyOpts,
  );

  useHotkeys(
    'shift+1,shift+2,shift+3,shift+4,shift+5,shift+6,shift+7,shift+8,shift+9',
    (ev) => {
      const codeDigit = Number(ev.code.replace('Digit', ''));
      if (codeDigit >= 1 && codeDigit <= 9) {
        usePlayStore.getState().inputDigit(codeDigit, true);
      }
    },
    hotkeyOpts,
  );

  useHotkeys('n', () => usePlayStore.getState().toggleNotesMode(), hotkeyOpts);
  useHotkeys('h', () => onRequestHint(), hotkeyOpts, [onRequestHint]);
  useHotkeys('backspace,delete,0', () => usePlayStore.getState().eraseCell(), hotkeyOpts);

  useHotkeys('up,w', () => usePlayStore.getState().moveSelection(-1, 0), hotkeyOpts);
  useHotkeys('down,s', () => usePlayStore.getState().moveSelection(1, 0), hotkeyOpts);
  useHotkeys('left,a', () => usePlayStore.getState().moveSelection(0, -1), hotkeyOpts);
  useHotkeys('right,d', () => usePlayStore.getState().moveSelection(0, 1), hotkeyOpts);
}
