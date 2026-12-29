import { expect, it, vi } from 'vitest';
import { render, act, screen, fireEvent } from '@testing-library/react';
import { HarnessController } from '../../renderer/components/HarnessController';
import { useSessionStore } from '../../renderer/stores/sessionStore';
import { usePermissionRequestStore } from '../../renderer/stores/permissionRequestStore';
import { runHarness } from '../../renderer/services/harness';
import type { Session, Theme } from '../../renderer/types';
vi.mock('../../renderer/services/harness', () => ({ runHarness: vi.fn() }));
vi.mock('../../renderer/stores/settingsStore', () => ({ useSettingsStore: () => true }));
it('holds input, yields to permissions and continues in the initialized conversation', async () => {
	const show = vi.fn(),
		close = vi.fn();
	HTMLDialogElement.prototype.showModal = show;
	HTMLDialogElement.prototype.close = close;
	const tab = { id: 'first', logs: [], state: 'idle', agentSessionId: null };
	const session = {
		id: 'one',
		toolType: 'codex',
		activeTabId: 'first',
		aiTabs: [tab],
	} as unknown as Session;
	useSessionStore.setState({ sessions: [session], activeSessionId: 'one' });
	let done!: (value: string) => void;
	vi.mocked(runHarness).mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				done = resolve;
			})
	);
	const ui = render(<HarnessController theme={{ colors: {} } as Theme} />);
	expect(runHarness).not.toHaveBeenCalled();
	act(() => useSessionStore.setState({ sessions: [{ ...session, harnessEnabled: true }] }));
	expect(screen.getByText('正在构建 Harness 机制')).toBeTruthy();
	expect(show).toHaveBeenCalledOnce();
	act(() =>
		usePermissionRequestStore
			.getState()
			.enqueue({ requestId: 'permission', sessionId: 'harness-test' } as never)
	);
	expect(close).toHaveBeenCalledOnce();
	act(() => usePermissionRequestStore.getState().clearSession('harness-test'));
	expect(show).toHaveBeenCalledTimes(2);
	expect(runHarness).toHaveBeenCalledOnce();
	await act(async () => done('real-id'));
	const saved = useSessionStore.getState().sessions[0];
	expect(saved.aiTabs[0].agentSessionId).toBe('real-id');
	expect(saved.aiTabs[0].logs).toEqual([]);
	expect(saved.harnessReady).toBe(true);
	vi.mocked(runHarness).mockRejectedValueOnce(Error('failure'));
	await act(async () =>
		useSessionStore.setState({
			sessions: [
				{
					...saved,
					activeTabId: 'next',
					aiTabs: [...saved.aiTabs, { ...saved.aiTabs[0], agentSessionId: null, id: 'next' }],
				},
			],
		})
	);
	expect(vi.mocked(runHarness).mock.calls[1][2]).toBe('read');
	expect(screen.getByText('Harness 未完成')).toBeTruthy();
	fireEvent.click(screen.getByText('本次跳过'));
	expect(screen.queryByRole('status')).toBeNull();
	expect(useSessionStore.getState().sessions[0].harnessEnabled).toBe(true);
	ui.unmount();
});
