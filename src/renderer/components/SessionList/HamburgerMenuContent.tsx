import {
	Bell,
	Wand2,
	Plus,
	Settings,
	Keyboard,
	ScrollText,
	Cpu,
	ExternalLink,
	Info,
	Download,
	Compass,
	Globe,
	BookOpen,
	BarChart3,
	Music,
	Command,
	Zap,
	Music2,
	LogOut,
	Link2,
	PencilLine,
} from 'lucide-react';
import type { Theme } from '../../types';
import { useSettingsStore } from '../../stores/settingsStore';
import { getModalActions } from '../../stores/modalStore';
import { buildCldexUrl } from '../../utils/buildCldexUrl';
import { openUiSurface } from '../../utils/openUiSurface';
import { openUrl } from '../../utils/openUrl';
import { isWebDesktop } from '../../utils/runtimeContext';
import { currentWebLoginUser, signOutWebLogin } from '../../services/webLoginSession';
import { openPromptLinks, promptLinksAvailable } from '../../services/promptLinks';
import { usePhoneLayout } from '../../hooks/ui/useViewportBreakpoint';
import { ShortcutHint } from '../ui/ShortcutHint';
import { useTranslate } from '../../i18n/translate';
import { selectActiveSession, useSessionStore } from '../../stores/sessionStore';

interface HamburgerMenuContentProps {
	theme: Theme;
	onNewAgentSession?: () => void;
	openWizard?: () => void;
	startTour?: () => void;
	setMenuOpen: (open: boolean) => void;
}

