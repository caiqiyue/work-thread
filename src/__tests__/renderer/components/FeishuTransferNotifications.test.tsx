import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { FeishuTransfers } from '../../../renderer/components/FileExplorerPanel/components/FeishuTransfers';
import { ToastContainer } from '../../../renderer/components/Toast';
import { useNotificationStore } from '../../../renderer/stores/notificationStore';
import { useSettingsStore } from '../../../renderer/stores/settingsStore';
import { THEMES } from '../../../shared/themes';

const request = vi.hoisted(() => vi.fn());
vi.mock('../../../renderer/hooks/useFeishu', () => ({
	useFeishu: () => ({
		status: { enabled: true, installed: true, configured: true },
		busy: false,
		request,
	}),
}));

describe('Feishu transfer notification integration', () => {
	beforeEach(() => {
		request.mockReset();
		useSettingsStore.setState({ appLanguage: 'zh-CN' });
		useNotificationStore.setState({
			toasts: [],
			history: [],
			config: {
				defaultDuration: 0,
				audioFeedbackEnabled: false,
				audioFeedbackCommand: '',
				osNotificationsEnabled: false,
			},
		});
	});
	it.each([true, false])(
		'renders an explicit result with ambient toasts disabled (ok=%s)',
		async (ok) => {
			request.mockResolvedValue(
				ok
					? { ok: true, url: 'https://feishu.cn/wiki/fixture' }
					: { ok: false, error: '测试权限错误' }
			);
			render(
				<>
					<FeishuTransfers
						theme={THEMES['github-dark']}
						projectPath="/fixture"
						selectedFile="notes.md"
						onDownloaded={vi.fn()}
					/>
					<ToastContainer theme={THEMES['github-dark']} />
				</>
			);
			fireEvent.click(screen.getByText('飞书文档 · 上传 / 下载'));
			fireEvent.change(screen.getByLabelText('上传目标：知识库节点链接或 token'), {
				target: { value: 'FIXTURE' },
			});
			fireEvent.click(screen.getByText('上传所选文件到此节点'));
			const stack = await screen.findByTestId('toast-stack');
			await waitFor(() =>
				expect(within(stack).getByText(ok ? '上传成功' : '上传失败')).toBeVisible()
			);
			expect(screen.getByRole(ok ? 'status' : 'alert')).toHaveTextContent(
				ok ? '上传成功' : '测试权限错误'
			);
			await waitFor(() => expect(useNotificationStore.getState().history).toHaveLength(1));
			expect(useNotificationStore.getState().toasts[0].duration).toBe(0);
			fireEvent.click(screen.getByRole('tab', { name: '下载' }));
			expect(screen.getByRole(ok ? 'status' : 'alert')).toHaveTextContent(
				ok ? '上传成功' : '上传失败'
			);
		}
	);
});
