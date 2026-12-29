export type AppLanguage = 'en' | 'zh-CN';

export const DEFAULT_APP_LANGUAGE: AppLanguage = 'zh-CN';

export function resolveAppLanguage(value: unknown): AppLanguage {
	return value === 'en' ? 'en' : DEFAULT_APP_LANGUAGE;
}
