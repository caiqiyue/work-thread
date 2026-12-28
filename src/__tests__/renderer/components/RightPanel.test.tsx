import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { RightPanel, RightPanelHandle } from '../../../renderer/components/RightPanel';
import {
	RIGHT_PANEL_PILL_FONT_SIZE,
	RIGHT_PANEL_TAB_FONT_SIZE,
	RIGHT_PANEL_TAB_LINE_HEIGHT,
} from '../../../renderer/constants/rightPanel';
import { createRef } from 'react';
import type { Session, Shortcut, BatchRunState } from '../../../renderer/types';
import { useUIStore } from '../../../renderer/stores/uiStore';
import { useSettingsStore } from '../../../renderer/stores/settingsStore';
import { useFileExplorerStore } from '../../../renderer/stores/fileExplorerStore';
import { useBatchStore } from '../../../renderer/stores/batchStore';
import { useSessionStore } from '../../../renderer/stores/sessionStore';
import { WindowProvider } from '../../../renderer/contexts/WindowContext';
import type { WindowState } from '../../../shared/window-types';
import { notifyToast } from '../../../renderer/stores/notificationStore';
import { AutoRun } from '../../../renderer/components/AutoRun';
import { mockTheme } from '../../helpers/mockTheme';

/** Set the renderer URL so WindowProvider reads the desired `?windowId=` param. */
function setWindowUrl(search: string): void {
	window.history.replaceState({}, '', search || '/');
}

/** Build a full WindowState, overriding only the fields a test cares about. */
function makeWindowState(partial: Partial<WindowState> & Pick<WindowState, 'id'>): WindowState {
	return {
		x: 0,
		y: 0,
		width: 1200,
		height: 800,
		isMaximized: false,
		isFullScreen: false,
		sessionIds: [],
		activeSessionId: null,
		leftPanelCollapsed: false,
		rightPanelCollapsed: false,
		...partial,
	};
}

vi.mock('../../../renderer/stores/notificationStore', async (importOriginal) => ({
	...(await importOriginal<typeof import('../../../renderer/stores/notificationStore')>()),
	notifyToast: vi.fn(),
}));

// Mock child components
vi.mock('../../../renderer/components/FileExplorerPanel', () => ({
	FileExplorerPanel: vi.fn(({ session }) => (
		<div data-testid="file-explorer-panel">FileExplorerPanel: {session?.name}</div>
	)),
}));

vi.mock('../../../renderer/components/HistoryPanel', () => ({
	HistoryPanel: vi.fn((props) => <div data-testid="history-panel">HistoryPanel</div>),
}));

vi.mock('../../../renderer/components/AutoRun', () => ({
	AutoRun: vi.fn((props) => <div data-testid="auto-run">AutoRun</div>),
}));

// The expanded modal is exercised in its own test; here we only check what
// the Right Bar opens it with.
vi.mock('../../../renderer/components/AutoRun/AutoRunExpandedModal', () => ({
	AutoRunExpandedModal: vi.fn((props) => (
		<div data-testid="auto-run-expanded-modal">
			<span data-testid="expanded-run-book">{String(!!props.runBook)}</span>
			<button data-testid="expanded-close" onClick={props.onClose}>
				close
			</button>
		</div>
	)),
}));

vi.mock('../../../renderer/utils/shortcutFormatter', () => ({
	formatKey: (key: string) => key,
	formatShortcutKeys: vi.fn((keys) => keys.join('+')),
	isMacOS: vi.fn(() => false),
}));

vi.mock('../../../renderer/components/ConfirmModal', () => ({
	ConfirmModal: vi.fn(({ title, message, onConfirm, onClose, confirmLabel }) => (
		<div data-testid="confirm-modal">
			<span data-testid="confirm-modal-title">{title}</span>
			<span data-testid="confirm-modal-message">{message}</span>
			<button
				data-testid="confirm-modal-confirm"
				onClick={() => {
					onConfirm?.();
					onClose();
				}}
			>
				{confirmLabel || 'Confirm'}
			</button>
			<button data-testid="confirm-modal-cancel" onClick={onClose}>
				Cancel
			</button>
		</div>
	)),
}));

