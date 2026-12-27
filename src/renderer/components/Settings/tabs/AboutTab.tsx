import { useTranslate } from '../../../i18n/translate';
/**
 * AboutTab - Large-format "About" panel for the Settings modal.
 *
 * Informational (no toggles): a large Maestro glyph + wordmark, the
 * tagline, the version, a row of link pills (website, Discord, docs,
 * swag shop, privacy), and the origin flags. The
 * interactive stats-and-achievements surface lives in the separate About
 * modal.
 */

import { Wand2 } from 'lucide-react';
import { Wordmark } from '../../ui/Wordmark';
import type { Theme } from '../../../types';

export interface AboutTabProps {
	theme: Theme;
}

export function AboutTab({ theme }: AboutTabProps) {
	const t = useTranslate();
	return (
		<div
			className="flex flex-col items-center justify-center text-center min-h-full"
			data-setting-id="about-maestro"
		>
			{/* Glyph + wordmark */}
			<div className="flex items-center gap-5">
				<Wand2 className="w-20 h-20" style={{ color: theme.colors.accent }} />
				<Wordmark as="h1" className="text-6xl" style={{ color: theme.colors.textMain }} />
			</div>

			{/* Tagline */}
			<p className="text-base mt-3 opacity-70">{t('Agent Orchestration Command Center')}</p>

			{/* Version */}
			<div className="mt-10 text-3xl font-bold font-mono" style={{ color: theme.colors.textMain }}>
				v{__APP_VERSION__}
			</div>
			{__COMMIT_HASH__ && (
				<div className="mt-1 text-xs font-mono" style={{ color: theme.colors.textDim }}>
					{__COMMIT_HASH__}
				</div>
			)}

			<p className="mt-8 text-sm opacity-70">
				{t('cldex is an independent open-source workspace for orchestrating AI agents.')}
			</p>
		</div>
	);
}
