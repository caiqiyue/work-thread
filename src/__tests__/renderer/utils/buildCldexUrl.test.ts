import { useSettingsStore } from '../../../renderer/stores/settingsStore';
import { buildCldexUrl } from '../../../renderer/utils/buildCldexUrl';

describe('buildCldexUrl', () => {
	it('appends theme ID as query parameter for built-in themes', () => {
		useSettingsStore.setState({ activeThemeId: 'dracula' });
		const url = buildCldexUrl('https://github.com/caiqiyue/work-thread');
		expect(url).toBe('https://github.com/caiqiyue/work-thread?theme=dracula');
	});

	it('preserves existing path segments', () => {
		useSettingsStore.setState({ activeThemeId: 'nord' });
		const url = buildCldexUrl('https://github.com/caiqiyue/work-thread/issues');
		expect(url).toBe('https://github.com/caiqiyue/work-thread/issues?theme=nord');
	});

	it('preserves existing query parameters', () => {
		useSettingsStore.setState({ activeThemeId: 'tokyo-night' });
		const url = buildCldexUrl('https://github.com/caiqiyue/work-thread/blob/main/docs/?foo=bar');
		expect(url).toBe(
			'https://github.com/caiqiyue/work-thread/blob/main/docs/?foo=bar&theme=tokyo-night'
		);
	});

	it('falls back to dark for custom theme with dark mode', () => {
		useSettingsStore.setState({ activeThemeId: 'custom' });
		// custom theme defaults to dracula which is dark mode
		const url = buildCldexUrl('https://github.com/caiqiyue/work-thread');
		expect(url).toBe('https://github.com/caiqiyue/work-thread?theme=dark');
	});

	it('works with all 16 built-in theme IDs', () => {
		const themeIds = [
			'dracula',
			'monokai',
			'github-light',
			'solarized-light',
			'nord',
			'tokyo-night',
			'one-light',
			'gruvbox-light',
			'catppuccin-mocha',
			'gruvbox-dark',
			'catppuccin-latte',
			'ayu-light',
			'pedurple',
			'cldexs-choice',
			'dre-synth',
			'winamp',
		];

		for (const id of themeIds) {
			useSettingsStore.setState({ activeThemeId: id });
			const url = buildCldexUrl('https://github.com/caiqiyue/work-thread');
			expect(url).toContain('theme=' + id);
		}
	});

	it('works with docs subdomain', () => {
		useSettingsStore.setState({ activeThemeId: 'catppuccin-latte' });
		const url = buildCldexUrl('https://github.com/caiqiyue/work-thread/blob/main/docs/symphony.md');
		expect(url).toBe(
			'https://github.com/caiqiyue/work-thread/blob/main/docs/symphony.md?theme=catppuccin-latte'
		);
	});
});
