/**
 * Global Vitest environment bootstrap.
 *
 * Node 26 exposes an experimental global `localStorage` accessor that throws or stays
 * unavailable when `--localstorage-file` is omitted. Provide a standard in-memory
 * `Storage` implementation so persistence tests run deterministically across Node versions.
 */

import '@testing-library/jest-dom/vitest';

if (
  typeof globalThis.localStorage === 'undefined' ||
  typeof globalThis.localStorage.getItem !== 'function'
) {
  const store = new Map<string, string>();

  const memoryStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };

  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });
}

if (typeof window !== 'undefined') {
  window.scrollTo = () => {};
}

// jsdom does not implement `ResizeObserver`, which Floating UI / Ark UI Popover requires.
if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverStub implements ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  globalThis.ResizeObserver = ResizeObserverStub;
}
