import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettingsStore } from '../../../renderer/stores/settingsStore';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { FeishuExtension } from '../../../renderer/components/Settings/Extensions/FeishuExtension';
import { FeishuTransfers } from '../../../renderer/components/FileExplorerPanel/components/FeishuTransfers';
import { THEMES } from '../../../shared/themes';
import type { FeishuResult } from '../../../shared/feishu';
const state = vi.hoisted(() => ({
	status: {
		enabled: true,
		installed: true,
		configured: true,
		appId: 'cli_example',
		identity: 'bot',
	},
	openSettings: vi.fn(),
	request: vi.fn(),
	notify: vi.fn(),
	authorization: undefined as FeishuResult['authorization'],
}));
vi.mock('../../../renderer/stores/modalStore', () => ({
	getModalActions: () => ({ openSettings: state.openSettings }),
}));
vi.mock('../../../renderer/stores/notificationStore', () => ({ notifyToast: state.notify }));
vi.mock('../../../renderer/hooks/useFeishu', () => ({
	useFeishu: () => ({
		status: state.status,
		request: state.request,
		busy: false,
		message: '',
		failed: false,
		authorization: state.authorization,
	}),
}));

describe('Feishu extension UI', () => {
	beforeEach(() => {
		useSettingsStore.setState({ appLanguage: 'zh-CN' });
		state.status.enabled = true;
		state.request.mockReset();
		state.notify.mockReset();
		state.authorization = undefined;
		state.request.mockResolvedValue({ ok: true });
	});
	afterEach(() => {
		useSettingsStore.setState({ appLanguage: 'en' });
	});
	it('submits credentials for automatic validation and clears the password after success', async () => {
		render(<FeishuExtension theme={THEMES['github-dark']} />);
		fireEvent.change(screen.getByLabelText('App Secret（应用密钥）'), {
			target: { value: 'fixture-secret' },
		});
		fireEvent.click(screen.getByText('保存并自动测试'));
		await waitFor(() =>
			expect(state.request).toHaveBeenCalledWith({
				action: 'configure',
				appId: 'cli_example',
				appSecret: 'fixture-secret',
				identity: 'bot',
			})
		);
		await waitFor(() => expect(screen.getByLabelText('App Secret（应用密钥）')).toHaveValue(''));
	});
	it('shows missing application permissions and an official permissions entry', () => {
		state.authorization = {
			reason: 'app_scope_not_applied',
			missingScopes: ['wiki:space:retrieve'],
			permissionsUrl: 'https://open.feishu.cn/app/cli_example/auth',
		};
		render(
			<FeishuTransfers
				theme={THEMES['github-dark']}
				projectPath="/project"
				sshRemoteId="remote-1"
				onDownloaded={vi.fn()}
			/>
		);
		expect(screen.getByText('wiki:space:retrieve')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: '打开飞书应用权限管理' })).toBeInTheDocument();
	});
	it('tests knowledge base access independently of credential validation', async () => {
		render(<FeishuExtension theme={THEMES['github-dark']} />);
		fireEvent.click(screen.getByRole('button', { name: '测试知识库访问' }));
		await waitFor(() => expect(state.request).toHaveBeenCalledWith({ action: 'spaces' }));
	});
	it('offers Markdown uploads for SSH projects through the same transfer service', async () => {
		render(
			<FeishuTransfers
				theme={THEMES['github-dark']}
				projectPath="/project"
				sshRemoteId="remote-1"
				selectedFile="docs/notes.md"
				onDownloaded={vi.fn()}
			/>
		);
		fireEvent.change(screen.getByLabelText('上传目标：知识库节点链接或 token'), {
			target: { value: 'NODE123' },
		});
		fireEvent.change(screen.getByLabelText('文档标题'), { target: { value: 'Research notes' } });
		fireEvent.click(screen.getByText('上传所选文件到此节点'));
		await waitFor(() =>
			expect(state.request).toHaveBeenCalledWith({
				action: 'upload',
				projectPath: '/project',
				filePath: 'docs/notes.md',
				sshRemoteId: 'remote-1',
				parentToken: 'NODE123',
				title: 'Research notes',
				asDocument: true,
			})
		);
		expect(screen.queryByText('下载到当前项目')).not.toBeInTheDocument();
	});
	it('uploads an SSH document beneath the selected knowledge base node', async () => {
		state.request.mockImplementation(async (request) => {
			if (request.action === 'spaces')
				return { ok: true, spaces: [{ space_id: 'space-1', name: 'Team' }] };
			if (request.action === 'nodes')
				return { ok: true, nodes: [{ node_token: 'NODE123', title: 'Notes', obj_type: 'docx' }] };
			return { ok: true };
		});
		render(
			<FeishuTransfers
				theme={THEMES['github-dark']}
				projectPath="/project"
				sshRemoteId="remote-1"
				selectedFile="docs/notes.md"
				onDownloaded={vi.fn()}
			/>
		);
		fireEvent.click(screen.getByText('浏览知识库'));
		await screen.findByText('Team');
		fireEvent.change(screen.getByLabelText('知识库'), { target: { value: 'space-1' } });
		fireEvent.click(await screen.findByRole('button', { name: 'Notes', exact: true }));
		expect(screen.getByRole('button', { name: 'Notes', exact: true })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		fireEvent.click(screen.getByText('上传所选文件到此节点'));
		await waitFor(() =>
			expect(state.request).toHaveBeenCalledWith(
				expect.objectContaining({
					action: 'upload',
					sshRemoteId: 'remote-1',
					parentToken: 'NODE123',
					title: 'notes',
				})
			)
		);
	});
	it('disables unsupported SSH file uploads', () => {
		render(
			<FeishuTransfers
				theme={THEMES['github-dark']}
				projectPath="/project"
				sshRemoteId="remote-1"
				selectedFile="image.png"
				onDownloaded={vi.fn()}
			/>
		);
		fireEvent.change(screen.getByLabelText('上传目标：知识库节点链接或 token'), {
			target: { value: 'NODE123' },
		});
		expect(screen.getByText('上传所选文件到此节点')).toBeDisabled();
	});
	it('sends the selected local file and explicit wiki target to the shared service', async () => {
		render(
			<FeishuTransfers
				theme={THEMES['github-light']}
				projectPath="/project"
				selectedFile="notes.md"
				onDownloaded={vi.fn()}
			/>
		);
		fireEvent.change(screen.getByLabelText('上传目标：知识库节点链接或 token'), {
			target: { value: 'NODE123' },
		});
		fireEvent.click(screen.getByText('上传所选文件到此节点'));
		await waitFor(() =>
			expect(state.request).toHaveBeenCalledWith({
				action: 'upload',
				projectPath: '/project',
				filePath: 'notes.md',
				title: 'notes',
				parentToken: 'NODE123',
				asDocument: true,
			})
		);
	});
	it('refreshes project files only after a successful download', async () => {
		const refresh = vi.fn();
		render(
			<FeishuTransfers
				theme={THEMES['github-dark']}
				projectPath="/project"
				onDownloaded={refresh}
			/>
		);
		fireEvent.click(screen.getByRole('tab', { name: '下载' }));
		fireEvent.change(screen.getByLabelText('下载来源：飞书文档链接或 token'), {
			target: { value: 'DOC123' },
		});
		state.request.mockResolvedValueOnce({ ok: false });
		fireEvent.click(screen.getByText('下载到当前项目'));
		await waitFor(() => expect(state.request).toHaveBeenCalledTimes(1));
		expect(refresh).not.toHaveBeenCalled();
		fireEvent.click(screen.getByText('下载到当前项目'));
		await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
	});
	it.each([true, false])(
		'shows upload progress then a standard result toast (success=%s)',
		async (ok) => {
			let finish!: (result: FeishuResult) => void;
			state.request.mockReturnValue(
				new Promise<FeishuResult>((resolve) => {
					finish = resolve;
				})
			);
			render(
				<FeishuTransfers
					theme={THEMES['github-dark']}
					projectPath="/project"
					selectedFile="notes.md"
					onDownloaded={vi.fn()}
				/>
			);
			fireEvent.change(screen.getByLabelText('上传目标：知识库节点链接或 token'), {
				target: { value: 'NODE123' },
			});
			fireEvent.click(screen.getByText('上传所选文件到此节点'));
			expect(screen.getByRole('status')).toHaveTextContent('正在上传文档…');
			expect(screen.getByRole('button', { name: '正在上传文档…' })).toBeDisabled();
			fireEvent.click(screen.getByRole('button', { name: '正在上传文档…' }));
			expect(state.request).toHaveBeenCalledTimes(1);
			finish(
				ok ? { ok: true, url: 'https://feishu.cn/wiki/ABC' } : { ok: false, error: '权限不足' }
			);
			await waitFor(() =>
				expect(state.notify).toHaveBeenCalledWith(
					expect.objectContaining({
						title: ok ? '上传成功' : '上传失败',
						dismissible: true,
						showWhenToastsOff: true,
						color: ok ? 'green' : 'red',
						...(ok ? { actionUrl: 'https://feishu.cn/wiki/ABC' } : { message: '权限不足' }),
					})
				)
			);
			expect(screen.getByRole(ok ? 'status' : 'alert')).toHaveTextContent(
				ok ? '上传成功' : '上传失败'
			);
			expect(screen.queryByText('正在上传文档…')).not.toBeInTheDocument();
		}
	);
	it('lists leaf documents and downloads Markdown directly into the SSH project', async () => {
		state.request.mockImplementation(async (request) => {
			if (request.action === 'spaces')
				return { ok: true, spaces: [{ space_id: 'space-1', name: 'Team' }] };
			if (request.action === 'nodes')
				return {
					ok: true,
					nodes: [{ node_token: 'NODE123', title: '笔记', obj_type: 'docx', has_child: false }],
				};
			return { ok: true, filePath: '/project/笔记.md' };
		});
		const refresh = vi.fn();
		render(
			<FeishuTransfers
				theme={THEMES['github-dark']}
				projectPath="/project"
				sshRemoteId="remote-1"
				onDownloaded={refresh}
			/>
		);
		fireEvent.click(screen.getByRole('tab', { name: '下载' }));
		fireEvent.click(screen.getByText('浏览知识库'));
		await screen.findByText('Team');
		fireEvent.change(screen.getByLabelText('知识库'), { target: { value: 'space-1' } });
		const download = await screen.findByRole('button', { name: '下载为 Markdown: 笔记' });
		expect(screen.getByRole('button', { name: '进入: 笔记' })).toBeDisabled();
		fireEvent.click(download);
		await waitFor(() =>
			expect(state.request).toHaveBeenCalledWith({
				action: 'download',
				projectPath: '/project',
				sshRemoteId: 'remote-1',
				document: 'https://feishu.cn/wiki/NODE123',
				fileName: '笔记.md',
				asDocument: true,
			})
		);
		await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
		expect(state.notify).toHaveBeenCalledWith(
			expect.objectContaining({
				title: '下载成功',
				message: expect.stringContaining('/project/笔记.md'),
			})
		);
		expect(screen.getByRole('status')).toHaveTextContent('/project/笔记.md');
	});
	it('allows an editable Markdown filename for remote downloads', async () => {
		render(
			<FeishuTransfers
				theme={THEMES['github-dark']}
				projectPath="~/project"
				sshRemoteId="remote-1"
				onDownloaded={vi.fn()}
			/>
		);
		fireEvent.click(screen.getByRole('tab', { name: '下载' }));
		fireEvent.change(screen.getByLabelText('下载来源：飞书文档链接或 token'), {
			target: { value: 'DOC123' },
		});
		fireEvent.change(screen.getByLabelText('保存到当前项目的文件名'), {
			target: { value: 'renamed.md' },
		});
		fireEvent.click(screen.getByText('下载到当前项目'));
		await waitFor(() =>
			expect(state.request).toHaveBeenCalledWith({
				action: 'download',
				projectPath: '~/project',
				sshRemoteId: 'remote-1',
				document: 'DOC123',
				fileName: 'renamed.md',
				asDocument: true,
			})
		);
	});
	it('separates transfer forms and preserves their inputs when switching', () => {
		render(
			<FeishuTransfers
				theme={THEMES['github-dark']}
				projectPath="/project"
				selectedFile="notes.md"
				onDownloaded={vi.fn()}
			/>
		);
		expect(screen.getByRole('tab', { name: '上传' })).toHaveAttribute('aria-selected', 'true');
		fireEvent.change(screen.getByLabelText('上传目标：知识库节点链接或 token'), {
			target: { value: 'NODE123' },
		});
		expect(screen.queryByLabelText('下载来源：飞书文档链接或 token')).not.toBeInTheDocument();
		fireEvent.keyDown(screen.getByRole('tab', { name: '上传' }), { key: 'ArrowRight' });
		expect(screen.getByRole('tab', { name: '下载' })).toHaveFocus();
		expect(screen.queryByText('上传所选文件到此节点')).not.toBeInTheDocument();
		fireEvent.change(screen.getByLabelText('下载来源：飞书文档链接或 token'), {
			target: { value: 'DOC123' },
		});
		fireEvent.click(screen.getByRole('tab', { name: '上传' }));
		expect(screen.getByLabelText('上传目标：知识库节点链接或 token')).toHaveValue('NODE123');
		fireEvent.click(screen.getByRole('tab', { name: '下载' }));
		expect(screen.getByLabelText('下载来源：飞书文档链接或 token')).toHaveValue('DOC123');
	});
	it('reports a rejected transfer and enables retry', async () => {
		state.request.mockRejectedValueOnce(new Error('fixture error'));
		render(
			<FeishuTransfers
				theme={THEMES['github-dark']}
				projectPath="/project"
				selectedFile="notes.md"
				onDownloaded={vi.fn()}
			/>
		);
		fireEvent.change(screen.getByLabelText('上传目标：知识库节点链接或 token'), {
			target: { value: 'NODE123' },
		});
		fireEvent.click(screen.getByText('上传所选文件到此节点'));
		expect(await screen.findByRole('alert')).toHaveTextContent('上传失败');
		expect(screen.getByText('上传所选文件到此节点')).toBeEnabled();
	});
	it.each([
		[false, true, true, '去启用'],
		[true, false, false, '去配置'],
		[true, true, false, '去配置'],
	] as const)(
		'opens setup for missing prerequisites %s %s %s',
		(enabled, installed, configured, label) => {
			Object.assign(state.status, { enabled, installed, configured });
			render(
				<FeishuTransfers
					theme={THEMES['github-dark']}
					projectPath="/project"
					onDownloaded={vi.fn()}
				/>
			);
			expect(screen.getByText('飞书文档 · 上传 / 下载')).toBeInTheDocument();
			fireEvent.click(screen.getByText(label));
			expect(state.openSettings).toHaveBeenCalledWith('encore', 'extensions-feishu');
			expect(state.request).not.toHaveBeenCalled();
		}
	);
});
