import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettingsStore } from '../../../renderer/stores/settingsStore';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { FeishuExtension } from '../../../renderer/components/Settings/Extensions/FeishuExtension';
import { FeishuTransfers } from '../../../renderer/components/FileExplorerPanel/components/FeishuTransfers';
import { THEMES } from '../../../shared/themes';
const state = vi.hoisted(() => ({
	status: {
		enabled: true,
		installed: true,
		configured: true,
		appId: 'cli_example',
		identity: 'bot',
	},
	request: vi.fn(),
}));
vi.mock('../../../renderer/hooks/useFeishu', () => ({
	useFeishu: () => ({
		status: state.status,
		request: state.request,
		busy: false,
		message: '',
		failed: false,
	}),
}));

describe('Feishu extension UI', () => {
	beforeEach(() => {
		useSettingsStore.setState({ appLanguage: 'zh-CN' });
		state.status.enabled = true;
		state.request.mockReset();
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
	it('does not offer transfer actions for SSH projects', () => {
		render(
			<FeishuTransfers
				theme={THEMES['github-dark']}
				projectPath="/project"
				remote
				onDownloaded={vi.fn()}
			/>
		);
		expect(screen.getByText(/当前为 SSH 项目/)).toBeInTheDocument();
		expect(screen.queryByText('下载到当前项目')).not.toBeInTheDocument();
	});
	it('sends the selected local file and explicit wiki target to the shared service', async () => {
		render(
			<FeishuTransfers
				theme={THEMES['github-light']}
				projectPath="/project"
				selectedFile="notes.md"
				remote={false}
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
				remote={false}
				onDownloaded={refresh}
			/>
		);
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
	it('hides file transfers while the extension is disabled', () => {
		state.status.enabled = false;
		const { container } = render(
			<FeishuTransfers
				theme={THEMES['github-dark']}
				projectPath="/project"
				remote={false}
				onDownloaded={vi.fn()}
			/>
		);
		expect(container).toBeEmptyDOMElement();
	});
});
