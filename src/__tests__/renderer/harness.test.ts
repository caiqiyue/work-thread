import { describe, it, expect, vi, afterEach } from 'vitest';
import { harnessTask } from '../../renderer/utils/harness';
import { runHarness, harnessPrompt } from '../../renderer/services/harness';
import type { Session, AITab } from '../../renderer/types';
vi.mock('../../renderer/utils/spawnHelpers', () => ({ prepareCldexSystemPrompt: async () => '' }));
const session = {
	id: 'one',
	projectRoot: '/repo',
	toolType: 'codex',
	harnessEnabled: true,
} as Session;
const tab = { id: 'tab', logs: [], agentSessionId: null } as unknown as AITab;
function mockAgent(output = 'CLDEX_HARNESS_OK', file = 'handoff', code = 0) {
	const events: Record<string, (id: string, value: any) => void> = {};
	const cleanup = vi.fn();
	const listen = (name: string) => (fn: (typeof events)[string]) => {
		events[name] = fn;
		return cleanup;
	};
	const spawn = vi.fn(
		async ({
			sessionId,
		}: {
			sessionId: string;
			prompt: string;
			agentSessionId?: string;
			readOnlyMode: boolean;
		}) => {
			events.session(sessionId, 'resume-me');
			events.session('different', 'wrong');
			events.data(sessionId, output);
			events.exit(sessionId, code);
			return { success: true };
		}
	);
	const readFile = vi.fn(async () => file);
	vi.stubGlobal('window', {
		cldex: {
			agents: { get: async () => ({ command: 'codex' }) },
			fs: { readFile },
			process: {
				spawn,
				onSessionId: listen('session'),
				onData: listen('data'),
				onExit: listen('exit'),
			},
		},
	});
	return { spawn, cleanup, readFile };
}
afterEach(() => vi.unstubAllGlobals());
describe('Harness', () => {
	it.each([
		['/Users/test/中文 项目/', '/Users/test/中文 项目/.cldex/harness/session-handoff.md'],
		['C:\\工作 目录\\', 'C:\\工作 目录\\.cldex\\harness\\session-handoff.md'],
		['\\\\host\\projects\\demo', '\\\\host\\projects\\demo\\.cldex\\harness\\session-handoff.md'],
	])('checks the project handoff using native separators in %s', async (projectRoot, expected) => {
		const { readFile } = mockAgent();
		await runHarness({ ...session, projectRoot }, tab, 'read', new AbortController().signal);
		expect(readFile).toHaveBeenCalledWith(expected, undefined);
	});
	it('builds on activation including existing conversations and reads only fresh tabs', () => {
		const ready = { ...session, harnessReady: true };
		const old = { ...tab, agentSessionId: 'old' };
		expect(harnessTask({ ...session, harnessEnabled: false }, tab)).toBeUndefined();
		expect(harnessTask(session, old)).toBe('build');
		expect(harnessTask(session, tab)).toBe('build');
		expect(harnessTask(ready, tab)).toBe('read');
		expect(harnessTask(ready, old)).toBeUndefined();
		expect(harnessTask(ready, { ...tab, harnessSkipped: true })).toBeUndefined();
	});
	it('embeds the manual only on build and resumes the actual tab', async () => {
		const { spawn, cleanup, readFile } = mockAgent();
		expect(
			await runHarness(
				session,
				{ ...tab, agentSessionId: 'existing' },
				'build',
				new AbortController().signal
			)
		).toBe('resume-me');
		expect(spawn.mock.calls[0][0].agentSessionId).toBe('existing');
		expect(spawn.mock.calls[0][0].prompt).toContain('Harness 部署手册');
		expect(readFile).toHaveBeenCalledWith('/repo/.cldex/harness/session-handoff.md', undefined);
		expect(cleanup).toHaveBeenCalledTimes(3);
	});
	it('uses a read-only first turn, no visible logs and preserves new session instructions', async () => {
		const { spawn } = mockAgent();
		await runHarness(
			{ ...session, newSessionMessage: 'standing' },
			tab,
			'read',
			new AbortController().signal
		);
		expect(spawn.mock.calls[0][0].readOnlyMode).toBe(true);
		expect(spawn.mock.calls[0][0].prompt).toContain('standing');
		expect(harnessPrompt('read')).not.toContain('Harness 部署手册');
		expect(tab.logs).toEqual([]);
	});
	it.each([
		['FAILED', 'text', 0],
		['CLDEX_HARNESS_OK', '', 0],
		['CLDEX_HARNESS_OK', 'text', 1],
	])('rejects incomplete results %s %s %s', async (output, file, code) => {
		const { cleanup } = mockAgent(output, file, code);
		await expect(runHarness(session, tab, 'build', new AbortController().signal)).rejects.toThrow();
		expect(cleanup).toHaveBeenCalledTimes(3);
	});
	it('never writes in a read-only tab or starts a cancelled turn', async () => {
		const { spawn } = mockAgent();
		await expect(
			runHarness(session, { ...tab, readOnlyMode: true }, 'build', new AbortController().signal)
		).rejects.toThrow('readonly');
		await expect(runHarness(session, tab, 'read', AbortSignal.abort())).rejects.toThrow();
		expect(spawn).not.toHaveBeenCalled();
	});
});
