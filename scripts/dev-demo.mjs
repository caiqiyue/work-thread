import os from 'node:os';
import path from 'node:path';

// Demo mode: point the app at an isolated, throwaway data dir. Mirrors the
// DEMO_MODE fallback in src/main/constants.ts and works on every OS (the old
// hardcoded /tmp/cldex-demo did not exist on Windows). An explicit
// CLDEX_DEMO_DIR from the caller still wins.
if (!process.env.CLDEX_DEMO_DIR) {
	process.env.CLDEX_DEMO_DIR = path.join(os.tmpdir(), 'cldex-demo');
}

await import('./dev.mjs');