// Mock lucide-react
vi.mock('lucide-react', async (importOriginal) => ({
	...(await importOriginal()),
	PanelRightClose: () => <span data-testid="panel-right-close">Close</span>,
	PanelRightOpen: () => <span data-testid="panel-right-open">Open</span>,
	Loader2: ({ className }: { className?: string }) => (
		<span data-testid="loader" className={className}>
			Loading
		</span>
	),
	GitBranch: ({ className }: { className?: string }) => (
		<span data-testid="git-branch" className={className}>
			GitBranch
		</span>
	),
	Skull: ({ className }: { className?: string }) => (
		<span data-testid="skull" className={className}>
			Skull
		</span>
	),
	AlertTriangle: ({ className }: { className?: string }) => (
		<span data-testid="alert-triangle" className={className}>
			AlertTriangle
		</span>
	),
	Play: ({ className }: { className?: string }) => (
		<span data-testid="play" className={className}>
			Play
		</span>
	),
	XCircle: ({ className }: { className?: string }) => (
		<span data-testid="x-circle" className={className}>
			XCircle
		</span>
	),
	Square: ({ className }: { className?: string }) => (
		<span data-testid="square" className={className}>
			Square
		</span>
	),
	Brain: ({ className }: { className?: string }) => (
		<span data-testid="brain" className={className}>
			Brain
		</span>
	),
	ScrollText: ({ className }: { className?: string }) => (
		<span data-testid="scroll-text" className={className}>
			ScrollText
		</span>
	),
}));

