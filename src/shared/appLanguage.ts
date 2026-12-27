export type AppLanguage = 'en' | 'zh-CN';

export function resolveAppLanguage(value: unknown): AppLanguage {
	return value === 'zh-CN' ? 'zh-CN' : 'en';
}
