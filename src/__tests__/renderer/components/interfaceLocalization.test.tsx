import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { FormInput } from '../../../renderer/components/ui/FormInput';
import { AgentResilienceSection } from '../../../renderer/components/NewInstanceModal/AgentResilienceSection';
import { useSettingsStore } from '../../../renderer/stores/settingsStore';
import { translateText } from '../../../renderer/i18n/translate';
import { THEMES } from '../../../shared/themes';

describe('Interface language consistency', () => {
	afterEach(() => {
		useSettingsStore.setState({ appLanguage: 'en' });
	});
	it('updates labels immediately but never translates user-entered values', () => {
		useSettingsStore.setState({ appLanguage: 'en' });
		render(
			<FormInput
				theme={THEMES['github-dark']}
				label="Working Directory"
				value="/home/English Project"
				onChange={() => {}}
			/>
		);
		expect(screen.getByLabelText('Working Directory')).toHaveValue('/home/English Project');
		act(() => useSettingsStore.setState({ appLanguage: 'zh-CN' }));
		expect(screen.getByLabelText('工作目录')).toHaveValue('/home/English Project');
		act(() => useSettingsStore.setState({ appLanguage: 'en' }));
		expect(screen.getByLabelText('Working Directory')).toHaveValue('/home/English Project');
	});
	it('localizes the previously English-only resilience description and controls', () => {
		useSettingsStore.setState({ appLanguage: 'zh-CN' });
		render(
			<AgentResilienceSection
				theme={THEMES['github-dark']}
				retryOnAvailabilityErrors
				retryOnTokenExhaustion
				onChangeAvailability={() => {}}
				onChangeTokenExhaustion={() => {}}
			/>
		);
		expect(screen.getByText('Agent 自动恢复')).toBeInTheDocument();
		expect(screen.getByLabelText('服务不可用时重试')).toBeInTheDocument();
		expect(screen.queryByText('Retry on token exhaustion')).not.toBeInTheDocument();
	});
	it('translates dynamic path guidance but preserves host and technical identifiers', () => {
		expect(
			translateText('Enter remote path on example-dev (e.g., /home/user/project)', 'zh-CN')
		).toContain('example-dev');
		expect(translateText('MAESTRO_SESSION_RESUMED', 'zh-CN')).toBe('MAESTRO_SESSION_RESUMED');
		expect(translateText('/home/English Project', 'zh-CN')).toBe('/home/English Project');
	});
});
