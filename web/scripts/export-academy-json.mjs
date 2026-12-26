/**
 * Deterministic exporter serializing the 23 solver-verified Web Academy lessons into
 * `shared/academy/lessons.json` for zero-drift consumption by the Android client.
 *
 * Uses Vite's in-process SSR module loader (no listening TCP port required) so TypeScript
 * path aliases (`@/...`) resolve identically to the production Web build.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(scriptDir, '..');
const outputPath = path.resolve(webRoot, '../shared/academy/lessons.json');

const server = await createServer({
  root: webRoot,
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'silent',
});

try {
  const { ACADEMY_LESSONS } = await server.ssrLoadModule('/src/features/academy/data/index.ts');

  const normalized = ACADEMY_LESSONS.map((lesson) => ({
    ...lesson,
    variant: lesson.variant ?? 'Classic',
    showAllCandidates: lesson.showAllCandidates ?? false,
  }));

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');

  console.log(`Exported ${normalized.length} Academy lessons to ${outputPath}`);
} finally {
  await server.close();
}
