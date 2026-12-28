import React, { useRef, useEffect, useImperativeHandle, forwardRef, memo } from 'react';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import type { Session, Theme, RightPanelTab, BatchRunState } from '../types';
import type { FileTreeChanges } from '../utils/fileExplorer';
import { FileExplorerPanel } from './FileExplorerPanel';
import { HistoryPanel, HistoryPanelHandle } from './HistoryPanel';
import { HoverTooltip } from './ui/HoverTooltip';
import { useResizablePanel } from '../hooks';
import { SIDE_PANEL_WIDTH_CSS_VAR } from '../utils/sidePanelWidth';
import { useUIStore } from '../stores/uiStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useFileExplorerStore } from '../stores/fileExplorerStore';
import { useSessionStore, selectActiveSession } from '../stores/sessionStore';
import { useWindowOwnsSession } from '../contexts/WindowContext';
import type { FileNode } from '../types/fileTree';
import type { FileClickOptions } from '../hooks/ui/useAppHandlers';
import {
	RIGHT_PANEL_MIN_WIDTH,
	RIGHT_PANEL_MAX_WIDTH,
	RIGHT_PANEL_TAB_FONT_SIZE,
	RIGHT_PANEL_TAB_LINE_HEIGHT,
} from '../constants/rightPanel';
import { PluginUiItemsSlot } from './plugins/PluginUiItemsSlot';

export interface RightPanelHandle {
	refreshHistoryPanel: () => void;
	focusAutoRun: () => void;
	/**
	 * Put real DOM focus on the file tree. The History and Auto Run tabs take
	 * focus when they become active; Files did not, so "go to files" left the
	 * caret behind in whatever editor the user came from while the app believed
	 * the Files tab was focused.
	 */
	focusFileTree: () => void;
	toggleAutoRunExpanded: () => void;
	openAutoRunResetTasksModal: () => void;
	getAutoRunCompletedTaskCount: () => number;
}

interface RightPanelProps {
	// Theme (computed from settingsStore by App.tsx)
	theme: Theme;

	// Tab state (custom handler with setup modal logic)
	setActiveRightTab: (tab: RightPanelTab) => void;

	// Refs
	fileTreeContainerRef: React.RefObject<HTMLDivElement>;
	fileTreeFilterInputRef: React.RefObject<HTMLInputElement>;

	// File explorer handlers
	toggleFolder: (
		path: string,
		activeSessionId: string,
		setSessions: React.Dispatch<React.SetStateAction<Session[]>>
	) => void;
	toggleFolderRecursive: (
		path: string,
		activeSessionId: string,
		setSessions: React.Dispatch<React.SetStateAction<Session[]>>
	) => void;
	handleFileClick: (node: FileNode, path: string, options?: FileClickOptions) => Promise<void>;
	expandAllFolders: (
		activeSessionId: string,
		activeSession: Session,
		setSessions: React.Dispatch<React.SetStateAction<Session[]>>
	) => void;
	collapseAllFolders: (
		activeSessionId: string,
		setSessions: React.Dispatch<React.SetStateAction<Session[]>>
	) => void;
	updateSessionWorkingDirectory: (
		activeSessionId: string,
		setSessions: React.Dispatch<React.SetStateAction<Session[]>>
	) => Promise<void>;
	refreshFileTree: (sessionId: string) => Promise<FileTreeChanges | undefined>;
	cancelFileTreeLoad: (sessionId: string) => void;
	onAutoRefreshChange?: (interval: number) => void;
	onShowFlash?: (message: string) => void;

	// Auto Run handlers
	onAutoRunContentChange: (content: string) => void;
	onAutoRunModeChange: (mode: 'edit' | 'preview') => void;
	onAutoRunStateChange: (state: {
		mode: 'edit' | 'preview';
		cursorPosition: number;
		editScrollPos: number;
		previewScrollPos: number;
	}) => void;
	onAutoRunSelectDocument: (filename: string) => void;
	onAutoRunCreateDocument: (filename: string) => Promise<boolean>;
	onAutoRunRefresh: () => void;
	onAutoRunOpenSetup: () => void;

	// Batch processing
	currentSessionBatchState?: BatchRunState | null;
	onOpenBatchRunner?: () => void;
	onStopBatchRun?: (sessionId?: string) => void;
	onKillBatchRun?: (sessionId: string) => void;
	onSkipCurrentDocument?: () => void;
	onAbortBatchOnError?: () => void;
	onResumeAfterError?: () => void;
	onJumpToAgentSession?: (agentSessionId: string) => void;
	onResumeSession?: (agentSessionId: string) => void;
	onOpenSessionAsTab?: (agentSessionId: string, projectPath?: string, sessionName?: string) => void;

