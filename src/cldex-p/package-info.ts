// Injected at build time by scripts/build-cldex-p.mjs via esbuild `define`.
// The typeof guard keeps non-esbuild execution paths (ts-node, plain tsc output) from
// throwing a ReferenceError; in those paths the constant is never substituted.
declare const __CLDEX_P_VERSION__: string;

export const VERSION: string =
	typeof __CLDEX_P_VERSION__ !== 'undefined' ? __CLDEX_P_VERSION__ : '0.0.0-dev';