export function HamburgerMenuContent({
	theme,
	onNewAgentSession,
	openWizard,
	startTour,
	setMenuOpen,
}: HamburgerMenuContentProps) {
	const t = useTranslate();
	const activeSession = useSessionStore(selectActiveSession);
	const shortcuts = useSettingsStore((s) => s.shortcuts);
	const encoreFeatures = useSettingsStore((s) => s.encoreFeatures);
	// A phone has no keyboard and no room for a guided tour's anchored
	// callouts, so the two entries that exist only for those are not offered.
	// (The chord badges beside every other row are hidden by CSS via
	// data-shortcut-hint.)
	const phone = usePhoneLayout();
	// Only a browser that actually signed in has somewhere to sign out to. On
	// the desktop there is no session and no login page, so the row is absent
	// rather than disabled.
	const webLoginUser = isWebDesktop() ? currentWebLoginUser() : null;
	const {
		setShortcutsHelpOpen,
		setSettingsModalOpen,
		setLogViewerOpen,
		setProcessMonitorOpen,
		setUsageDashboardOpen,
		setSymphonyModalOpen,
		setDirectorNotesOpen,
		setCueModalOpen,
		setPianolaModalOpen,
		setConcertoStageOpen,
		setUpdateCheckModalOpen,
		setAboutModalOpen,
		setQuickActionOpen,
	} = getModalActions();

	return (
		<div className="p-1">
			{activeSession?.isGitRepo && (
				<button
					type="button"
					className="w-full text-left px-3 py-2 text-sm rounded hover:bg-white/10"
					onClick={() => {
						setMenuOpen(false);
						openUiSurface('repository');
					}}
				>
					{t('Repository collaboration')}
				</button>
			)}
			{onNewAgentSession && (
				<button
					onClick={() => {
						onNewAgentSession();
						setMenuOpen(false);
					}}
					className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
				>
					<Plus className="w-5 h-5" style={{ color: theme.colors.accent }} />
					<div className="flex-1">
						<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
							{t('New Agent')}
						</div>
						<div className="text-xs" style={{ color: theme.colors.textDim }}>
							{t('Create a new agent session')}
						</div>
					</div>
					<ShortcutHint theme={theme} keys={shortcuts.newInstance?.keys ?? []} size="md" />
				</button>
			)}
			{openWizard && (
				<button
					onClick={() => {
						openWizard();
						setMenuOpen(false);
					}}
					className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
				>
					<Wand2 className="w-5 h-5" style={{ color: theme.colors.accent }} />
					<div className="flex-1">
						<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
							{t('New Agent Wizard')}
						</div>
						<div className="text-xs" style={{ color: theme.colors.textDim }}>
							{t('Get started with AI')}
						</div>
					</div>
					<ShortcutHint theme={theme} keys={shortcuts.openWizard?.keys ?? []} size="md" />
				</button>
			)}
			<button
				onClick={() => {
					setQuickActionOpen(true);
					setMenuOpen(false);
				}}
				className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
			>
				<Command className="w-5 h-5" style={{ color: theme.colors.accent }} />
				<div className="flex-1">
					<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
						Command Palette
					</div>
					<div className="text-xs" style={{ color: theme.colors.textDim }}>
						Quick actions and navigation
					</div>
				</div>
				<ShortcutHint theme={theme} keys={shortcuts.quickAction?.keys ?? []} size="md" />
			</button>
			<button
				onClick={() => {
					openUiSurface('notification-center');
					setMenuOpen(false);
				}}
				className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
			>
				<Bell className="w-5 h-5" style={{ color: theme.colors.accent }} />
				<div className="flex-1">
					<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
						{t('Notification Center')}
					</div>
					<div className="text-xs" style={{ color: theme.colors.textDim }}>
						Unread notifications and history
					</div>
				</div>
				<ShortcutHint theme={theme} keys={shortcuts.openNotificationCenter?.keys ?? []} size="md" />
			</button>
			<button
				onClick={() => {
					openUiSurface('draft-messages');
					setMenuOpen(false);
				}}
				className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
			>
				<PencilLine className="w-5 h-5" style={{ color: theme.colors.accent }} />
				<div className="flex-1">
					<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
						Draft Messages
					</div>
					<div className="text-xs" style={{ color: theme.colors.textDim }}>
						Review and send unsent drafts
					</div>
				</div>
				<ShortcutHint theme={theme} keys={shortcuts.sendAllDrafts?.keys ?? []} size="md" />
			</button>
			{startTour && !phone && (
				<button
					onClick={() => {
						startTour();
						setMenuOpen(false);
					}}
					className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
				>
					<Compass className="w-5 h-5" style={{ color: theme.colors.accent }} />
					<div className="flex-1">
						<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
							Introductory Tour
						</div>
						<div className="text-xs" style={{ color: theme.colors.textDim }}>
							Learn how to use Cldex
						</div>
					</div>
				</button>
			)}
			{!phone && (
				<button
					onClick={() => {
						setShortcutsHelpOpen(true);
						setMenuOpen(false);
					}}
					className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
				>
					<Keyboard className="w-5 h-5" style={{ color: theme.colors.accent }} />
					<div className="flex-1">
						<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
							{t('Keyboard Shortcuts')}
						</div>
						<div className="text-xs" style={{ color: theme.colors.textDim }}>
							{t('View all available shortcuts')}
						</div>
					</div>
					<ShortcutHint theme={theme} keys={shortcuts.help.keys} size="md" />
				</button>
			)}
			<button
				onClick={() => {
					setSettingsModalOpen(true);
					setMenuOpen(false);
				}}
				className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
			>
				<Settings className="w-5 h-5" style={{ color: theme.colors.accent }} />
				<div className="flex-1">
					<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
						{t('Settings')}
					</div>
					<div className="text-xs" style={{ color: theme.colors.textDim }}>
						{t('Configure preferences')}
					</div>
				</div>
				<ShortcutHint theme={theme} keys={shortcuts.settings.keys} size="md" />
			</button>
			<button
				onClick={() => {
					setLogViewerOpen(true);
					setMenuOpen(false);
				}}
				className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
			>
				<ScrollText className="w-5 h-5" style={{ color: theme.colors.accent }} />
				<div className="flex-1">
					<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
						{t('System Logs')}
					</div>
					<div className="text-xs" style={{ color: theme.colors.textDim }}>
						{t('View application logs')}
					</div>
				</div>
				<ShortcutHint theme={theme} keys={shortcuts.systemLogs.keys} size="md" />
			</button>
			<button
				onClick={() => {
					setProcessMonitorOpen(true);
					setMenuOpen(false);
				}}
				className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
			>
				<Cpu className="w-5 h-5" style={{ color: theme.colors.accent }} />
				<div className="flex-1">
					<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
						{t('Process Monitor')}
					</div>
					<div className="text-xs" style={{ color: theme.colors.textDim }}>
						View running processes
					</div>
				</div>
				<ShortcutHint theme={theme} keys={shortcuts.processMonitor.keys} size="md" />
			</button>
			<div className="my-1 border-t" style={{ borderColor: theme.colors.border }} />
			{/* Features, in alphabetical order. Keep new entries sorted by label. */}
			{encoreFeatures.cldexCue && (
				<button
					onClick={() => {
						setCueModalOpen(true);
						setMenuOpen(false);
					}}
					className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
				>
					<Zap className="w-5 h-5" style={{ color: theme.colors.accent }} />
					<div className="flex-1">
						<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
							Cldex Cue
						</div>
						<div className="text-xs" style={{ color: theme.colors.textDim }}>
							Event-driven automation
						</div>
					</div>
					{shortcuts.openCue && (
						<ShortcutHint theme={theme} keys={shortcuts.openCue.keys} size="md" />
					)}
				</button>
			)}
			{encoreFeatures.symphony && (
				<button
					onClick={() => {
						setSymphonyModalOpen(true);
						setMenuOpen(false);
					}}
					className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
				>
					<Music className="w-5 h-5" style={{ color: theme.colors.accent }} />
					<div className="flex-1">
						<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
							Cldex Symphony
						</div>
						<div className="text-xs" style={{ color: theme.colors.textDim }}>
							Contribute to open source
						</div>
					</div>
					<ShortcutHint theme={theme} keys={shortcuts.openSymphony?.keys ?? []} size="md" />
				</button>
			)}
			{encoreFeatures.concerto && (
				<button
					onClick={() => {
						setConcertoStageOpen(true);
						setMenuOpen(false);
					}}
					className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
				>
					<Music2 className="w-5 h-5" style={{ color: theme.colors.accent }} />
					<div className="flex-1">
						<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
							Concerto
						</div>
						<div className="text-xs" style={{ color: theme.colors.textDim }}>
							Agent-composed interactive views
						</div>
					</div>
					{shortcuts.toggleConcerto && (
						<ShortcutHint theme={theme} keys={shortcuts.toggleConcerto.keys} size="md" />
					)}
				</button>
			)}
			{encoreFeatures.directorNotes && (
				<button
					onClick={() => {
						setDirectorNotesOpen(true);
						setMenuOpen(false);
					}}
					className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
				>
					<ScrollText className="w-5 h-5" style={{ color: theme.colors.accent }} />
					<div className="flex-1">
						<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
							Director's Notes
						</div>
						<div className="text-xs" style={{ color: theme.colors.textDim }}>
							Unified history & AI synopsis
						</div>
					</div>
					{shortcuts.directorNotes && (
						<ShortcutHint theme={theme} keys={shortcuts.directorNotes.keys} size="md" />
					)}
				</button>
			)}
			{encoreFeatures.pianola && (
				<button
					onClick={() => {
						setPianolaModalOpen(true);
						setMenuOpen(false);
					}}
					className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
				>
					<Music className="w-5 h-5" style={{ color: theme.colors.accent }} />
					<div className="flex-1">
						<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
							Pianola
						</div>
						<div className="text-xs" style={{ color: theme.colors.textDim }}>
							Autonomous manager
						</div>
					</div>
				</button>
			)}
			{promptLinksAvailable(encoreFeatures.promptLinks) && (
				<button
					onClick={() => {
						openPromptLinks();
						setMenuOpen(false);
					}}
					className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
				>
					<Link2 className="w-5 h-5" style={{ color: theme.colors.accent }} />
					<div className="flex-1">
						<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
							Prompt Links
						</div>
						<div className="text-xs" style={{ color: theme.colors.textDim }}>
							Links that send a prompt to an agent
						</div>
					</div>
					{shortcuts.openPromptLinks && (
						<ShortcutHint theme={theme} keys={shortcuts.openPromptLinks.keys} size="md" />
					)}
				</button>
			)}
			{encoreFeatures.usageStats && (
				<button
					onClick={() => {
						setUsageDashboardOpen(true);
						setMenuOpen(false);
					}}
					className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
				>
					<BarChart3 className="w-5 h-5" style={{ color: theme.colors.accent }} />
					<div className="flex-1">
						<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
							{t('Usage Dashboard')}
						</div>
						<div className="text-xs" style={{ color: theme.colors.textDim }}>
							View usage analytics
						</div>
					</div>
					<ShortcutHint theme={theme} keys={shortcuts.usageDashboard.keys} size="md" />
				</button>
			)}
			<div className="my-1 border-t" style={{ borderColor: theme.colors.border }} />
			<button
				onClick={() => {
					openUrl(buildCldexUrl('https://github.com/caiqiyue/work-thread'));
					setMenuOpen(false);
				}}
				className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
			>
				<Globe className="w-5 h-5" style={{ color: theme.colors.accent }} />
				<div className="flex-1">
					<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
						Cldex Website
					</div>
					<div className="text-xs" style={{ color: theme.colors.textDim }}>
						Visit cldex on GitHub
					</div>
				</div>
				<ExternalLink className="w-4 h-4" style={{ color: theme.colors.textDim }} />
			</button>
			<button
				onClick={() => {
					openUrl(buildCldexUrl('https://github.com/caiqiyue/work-thread/tree/main/docs'));
					setMenuOpen(false);
				}}
				className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
			>
				<BookOpen className="w-5 h-5" style={{ color: theme.colors.accent }} />
				<div className="flex-1">
					<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
						Documentation
					</div>
					<div className="text-xs" style={{ color: theme.colors.textDim }}>
						See cldex documentation
					</div>
				</div>
				<ExternalLink className="w-4 h-4" style={{ color: theme.colors.textDim }} />
			</button>
			{/* Check for Updates assumes the user is running the Electron binary
			    directly - it would dump a misleading dialog when the renderer is
			    served through the web-desktop bridge. Hide it in that context. */}
			{!isWebDesktop() && (
				<button
					onClick={() => {
						setUpdateCheckModalOpen(true);
						setMenuOpen(false);
					}}
					className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
				>
					<Download className="w-5 h-5" style={{ color: theme.colors.accent }} />
					<div className="flex-1">
						<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
							Check for Updates or Rollback
						</div>
						<div className="text-xs" style={{ color: theme.colors.textDim }}>
							Get the latest version, or go back to an earlier one
						</div>
					</div>
				</button>
			)}
			<button
				onClick={() => {
					setAboutModalOpen(true);
					setMenuOpen(false);
				}}
				className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
			>
				<Info className="w-5 h-5" style={{ color: theme.colors.accent }} />
				<div className="flex-1">
					<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
						{t('About cldex')}
					</div>
					<div className="text-xs" style={{ color: theme.colors.textDim }}>
						Version, Credits, Stats
					</div>
				</div>
			</button>
			{webLoginUser && (
				<button
					data-testid="hamburger-sign-out"
					onClick={() => {
						setMenuOpen(false);
						void signOutWebLogin();
					}}
					className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-white/10 transition-colors text-left"
				>
					<LogOut className="w-5 h-5" style={{ color: theme.colors.accent }} />
					<div className="flex-1">
						<div className="text-sm font-medium" style={{ color: theme.colors.textMain }}>
							Sign out ({webLoginUser.displayName})
						</div>
						<div className="text-xs" style={{ color: theme.colors.textDim }}>
							End this browser&apos;s Web Login session
						</div>
					</div>
				</button>
			)}
		</div>
	);
}
