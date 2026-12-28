import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RepositoryWorkbench } from '../../../renderer/components/Repository/RepositoryWorkbench';
import { THEMES } from '../../../shared/themes';
import { createMockSession } from '../../helpers/mockSession';
import { LayerStackProvider } from '../../../renderer/contexts/LayerStackContext';
import { useSettingsStore } from '../../../renderer/stores/settingsStore';
import { useSessionStore } from '../../../renderer/stores/sessionStore';
import { runRepositoryUiCommand } from '../../../renderer/services/repositoryUi';
import type { RepositoryInfo } from '../../../shared/repository';
const request = vi.hoisted(() => vi.fn());
vi.mock('../../../renderer/services/repositoryAssistant', () => ({
	runRepositoryAssistant: vi.fn(async () => '修改用于满足列表需求。'),
}));
describe('repository workspace', () => {
	beforeEach(() => {
		useSettingsStore.setState({ appLanguage: 'zh-CN' });
		Object.assign(window.cldex, { repository: { request } });
		request.mockReset();
	});
	it('shows Git gating and operation failure without connection settings', async () => {
		request.mockResolvedValue({ ok: false, error: '此项目尚未初始化 Git' });
		render(
			<LayerStackProvider>
				<RepositoryWorkbench
					session={createMockSession()}
					theme={THEMES['github-dark']}
					hidden={false}
					onClose={vi.fn()}
				/>
			</LayerStackProvider>
		);
		expect(await screen.findByRole('alert')).toHaveTextContent('此项目尚未初始化 Git');
		expect(screen.queryByText('保存仓库设置')).not.toBeInTheDocument();
	});
	it('offers settings, delivery and review tabs for a Git project', async () => {
		request.mockResolvedValue({
			ok: true,
			info: {
				root: '/fixture',
				head: 'a'.repeat(40),
				snapshot: 'fixture',
				branch: 'feature',
				changes: [],
				branches: ['main', 'feature'],
				worktrees: [],
				remotes: [{ name: 'origin', url: 'https://github.com/team/repo.git' }],
				config: {
					provider: 'github',
					remote: 'origin',
					hostname: 'github.com',
					targetBranch: 'main',
					deliveryMode: 'confirm',
					requirements: '',
					design: '',
					standards: '',
				},
			},
		});
		render(
			<LayerStackProvider>
				<RepositoryWorkbench
					session={createMockSession()}
					theme={THEMES['github-dark']}
					hidden={false}
					onClose={vi.fn()}
				/>
			</LayerStackProvider>
		);
		expect(await screen.findByText('保存仓库设置')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: '刷新' })).toBeInTheDocument();
		fireEvent.click(screen.getByRole('tab', { name: '代码审核' }));
		await waitFor(() => expect(screen.getByText('比较分支')).toBeInTheDocument());
	});
	it.each(['confirm', 'auto'] as const)(
		'prepares one task with %s policy and preserves the result after refresh',
		async (mode) => {
			const session = createMockSession({ isGitRepo: true, state: 'idle' });
			useSessionStore.setState({ sessions: [session] });
			let exit: ((id: string, code: number) => void) | undefined;
			const subscribe = vi.spyOn(window.cldex.process, 'onExit').mockImplementation((callback) => {
				exit = callback;
				return () => {
					exit = undefined;
				};
			});
			const info: RepositoryInfo = {
				root: '/fixture',
				branch: 'feature',
				head: 'a'.repeat(40),
				snapshot: 'before',
				changes: [],
				branches: ['main', 'feature'],
				worktrees: [],
				remotes: [{ name: 'origin', url: 'https://github.com/fixture/project.git' }],
				config: {
					provider: 'github',
					remote: 'origin',
					hostname: 'github.com',
					targetBranch: 'main',
					deliveryMode: mode,
					requirements: 'fixture',
					design: 'fixture',
					standards: '',
				},
			};
			request.mockImplementation(async (input) => {
				if (input.action === 'inspect') return { ok: true, info: { ...info } };
				if (input.action === 'working-diff') return { ok: true, diff: '+fixture' };
				if (input.action === 'commit')
					return { ok: true, commitHash: 'b'.repeat(40), message: 'Committed fixture' };
				if (input.action === 'push') return { ok: false, error: 'Fixture push rejected' };
				return { ok: true };
			});
			render(
				<LayerStackProvider>
					<RepositoryWorkbench
						session={session}
						theme={THEMES['github-dark']}
						hidden={false}
						onClose={vi.fn()}
					/>
				</LayerStackProvider>
			);
			await screen.findByText('保存仓库设置');
			await act(async () => {
				const reply = await runRepositoryUiCommand({
					action: 'repository',
					sessionId: session.id,
					repository: { verb: 'prepare', paths: ['new.ts'] },
				});
				expect(reply.success).toBe(true);
			});
			info.changes = [
				{ path: 'new.ts', status: '??' },
				{ path: 'other.ts', status: ' M' },
			];
			info.snapshot = 'after';
			await act(async () => {
				exit?.(`${session.id}-repository-review-fixture`, 0);
			});
			expect(request.mock.calls.some(([input]) => input.action === 'commit')).toBe(false);
			await act(async () => {
				exit?.(`${session.id}-ai-tab`, 0);
			});
			await waitFor(() =>
				expect(screen.getByRole('textbox', { name: '提交说明' })).toHaveValue(
					'修改用于满足列表需求。'
				)
			);
			const commits = request.mock.calls.filter(([input]) => input.action === 'commit');
			if (mode === 'confirm') {
				expect(commits).toHaveLength(0);
				expect(request.mock.calls.some(([input]) => input.action === 'push')).toBe(false);
			} else {
				await waitFor(() =>
					expect(screen.getByRole('alert')).toHaveTextContent('Fixture push rejected')
				);
				expect(commits[0][0].paths).toEqual(['new.ts']);
				expect(request.mock.calls.find(([input]) => input.action === 'push')?.[0]).toMatchObject({
					expectedBranch: 'feature',
					expectedHead: 'b'.repeat(40),
				});
			}
			subscribe.mockRestore();
		}
	);
});
