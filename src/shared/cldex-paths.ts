/**
 * Canonical project-relative paths for Cldex-managed files.
 *
 * All Cldex files live under `.cldex/` in the project root.
 * Legacy paths are retained for backwards compatibility (read-only fallback).
 */

// ── Current (canonical) paths ────────────────────────────────────────────────

/** Root directory for all Cldex project files */
export const CLDEX_DIR = '.cldex';

/** Playbook (Auto Run) documents folder */
export const PLAYBOOKS_DIR = '.cldex/playbooks';

/** Shared history directory for cross-host history sync */
export const SHARED_HISTORY_DIR = '.cldex/history';

/** Cue configuration file */
export const CUE_CONFIG_PATH = '.cldex/cue.yaml';

/** Default directory for Cue prompt files */
export const CUE_PROMPTS_DIR = '.cldex/prompts';

/**
 * Where rendered diagrams (agent-authored inline SVG, Mermaid charts) are saved.
 * Every "Save Image" surface writes here so diagrams land next to the project
 * that produced them instead of scattering into ~/Downloads.
 */
export const DIAGRAMS_DIR = '.cldex/diagrams';

/**
 * Status file a running playbook / Auto Run can write to surface live progress
 * (feature, phase, tests, summary) into the Cldex Auto Run panel. The main
 * process watches this path; see the `PlaybookStatus` contract in shared/types.
 */
export const STATUS_PATH = '.cldex/STATUS.json';

// ── Legacy paths (backwards compatibility, read-only fallback) ───────────────

/** @deprecated Use PLAYBOOKS_DIR */
export const LEGACY_PLAYBOOKS_DIR = 'Auto Run Docs';

/** @deprecated Use CUE_CONFIG_PATH */
export const LEGACY_CUE_CONFIG_PATH = 'cldex-cue.yaml';

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Generate a prompt file path for a Cue pipeline agent.
 * Convention: .cldex/prompts/{agentName}-{pipelineName}.md
 * Spaces are replaced with underscores.
 */
export function cuePromptFilePath(
	agentName: string,
	pipelineName: string,
	suffix?: string
): string {
	const sanitize = (s: string) => s.replace(/\s+/g, '_').toLowerCase();
	const base = `${sanitize(agentName)}-${sanitize(pipelineName)}`;
	const filename = suffix ? `${base}-${suffix}.md` : `${base}.md`;
	return `${CUE_PROMPTS_DIR}/${filename}`;
}
