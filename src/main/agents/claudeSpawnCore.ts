/**
 * Claude Spawn Core (bundle-safe)
 *
 * The pure, dependency-injected heart of the Claude token-source decision:
 * given a token mode and the injected collaborators, decide whether a Claude
 * Code spawn runs the cldex-p TUI (Max-plan quota) or `claude --print` (API
 * credit), and produce the command/args/env transform that realizes it.
 *
 * This module has NO native/Electron imports (no electron-store, no SQLite, no
 * desktop logger) so it can be bundled into BOTH surfaces:
 *   - the desktop app, via `resolveClaudeSpawnMode.ts`, which supplies the real
 *     native-backed default deps; and
 *   - the standalone `cldex-cli` (Auto Run playbooks, batch, `send`), which
 *     supplies lightweight CLI deps.
 *
 * Keeping ONE decision function shared by every surface is what makes the
 * per-agent token source honored "across the board" - chat, Auto Run, tab
 * naming, history synopsis, group chat, Cue - with no second implementation to
 * drift out of sync.
 *
 * cldex-p is a Node script that allocates its OWN PTY internally (node-pty)
 * to drive the claude TUI, so it runs fine over plain pipe stdio - callers do
 * not need to allocate a PTY. They only invoke it via `process.execPath`, set
 * `CLDEX_CLAUDE_BIN`, and deliver the prompt the same way they would to
 * `claude` (stdin / CLI arg per agent capability).
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { selectMode as builtinSelectMode } from './claude-mode-selector';
import type { SelectModeInput, SelectModeResult, UsageSnapshot } from './claude-mode-selector';
import type { ClaudeTokenMode } from '../../shared/claudeTokenMode';
import { isBlankEnvValue } from '../../shared/agentEnvironment';
import { effectiveAgentCustomEnvVars } from '../../shared/providerProfiles';
import { normalizeWorktreePath } from '../../shared/worktreePaths';

const LOG_CONTEXT = 'ClaudeSpawnCore';

/**
 * Minimal agent shape the core needs. Declared locally (not `Pick<AgentConfig>`)
 * so the core stays free of the desktop agent-definitions import graph and
 * remains bundle-safe for the CLI.
 */
export interface ResolverAgent {
	id: string;
	interactiveCommand?: string;
	interactiveModeArgs?: string[];
	defaultEnvVars?: Record<string, string>;
}

