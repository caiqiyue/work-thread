import type { Theme } from '../types';
import { useTranslate } from '../i18n/translate';
import { openUrl } from '../utils/openUrl';

interface WelcomeContentProps {
	theme: Theme;
	showGetStarted?: boolean;
}

export function WelcomeContent({
	theme,
	showGetStarted = false,
}: WelcomeContentProps): JSX.Element {
	const t = useTranslate();
	return (
		<div className="flex flex-col items-center text-center max-w-xl">
			<img src="/icon.png" alt="cldex" className="w-20 h-20 mb-6 rounded-2xl" />
			<h1 className="text-2xl font-bold mb-4" style={{ color: theme.colors.textMain }}>
				{t('Welcome to cldex')}
			</h1>
			<p className="text-sm mb-6" style={{ color: theme.colors.textDim }}>
				{t('cldex helps you manage AI agents and projects.')}
			</p>
			<div className="text-left space-y-4 mb-6">
				{[
					[
						'Manage multiple AI agents in parallel',
						'Run several coding assistants simultaneously, each in their own session.',
					],
					[
						'Automate work with Auto Run',
						'Queue tasks in Markdown documents and let your agents work through them.',
					],
					[
						'Use your own AI tools',
						'Your providers, MCP tools, skills and permissions remain under your control.',
					],
				].map(([title, description]) => (
					<div key={title}>
						<h2 className="text-sm font-semibold mb-1" style={{ color: theme.colors.textMain }}>
							{t(title)}
						</h2>
						<p className="text-sm" style={{ color: theme.colors.textDim }}>
							{t(description)}
						</p>
					</div>
				))}
			</div>
			{showGetStarted && (
				<p className="text-sm mt-4" style={{ color: theme.colors.textDim }}>
					{t('Create your first agent to get started.')}
				</p>
			)}
			<button
				onClick={() =>
					openUrl('https://github.com/caiqiyue/work-thread/blob/main/docs/getting-started.md')
				}
				className="text-xs mt-4 hover:opacity-80 transition-colors"
				style={{ color: theme.colors.accent }}
			>
				{t('Read the getting started guide')}
			</button>
		</div>
	);
}
