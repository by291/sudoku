/**
 * `sudoku_wasm.wasm` 线性内存 JSON ABI 加载器。
 *
 * 同时兼容浏览器（`fetch('/sudoku_wasm.wasm')`）与 Node 测试环境（直接传入 `Uint8Array` 字节），
 * 方便技巧学院的 28 盘面自动化测试直接复用同一套 WASM 调用逻辑。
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

/** 将实例化后的 WASM 导出封装为类型安全的同步 JSON RPC 桥接器。 */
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
        // 写入请求 UTF-8 字节后调用对应导出函数，并立即释放请求缓冲区。
        const memView = new Uint8Array(exports.memory.buffer, reqPtr, reqBytes.length);
        memView.set(reqBytes);
        packed = invoke(op, reqPtr, reqBytes.length);
      } finally {
        exports.wasm_dealloc(reqPtr, reqBytes.length);
      }

      // 解包 Rust 返回的 `(out_ptr << 32) | out_len` 64 位句柄。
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

/** 从指定 URL 加载并实例化 WASM（优先流式编译，不支持时回退到 `arrayBuffer`）。 */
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

/** 从内存二进制字节直接实例化 WASM（供 Node / Vitest 校验测试使用）。 */
export async function loadWasmFromBytes(bytes: BufferSource): Promise<WasmBridge> {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return wrapExports(instance.exports as unknown as WasmExports);
}
