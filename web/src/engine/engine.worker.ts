/**
 * 独立后台 Web Worker：专门承载 `sudoku_wasm.wasm` 的重计算（出题、难度评级、智能提示、精确求解），
 * 确保浏览器主线程永远保持 60fps 流畅响应。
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
    bridgePromise = loadWasmFromUrl('/sudoku_wasm.wasm');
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
