import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RemoteDirectoryBrowser } from '../../../../renderer/components/shared/RemoteDirectoryBrowser';
import { useSettingsStore } from '../../../../renderer/stores/settingsStore';
import { THEMES } from '../../../../shared/themes';

describe('RemoteDirectoryBrowser', () => {
	const readDir = vi.fn();
	beforeEach(() => {
		useSettingsStore.setState({ appLanguage: 'zh-CN' });
		window.maestro.fs.readDir = readDir;
		readDir.mockReset().mockResolvedValue([
			{
				name: 'My English Project',
				path: '~/My English Project',
				isDirectory: true,
				isFile: false,
			},
			{ name: 'notes.md', path: '~/notes.md', isDirectory: false, isFile: true },
			{ name: '.cache', path: '~/.cache', isDirectory: true, isFile: false },
		]);
	});
	afterEach(() => {
		useSettingsStore.setState({ appLanguage: 'en' });
	});
	it('browses the selected SSH remote and preserves original folder names', async () => {
		const select = vi.fn();
		render(
			<RemoteDirectoryBrowser
				theme={THEMES['github-dark']}
				remoteId="remote-a"
				onSelect={select}
				onClose={vi.fn()}
			/>
		);
		await screen.findByText('My English Project');
		expect(readDir).toHaveBeenCalledWith('~', 'remote-a');
		expect(screen.queryByText('notes.md')).not.toBeInTheDocument();
		expect(screen.queryByText('.cache')).not.toBeInTheDocument();
		fireEvent.click(screen.getByText('显示隐藏文件夹'));
		expect(screen.getByText('.cache')).toBeInTheDocument();
		fireEvent.click(screen.getByText('选择此文件夹'));
		expect(select).toHaveBeenCalledWith('~');
	});
	it('enters a remote directory without opening the local dialog', async () => {
		render(
			<RemoteDirectoryBrowser
				theme={THEMES['github-dark']}
				remoteId="remote-a"
				onSelect={vi.fn()}
				onClose={vi.fn()}
			/>
		);
		fireEvent.click(await screen.findByText('My English Project'));
		await waitFor(() =>
			expect(readDir).toHaveBeenLastCalledWith('~/My English Project', 'remote-a')
		);
	});
	it('disables selection after an inaccessible path and allows retry', async () => {
		readDir.mockRejectedValueOnce(new Error('permission denied'));
		render(
			<RemoteDirectoryBrowser
				theme={THEMES['github-light']}
				remoteId="remote-a"
				onSelect={vi.fn()}
				onClose={vi.fn()}
			/>
		);
		await screen.findByRole('alert');
		expect(screen.getByText('选择此文件夹')).toBeDisabled();
		fireEvent.click(screen.getByLabelText('刷新文件夹'));
		await screen.findByText('My English Project');
		expect(screen.getByText('选择此文件夹')).toBeEnabled();
	});
	it('Escape closes only the inline picker', async () => {
		const close = vi.fn();
		render(
			<RemoteDirectoryBrowser
				theme={THEMES['github-dark']}
				remoteId="remote-a"
				onSelect={vi.fn()}
				onClose={close}
			/>
		);
		await screen.findByText('My English Project');
		fireEvent.keyDown(screen.getByRole('group'), { key: 'Escape' });
		expect(close).toHaveBeenCalledOnce();
	});
	it('ignores a stale response after switching SSH hosts', async () => {
		let resolveOld!: (value: unknown) => void;
		readDir.mockReturnValueOnce(
			new Promise((resolve) => {
				resolveOld = resolve;
			})
		);
		const props = { theme: THEMES['github-dark'], onSelect: vi.fn(), onClose: vi.fn() };
		const { rerender } = render(<RemoteDirectoryBrowser {...props} remoteId="old-host" />);
		rerender(<RemoteDirectoryBrowser {...props} remoteId="new-host" />);
		await screen.findByText('My English Project');
		await act(async () => {
			resolveOld([{ name: 'Old host directory', path: '~/old', isDirectory: true }]);
		});
		expect(screen.queryByText('Old host directory')).not.toBeInTheDocument();
	});
});
