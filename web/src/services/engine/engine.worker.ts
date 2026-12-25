/**
 * Dedicated background Web Worker hosting `sudoku_wasm.wasm` so heavy puzzle generation,
 * grading, and logical hint solving never block the browser UI thread.
 */

import { loadWasmFromUrl, type WasmBridge, type WasmOp } from './wasmLoader';

interface WorkerRequest {
  id: number;
  op: WasmOp;
  payload: unknown;
}

let bridgePromise: Promise<WasmBridge> | null = null;

function getBridge(): Promise<WasmBridge> {
  if (!bridgePromise) {
    const wasmUrl = new URL(`${import.meta.env.BASE_URL}sudoku_wasm.wasm`, self.location.origin).href;
    bridgePromise = loadWasmFromUrl(wasmUrl).catch((err) => {
      // Clear rejected promise so subsequent RPC calls recover cleanly after transient fetch failures.
      bridgePromise = null;
      throw err;
    });
  }
  return bridgePromise;
}

self.addEventListener('message', async (event: MessageEvent<WorkerRequest>) => {
  const { id, op, payload } = event.data;

  try {
    const bridge = await getBridge();
    const data = bridge.call(op, payload);
    self.postMessage({ id, ok: true, data });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    self.postMessage({ id, ok: false, error: message });
  }
});
