/**
 * Linear-memory JSON ABI loader for `sudoku_wasm.wasm`.
 *
 * Works identically in browser Web Workers (`loadWasmFromUrl`) and Node/Vitest tests
 * (`loadWasmFromBytes`) so Academy mathematical validation exercises the exact compiled binary.
 */

interface WasmExports {
  memory: WebAssembly.Memory;
  wasm_alloc(len: number): number;
  wasm_dealloc(ptr: number, len: number): void;
  wasm_generate_puzzle(ptr: number, len: number): bigint;
  wasm_grade_puzzle(ptr: number, len: number): bigint;
  wasm_get_hint(ptr: number, len: number): bigint;
  wasm_solve_puzzle(ptr: number, len: number): bigint;
}

export type WasmOp = 'generate' | 'grade' | 'hint' | 'solve';

export interface WasmBridge {
  call<T>(op: WasmOp, payload: unknown): T;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Wraps raw WASM exports in a typed synchronous JSON RPC bridge. */
function wrapExports(exports: WasmExports): WasmBridge {
  const invoke = (op: WasmOp, ptr: number, len: number): bigint => {
    switch (op) {
      case 'generate':
        return exports.wasm_generate_puzzle(ptr, len);
      case 'grade':
        return exports.wasm_grade_puzzle(ptr, len);
      case 'hint':
        return exports.wasm_get_hint(ptr, len);
      case 'solve':
        return exports.wasm_solve_puzzle(ptr, len);
    }
  };

  return {
    call<T>(op: WasmOp, payload: unknown): T {
      const reqBytes = encoder.encode(JSON.stringify(payload));
      const reqPtr = exports.wasm_alloc(reqBytes.length);

      if (reqPtr === 0) {
        throw new Error('WASM allocation failed');
      }

      let packed = 0n;
      try {
        const memView = new Uint8Array(exports.memory.buffer, reqPtr, reqBytes.length);
        memView.set(reqBytes);
        packed = invoke(op, reqPtr, reqBytes.length);
      } finally {
        exports.wasm_dealloc(reqPtr, reqBytes.length);
      }

      // Unpack the `((out_ptr << 32) | out_len)` handle returned by `sudoku-wasm::abi`.
      const outPtr = Number(packed >> 32n);
      const outLen = Number(packed & 0xffff_ffffn);
      if (outPtr === 0 || outLen === 0) {
        throw new Error(`WASM returned empty response for op=${op}`);
      }

      let rawJson: string;
      try {
        const outBytes = new Uint8Array(exports.memory.buffer, outPtr, outLen);
        rawJson = decoder.decode(outBytes);
      } finally {
        exports.wasm_dealloc(outPtr, outLen);
      }

      const envelope = JSON.parse(rawJson) as { ok: boolean; data?: T; error?: string };
      if (!envelope.ok) {
        throw new Error(envelope.error ?? `WASM call failed for op=${op}`);
      }

      return envelope.data as T;
    },
  };
}

/** Instantiates `sudoku_wasm.wasm` from a URL (streaming first, with ArrayBuffer fallback). */
export async function loadWasmFromUrl(url = '/sudoku_wasm.wasm'): Promise<WasmBridge> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch WASM binary (${response.status})`);
  }

  let result: WebAssembly.WebAssemblyInstantiatedSource;
  if (typeof WebAssembly.instantiateStreaming === 'function') {
    try {
      result = await WebAssembly.instantiateStreaming(response.clone(), {});
    } catch {
      const bytes = await response.arrayBuffer();
      result = await WebAssembly.instantiate(bytes, {});
    }
  } else {
    const bytes = await response.arrayBuffer();
    result = await WebAssembly.instantiate(bytes, {});
  }

  return wrapExports(result.instance.exports as unknown as WasmExports);
}

/** Instantiates `sudoku_wasm.wasm` directly from in-memory bytes (used in Node/Vitest). */
export async function loadWasmFromBytes(bytes: BufferSource): Promise<WasmBridge> {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return wrapExports(instance.exports as unknown as WasmExports);
}
