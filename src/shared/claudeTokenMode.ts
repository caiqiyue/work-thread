/**
 * Claude Token-Source Mode
 *
 * A Claude Code turn runs through either the real claude TUI (driven by
 * `cldex-p`) or `claude --print`. A Cldex agent picks one of three behaviors:
 *
 *   - `api`         always `claude --print`
 *   - `interactive` always the cldex-p TUI
 *   - `dynamic`     start interactive, switch to `claude --print` when the latest
 *                   usage snapshot shows a window at/above the limit threshold
 *
 * The mode picks the INTERFACE, not the bill. Signed in with a Claude plan,
 * `claude --print` draws from the same 5-hour and weekly limits as the TUI
 * (verified 2026-10-10: `apiKeySource: none` plus the plan's own
 * `rate_limit_event` windows), so Dynamic's switch only buys time when the
 * agent also carries a separate credential such as `ANTHROPIC_API_KEY`.
 *
 * Storage keeps the legacy `enableCldexP` boolean (the original Adaptive
 * toggle) plus a `cldexPMode` refinement so existing sessions migrate
 * losslessly: a pre-refinement session with the toggle on reads as `dynamic`
 * (its historical behavior), toggle off reads as `api`.
 */

import { AUTOMATION_SETTINGS_METADATA } from './settingsMetadataAutomation';

export type ClaudeTokenMode = 'api' | 'interactive' | 'dynamic';

/** The persisted pair that encodes a token mode on a session / moderator config. */
export interface ClaudeTokenModeSource {
	/** Legacy Adaptive Mode opt-in. Off (or absent) means pure API. */
	enableCldexP?: boolean;
	/** Refinement of the opt-in. Absent defaults to `dynamic` (legacy behavior). */
	cldexPMode?: 'interactive' | 'dynamic';
}

/**
 * The COMPLETE persisted Claude token-source set as stored on a Session (or
 * moderator config): the {@link ClaudeTokenModeSource} pair plus the optional
 * `cldexPPath` override (the "Path" field pointed directly at a cldex-p
 * binary). This is every field a spawn surface must forward for a Claude turn
 * to resolve the SAME token source the agent's own chat turn would.
 */
export interface ClaudeTokenSourceFields {
	/** Legacy Adaptive Mode opt-in. Off (or absent) means pure API. */
	enableCldexP?: boolean;
	/** Refinement of the opt-in. Absent defaults to `dynamic` (legacy behavior). */
	cldexPMode?: 'interactive' | 'dynamic';
	/** Power-user override: a Path field pointed straight at a cldex-p binary. */
	cldexPPath?: string;
}

/**
 * Extract the canonical Claude token-source triple from a session (or any
 * object carrying the persisted fields).
 *
 * This is the single source of truth for "which token-source fields travel with
 * a spawn." Every surface that CANNOT hydrate the token mode from the persisted
 * session by id - tab naming and background synopsis both run under synthetic
 * session ids the `process:spawn` handler can't look up - MUST forward exactly
 * this set, or it can silently resolve a different provider than the chat
 * (e.g. carrying `enableCldexP: true` but dropping `cldexPMode` downgrades
 * Dynamic to TUI). Centralizing the field selection makes a partial forward
 * structurally impossible: add a field here once and every caller inherits it.
 */
export function getClaudeTokenSourceFields(
	src: ClaudeTokenSourceFields | null | undefined
): ClaudeTokenSourceFields {
	return {
		enableCldexP: src?.enableCldexP,
		cldexPMode: src?.cldexPMode,
		cldexPPath: src?.cldexPPath,
	};
}

/** Options refining how an unconfigured source collapses. */
export interface GetClaudeTokenModeOptions {
	/**
	 * SSH-remote spawn. Flips the DEFAULT for an unconfigured agent from `api`
	 * to `interactive` (the remote cldex-p TUI): a remote agent the user
	 * spun up to run on their Max plan should default to the TUI, not per-token
	 * API credit. Only the never-chosen state (`enableCldexP === undefined`)
	 * is affected - an explicit `false` (the user picked API) is still honored.
	 */
	sshEnabled?: boolean;
	/**
	 * Whether the SSH remote has `cldex-p` on its PATH (from a remote probe).
	 * When known to be `false`, the unconfigured SSH default flips back to `api`
	 * instead of `interactive`: the remote can't run the TUI, so defaulting to it
	 * would only exit 127. `undefined` (never probed) keeps the optimistic TUI
	 * default. Ignored when {@link sshEnabled} is not set.
	 */
	sshCldexPAvailable?: boolean;
}

/**
 * Collapse the stored `(enableCldexP, cldexPMode)` pair into the canonical
 * tri-state. The single source of truth every spawn surface reads through.
 *
 * Default (`enableCldexP` unset): `api` locally, `interactive` over SSH (see
 * {@link GetClaudeTokenModeOptions.sshEnabled}). Note SSH never resolves to
 * `dynamic` at spawn time - the auto-switch reads a local usage snapshot that
 * can't see the remote account - so a stored `dynamic` on an SSH agent is
 * surfaced here unchanged but falls back to `api` in resolveClaudeSpawnMode.
 */