/** Minimal logger the core writes fallback/warn diagnostics through (injectable). */
export interface CoreLogger {
	warn: (message: string, context?: string, meta?: unknown) => void;
	debug: (message: string, context?: string, meta?: unknown) => void;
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
 * Canonical CLAUDE_CONFIG_DIR key: the absolute path of `$CLAUDE_CONFIG_DIR`
 * (or `~/.claude`). Pure. Shared so the desktop usage store and the CLI compute
 * the same key from the same env.
 *
 * Callers pass the env as CONFIGURED (`mergeClaudeSpawnEnvLayers()` below),
 * not the env the child finally receives, so this applies
 * the same two rules `buildChildProcessEnv()` does at spawn time. Without them
 * the key names a directory claude never writes to, and the API-resume
 * sanitizer that uses it silently skips the real transcript:
 *
 * - A blank value means "unset" (see `isBlankEnvValue`), so the child gets no
 *   CLAUDE_CONFIG_DIR and claude uses `~/.claude`. `path.resolve('')` would
 *   instead return the main process's own cwd.
 * - A leading `~/` is expanded against the home directory. `path.resolve()`
 *   does not know `~`, and would turn `~/.claude-work` into `<cwd>/~/.claude-work`.
 */
export function resolveConfigDirKeyFromEnv(env: NodeJS.ProcessEnv): string {
	const configured = env.CLAUDE_CONFIG_DIR;
	if (configured === undefined || isBlankEnvValue(configured)) {
		return path.resolve(path.join(os.homedir(), '.claude'));
	}
	if (configured.startsWith('~/')) {
		return path.resolve(path.join(os.homedir(), configured.slice(2)));
	}
	return path.resolve(configured);
}

/**
 * The user-editable env layers a Claude spawn receives, as configured (blank
 * values and `~/` still raw; `resolveConfigDirKeyFromEnv` normalizes those).
 */
export interface ClaudeSpawnEnvLayers {
	/** `agent.defaultEnvVars` from the agent definition. */
	agentDefaultEnvVars?: Record<string, string>;
	/** Global Shell Configuration vars (`settingsStore.get('shellEnvVars')`). */
	globalShellEnvVars?: Record<string, string>;
	/** Agent-level (provider) custom vars (`agentConfigValues.customEnvVars`). */
	agentCustomEnvVars?: Record<string, string>;
	/** The agent's own per-session override vars. */
	sessionCustomEnvVars?: Record<string, string>;
}

/**
 * Merge the env layers in the order the spawn applies them, so a lookup keyed
 * on the result (the CLAUDE_CONFIG_DIR key) names the directory the child
 * actually uses. Lowest to highest:
 *
 *   process env < global shell vars < agent defaults < (session ?? agent-level)
 *
 * That is not a guess at "sensible" precedence, it is what the desktop spawn
 * does: `applyAgentConfigOverrides()` builds `{ ...defaults, ...user }` and
 * `buildChildProcessEnv()` lays that over the global vars. The user set is ONE
 * set - the agent's own vars REPLACE the provider-level ones rather than
 * layering over them (`effectiveAgentCustomEnvVars`), so a merge of the two
 * would describe a process nobody runs.
 *
 * Every Claude config-dir lookup must go through this: the key used to be
 * built from process env + defaults + session vars only, so a
 * CLAUDE_CONFIG_DIR set globally or at the provider level sent the API-resume
 * sanitizer to `~/.claude` while claude wrote somewhere else.
 */
export function mergeClaudeSpawnEnvLayers(
	layers: ClaudeSpawnEnvLayers,
	processEnv: NodeJS.ProcessEnv = process.env
): NodeJS.ProcessEnv {
	return {
		...processEnv,
		...(layers.globalShellEnvVars ?? {}),
		...(layers.agentDefaultEnvVars ?? {}),
		...effectiveAgentCustomEnvVars(layers.sessionCustomEnvVars, layers.agentCustomEnvVars),
	};
}

/** Injectable collaborators. Every surface supplies these; none are defaulted here. */
export interface ClaudeSpawnCoreDeps {
	/** Resolve the bundled/installed cldex-p script path, or null if none found. */
	getCldexPBinPath: () => string | null;
	/** Basename check for a cldex-p binary (defaults available as the exported fn). */
	isCldexPBinaryPath: (p: string | null | undefined) => boolean;
	/** Canonical CLAUDE_CONFIG_DIR key from an env. */
	resolveConfigDirKey: (env: NodeJS.ProcessEnv) => string;
	/** Latest usage snapshot for the config-dir key, or null when unavailable. */
	getUsageSnapshot: (key: string) => UsageSnapshot | null;
	/** Filesystem existence check (injectable for tests / alternate runtimes). */
	fileExists: (p: string) => boolean;
	/**
	 * Cached result of probing an SSH remote for `cldex-p` on its PATH.
	 * `false` = known-absent (fall the remote TUI spawn back to API), `true` =
	 * present, `undefined` = never probed (stay optimistic).
	 */
	getRemoteCldexPAvailable: (remoteId?: string | null) => boolean | undefined;
	/** Pure dynamic-mode selector (defaults to the shared claude-mode-selector). */
	selectMode: (input: SelectModeInput) => SelectModeResult;
	/** Optional diagnostics sink. */
	logger?: CoreLogger;
}

export interface ResolveClaudeSpawnModeCoreInput {
	/** Resolved agent definition (from the agent detector / CLI definitions). */
	agent: ResolverAgent | null;
	/** Canonical token mode for this spawn (see getClaudeTokenMode). */
	tokenMode: ClaudeTokenMode;
	/**
	 * SSH-enabled spawn. Interactive (TUI) mode runs cldex-p on the remote
	 * host; it falls back to API when the remote probe says cldex-p is absent.
	 */
	sshEnabled: boolean;
	/**
	 * SSH remote id, used to look up the cached remote cldex-p availability so
	 * a remote TUI spawn can fall back to API when the remote can't run it.
	 */
	sshRemoteId?: string;
	/** Base command that would otherwise spawn (the claude binary path). */
	command: string;
	/** Per-session custom Path override, if any. */
	sessionCustomPath?: string;
	/** Per-session custom env vars (feed the CLAUDE_CONFIG_DIR key resolution). */
	sessionCustomEnvVars?: Record<string, string>;
	/**
	 * Global Shell Configuration vars and the provider-level custom vars. Both
	 * reach the spawned claude, so both feed the key (see
	 * `mergeClaudeSpawnEnvLayers`). Optional: a caller that omits them keys as
	 * it did before they existed.
	 */
	globalShellEnvVars?: Record<string, string>;
	agentCustomEnvVars?: Record<string, string>;
	/** Per-session cldex-p script override. Empty falls back to the bundled script. */
	cldexPPath?: string;
	/** Previously-persisted claudeInteractive state, for sticky-limit + stale clear. */
	persisted?: { mode?: 'interactive' | 'api'; modeReason?: 'auto' | 'limit' };
	/** Injected wall clock (selectMode needs it). */
	now: Date;
}

export interface ClaudeSpawnDecision {
	mode: 'interactive' | 'api';
	reason: 'auto' | 'limit';
	/**
	 * Resolved cldex-p script to invoke via `process.execPath`. Non-null only
	 * for the toggle-driven interactive path (api and direct-binary leave the
	 * spawn command untouched).
	 */
	cldexPBinPath: string | null;
	/** The real claude binary cldex-p should drive (becomes CLDEX_CLAUDE_BIN). */
	claudeRealBinPath?: string;
	/** Canonical CLAUDE_CONFIG_DIR key, when computed (drives persistence + sampling). */
	configDirKey?: string;
	/**
	 * Interactive resolved because the session Path points directly at a
	 * cldex-p binary. The spawn is left untouched (no execPath wrap); this only
	 * affects how the mode is reported/persisted.
	 */
	directBinary?: boolean;
	/**
	 * Interactive resolved for an SSH REMOTE spawn. cldex-p runs on the remote
	 * host (not a local script via process.execPath), so `cldexPBinPath` is
	 * null. SSH-wrapping callers realize this with {@link buildRemoteInteractiveSpawn}.
	 */
	remote?: boolean;
}

/**
 * Decide the Claude token source for a spawn. Pure aside from the injected
 * collaborators (usage snapshot read + filesystem existence check).
 *
 * This is the SINGLE decision every surface runs. The desktop `resolveClaudeSpawnMode`
 * wrapper and the CLI spawner both call it with their own deps.
 */
export function resolveClaudeSpawnModeCore(
	input: ResolveClaudeSpawnModeCoreInput,
	deps: ClaudeSpawnCoreDeps
): ClaudeSpawnDecision {
	const d = deps;
	const log = d.logger;
	const { agent, tokenMode, sshEnabled, command, sessionCustomPath } = input;

	const isClaudeCode =
		agent?.id === 'claude-code' && !!agent?.interactiveCommand && !!agent?.interactiveModeArgs;

	// Non-Claude agents never route through cldex-p.
	if (!isClaudeCode) {
		return { mode: 'api', reason: 'auto', cldexPBinPath: null };
	}

	const envForKey = mergeClaudeSpawnEnvLayers({
		agentDefaultEnvVars: agent?.defaultEnvVars,
		globalShellEnvVars: input.globalShellEnvVars,
		agentCustomEnvVars: input.agentCustomEnvVars,
		sessionCustomEnvVars: input.sessionCustomEnvVars,
	});

	// ── API mode ────────────────────────────────────────────────────────────
	if (tokenMode === 'api') {
		// Power-user setup: the Path field itself points at a cldex-p binary.
		// The command already launches cldex-p, so we leave the spawn alone and
		// only reflect that it's really interactive (for the TUI/API pill + the
		// renderStyle tagger that reads claudeInteractive.mode). Local-only: a
		// remote custom path can't be probed against the local filesystem.
		if (!sshEnabled && d.isCldexPBinaryPath(sessionCustomPath)) {
			return {
				mode: 'interactive',
				reason: 'auto',
				cldexPBinPath: null,
				directBinary: true,
				configDirKey: d.resolveConfigDirKey(envForKey),
			};
		}
		// Stale-state cleanup: if a prior turn persisted interactive, surface the
		// config-dir key so the caller can write 'api' back over it.
		const configDirKey =
			input.persisted?.mode === 'interactive' ? d.resolveConfigDirKey(envForKey) : undefined;
		return { mode: 'api', reason: 'auto', cldexPBinPath: null, configDirKey };
	}

	// ── SSH remote: cldex-p runs on the REMOTE host ─────────────────────────
	// The interactive wrapper used to be local-only because it needs the claude
	// TUI binary. Over SSH that binary lives on the remote, and cldex-p (which
	// the user must have installed on the remote PATH) drives it there. There is
	// no local script to resolve, so the SSH-wrapping caller realizes the spawn
	// via buildRemoteInteractiveSpawn.
	//
	// Only the explicit `interactive` (TUI) choice routes through cldex-p on
	// remote. `dynamic` is NOT offered for SSH agents because the auto-switch
	// reads a LOCAL usage snapshot that says nothing about the remote account's
	// quota - there's no honest signal to switch on. A `dynamic` value that
	// reaches here anyway falls back to `api` rather than silently spending
	// Max-plan quota the user never explicitly opted into.
	if (sshEnabled) {
		if (tokenMode === 'interactive') {
			// The remote must have cldex-p on its PATH to drive the TUI. If a
			// probe has already determined it is absent, fall back to API rather
			// than spawning `cldex-p` on the remote and exiting 127 on every turn.
			// Unknown (never probed) stays optimistic.
			if (d.getRemoteCldexPAvailable(input.sshRemoteId) === false) {
				log?.warn(
					'cldex-p (TUI) selected for an SSH remote that has no cldex-p on its PATH - falling back to API mode',
					LOG_CONTEXT,
					{ sshRemoteId: input.sshRemoteId }
				);
				return {
					mode: 'api',
					reason: 'auto',
					cldexPBinPath: null,
					configDirKey: d.resolveConfigDirKey(envForKey),
				};
			}
			return {
				mode: 'interactive',
				reason: 'auto',
				cldexPBinPath: null,
				remote: true,
				// A custom remote claude path, when set, becomes CLDEX_CLAUDE_BIN on
				// the remote; otherwise cldex-p defaults to `claude` on the remote
				// PATH. Never forward a cldex-p path here: when the agent's binary
				// IS cldex-p, using it as CLDEX_CLAUDE_BIN makes the remote
				// cldex-p drive ITSELF in the PTY instead of claude - the child
				// exits instantly and every turn dies as `tui_exited`.
				claudeRealBinPath:
					sessionCustomPath && !d.isCldexPBinaryPath(sessionCustomPath)
						? sessionCustomPath
						: undefined,
				configDirKey: d.resolveConfigDirKey(envForKey),
			};
		}
		// dynamic over SSH: no remote quota signal, fall back to API.
		return {
			mode: 'api',
			reason: 'auto',
			cldexPBinPath: null,
			configDirKey: d.resolveConfigDirKey(envForKey),
		};
	}

	// ── interactive / dynamic ─────────────────────────────────────────────────
	const candidate = (input.cldexPPath && input.cldexPPath.trim()) || d.getCldexPBinPath();
	if (!candidate || !d.fileExists(candidate)) {
		log?.warn(
			'cldex-p selected but no cldex-p binary found - falling back to API mode',
			LOG_CONTEXT,
			{ tokenMode, override: input.cldexPPath }
		);
		return { mode: 'api', reason: 'auto', cldexPBinPath: null };
	}

	const configDirKey = d.resolveConfigDirKey(envForKey);
	// Same self-reference guard as the remote branch: neither the custom path nor
	// the resolved command may become CLDEX_CLAUDE_BIN if it points at cldex-p
	// itself, or cldex-p would spawn itself instead of the claude TUI. Fall back
	// to `claude` on PATH (undefined) when both are cldex-p.
	const claudeRealBinPath =
		(sessionCustomPath && !d.isCldexPBinaryPath(sessionCustomPath)
			? sessionCustomPath
			: undefined) ?? (command && !d.isCldexPBinaryPath(command) ? command : undefined);

	if (tokenMode === 'interactive') {
		return {
			mode: 'interactive',
			reason: 'auto',
			cldexPBinPath: candidate,
			claudeRealBinPath,
			configDirKey,
		};
	}

	// dynamic: let the usage snapshot decide, with sticky-limit fallback.
	const snapshot = d.getUsageSnapshot(configDirKey);
	const decision = d.selectMode({
		perTabReason: input.persisted?.modeReason === 'limit' ? 'limit' : 'auto',
		usageSnapshot: snapshot,
		now: input.now,
	});
	if (decision.mode === 'interactive') {
		return {
			mode: 'interactive',
			reason: decision.reason,
			cldexPBinPath: candidate,
			claudeRealBinPath,
			configDirKey,
		};
	}
	return { mode: 'api', reason: decision.reason, cldexPBinPath: null, configDirKey };
}

/** Convenience: the built-in selectMode, re-exported so surfaces share one impl. */
export const defaultSelectMode = builtinSelectMode;

/**
 * The env opt-in that makes cldex-p answer claude's folder-trust prompt with
 * "Yes" instead of failing the turn as `workspace_untrusted` (exit 7). Trust
 * persists in claude for that folder.
 */
export const CLDEX_P_ACCEPT_WORKSPACE_TRUST_ENV = 'CLDEX_P_ACCEPT_WORKSPACE_TRUST';

/** cldex-p's exit code when claude's folder-trust prompt ended the turn. */
export const CLDEX_P_WORKSPACE_UNTRUSTED_EXIT_CODE = 7;

/**
 * Whether a spawn runs in the agent's own configured working directory.
 *
 * Choosing TUI or Dynamic for an agent counts as trusting that one folder
 * (#1872). An agent that only ran `claude --print` never saw claude's trust
 * prompt, so its cwd is usually untrusted on its account, and without the
 * opt-in every turn after the switch failed with exit 7. Any other folder (the
 * home dir, a temp dir, a probe dir) gets no opt-in and still fails loudly.
 */
export function isAgentOwnWorkingDirectory(
	cwd: string | undefined,
	agent: { cwd?: string; projectRoot?: string } | null | undefined
): boolean {
	if (!cwd || !agent) return false;
	const target = normalizeWorktreePath(cwd);
	return [agent.cwd, agent.projectRoot].some(
		(dir) => typeof dir === 'string' && dir.length > 0 && normalizeWorktreePath(dir) === target
	);
}

export interface ApplyClaudeSpawnInput {
	decision: ClaudeSpawnDecision;
	/** agent.interactiveModeArgs - the cldex-p flag list (e.g. --dangerously-skip-permissions). */
	interactiveModeArgs?: string[];
	command: string;
	/**
	 * The fully-built batch arg list, INCLUDING the prompt as a trailing
	 * positional (e.g. `--print --verbose --output-format stream-json
	 * --dangerously-skip-permissions -- <prompt>`). cldex-p's arg parser strips
	 * the headless-only flags, forwards the rest to the claude TUI, and reads the
	 * prompt from after `--`, so the list is forwarded verbatim.
	 */
	args: string[];
	customEnvVars?: Record<string, string>;
	/** Defaults to process.execPath; injectable for tests. */
	execPath?: string;
	/**
	 * Resources dir of the packaged app whose `node-pty` cldex-p should load.
	 * Defaults to `process.resourcesPath`, which only the app binary sets; a
	 * caller running OUTSIDE the app (the CLI under a system `node`) passes the
	 * one {@link findPackagedAppHost} found.
	 */
	resourcesPath?: string;
	/**
	 * Overall idle budget for the cldex-p run, in seconds. Forwarded as
	 * `--max-wait`. Background callers (Cue, Auto Run) SHOULD pass this so the run
	 * honors their configured timeout instead of cldex-p's built-in default.
	 */
	maxWaitSeconds?: number;
	/**
	 * The spawn runs in the agent's own working directory, so cldex-p may
	 * accept claude's folder-trust prompt there. See
	 * {@link isAgentOwnWorkingDirectory}. Leave unset for any other folder.
	 */
	acceptWorkspaceTrust?: boolean;
}

export interface ApplyClaudeSpawnResult {
	command: string;
	args: string[];
	customEnvVars?: Record<string, string>;
}

/**
 * Realize a {@link ClaudeSpawnDecision} as concrete spawn inputs for a BATCH
 * spawn surface (Auto Run, group chat, Cue, tab naming) whose arg list already
 * carries the prompt as a positional. For the toggle-driven interactive path it
 * runs cldex-p via `process.execPath`, prepending the cldex-p script and its
 * interactive flags to the existing args (cldex-p strips the headless flags
 * and reads the prompt itself), and injects `CLDEX_CLAUDE_BIN`. Every other
 * case (API, or direct-binary interactive) passes through unchanged.
 */
export function applyClaudeSpawnDecision(input: ApplyClaudeSpawnInput): ApplyClaudeSpawnResult {
	const { decision, interactiveModeArgs, command, args, customEnvVars } = input;

	if (decision.mode === 'interactive' && decision.cldexPBinPath) {
		const realBin = decision.claudeRealBinPath ?? command;
		const env: Record<string, string> = {
			...(customEnvVars ?? {}),
			CLDEX_CLAUDE_BIN: realBin,
			// `process.execPath` under Electron is the app binary. Running it against
			// a `.js` script (cldex-p) without this flag does NOT execute the
			// script as Node in a PACKAGED app - it launches a second Cldex GUI, so
			// cldex-p never runs and the caller gets a null result. Under the plain
			// `node` binary (the standalone CLI) the flag is harmless. Setting it
			// unconditionally keeps both surfaces correct.
			ELECTRON_RUN_AS_NODE: '1',
		};
		if (input.acceptWorkspaceTrust) env[CLDEX_P_ACCEPT_WORKSPACE_TRUST_ENV] = '1';
		// Under ELECTRON_RUN_AS_NODE, cldex-p runs as pure Node and does
		// `require('node-pty')`, which esbuild left external. In a packaged app
		// cldex-p.js sits at the resources root, OUTSIDE the asar, so Node can't
		// find node-pty without help. Point NODE_PATH at the IN-ASAR node_modules
		// (`<resources>/app.asar/node_modules`). node-pty computes its `spawn-helper`
		// path by rewriting `app.asar` → `app.asar.unpacked`, so we must feed it the
		// asar path (not the already-unpacked one, which would double-apply). Only
		// the app binary can read inside an asar, so a caller outside the app must
		// also pass that binary as `execPath`. In dev `resourcesPath` is empty, so
		// this is skipped and node-pty resolves from the surrounding node_modules.
		const resourcesPath = input.resourcesPath ?? process.resourcesPath;
		if (typeof resourcesPath === 'string' && resourcesPath.length > 0) {
			const asarModules = path.join(resourcesPath, 'app.asar', 'node_modules');
			const existing = env.NODE_PATH ?? process.env.NODE_PATH;
			env.NODE_PATH = existing ? `${asarModules}${path.delimiter}${existing}` : asarModules;
		}
		// `--max-wait` must precede the batch args because those end with the
		// `-- <prompt>` end-of-options marker; anything after `--` is read by
		// cldex-p's parser as the prompt positional, not a flag.
		const maxWaitArgs =
			typeof input.maxWaitSeconds === 'number' && input.maxWaitSeconds > 0
				? ['--max-wait', String(Math.ceil(input.maxWaitSeconds))]
				: [];
		return {
			command: input.execPath ?? process.execPath,
			args: [decision.cldexPBinPath, ...maxWaitArgs, ...(interactiveModeArgs ?? []), ...args],
			customEnvVars: env,
		};
	}

	return { command, args, customEnvVars };
}

/** The app binary and resources dir of a packaged Cldex install. */
export interface PackagedAppHost {
	/** The Electron binary, run with `ELECTRON_RUN_AS_NODE=1` to act as Node. */
	execPath: string;
	/** The dir holding `app.asar`, `cldex-cli.js` and `cldex-p.js`. */
	resourcesPath: string;
}

/**
 * Find the packaged Cldex app that ships the scripts in `scriptDir`, for a
 * process running OUTSIDE it - `cldex-cli.js` started with a system `node`
 * (#1770). cldex-p needs `node-pty`, which lives only inside `app.asar`, and
 * no plain `node` can read an asar. Handing node-pty the unpacked copy instead
 * does not work either: it rewrites `app.asar` to `app.asar.unpacked` in its
 * `spawn-helper` path, so an already-unpacked path becomes
 * `app.asar.unpacked.unpacked` and every turn dies in `posix_spawn`. The only
 * runtime that loads it correctly is the app binary itself, so the caller runs
 * cldex-p under that binary exactly as the desktop does.
 *
 * Returns null when `scriptDir` is not a packaged resources dir (a dev build in
 * `dist/cli/`, which resolves node-pty from the repo's node_modules) or when no
 * app binary is found beside it, which leaves the spawn as it was.
 */
export function findPackagedAppHost(
	scriptDir: string,
	platform: NodeJS.Platform = process.platform,
	exists: (p: string) => boolean = fs.existsSync
): PackagedAppHost | null {
	if (!exists(path.join(scriptDir, 'app.asar'))) return null;
	const appRoot = path.dirname(scriptDir);
	// electron-builder names the binary after `productName` on macOS and
	// Windows, and after the package `name` on Linux.
	const candidates =
		platform === 'darwin'
			? [path.join(appRoot, 'MacOS', 'Cldex')]
			: platform === 'win32'
				? [path.join(appRoot, 'Cldex.exe')]
				: [path.join(appRoot, 'cldex'), path.join(appRoot, 'Cldex')];
	const execPath = candidates.find((candidate) => exists(candidate));
	return execPath ? { execPath, resourcesPath: scriptDir } : null;
}

/**
 * Command name used to invoke cldex-p on a remote SSH host. The user must have
 * cldex-p installed and on PATH there. Unlike the local path it is a bare
 * command: the SSH stdin script's login-shell PATH resolves it the same way it
 * resolves `claude` for the API path.
 */
export const REMOTE_CLDEX_P_COMMAND = 'cldex-p';

/** Substitutions an SSH-wrapping caller applies for a remote interactive spawn. */
export interface RemoteInteractiveSpawn {
	/** Remote command to exec instead of `claude` (i.e. `cldex-p`). */
	command: string;
	/** Flags to prepend ahead of the existing (headless) arg list + prompt. */
	prependArgs: string[];
	/** Env additions to merge into the remote env. */
	env: Record<string, string>;
}

/**
 * Realize an interactive {@link ClaudeSpawnDecision} for an SSH REMOTE spawn.
 *
 * Where {@link applyClaudeSpawnDecision} wraps a LOCAL cldex-p script via
 * `process.execPath`, this returns the substitutions an SSH-wrapping caller
 * folds into its remote command: run `cldex-p` on the remote host, prepend
 * the interactive flags (and an optional `--max-wait` idle budget), and point
 * CLDEX_CLAUDE_BIN at the remote claude binary when a custom remote path is
 * configured. Returns null when the decision is not remote-interactive.
 */
export function buildRemoteInteractiveSpawn(input: {
	decision: ClaudeSpawnDecision;
	interactiveModeArgs?: string[];
	remoteClaudeBin?: string;
	maxWaitSeconds?: number;
	/** Same contract as {@link ApplyClaudeSpawnInput.acceptWorkspaceTrust}. */
	acceptWorkspaceTrust?: boolean;
}): RemoteInteractiveSpawn | null {
	const { decision, interactiveModeArgs, remoteClaudeBin } = input;
	if (decision.mode !== 'interactive' || !decision.remote) {
		return null;
	}
	const maxWaitArgs =
		typeof input.maxWaitSeconds === 'number' && input.maxWaitSeconds > 0
			? ['--max-wait', String(Math.ceil(input.maxWaitSeconds))]
			: [];
	const env: Record<string, string> = {};
	if (remoteClaudeBin && remoteClaudeBin.length > 0) {
		env.CLDEX_CLAUDE_BIN = remoteClaudeBin;
	}
	if (input.acceptWorkspaceTrust) env[CLDEX_P_ACCEPT_WORKSPACE_TRUST_ENV] = '1';
	return {
		command: REMOTE_CLDEX_P_COMMAND,
		prependArgs: [...maxWaitArgs, ...(interactiveModeArgs ?? [])],
		env,
	};
}
