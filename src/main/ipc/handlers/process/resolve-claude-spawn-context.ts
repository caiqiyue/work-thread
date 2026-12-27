import Store from 'electron-store';
import type { AgentConfig } from '../../../agents/definitions';
import {
	isAgentOwnWorkingDirectory,
	resolveClaudeSpawnMode,
} from '../../../agents/resolveClaudeSpawnMode';
import {
	mergeClaudeSpawnEnvLayers,
	type ClaudeSpawnEnvLayers,
} from '../../../agents/claudeSpawnCore';
import { ensureRemoteCldexPProbed } from '../../../agents/probeRemoteCldexP';
import { getClaudeTokenMode } from '../../../../shared/claudeTokenMode';
import { resolveConfigDirKey } from '../../../stores/claudeUsageStore';
import { REGEX_AI_SUFFIX } from '../../../constants';
import {
	getSshRemoteConfig,
	createSshRemoteStoreAdapter,
} from '../../../utils/ssh-remote-resolver';
import { CldexSettings } from '../persistence';
import { sanitizeClaudeTranscriptBeforeApiResume } from './claude-transcript-sanitize';
import type { SpawnProcessConfig } from './spawn-types';

/** Resolved Claude token-source state for a desktop spawn turn. */
export interface ClaudeSpawnContext {
	isClaudeCode: boolean;
	isSshEnabled: boolean;
	baseSessionId: string;
	/**
	 * Id of the persisted agent whose token source this spawn resolved from
	 * (falls back to `baseSessionId` when no record owns the process id). The
	 * `claudeInteractive` write-back targets this record.
	 */
	tokenSourceSessionId: string;
	claudeResolvedMode: 'interactive' | 'api';
	claudeResolvedReason: 'auto' | 'limit';
	resolvedCldexPBinPath: string | null;
	resolvedConfigDirKey: string | undefined;
	claudeDecisionRealBinPath: string | undefined;
	claudeResolvedRemote: boolean;
	/**
	 * The spawn runs in the owning agent's own working directory, so cldex-p
	 * may accept claude's folder-trust prompt there (#1872).
	 */
	acceptWorkspaceTrust: boolean;
}

type PersistedSessionRecord = {
	id?: string;
	cwd?: string;
	projectRoot?: string;
	enableCldexP?: boolean;
	cldexPMode?: 'interactive' | 'dynamic';
	cldexPPath?: string;
	claudeInteractive?: {
		mode?: 'interactive' | 'api';
		modeReason?: 'auto' | 'limit';
	};
};

/**
 * Find the persisted agent record a spawn belongs to: an exact match on
 * `baseSessionId` first, then the LONGEST record id that prefixes the process
 * id followed by `-` (agent ids are UUIDs, so a prefix match cannot land on a
 * neighbour). Returns undefined for spawns no agent owns (tab naming, wizard
 * generation), which then rely on the inline token fields.
 */
export function findOwningSessionRecord<T extends { id?: string }>(
	sessions: T[],
	processSessionId: string,
	baseSessionId: string
): T | undefined {
	const exact = sessions.find((s) => s?.id === baseSessionId);
	if (exact) return exact;
	let owner: T | undefined;
	for (const s of sessions) {
		const id = s?.id;
		if (!id || !processSessionId.startsWith(`${id}-`)) continue;
		if (!owner?.id || id.length > owner.id.length) owner = s;
	}
	return owner;
}

/**
 * Resolve Claude Code token source (cldex-p TUI vs `claude --print`) and
 * sanitize API-resume transcripts when needed.
 */
