/**
 * Issue #1464 - after a web-desktop page reload the main process is still
 * running the agent, but restoreSession resets every agent to idle. These tests
 * pin the reconcile that puts the busy indicators back from main's live turn
 * table, and pin that it never invents busy state it wasn't told about.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useSessionRestoration } from '../../../../renderer/hooks/session/useSessionRestoration';
import { useSessionStore } from '../../../../renderer/stores/sessionStore';
import { createMockSession } from '../../../helpers/mockSession';
import { createMockAITab } from '../../../helpers/mockTab';
import { WEB_BRIDGE_RECONCILE_EVENT } from '../../../../shared/webClientConfig';

const RUNNING_AGENT = createMockSession({
	id: 'agent-1',
	state: 'busy',
	aiTabs: [createMockAITab({ id: 'tab-1', state: 'busy' })],
	activeTabId: 'tab-1',
});

function mockCldex(activeProcesses: unknown[]) {
	const cldex = (window as any).cldex;
	cldex.sessions = {
		...cldex.sessions,
		getAll: vi.fn().mockResolvedValue([RUNNING_AGENT]),
		getActiveSessionId: vi.fn().mockResolvedValue('agent-1'),
		setActiveSessionId: vi.fn().mockResolvedValue(undefined),
	};
	cldex.groups = { ...cldex.groups, getAll: vi.fn().mockResolvedValue([]) };
	cldex.groupChat = { ...cldex.groupChat, list: vi.fn().mockResolvedValue([]) };
	cldex.agents = { ...cldex.agents, get: vi.fn().mockResolvedValue({ id: 'claude-code' }) };
	cldex.process = {
		...cldex.process,
		getActiveProcesses: vi.fn().mockResolvedValue(activeProcesses),
	};
}

const agentState = () => useSessionStore.getState().sessions.find((s) => s.id === 'agent-1');

beforeEach(() => {
	useSessionStore.setState({ sessions: [], initialLoadComplete: false, sessionsLoaded: false });
});

afterEach(() => {
	vi.useRealTimers();
});

describe('useSessionRestoration - live turn reattach (#1464)', () => {
	it('restores busy state for an agent main is still running', async () => {
		mockCldex([
			{
				sessionId: 'agent-1-ai-tab-1',
				toolType: 'claude-code',
				pid: 4242,
				cwd: '/test/project',
				isTerminal: false,
				startTime: 1000,
			},
		]);

		renderHook(() => useSessionRestoration());

		await waitFor(() => expect(agentState()?.state).toBe('busy'));
		expect(agentState()).toMatchObject({ busySource: 'ai', thinkingStartTime: 1000, aiPid: 4242 });
		expect(agentState()?.aiTabs[0]).toMatchObject({ state: 'busy', thinkingStartTime: 1000 });
	});

	it('leaves the agent idle when main is running nothing for it', async () => {
		mockCldex([]);

		renderHook(() => useSessionRestoration());

		await waitFor(() => expect(useSessionStore.getState().sessionsLoaded).toBe(true));
		expect(agentState()?.state).toBe('idle');
		expect(agentState()?.aiTabs[0].state).toBe('idle');
	});

	it('leaves the agent idle when the probe itself fails', async () => {
		mockCldex([]);
		(window as any).cldex.process.getActiveProcesses = vi
			.fn()
			.mockRejectedValue(new Error('bridge down'));

		renderHook(() => useSessionRestoration());

		await waitFor(() => expect(useSessionStore.getState().sessionsLoaded).toBe(true));
		expect(agentState()?.state).toBe('idle');
	});

	it('releases connection-held prompts after bridge reconciliation succeeds', async () => {
		mockCldex([]);
		const getActiveProcesses = vi
			.mocked((window as any).cldex.process.getActiveProcesses)
			.mockRejectedValue(new Error('bridge down'));

		renderHook(() => useSessionRestoration());

		await waitFor(() => expect(useSessionStore.getState().sessionsLoaded).toBe(true));
		act(() => {
			useSessionStore.getState().setSessions([
				{
					...agentState()!,
					executionQueue: [
						{
							id: 'held-message',
							timestamp: 1,
							tabId: 'tab-1',
							type: 'message',
							text: 'send me after reconnect',
							waitingForConnection: true,
						},
					],
				},
			]);
		});
		getActiveProcesses.mockResolvedValue([]);

		act(() => window.dispatchEvent(new Event(WEB_BRIDGE_RECONCILE_EVENT)));

		await waitFor(() =>
			expect(agentState()?.executionQueue[0].waitingForConnection).toBeUndefined()
		);
		expect(agentState()?.state).toBe('idle');
	});

	it('retries a failed reconcile while a connection-held prompt remains', async () => {
		mockCldex([]);
		const getActiveProcesses = vi.mocked((window as any).cldex.process.getActiveProcesses);

		renderHook(() => useSessionRestoration());

		await waitFor(() => expect(useSessionStore.getState().sessionsLoaded).toBe(true));
		await waitFor(() => expect(getActiveProcesses).toHaveBeenCalledTimes(1));
		act(() => {
			useSessionStore.getState().setSessions([
				{
					...agentState()!,
					executionQueue: [
						{
							id: 'held-message',
							timestamp: 1,
							tabId: 'tab-1',
							type: 'message',
							text: 'retry the reconcile',
							waitingForConnection: true,
						},
					],
				},
			]);
		});
		getActiveProcesses.mockRejectedValueOnce(new Error('bridge down')).mockResolvedValue([]);
		vi.useFakeTimers();

		await act(async () => {
			window.dispatchEvent(new Event(WEB_BRIDGE_RECONCILE_EVENT));
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(agentState()?.executionQueue[0].waitingForConnection).toBe(true);

		await act(async () => {
			vi.advanceTimersByTime(1000);
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(getActiveProcesses).toHaveBeenCalledTimes(3);
		expect(agentState()?.executionQueue[0].waitingForConnection).toBeUndefined();
	});

	it('preserves the sessions array when a reconcile has no work', async () => {
		mockCldex([]);
		const getActiveProcesses = vi.mocked((window as any).cldex.process.getActiveProcesses);

		renderHook(() => useSessionRestoration());

		await waitFor(() => expect(useSessionStore.getState().sessionsLoaded).toBe(true));
		await waitFor(() => expect(getActiveProcesses).toHaveBeenCalledTimes(1));
		const before = useSessionStore.getState().sessions;

		await act(async () => {
			window.dispatchEvent(new Event(WEB_BRIDGE_RECONCILE_EVENT));
			await Promise.resolve();
			await Promise.resolve();
		});

		expect(useSessionStore.getState().sessions).toBe(before);
	});
});
