import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettingsStore } from '../../../../renderer/stores/settingsStore';
import {
	hydrateThemeSettings,
	type ThemeState,
} from '../../../../renderer/stores/settingsThemeSlice';
import { InterfaceLanguageSection } from '../../../../renderer/components/Settings/tabs/GeneralTab/components/InterfaceLanguageSection';
import { translateText } from '../../../../renderer/i18n/translate';
import { THEMES } from '../../../../shared/themes';
import { resolveAppLanguage } from '../../../../shared/appLanguage';

vi.unmock('../../../../shared/appLanguage');

const initial = useSettingsStore.getState();

afterEach(() => {
	cleanup();
	useSettingsStore.setState(initial);
});
beforeEach(() => {
	vi.mocked(window.cldex.settings.set).mockClear();
});

describe('cldex interface preferences', () => {
	it('switches labels immediately and persists the language through the settings writer', () => {
		function SettingsControl() {
			const language = useSettingsStore((state) => state.appLanguage);
			const setLanguage = useSettingsStore((state) => state.setAppLanguage);
			return (
				<InterfaceLanguageSection
					theme={THEMES['github-dark']}
					language={language}
					setLanguage={setLanguage}
				/>
			);
		}
		render(<SettingsControl />);
		fireEvent.change(screen.getByRole('combobox'), { target: { value: 'zh-CN' } });
		expect(screen.getByText('界面语言')).toBeInTheDocument();
		expect(window.cldex.settings.set).toHaveBeenCalledWith('appLanguage', 'zh-CN');
		expect(screen.getAllByRole('option')).toHaveLength(2);
		fireEvent.change(screen.getByRole('combobox'), { target: { value: 'en' } });
		expect(screen.getByText('Application language')).toBeInTheDocument();
	});
	it('restores Chinese after reloading settings and safely normalizes unsupported languages', () => {
		const patch: Partial<ThemeState> = {};
		hydrateThemeSettings({ appLanguage: 'zh-CN', activeThemeId: 'github-light' }, patch);
		expect(patch.appLanguage).toBe('zh-CN');
		expect(patch.activeThemeId).toBe('github-light');
		expect(initial.appLanguage).toBe('zh-CN');
		expect(resolveAppLanguage('fr')).toBe('zh-CN');
		hydrateThemeSettings({}, patch);
		expect(patch.appLanguage).toBe('zh-CN');
		hydrateThemeSettings({ appLanguage: 'en', activeThemeId: 'nord' }, patch);
		expect(patch.appLanguage).toBe('en');
		expect(patch.activeThemeId).toBe('nord');
		expect(translateText('User project name', 'zh-CN')).toBe('User project name');
	});
	it('migrates the old purple default but preserves a deliberate theme selection', () => {
		const patch: Partial<ThemeState> = {};
		hydrateThemeSettings({ activeThemeId: 'dracula', darkThemeId: 'dracula' }, patch);
		expect(patch.activeThemeId).toBe('github-dark');
		expect(patch.darkThemeId).toBe('github-dark');
		hydrateThemeSettings({ activeThemeId: 'nord' }, patch);
		expect(patch.activeThemeId).toBe('nord');
	});
});