	// Modal handlers
	onOpenAboutModal?: () => void;
	onFileClick?: (path: string, options?: { openInNewTab?: boolean }) => void;
	onOpenMarketplace?: () => void;
	onLaunchWizard?: () => void;

	// Document Graph handlers
	onFocusFileInGraph?: (relativePath: string) => void;

	// Browser tab handler - used by file-tree "Open in Cldex Browser"
	onOpenBrowserTabAt?: (url: string, options?: { title?: string }) => void;
}

export const RightPanel = memo(
	forwardRef<RightPanelHandle, RightPanelProps>(function RightPanel(props, ref) {
		// === State from stores (direct subscriptions - no prop drilling) ===
		const session = useSessionStore(selectActiveSession);
		const setSessions = useSessionStore((s) => s.setSessions);
		// Multi-window scoping: only surface an agent this window owns. If the active
		// agent lives in (or has moved to) another window, render nothing - the same
		// clean empty state as having no active agent - rather than a stale
		// Files/History/Auto Run view. Outside a WindowProvider (single-window /
		// isolation tests) this is always true, so behaviour is unchanged.
		const ownsActiveSession = useWindowOwnsSession(session?.id);

		const rightPanelOpen = useUIStore((s) => s.rightPanelOpen);
		const activeRightTab = useUIStore((s) =>
			s.activeRightTab === 'autorun' ? 'files' : s.activeRightTab
		);
		const activeFocus = useUIStore((s) => s.activeFocus);
		const setRightPanelOpen = useUIStore((s) => s.setRightPanelOpen);
		const setActiveFocus = useUIStore((s) => s.setActiveFocus);

		const rightPanelWidth = useSettingsStore((s) => s.rightPanelWidth);
		const shortcuts = useSettingsStore((s) => s.shortcuts);
		const showHiddenFiles = useSettingsStore((s) => s.showHiddenFiles);
		const fileExplorerIconTheme = useSettingsStore((s) => s.fileExplorerIconTheme);
		const fileTreeBranchConnectors = useSettingsStore((s) => s.fileTreeBranchConnectors);
		const setRightPanelWidth = useSettingsStore((s) => s.setRightPanelWidth);
		const setShowHiddenFiles = useSettingsStore((s) => s.setShowHiddenFiles);

		const fileTreeFilter = useFileExplorerStore((s) => s.fileTreeFilter);
		const fileTreeFilterOpen = useFileExplorerStore((s) => s.fileTreeFilterOpen);
		const filteredFileTree = useFileExplorerStore((s) => s.filteredFileTree);
		const selectedFileIndex = useFileExplorerStore((s) => s.selectedFileIndex);
		const setFileTreeFilter = useFileExplorerStore((s) => s.setFileTreeFilter);
		const setFileTreeFilterOpen = useFileExplorerStore((s) => s.setFileTreeFilterOpen);
		const setSelectedFileIndex = useFileExplorerStore((s) => s.setSelectedFileIndex);

		// === Props (domain-hook handlers + theme + batch state + refs) ===
		const {
			theme,
			setActiveRightTab,
			fileTreeContainerRef,
			fileTreeFilterInputRef,
			toggleFolder,
			toggleFolderRecursive,
			handleFileClick,
			expandAllFolders,
			collapseAllFolders,
			updateSessionWorkingDirectory,
			refreshFileTree,
			cancelFileTreeLoad,
			onAutoRefreshChange,
			onShowFlash,
			onJumpToAgentSession,
			onResumeSession,
			onOpenSessionAsTab,
			onOpenAboutModal,
			onOpenBrowserTabAt,
			onFileClick,
			onFocusFileInGraph,
		} = props;

		const historyPanelRef = useRef<HistoryPanelHandle>(null);
		const {
			panelRef,
			onResizeStart: onRightPanelResizeStart,
			transitionClass: rightPanelTransitionClass,
		} = useResizablePanel({
			width: rightPanelWidth,
			minWidth: RIGHT_PANEL_MIN_WIDTH,
			maxWidth: RIGHT_PANEL_MAX_WIDTH,
			setWidth: setRightPanelWidth,
			side: 'right',
			widthCssVar: SIDE_PANEL_WIDTH_CSS_VAR,
		});

		// Expose methods to parent
		useImperativeHandle(
			ref,
			() => ({
				refreshHistoryPanel: () => {
					historyPanelRef.current?.refreshHistory();
				},
				focusAutoRun: () => {},
				focusFileTree: () => {
					// Deferred a frame so the panel is open and the tree is mounted
					// before we reach for it, matching the history/autorun effects.
					requestAnimationFrame(() => {
						fileTreeContainerRef.current?.focus();
					});
				},
				toggleAutoRunExpanded: () => {},
				openAutoRunResetTasksModal: () => {},
				getAutoRunCompletedTaskCount: () => 0,
			}),
			[fileTreeContainerRef]
		);

		// Focus the history panel when switching to history tab
		useEffect(() => {
			if (activeRightTab === 'history' && rightPanelOpen && activeFocus === 'right') {
				// Small delay to ensure the panel is rendered
				requestAnimationFrame(() => {
					historyPanelRef.current?.focus();
				});
			}
		}, [activeRightTab, rightPanelOpen, activeFocus]);

		if (!session || !ownsActiveSession) return null;

		const toggleLabel = `${rightPanelOpen ? 'Collapse' : 'Expand'} Right Panel`;

		return (
			<div
				ref={panelRef}
				tabIndex={0}
				data-panel="right"
				data-open={rightPanelOpen ? 'true' : 'false'}
				className={`chrome-sheen border-l flex flex-col ${rightPanelTransitionClass} outline-none relative ${rightPanelOpen ? '' : 'w-0 overflow-hidden opacity-0'} cldex-side-panel cldex-side-panel--right`}
				style={
					{
						width: rightPanelOpen ? `${rightPanelWidth}px` : '0',
						// The drawer rule reads the width from here; set while closed
						// too, so the drawer slides out at its real size.
						[SIDE_PANEL_WIDTH_CSS_VAR]: `${rightPanelWidth}px`,
						backgroundColor: theme.colors.bgSidebar,
						borderColor: theme.colors.border,
						boxShadow:
							activeFocus === 'right'
								? `inset 1px 0 0 ${theme.colors.accent}, inset -1px 0 0 ${theme.colors.accent}, inset 0 -1px 0 ${theme.colors.accent}`
								: undefined,
					} as React.CSSProperties
				}
				onClick={() => setActiveFocus('right')}
				onFocus={() => setActiveFocus('right')}
				onBlur={(e) => {
					const panel = e.currentTarget;
					const next = e.relatedTarget as Node | null;
					// Focus moved to another node still inside this panel (tab button,
					// file row, filter input). Keep the Right Bar focused.
					if (next && panel.contains(next)) return;
					// relatedTarget is null when the click landed on a non-focusable
					// child (padding, file-tree row). That is NOT "left the panel" -
					// React fires blur anyway, and treating null as outside handed
					// focus to Main on a second click. Check after the click: only
					// drop the ring when the caret actually left.
					requestAnimationFrame(() => {
						if (!panel.isConnected) return;
						if (panel.contains(document.activeElement)) return;
						if (useUIStore.getState().activeFocus === 'right') {
							setActiveFocus('main');
						}
					});
				}}
			>
				{/* Resize Handle */}
				{rightPanelOpen && (
					<div
						className="resize-handle absolute top-0 left-0 w-3 h-full cursor-col-resize border-l-4 border-transparent hover:border-blue-500 transition-colors z-20"
						onPointerDown={onRightPanelResizeStart}
					/>
				)}

				{/* Tab Header */}
				<div className="flex border-b h-16" style={{ borderColor: theme.colors.border }}>
					{(['files', 'history'] as const).map((tab) => {
						const label = tab.charAt(0).toUpperCase() + tab.slice(1);
						const jumpShortcut = tab === 'files' ? shortcuts.goToFiles : shortcuts.goToHistory;
						return (
							<HoverTooltip
								key={tab}
								theme={theme}
								label={label}
								shortcut={jumpShortcut?.keys}
								triggerClassName="flex flex-1"
								closeOnClick
							>
								<button
									onClick={() => setActiveRightTab(tab as RightPanelTab)}
									// This is the panel's HEADING - it names which of three views
									// you are looking at - so it is the largest thing in the Right
									// Bar header, not the smallest. Deliberately a different
									// constant from the filter pills below it: a heading sits above
									// its content, a control that labels rows sits below them.
									className="flex-1 font-bold border-b-2 transition-colors"
									style={{
										fontSize: RIGHT_PANEL_TAB_FONT_SIZE,
										lineHeight: RIGHT_PANEL_TAB_LINE_HEIGHT,
										borderColor: activeRightTab === tab ? theme.colors.accent : 'transparent',
										color: activeRightTab === tab ? theme.colors.textMain : theme.colors.textDim,
									}}
									data-tour={`${tab}-tab`}
								>
									{label}
								</button>
							</HoverTooltip>
						);
					})}

					<PluginUiItemsSlot surface="rightPanelTab" className="px-1 shrink-0" />

					<HoverTooltip
						theme={theme}
						label={toggleLabel}
						shortcut={shortcuts.toggleRightPanel.keys}
						triggerClassName="flex shrink-0"
						closeOnClick
					>
						<button
							onClick={() => setRightPanelOpen(!rightPanelOpen)}
							className="flex items-center justify-center p-2 rounded hover:bg-white/5 transition-colors w-12 shrink-0"
							aria-label={toggleLabel}
						>
							{rightPanelOpen ? (
								<PanelRightClose className="w-4 h-4 opacity-50" />
							) : (
								<PanelRightOpen className="w-4 h-4 opacity-50" />
							)}
						</button>
					</HoverTooltip>
				</div>

				{/* Tab Content */}
				<div
					ref={fileTreeContainerRef}
					className="flex-1 px-4 pb-4 overflow-y-auto overflow-x-hidden outline-none scrollbar-thin"
					tabIndex={-1}
					onClick={(e) => {
						setActiveFocus('right');
						// Keep native selects and other controls focused. Moving focus on
						// their click closes the select popup as soon as the mouse is released.
						const interactive = (e.target as Element).closest(
							'input, textarea, select, button, a[href], label, summary, [contenteditable]:not([contenteditable="false"]), [role="combobox"], [role="listbox"], [role="textbox"]'
						);
						if (activeRightTab === 'files' && !interactive) {
							fileTreeContainerRef.current?.focus();
						}
					}}
					onScroll={(e) => {
						// Only track scroll position for file explorer tab
						if (activeRightTab === 'files') {
							const scrollTop = e.currentTarget.scrollTop;
							setSessions((prev) =>
								prev.map((s) =>
									s.id === session.id ? { ...s, fileExplorerScrollPos: scrollTop } : s
								)
							);
						}
					}}
				>
					{/* FileExplorerPanel stays mounted so auto-refresh timer persists across tab switches */}
					<div
						data-tour="files-panel"
						className="h-full"
						style={{ display: activeRightTab === 'files' ? undefined : 'none' }}
					>
						<FileExplorerPanel
							session={session}
							theme={theme}
							fileTreeFilter={fileTreeFilter}
							setFileTreeFilter={setFileTreeFilter}
							fileTreeFilterOpen={fileTreeFilterOpen}
							setFileTreeFilterOpen={setFileTreeFilterOpen}
							filteredFileTree={filteredFileTree}
							selectedFileIndex={selectedFileIndex}
							setSelectedFileIndex={setSelectedFileIndex}
							activeFocus={activeFocus}
							activeRightTab={activeRightTab}
							setActiveFocus={setActiveFocus}
							fileTreeFilterInputRef={fileTreeFilterInputRef}
							toggleFolder={toggleFolder}
							toggleFolderRecursive={toggleFolderRecursive}
							handleFileClick={handleFileClick}
							expandAllFolders={expandAllFolders}
							collapseAllFolders={collapseAllFolders}
							updateSessionWorkingDirectory={updateSessionWorkingDirectory}
							refreshFileTree={refreshFileTree}
							cancelFileTreeLoad={cancelFileTreeLoad}
							setSessions={setSessions}
							onAutoRefreshChange={onAutoRefreshChange}
							onShowFlash={onShowFlash}
							showHiddenFiles={showHiddenFiles}
							fileExplorerIconTheme={fileExplorerIconTheme}
							fileTreeBranchConnectors={fileTreeBranchConnectors}
							setShowHiddenFiles={setShowHiddenFiles}
							onFocusFileInGraph={onFocusFileInGraph}
							onOpenBrowserTabAt={onOpenBrowserTabAt}
						/>
					</div>

					{activeRightTab === 'history' && (
						<div data-tour="history-panel" className="h-full">
							<HistoryPanel
								ref={historyPanelRef}
								session={session}
								theme={theme}
								onJumpToAgentSession={onJumpToAgentSession}
								onResumeSession={onResumeSession}
								onOpenSessionAsTab={onOpenSessionAsTab}
								onOpenAboutModal={onOpenAboutModal}
								fileTree={filteredFileTree}
								onFileClick={onFileClick}
							/>
						</div>
					)}
				</div>
			</div>
		);
	})
);