export function getClaudeTokenMode(
	src: ClaudeTokenModeSource | null | undefined,
	opts?: GetClaudeTokenModeOptions
): ClaudeTokenMode {
	// Remote default: an unconfigured SSH agent starts on the TUI (Max plan),
	// unless a probe has shown the remote has no cldex-p to run it - then API.
	if (opts?.sshEnabled && src?.enableCldexP === undefined) {
		return opts.sshCldexPAvailable === false ? 'api' : 'interactive';
	}
	if (!src?.enableCldexP) {
		return 'api';
	}
	return src.cldexPMode === 'interactive' ? 'interactive' : 'dynamic';
}

/**
 * Inverse of {@link getClaudeTokenMode}: encode a tri-state back into the
 * stored pair. Keeps the legacy `enableCldexP` boolean in sync so any reader
 * that hasn't migrated to the tri-state still behaves correctly.
 */
export function toClaudeTokenModeSource(mode: ClaudeTokenMode): Required<ClaudeTokenModeSource> {
	switch (mode) {
		case 'api':
			return { enableCldexP: false, cldexPMode: 'dynamic' };
		case 'interactive':
			return { enableCldexP: true, cldexPMode: 'interactive' };
		case 'dynamic':
			return { enableCldexP: true, cldexPMode: 'dynamic' };
	}
}

/** A day: the idle cap handed to cldex-p when Auto Run's own watchdog is off. */
const AUTO_RUN_UNWATCHED_MAX_WAIT_SECONDS = 24 * 60 * 60;

/**
 * cldex-p's `--max-wait` for an Auto Run task that runs through the TUI.
 *
 * cldex-p kills a turn after 300s with no transcript output, which is right
 * for a chat turn and wrong for Auto Run: a task that runs a ten-minute test
 * suite writes nothing while it waits. Auto Run already supervises its tasks
 * with an inactivity watchdog (default four hours), so cldex-p gets that
 * budget, then the wall-clock cap, then a day when both are switched off.
 */
export function autoRunCldexPMaxWaitSeconds(settings: {
	// `unknown` so the CLI can hand over its raw settings file.
	autoRunInactivityTimeoutMin?: unknown;
	autoRunMaxTaskDurationMin?: unknown;
}): number {
	// An unset value means the documented default (the CLI reads the raw file,
	// where a setting never changed is simply absent); 0 means switched off.
	const minutes = (value: unknown, key: string): number => {
		const raw = value === undefined ? AUTOMATION_SETTINGS_METADATA[key]?.default : value;
		return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0;
	};
	const inactivity = minutes(settings.autoRunInactivityTimeoutMin, 'autoRunInactivityTimeoutMin');
	if (inactivity > 0) return Math.ceil(inactivity * 60);
	const maxDuration = minutes(settings.autoRunMaxTaskDurationMin, 'autoRunMaxTaskDurationMin');
	if (maxDuration > 0) return Math.ceil(maxDuration * 60);
	return AUTO_RUN_UNWATCHED_MAX_WAIT_SECONDS;
}

/**
 * Return true when `binaryPath` looks like a cldex-p binary (by basename).
 *
 * Canonical implementation shared by every surface. Recognises the bundled
 * `cldex-p.js` script, a packaged `cldex-p` executable, and the Windows
 * `.exe` variant. Used to detect power-user setups where the `Path` field
 * points directly at cldex-p (bypassing the token-source toggle) so the
 * resolved mode still surfaces as `interactive`, and to avoid pointing
 * `CLDEX_CLAUDE_BIN` at cldex-p itself (which would make it drive itself
 * instead of the claude TUI).
 */
export function isCldexPBinaryPath(binaryPath: string | undefined | null): boolean {
	if (!binaryPath) return false;
	// Split on both `/` and `\` so a Windows-style path resolves correctly when
	// this code runs on POSIX (path.basename on POSIX doesn't treat `\` as a
	// separator, which would otherwise leave the whole `C:\…` string as the
	// "basename" and miss the match).
	const base = (binaryPath.split(/[\\/]/).pop() ?? '').toLowerCase();
	return base === 'cldex-p' || base === 'cldex-p.js' || base === 'cldex-p.exe';
}

/**
 * Whether a Claude Code turn of this agent can run through the claude TUI (cldex-p), as the
 * spawn decides it (`resolveClaudeSpawnModeCore()` in `cldex-lib/launch/interactive-mode.ts`),
 * read from the agent's form alone:
 *
 * - The token mode (`getClaudeTokenMode()`), whose unset default is the TUI over SSH and API
 *   locally. That default is the only reason an SSH (or hosted) agent with no token source chosen
 *   runs the TUI where a local one does not.
 * - Over SSH only an explicit `interactive` runs the TUI; a stored `dynamic` falls back to API.
 * - Locally, `dynamic` starts on the TUI, and a Path field that points at cldex-p runs the TUI
 *   whatever the token mode says.
 *
 * One answer for every agent that runs that way, whatever its mode.
 */
export function claudeTurnMayUseTui(
	src: (ClaudeTokenModeSource & { customPath?: string | null }) | null | undefined,
	opts?: GetClaudeTokenModeOptions
): boolean {
	const mode = getClaudeTokenMode(src, opts);
	if (opts?.sshEnabled) return mode === 'interactive';
	return mode !== 'api' || isCldexPBinaryPath(src?.customPath);
}