export async function resolveClaudeSpawnContext(
	config: SpawnProcessConfig,
	agent: AgentConfig | null,
	deps: {
		sessionsStore: Store<{ sessions: unknown[] }>;
		settingsStore: Store<CldexSettings>;
		/**
		 * Every user-editable env layer the spawned process receives. The
		 * Claude config-dir lookups here (spawn-mode resolution and the
		 * API-resume sanitizer) must see the same env the child will, or the
		 * key names a directory claude never writes to.
		 */
		envLayers: ClaudeSpawnEnvLayers;
	}
): Promise<ClaudeSpawnContext> {
	const isClaudeCode =
		agent?.id === 'claude-code' && !!agent?.interactiveCommand && !!agent?.interactiveModeArgs;
	const isSshEnabled = !!config.sessionSshRemoteConfig?.enabled;
	// Desktop turns spawn with a COMPOUND session id (`{agentId}-ai-{tabId}`,
	// built in agentStore.processQueuedItem), but persisted session records are
	// keyed by the bare agent id. Strip the `-ai-…` suffix so both the token-mode
	// lookup and the `claudeInteractive` write-back below match the right record.
	// Without this every desktop claude-code turn missed the persisted record,
	// fell through to the inline `config.enableCldexP` (which the desktop caller
	// never sends), and silently resolved to `api` (`claude --print`) even when the
	// agent was set to TUI/Dynamic. Background surfaces (tab naming, synopsis, group
	// chat, Cue) pass their token-mode fields inline, so they were unaffected. The
	// renderer mirror (`process:claude-mode-resolved`) already strips this suffix on
	// its side, so it still receives `config.sessionId` unchanged.
	const baseSessionId = config.sessionId.replace(REGEX_AI_SUFFIX, '');
	// The persisted agent this spawn runs on behalf of. Stripping `-ai-` is not
	// enough: Auto Run and goal iterations spawn as `{agentId}-batch-{ts}`, the Cue
	// assistant as `{agentId}-cue-assist-{ts}`, and none of those send the token
	// fields inline, so they all missed the record and ran `claude --print` on an
	// agent set to TUI. Matching the record whose id prefixes the process id
	// covers every `{agentId}-*` shape, including ones added later.
	let tokenSourceSessionId = baseSessionId;

	let claudeResolvedMode: 'interactive' | 'api' = 'api';
	let claudeResolvedReason: 'auto' | 'limit' = 'auto';
	let resolvedCldexPBinPath: string | null = null;
	let resolvedConfigDirKey: string | undefined;
	// The real claude binary cldex-p should drive, as decided by the
	// resolver. Consumed by the interactive command swap below.
	let claudeDecisionRealBinPath: string | undefined;
	// Interactive resolved for an SSH remote spawn: cldex-p runs on the
	// remote host (not a local script). Realized in the SSH block below.
	let claudeResolvedRemote = false;
	let acceptWorkspaceTrust = false;

	// Resolve the Claude token source (cldex-p TUI vs `claude --print`)
	// through the shared resolver. Token-mode fields are read from the
	// persisted session record (authoritative) with the spawn payload as
	// a fallback, so every desktop spawn surface that reaches this handler
	// (main turn, Auto Run, background synopsis) honors the per-agent
	// selection. The resolver folds in the former three branches:
	// dynamic/interactive selection, the direct-cldex-p-Path power-user
	// case, and stale `claudeInteractive` cleanup.
	if (isClaudeCode) {
		const persistedSession = findOwningSessionRecord(
			deps.sessionsStore.get('sessions', []) as PersistedSessionRecord[],
			config.sessionId,
			baseSessionId
		);
		if (persistedSession?.id) tokenSourceSessionId = persistedSession.id;
		// The renderer persists agents on a debounce, so a just-created agent's
		// first turn can spawn before its record lands. Token mode already falls
		// back to the spawn payload in that window, so trust has to as well, or
		// the turn resolves to TUI and exits 7 in the folder the user just picked.
		// The only spawns with no persisted owner are a new agent's own turns.
		acceptWorkspaceTrust = persistedSession
			? isAgentOwnWorkingDirectory(config.cwd, persistedSession)
			: !!config.cwd;

		// Over SSH, warm the remote cldex-p probe BEFORE resolving so the
		// resolver's TUI->API backstop fires on the very first spawn - the
		// readiness probe / config modal that would otherwise warm the cache
		// may never have run (app just launched, agent sent to directly).
		// Without this an unconfigured/interactive SSH agent resolves to the
		// remote TUI on a cold cache and exits 127 when cldex-p is absent.
		let remoteCldexPAvailable: boolean | undefined;
		if (isSshEnabled) {
			const sshRemote = getSshRemoteConfig(createSshRemoteStoreAdapter(deps.settingsStore), {
				sessionSshConfig: config.sessionSshRemoteConfig,
			}).config;
			if (sshRemote) {
				remoteCldexPAvailable = await ensureRemoteCldexPProbed(sshRemote);
			}
		}

		const tokenMode = getClaudeTokenMode(
			{
				enableCldexP: persistedSession?.enableCldexP ?? config.enableCldexP,
				// Fall back to the inline config when the persisted lookup misses
				// (e.g. background synopsis spawns under a synthetic sessionId that
				// won't match any persisted session, so they forward the token-mode
				// fields explicitly on the spawn payload).
				cldexPMode: persistedSession?.cldexPMode ?? config.cldexPMode,
			},
			// Remote agents default to the TUI when the user hasn't chosen,
			// unless the remote has no cldex-p to run it (then API).
			{ sshEnabled: isSshEnabled, sshCldexPAvailable: remoteCldexPAvailable }
		);

		const decision = resolveClaudeSpawnMode({
			agent,
			tokenMode,
			sshEnabled: isSshEnabled,
			// Lets the resolver fall a remote TUI spawn back to API when the
			// remote has no cldex-p on its PATH (avoids exit 127).
			sshRemoteId: config.sessionSshRemoteConfig?.remoteId ?? undefined,
			command: config.command,
			sessionCustomPath: config.sessionCustomPath,
			sessionCustomEnvVars: config.sessionCustomEnvVars,
			globalShellEnvVars: deps.envLayers.globalShellEnvVars,
			agentCustomEnvVars: deps.envLayers.agentCustomEnvVars,
			cldexPPath: persistedSession?.cldexPPath ?? config.cldexPPath,
			persisted: persistedSession?.claudeInteractive,
			now: new Date(),
		});

		claudeResolvedMode = decision.mode;
		claudeResolvedReason = decision.reason;
		resolvedCldexPBinPath = decision.cldexPBinPath;
		resolvedConfigDirKey = decision.configDirKey;
		claudeDecisionRealBinPath = decision.claudeRealBinPath;
		claudeResolvedRemote = !!decision.remote;
	}

	// Resuming a Claude Code conversation under the API token source? Strip
	// any subscription-account thinking shells first. The sanitizer is
	// narrowly scoped to empty-thinking blocks (cldex-p's signature-only
	// shells); validly-signed API thinking blocks always carry non-empty
	// reasoning text and are preserved, so this is safe to run on any
	// transcript - including pure-API sessions that never touched
	// Adaptive Mode. If `resolvedConfigDirKey` wasn't already computed
	// (Batch Mode currently off, no cldex-p Path, no stale interactive
	// state), compute it now so we can locate the transcript on disk.
	if (claudeResolvedMode === 'api' && config.agentSessionId && isClaudeCode && !isSshEnabled) {
		const configDirKey =
			resolvedConfigDirKey ?? resolveConfigDirKey(mergeClaudeSpawnEnvLayers(deps.envLayers));
		await sanitizeClaudeTranscriptBeforeApiResume({
			configDirKey,
			cwd: config.cwd,
			agentSessionId: config.agentSessionId,
			sessionId: config.sessionId,
		});
	}

	return {
		isClaudeCode,
		isSshEnabled,
		baseSessionId,
		tokenSourceSessionId,
		claudeResolvedMode,
		claudeResolvedReason,
		resolvedCldexPBinPath,
		resolvedConfigDirKey,
		claudeDecisionRealBinPath,
		claudeResolvedRemote,
		acceptWorkspaceTrust,
	};
}
