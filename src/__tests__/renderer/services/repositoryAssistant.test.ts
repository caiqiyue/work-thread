import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runRepositoryAssistant } from '../../../renderer/services/repositoryAssistant';
import { createMockSession } from '../../helpers/mockSession';

const build = vi.hoisted(() => vi.fn());
vi.mock('../../../renderer/utils/sessionHelpers', () => ({ buildSpawnConfigForAgent: build }));
vi.mock('../../../renderer/hooks/git/useGitAgentActions', () => ({
	resolveGitSshRemoteId: () => undefined,
	resolveGitCwd: (session: { inputMode: string; cwd: string; shellCwd?: string }) =>
		session.inputMode === 'terminal' ? session.shellCwd || session.cwd : session.cwd,
}));

describe('independent repository reviewer', () => {
	let onData: (id: string, text: string) => void;
	let onExit: (id: string, code: number) => void;
	let onError: (id: string, error: { message: string }) => void;
	const cleanup = vi.fn();
	const spawn = vi.fn();
	const kill = vi.fn();
	beforeEach(() => {
		vi.clearAllMocks();
		build.mockImplementation(async (config) => config);
		spawn.mockResolvedValue({ success: true, pid: 123 });
		Object.assign(window.cldex, {
			agents: { get: vi.fn(async () => ({ available: true, readOnlyCliEnforced: true })) },
			process: {
				spawn,
				kill,
				onData: vi.fn((callback) => {
					onData = callback;
					return cleanup;
				}),
				onExit: vi.fn((callback) => {
					onExit = callback;
					return cleanup;
				}),
				onAgentError: vi.fn((callback) => {
					onError = callback;
					return cleanup;
				}),
			},
		});
	});
	async function start(controller = new AbortController()) {
		const promise = runRepositoryAssistant(
			createMockSession(),
			'fixture',
			vi.fn(),
			controller.signal
		);
		await vi.waitFor(() => expect(spawn).toHaveBeenCalled());
		return { promise, id: spawn.mock.calls[0][0].sessionId, controller };
	}
	it('forces readonly without resuming the developer thread and filters unrelated output', async () => {
		const { promise, id } = await start();
		expect(build.mock.calls[0][0]).toMatchObject({
			sessionCustomArgs: '',
			readOnlyMode: true,
			permissionMode: 'readonly',
			yoloMode: false,
		});
		expect(build.mock.calls[0][0].agentSessionId).toBeUndefined();
		expect(id).toContain('-repository-review-');
		onData('other', 'wrong');
		onData(id, 'explanation');
		onExit('other', 1);
		onExit(id, 0);
		await expect(promise).resolves.toBe('explanation');
		expect(cleanup).toHaveBeenCalledTimes(3);
	});
	it('uses the terminal project directory for its independent reviewer', async () => {
		const promise = runRepositoryAssistant(
			createMockSession({ inputMode: 'terminal', shellCwd: '/actual/project' }),
			'fixture',
			vi.fn(),
			new AbortController().signal
		);
		await vi.waitFor(() => expect(spawn).toHaveBeenCalled());
		expect(build.mock.calls[0][0].cwd).toBe('/actual/project');
		const id = spawn.mock.calls[0][0].sessionId;
		onData(id, 'explanation');
		onExit(id, 0);
		await expect(promise).resolves.toBe('explanation');
	});
	it('rejects providers without enforced readonly before spawning', async () => {
		vi.mocked(window.cldex.agents.get).mockResolvedValue({
			available: true,
			readOnlyCliEnforced: false,
		} as never);
		await expect(
			runRepositoryAssistant(createMockSession(), 'fixture', vi.fn(), new AbortController().signal)
		).rejects.toThrow();
		expect(spawn).not.toHaveBeenCalled();
	});
	it('rejects failed spawn results without waiting forever', async () => {
		spawn.mockResolvedValue({ success: false, pid: 0 });
		await expect(
			runRepositoryAssistant(createMockSession(), 'fixture', vi.fn(), new AbortController().signal)
		).rejects.toThrow();
		expect(cleanup).toHaveBeenCalledTimes(3);
	});
	it('rejects process errors and cleans up subscriptions', async () => {
		const { promise, id } = await start();
		onError(id, { message: 'fixture failure' });
		await expect(promise).rejects.toThrow('fixture failure');
		expect(cleanup).toHaveBeenCalledTimes(3);
	});
	it('cancels only its own reviewer process', async () => {
		const { promise, id, controller } = await start();
		controller.abort();
		await expect(promise).rejects.toThrow();
		expect(kill).toHaveBeenCalledWith(id);
	});
});