describe('RightPanel', () => {
	const mockSession: Session = {
		id: 'session-1',
		name: 'Test Session',
		cwd: '/test/path',
		projectRoot: '/test/path',
		toolType: 'claude-code',
		state: 'idle',
		inputMode: 'ai',
		isGitRepo: true,
		aiPid: 1234,
		terminalPid: 5678,
		aiLogs: [],
		shellLogs: [],
		fileTree: [],
		fileExplorerExpanded: [],
		messageQueue: [],
		autoRunFolderPath: '/test/autorun',
		autoRunSelectedFile: 'test.md',
		autoRunMode: 'edit',
		autoRunCursorPosition: 0,
		autoRunEditScrollPos: 0,
		autoRunPreviewScrollPos: 0,
	};

	const mockShortcuts: Record<string, Shortcut> = {
		toggleRightPanel: {
			id: 'toggleRightPanel',
			name: 'Toggle Right Panel',
			keys: ['Cmd', 'B'],
			description: 'Toggle the right panel',
			category: 'Navigation',
		},
	};

	// Props that remain as actual props (domain-logic handlers + theme + batch state + refs).
	// State/store props are now read directly from Zustand stores inside RightPanel.
	const createDefaultProps = (overrides: Record<string, any> = {}) => ({
		theme: mockTheme,
		setActiveRightTab: vi.fn(),
		fileTreeContainerRef: { current: null } as React.RefObject<HTMLDivElement>,
		fileTreeFilterInputRef: { current: null } as React.RefObject<HTMLInputElement>,
		toggleFolder: vi.fn(),
		toggleFolderRecursive: vi.fn(),
		handleFileClick: vi.fn(),
		expandAllFolders: vi.fn(),
		collapseAllFolders: vi.fn(),
		updateSessionWorkingDirectory: vi.fn(),
		refreshFileTree: vi.fn(),
		cancelFileTreeLoad: vi.fn(),
		onAutoRefreshChange: vi.fn(),
		onShowFlash: vi.fn(),
		onAutoRunContentChange: vi.fn(),
		onAutoRunModeChange: vi.fn(),
		onAutoRunStateChange: vi.fn(),
		onAutoRunSelectDocument: vi.fn(),
		onAutoRunCreateDocument: vi.fn(),
		onAutoRunRefresh: vi.fn(),
		onAutoRunOpenSetup: vi.fn(),
		currentSessionBatchState: undefined as BatchRunState | undefined,
		onOpenBatchRunner: vi.fn(),
		onStopBatchRun: vi.fn(),
		onKillBatchRun: vi.fn(),
		onJumpToAgentSession: vi.fn(),
		onResumeSession: vi.fn(),
		onOpenSessionAsTab: vi.fn(),
		...overrides,
	});

	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers();
		// Mock requestAnimationFrame
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
			cb(0);
			return 0;
		});

		// Initialize stores to default state for each test.
		// State props formerly passed as RightPanel props are now read from stores directly.
		useSessionStore.setState({ sessions: [mockSession], activeSessionId: 'session-1' });
		useUIStore.setState({ rightPanelOpen: true, activeRightTab: 'files', activeFocus: 'right' });
		useSettingsStore.setState({
			rightPanelWidth: 400,
			shortcuts: mockShortcuts,
			showHiddenFiles: false,
			autoRunDisabled: false,
		});
		useFileExplorerStore.setState({
			fileTreeFilter: '',
			fileTreeFilterOpen: false,
			flatFileList: [],
			selectedFileIndex: 0,
			lastGraphFocusFilePath: undefined,
		});
		useBatchStore.setState({
			documentList: ['doc1', 'doc2'],
			documentTree: [] as any,
			isLoadingDocuments: false,
			documentTaskCounts: undefined as any,
			batchRunStates: {},
		});
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	describe('Tab label type scale', () => {
		/**
		 * The Files / History / Auto Run labels are rem-based and so grow with the
		 * interface font and the Cmd+= zoom, while the History entries beneath
		 * them are pinned at an absolute `text-[10px]` and never grow. At a 16px
		 * interface font with a 1.2 zoom the labels rendered near 14px against
		 * 10px content - a header shouting over its own list.
		 */
		function tabButton(name: RegExp): HTMLElement {
			const props = createDefaultProps();
			render(<RightPanel {...props} />);
			return screen.getByRole('button', { name });
		}

		it('sizes the labels as a heading', () => {
			expect(tabButton(/^History$/).style.fontSize).toBe(RIGHT_PANEL_TAB_FONT_SIZE);
		});

		it('stays close to the Left Bar section headers across the window', () => {
			// Those are `text-xs` (0.75rem) with uppercase + wide tracking, which
			// reads quieter than the tabs' mixed case at the same measured size.
			// A large gap here makes the two panels look like different systems.
			const tabRem = parseFloat(RIGHT_PANEL_TAB_FONT_SIZE);
			const leftHeaderRem = 0.75;
			expect(tabRem).toBeGreaterThan(leftHeaderRem);
			expect(tabRem / leftHeaderRem).toBeLessThan(1.15);
		});

		it('renders larger than the filter pills beneath it', () => {
			// These name which of three views you are in, so they are the panel's
			// heading. An earlier pass shared one constant with the pills, which
			// inverted the hierarchy and made the title read as a footnote.
			expect(parseFloat(RIGHT_PANEL_TAB_FONT_SIZE)).toBeGreaterThan(
				parseFloat(RIGHT_PANEL_PILL_FONT_SIZE)
			);
		});

		it('no longer relies on the text-xs class it outgrew', () => {
			// Leaving the class on would let it win over the inline size.
			expect(tabButton(/^History$/).className).not.toContain('text-xs');
		});

		it('states a line height, since dropping text-xs dropped its own', () => {
			expect(tabButton(/^History$/).style.lineHeight).toBe(RIGHT_PANEL_TAB_LINE_HEIGHT);
		});

		it('keeps the labels bold', () => {
			expect(tabButton(/^History$/).className).toContain('font-bold');
		});

		it('applies the same size to every tab', () => {
			const props = createDefaultProps();
			render(<RightPanel {...props} />);

			for (const name of [/^Files$/, /^History$/]) {
				expect(screen.getByRole('button', { name }).style.fontSize).toBe(RIGHT_PANEL_TAB_FONT_SIZE);
			}
		});

		it('stays in rem, so the labels still scale with Cmd+=', () => {
			// A pixel literal would freeze the chrome while everything around it
			// grew, which is the same class of bug in reverse.
			expect(RIGHT_PANEL_TAB_FONT_SIZE.endsWith('rem')).toBe(true);
		});
	});

	describe('Render conditions', () => {
		it('should return null when session is null', () => {
			useSessionStore.setState({ sessions: [], activeSessionId: null });
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);
			expect(container.firstChild).toBeNull();
		});

		it('should render when session is provided', () => {
			const props = createDefaultProps();
			render(<RightPanel {...props} />);
			// The toggle button renders with the icon text as its accessible name
			expect(screen.getByLabelText(/collapse right panel/i)).toBeInTheDocument();
		});

		it('should hide content when panel is closed', () => {
			useUIStore.setState({ rightPanelOpen: false });
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);
			const panel = container.firstChild as HTMLElement;
			expect(panel.style.width).toBe('0px');
			expect(panel.classList.contains('w-0')).toBe(true);
		});

		it('should show content when panel is open', () => {
			useUIStore.setState({ rightPanelOpen: true });
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);
			const panel = container.firstChild as HTMLElement;
			expect(panel.style.width).toBe('400px');
		});
	});

	describe('Panel toggle', () => {
		it('should show PanelRightClose icon when open', () => {
			useUIStore.setState({ rightPanelOpen: true });
			const props = createDefaultProps();
			render(<RightPanel {...props} />);
			expect(screen.getByTestId('panel-right-close')).toBeInTheDocument();
		});

		it('should show PanelRightOpen icon when closed', () => {
			useUIStore.setState({ rightPanelOpen: false });
			const props = createDefaultProps();
			render(<RightPanel {...props} />);
			expect(screen.getByTestId('panel-right-open')).toBeInTheDocument();
		});

		it('should call setRightPanelOpen when toggle button clicked', () => {
			useUIStore.setState({ rightPanelOpen: true });
			const spy = vi.spyOn(useUIStore.getState(), 'setRightPanelOpen');
			const props = createDefaultProps();
			render(<RightPanel {...props} />);

			const toggleButton = screen.getByLabelText(/collapse right panel/i);
			fireEvent.click(toggleButton);

			expect(spy).toHaveBeenCalledWith(false);
		});

		it('should have correct tooltip with keyboard shortcut', () => {
			useUIStore.setState({ rightPanelOpen: true });
			const props = createDefaultProps();
			render(<RightPanel {...props} />);

			const toggleButton = screen.getByLabelText(/collapse right panel/i);
			fireEvent.mouseEnter(toggleButton.parentElement!);

			const tooltip = screen.getByRole('tooltip');
			expect(tooltip).toHaveTextContent('Collapse Right Panel');
			// One cap per key, inside the chord's outer <kbd>.
			const caps = Array.from(tooltip.querySelectorAll('kbd kbd'), (cap) => cap.textContent);
			expect(caps).toEqual(['Cmd', 'B']);
		});
	});

	describe('Tab navigation', () => {
		it('shows only Files and History even with legacy automation settings', () => {
			const props = createDefaultProps();
			render(<RightPanel {...props} />);

			expect(screen.getByRole('button', { name: 'Files' })).toBeInTheDocument();
			expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
			expect(screen.queryByRole('button', { name: 'Auto Run' })).not.toBeInTheDocument();
		});

		it('should highlight active tab with accent color', () => {
			useUIStore.setState({ activeRightTab: 'files' });
			const props = createDefaultProps();
			render(<RightPanel {...props} />);

			const filesTab = screen.getByRole('button', { name: 'Files' });
			// Browser normalizes hex to rgb
			expect(filesTab.style.borderColor).toBe('rgb(189, 147, 249)');
		});

		it('should show transparent border for inactive tabs', () => {
			useUIStore.setState({ activeRightTab: 'files' });
			const props = createDefaultProps();
			render(<RightPanel {...props} />);

			const historyTab = screen.getByRole('button', { name: 'History' });
			expect(historyTab.style.borderColor).toBe('transparent');
		});

		it('should call setActiveRightTab when tab is clicked', () => {
			const setActiveRightTab = vi.fn();
			const props = createDefaultProps({ setActiveRightTab });
			render(<RightPanel {...props} />);

			fireEvent.click(screen.getByRole('button', { name: 'History' }));
			expect(setActiveRightTab).toHaveBeenCalledWith('history');

			fireEvent.click(screen.getByRole('button', { name: 'Files' }));
			expect(setActiveRightTab).toHaveBeenCalledWith('files');
		});

		it('should hide Auto Run tab when autoRunDisabled is true', () => {
			useSettingsStore.setState({ autoRunDisabled: true });
			const props = createDefaultProps();
			render(<RightPanel {...props} />);

			expect(screen.getByRole('button', { name: 'Files' })).toBeInTheDocument();
			expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
			expect(screen.queryByRole('button', { name: 'Auto Run' })).not.toBeInTheDocument();
		});
	});

	describe('Tab content', () => {
		it('should show FileExplorerPanel when files tab is active', () => {
			useUIStore.setState({ activeRightTab: 'files' });
			const props = createDefaultProps();
			render(<RightPanel {...props} />);

			// FileExplorerPanel stays mounted (for auto-refresh timer) but is visible only on files tab
			const fileExplorer = screen.getByTestId('file-explorer-panel');
			expect(fileExplorer).toBeInTheDocument();
			expect(fileExplorer.closest('[data-tour="files-panel"]')).not.toHaveStyle({
				display: 'none',
			});
			expect(screen.queryByTestId('history-panel')).not.toBeInTheDocument();
			expect(screen.queryByTestId('auto-run')).not.toBeInTheDocument();
		});

		it('should show HistoryPanel when history tab is active', () => {
			useUIStore.setState({ activeRightTab: 'history' });
			const props = createDefaultProps();
			render(<RightPanel {...props} />);

			// FileExplorerPanel stays mounted but hidden (for auto-refresh timer persistence)
			const fileExplorer = screen.getByTestId('file-explorer-panel');
			expect(fileExplorer.closest('[data-tour="files-panel"]')).toHaveStyle({ display: 'none' });
			expect(screen.getByTestId('history-panel')).toBeInTheDocument();
			expect(screen.queryByTestId('auto-run')).not.toBeInTheDocument();
		});

		it('maps the retired tab to Files', () => {
			useUIStore.getState().setActiveRightTab('autorun');
			expect(useUIStore.getState().activeRightTab).toBe('files');
		});
	});

	describe('Focus management', () => {
		it('should call setActiveFocus when panel is clicked', () => {
			const spy = vi.spyOn(useUIStore.getState(), 'setActiveFocus');
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			fireEvent.click(container.firstChild as Element);
			expect(spy).toHaveBeenCalledWith('right');
		});

		it('should call setActiveFocus when panel is focused', () => {
			const spy = vi.spyOn(useUIStore.getState(), 'setActiveFocus');
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			fireEvent.focus(container.firstChild as Element);
			expect(spy).toHaveBeenCalledWith('right');
		});

		it('keeps Right Bar focus when blur relatedTarget is null but a child is still active', async () => {
			useUIStore.setState({ activeFocus: 'right' });
			const spy = vi.spyOn(useUIStore.getState(), 'setActiveFocus');
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const panel = container.firstChild as HTMLElement;
			const contentArea = container.querySelector('.overflow-y-auto') as HTMLElement;
			contentArea.focus();
			spy.mockClear();

			fireEvent.blur(panel, { relatedTarget: null });
			await act(async () => {
				await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
			});

			expect(spy).not.toHaveBeenCalledWith('main');
			expect(useUIStore.getState().activeFocus).toBe('right');
		});

		it('hands focus to Main when blur really leaves the panel', async () => {
			useUIStore.setState({ activeFocus: 'right' });
			const outside = document.createElement('button');
			document.body.appendChild(outside);
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const panel = container.firstChild as HTMLElement;
			panel.focus();
			fireEvent.blur(panel, { relatedTarget: outside });
			outside.focus();
			await act(async () => {
				await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
			});

			expect(useUIStore.getState().activeFocus).toBe('main');
			outside.remove();
		});

		it('should show focus ring when activeFocus is right', () => {
			useUIStore.setState({ activeFocus: 'right' });
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const panel = container.firstChild as HTMLElement;
			// Focus ring is applied via boxShadow inline style instead of ring-1/ring-inset classes
			expect(panel.style.boxShadow).toBeTruthy();
		});

		it('should not show focus ring when activeFocus is not right', () => {
			useUIStore.setState({ activeFocus: 'main' });
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const panel = container.firstChild as HTMLElement;
			expect(panel.classList.contains('ring-1')).toBe(false);
		});
	});

	describe('Resize handle', () => {
		it('should render resize handle when panel is open', () => {
			useUIStore.setState({ rightPanelOpen: true });
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const resizeHandle = container.querySelector('.cursor-col-resize');
			expect(resizeHandle).toBeInTheDocument();
		});

		it('should not render resize handle when panel is closed', () => {
			useUIStore.setState({ rightPanelOpen: false });
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const resizeHandle = container.querySelector('.cursor-col-resize');
			expect(resizeHandle).not.toBeInTheDocument();
		});

		it('should handle mouse down on resize handle', () => {
			useSettingsStore.setState({ rightPanelWidth: 400 });
			const spy = vi.spyOn(useSettingsStore.getState(), 'setRightPanelWidth');
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const resizeHandle = container.querySelector('.cursor-col-resize') as HTMLElement;

			// Start resize (pointer captured on the handle; move / up route to it)
			fireEvent.pointerDown(resizeHandle, { clientX: 500, pointerId: 1 });

			// Simulate pointer move (direct DOM update for performance, no state call yet)
			fireEvent.pointerMove(resizeHandle, { clientX: 450 }); // 50px to the left (makes panel wider since reversed)

			// State is only updated on pointer up for performance (avoids ~60 re-renders/sec)
			expect(spy).not.toHaveBeenCalled();

			// End resize - state is updated
			fireEvent.pointerUp(resizeHandle);
			expect(spy).toHaveBeenCalled();
		});

		it('should respect min/max width constraints during resize', () => {
			useSettingsStore.setState({ rightPanelWidth: 400 });
			const spy = vi.spyOn(useSettingsStore.getState(), 'setRightPanelWidth');
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const resizeHandle = container.querySelector('.cursor-col-resize') as HTMLElement;

			// Start resize
			fireEvent.pointerDown(resizeHandle, { clientX: 500, pointerId: 1 });

			// Try to make it very wide (delta = 500 - (-500) = 1000)
			fireEvent.pointerMove(resizeHandle, { clientX: -500 });

			// End resize - state is updated on pointer up
			fireEvent.pointerUp(resizeHandle);

			// Should be clamped to max 800
			const calls = spy.mock.calls;
			const lastCall = calls[calls.length - 1][0];
			expect(lastCall).toBeLessThanOrEqual(800);
		});

		it('should save width on mouse up', () => {
			useSettingsStore.setState({ rightPanelWidth: 400 });
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const resizeHandle = container.querySelector('.cursor-col-resize') as HTMLElement;

			// Start resize
			fireEvent.pointerDown(resizeHandle, { clientX: 500, pointerId: 1 });

			// Move
			fireEvent.pointerMove(resizeHandle, { clientX: 450 });

			// End resize
			fireEvent.pointerUp(resizeHandle);

			// One write, by the store action (the resize hook no longer writes too).
			expect(
				vi.mocked(window.cldex.settings.set).mock.calls.filter(([key]) => key === 'rightPanelWidth')
			).toEqual([['rightPanelWidth', expect.any(Number)]]);
		});
	});

	describe('Scroll position tracking', () => {
		it('should update session scroll position on scroll for files tab', () => {
			useUIStore.setState({ activeRightTab: 'files' });
			const spy = vi.spyOn(useSessionStore.getState(), 'setSessions');
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const scrollContainer = container.querySelector('.overflow-y-auto') as HTMLElement;

			// Mock scrollTop
			Object.defineProperty(scrollContainer, 'scrollTop', { value: 150, writable: true });

			fireEvent.scroll(scrollContainer);

			expect(spy).toHaveBeenCalled();
		});

		it('should not update scroll position for non-files tabs', () => {
			useUIStore.setState({ activeRightTab: 'history' });
			const spy = vi.spyOn(useSessionStore.getState(), 'setSessions');
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const scrollContainer = container.querySelector('.overflow-y-auto') as HTMLElement;
			Object.defineProperty(scrollContainer, 'scrollTop', { value: 150, writable: true });

			fireEvent.scroll(scrollContainer);

			// setSessions should not be called for scroll tracking on non-files tabs
			expect(spy).not.toHaveBeenCalled();
		});
	});

	describe('Imperative handle', () => {
		it('should expose refreshHistoryPanel method', () => {
			const ref = createRef<RightPanelHandle>();
			const props = createDefaultProps();
			render(<RightPanel {...props} ref={ref} />);

			expect(ref.current).not.toBeNull();
			expect(typeof ref.current?.refreshHistoryPanel).toBe('function');
		});

		it('should expose focusAutoRun method', () => {
			const ref = createRef<RightPanelHandle>();
			const props = createDefaultProps();
			render(<RightPanel {...props} ref={ref} />);

			expect(ref.current).not.toBeNull();
			expect(typeof ref.current?.focusAutoRun).toBe('function');
		});

		it('should call refreshHistoryPanel without throwing', () => {
			const ref = createRef<RightPanelHandle>();
			const props = createDefaultProps();
			render(<RightPanel {...props} ref={ref} />);

			expect(() => ref.current?.refreshHistoryPanel()).not.toThrow();
		});

		it('should call focusAutoRun without throwing', () => {
			const ref = createRef<RightPanelHandle>();
			const props = createDefaultProps();
			render(<RightPanel {...props} ref={ref} />);

			expect(() => ref.current?.focusAutoRun()).not.toThrow();
		});

		it('should expose focusFileTree method', () => {
			const ref = createRef<RightPanelHandle>();
			const props = createDefaultProps();
			render(<RightPanel {...props} ref={ref} />);

			expect(typeof ref.current?.focusFileTree).toBe('function');
		});

		it('focusFileTree puts DOM focus on the file tree container', async () => {
			const ref = createRef<RightPanelHandle>();
			const fileTreeContainerRef = { current: null } as React.RefObject<HTMLDivElement>;
			const props = { ...createDefaultProps(), fileTreeContainerRef };
			render(<RightPanel {...props} ref={ref} />);

			const container = fileTreeContainerRef.current;
			expect(container).not.toBeNull();
			const focusSpy = vi.spyOn(container!, 'focus');

			act(() => {
				ref.current?.focusFileTree();
			});
			// The focus is deferred a frame so the panel is mounted first.
			await act(async () => {
				await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
			});

			expect(focusSpy).toHaveBeenCalled();
		});
	});

	describe('Focus effects', () => {
		it('should not focus history panel when tab is not history', () => {
			useUIStore.setState({ activeRightTab: 'files', rightPanelOpen: true, activeFocus: 'right' });
			const props = createDefaultProps();
			render(<RightPanel {...props} />);

			// requestAnimationFrame should not trigger focus for non-history tab
			// The history panel ref focus method shouldn't be called
			// This is implicit - if files tab is active, history panel isn't rendered
			expect(screen.queryByTestId('history-panel')).not.toBeInTheDocument();
		});

		it('should not focus autorun panel when tab is not autorun', () => {
			useUIStore.setState({ activeRightTab: 'files', rightPanelOpen: true, activeFocus: 'right' });
			const props = createDefaultProps();
			render(<RightPanel {...props} />);

			expect(screen.queryByTestId('auto-run')).not.toBeInTheDocument();
		});
	});

	describe('Content container click behavior', () => {
		it.each(['select', 'input', 'textarea', 'button'])('preserves focus on a clicked %s', (tag) => {
			useUIStore.setState({ activeRightTab: 'files' });
			const fileTreeContainerRef = createRef<HTMLDivElement>();
			render(<RightPanel {...createDefaultProps()} fileTreeContainerRef={fileTreeContainerRef} />);
			const control = document.createElement(tag);
			screen.getByTestId('file-explorer-panel').appendChild(control);
			act(() => control.focus());
			fireEvent.click(control);
			expect(document.activeElement).toBe(control);
		});

		it('preserves button focus when its nested icon is clicked', () => {
			useUIStore.setState({ activeRightTab: 'files' });
			render(<RightPanel {...createDefaultProps()} />);
			const control = document.createElement('button');
			const icon = document.createElement('span');
			control.appendChild(icon);
			screen.getByTestId('file-explorer-panel').appendChild(control);
			act(() => control.focus());
			fireEvent.click(icon);
			expect(document.activeElement).toBe(control);
		});

		it('still focuses file navigation when the background is clicked', () => {
			useUIStore.setState({ activeRightTab: 'files' });
			const fileTreeContainerRef = createRef<HTMLDivElement>();
			render(<RightPanel {...createDefaultProps()} fileTreeContainerRef={fileTreeContainerRef} />);
			fireEvent.click(screen.getByTestId('file-explorer-panel'));
			expect(document.activeElement).toBe(fileTreeContainerRef.current);
		});

		it('should set active focus when content area is clicked', () => {
			const spy = vi.spyOn(useUIStore.getState(), 'setActiveFocus');
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const contentArea = container.querySelector('.overflow-y-auto') as HTMLElement;
			fireEvent.click(contentArea);

			expect(spy).toHaveBeenCalledWith('right');
		});

		it('should have content container with tabIndex -1 for programmatic focus', () => {
			useUIStore.setState({ activeRightTab: 'files' });
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const contentArea = container.querySelector('.overflow-y-auto') as HTMLElement;
			expect(contentArea.tabIndex).toBe(-1);
		});

		it('should render files content when files tab is active', () => {
			useUIStore.setState({ activeRightTab: 'files' });
			const props = createDefaultProps();
			render(<RightPanel {...props} />);

			expect(screen.getByTestId('file-explorer-panel')).toBeInTheDocument();
		});

		it('falls back to Files when restoring a legacy tab', () => {
			useUIStore.setState({ activeRightTab: 'autorun' });
			render(<RightPanel {...createDefaultProps()} />);
			expect(screen.queryByTestId('auto-run')).not.toBeInTheDocument();
			expect(screen.getByTestId('file-explorer-panel')).toBeVisible();
		});
	});

	describe('Styling', () => {
		it('should apply theme background color to panel', () => {
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const panel = container.firstChild as HTMLElement;
			// Browser normalizes hex to rgb
			expect(panel.style.backgroundColor).toBe('rgb(33, 34, 44)');
		});

		it('should apply theme border color', () => {
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const panel = container.firstChild as HTMLElement;
			// Browser normalizes hex to rgb
			expect(panel.style.borderColor).toBe('rgb(68, 71, 90)');
		});

		it('should apply theme accent color to focus ring', () => {
			useUIStore.setState({ activeFocus: 'right' });
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const panel = container.firstChild as HTMLElement;
			// Focus ring is applied via boxShadow using the theme accent color
			expect(panel.style.boxShadow).toContain('#bd93f9');
		});

		it('should apply correct width based on rightPanelWidth', () => {
			useSettingsStore.setState({ rightPanelWidth: 500 });
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const panel = container.firstChild as HTMLElement;
			expect(panel.style.width).toBe('500px');
		});
	});

	describe('Edge cases', () => {
		it('should handle session with missing optional properties', () => {
			const sessionWithoutOptional: Session = {
				...mockSession,
				autoRunFolderPath: undefined,
				autoRunSelectedFile: undefined,
				autoRunMode: undefined,
				autoRunCursorPosition: undefined,
				autoRunEditScrollPos: undefined,
				autoRunPreviewScrollPos: undefined,
			};
			useSessionStore.setState({
				sessions: [sessionWithoutOptional],
				activeSessionId: 'session-1',
			});
			const props = createDefaultProps();

			expect(() => render(<RightPanel {...props} />)).not.toThrow();
		});

		it('should handle rapid tab switching', () => {
			const setActiveRightTab = vi.fn();
			const props = createDefaultProps({ setActiveRightTab });
			render(<RightPanel {...props} />);

			const historyTab = screen.getByRole('button', { name: 'History' });
			const filesTab = screen.getByRole('button', { name: 'Files' });

			// Rapid clicks
			for (let i = 0; i < 10; i++) {
				fireEvent.click(historyTab);
				fireEvent.click(filesTab);
			}

			expect(setActiveRightTab).toHaveBeenCalledTimes(20);
		});
	});

	describe('Accessibility', () => {
		it('should have tabIndex on main panel', () => {
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const panel = container.firstChild as HTMLElement;
			expect(panel.tabIndex).toBe(0);
		});

		it('should have tabIndex on content container', () => {
			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const contentContainer = container.querySelector('.overflow-y-auto') as HTMLElement;
			expect(contentContainer.tabIndex).toBe(-1);
		});

		it('should have proper button roles for tabs', () => {
			const props = createDefaultProps();
			render(<RightPanel {...props} />);

			expect(screen.getAllByRole('button')).toHaveLength(3);
		});
	});

	describe('Scroll position tracking with callback execution', () => {
		it('should execute setSessions callback to update fileExplorerScrollPos', () => {
			useUIStore.setState({ activeRightTab: 'files' });

			const setSessions = vi.fn((callback) => {
				// Execute the callback with a mock sessions array
				if (typeof callback === 'function') {
					const mockSessions = [
						{ id: 'session-1', name: 'Test Session' },
						{ id: 'other-session', name: 'Other Session' },
					];
					const result = callback(mockSessions);
					// Verify the callback transforms sessions correctly
					expect(result[0].fileExplorerScrollPos).toBe(250);
					expect(result[1].fileExplorerScrollPos).toBeUndefined();
				}
			});
			// Replace the store's setSessions with our mock so the component calls it
			vi.spyOn(useSessionStore.getState(), 'setSessions').mockImplementation(setSessions as any);

			const props = createDefaultProps();
			const { container } = render(<RightPanel {...props} />);

			const scrollContainer = container.querySelector('.overflow-y-auto') as HTMLElement;
			Object.defineProperty(scrollContainer, 'scrollTop', { value: 250, writable: true });

			fireEvent.scroll(scrollContainer);

			expect(setSessions).toHaveBeenCalled();
		});
	});

	describe('Multi-window scoping', () => {
		afterEach(() => {
			setWindowUrl('/');
		});

		const renderInWindow = (props: ReturnType<typeof createDefaultProps>) =>
			render(
				<WindowProvider>
					<RightPanel {...props} />
				</WindowProvider>
			);

		it('renders null when the active agent is owned by another window', () => {
			// Secondary window (?windowId set) that owns no agents - the store's active
			// agent (session-1) lives in the primary, so this window must show nothing
			// rather than a stale Files/History/Auto Run view.
			setWindowUrl('/?windowId=win-2');
			vi.mocked(window.cldex.windows.getState).mockResolvedValue(
				makeWindowState({ id: 'win-2', sessionIds: [], activeSessionId: null })
			);

			const { container } = renderInWindow(createDefaultProps());

			expect(container.firstChild).toBeNull();
		});

		it('renders normally in the primary window (catch-all owner)', () => {
			// Primary window (no ?windowId) is the catch-all owner of every agent no
			// secondary has claimed, so it surfaces session-1 exactly as today.
			setWindowUrl('/');
			vi.mocked(window.cldex.windows.getState).mockResolvedValue(
				makeWindowState({ id: 'primary-1', sessionIds: [], activeSessionId: null })
			);
			vi.mocked(window.cldex.windows.list).mockResolvedValue([]);

			renderInWindow(createDefaultProps());

			expect(screen.getByLabelText(/collapse right panel/i)).toBeInTheDocument();
		});
	});
});
