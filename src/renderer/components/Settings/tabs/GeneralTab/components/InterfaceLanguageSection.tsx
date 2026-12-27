import { Languages } from 'lucide-react';
import type { AppLanguage } from '../../../../../../shared/appLanguage';
import type { Theme } from '../../../../../types';
import { useTranslate } from '../../../../../i18n/translate';
import { SettingsSectionHeading } from '../../../SettingsSectionHeading';
import { SectionCard } from '../../DisplayTab/components/SectionCard';

interface InterfaceLanguageSectionProps {
	theme: Theme;
	language: AppLanguage;
	setLanguage: (language: AppLanguage) => void;
}

export function InterfaceLanguageSection({
	theme,
	language,
	setLanguage,
}: InterfaceLanguageSectionProps) {
	const t = useTranslate();
	return (
		<div data-setting-id="general-interface-language">
			<SettingsSectionHeading icon={Languages}>{t('Application language')}</SettingsSectionHeading>
			<SectionCard theme={theme}>
				<label className="block text-sm" htmlFor="cldex-interface-language">
					<span className="block mb-2">{t('Pick a language for menus and settings.')}</span>
					<select
						id="cldex-interface-language"
						value={language}
						onChange={(event) => setLanguage(event.target.value as AppLanguage)}
						className="w-full rounded-md border px-3 py-2 text-sm"
						style={{
							color: theme.colors.textMain,
							backgroundColor: theme.colors.bgActivity,
							borderColor: theme.colors.border,
						}}
					>
						<option value="en">English</option>
						<option value="zh-CN">简体中文</option>
					</select>
				</label>
			</SectionCard>
		</div>
	);
}
