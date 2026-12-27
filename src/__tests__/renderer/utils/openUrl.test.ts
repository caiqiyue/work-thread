import { describe, it, expect, vi, beforeEach } from 'vitest';

const { settingsState, sessionState, setSessions } = vi.hoisted(() => {
	const setSessions = vi.fn();
	return {
		settingsState: { useSystemBrowser: false },
		sessionState: {
			activeSession: { id: 'agent-1' } as { id: string } | null,
			setSessions,
		},
		setSessions,
	};
});

vi.mock('../../../renderer/stores/settingsStore', () => ({
	useSettingsStore: { getState: () => settingsState },
}));
vi.mock('../../../renderer/stores/sessionStore', () => ({
	useSessionStore: { getState: () => sessionState },
	selectActiveSession: (state: typeof sessionState) => state.activeSession,
}));
vi.mock('../../../renderer/utils/browserTabPersistence', () => ({
	getBrowserTabPartition: (id: string) => `persist:${id}`,
}));
vi.mock('../../../renderer/utils/unifiedTabOrderUtils', () => ({
	insertAfterActiveInUnifiedTabOrder: () => [],
}));

import { openUrl, openInCldexBrowser, openInSystemBrowser } from '../../../renderer/utils/openUrl';

let openExternal: ReturnType<typeof vi.fn>;

/** URL of the browser tab the last setSessions call added, if any. */
function openedCldexUrl(): string | undefined {
	const calls = setSessions.mock.calls;
	const updater = calls[calls.length - 1]?.[0];
	if (!updater) return undefined;
	const [next] = updater([{ id: 'agent-1', browserTabs: [] }]);
	return next.browserTabs[0]?.url;
}

beforeEach(() => {
	vi.clearAllMocks();
	settingsState.useSystemBrowser = false;
	sessionState.activeSession = { id: 'agent-1' };
	openExternal = vi.fn();
	(window as any).cldex = { ...(window as any).cldex, shell: { openExternal } };
});

describe('openUrl - default routing', () => {
	it('opens http(s) in a Cldex tab when the setting says Cldex', () => {
		openUrl('https://example.com');
		expect(openedCldexUrl()).toBe('https://example.com');
		expect(openExternal).not.toHaveBeenCalled();
	});

	it('opens http(s) in the system browser when the setting says system', () => {
		settingsState.useSystemBrowser = true;
		openUrl('https://example.com');
		expect(openExternal).toHaveBeenCalledWith('https://example.com');
		expect(setSessions).not.toHaveBeenCalled();
	});

	it('inverts the setting when the modifier is held', () => {
		settingsState.useSystemBrowser = true;
		openUrl('https://example.com', { ctrlKey: true });
		expect(openedCldexUrl()).toBe('https://example.com');
	});
});

describe('openUrl - routing hints', () => {
	it('cldex+ always opens a Cldex tab, stripped, whatever the setting or modifier', () => {
		settingsState.useSystemBrowser = true;
		openUrl('cldex+http://localhost:8000/x', { ctrlKey: true });
		expect(openedCldexUrl()).toBe('http://localhost:8000/x');
		expect(openExternal).not.toHaveBeenCalled();
	});

	it('system+ always opens the system browser, stripped, whatever the setting or modifier', () => {
		settingsState.useSystemBrowser = false;
		openUrl('system+https://github.com', { ctrlKey: true });
		expect(openExternal).toHaveBeenCalledWith('https://github.com');
		expect(setSessions).not.toHaveBeenCalled();
	});

	it.each(['cldex+file:///tmp/x', 'cldex+javascript:void(0)', 'system+ssh://host'])(
		'opens nothing for %s',
		(url) => {
			openUrl(url);
			expect(openExternal).not.toHaveBeenCalled();
			expect(setSessions).not.toHaveBeenCalled();
		}
	);

	it('falls back to the system browser, stripped, when there is no active agent', () => {
		sessionState.activeSession = null;
		openUrl('cldex+http://localhost:8000/x');
		expect(openExternal).toHaveBeenCalledWith('http://localhost:8000/x');
	});
});

describe('explicit openers strip hints too', () => {
	it('openInSystemBrowser strips a hint and refuses an invalid one', () => {
		openInSystemBrowser('cldex+https://x.com');
		expect(openExternal).toHaveBeenCalledWith('https://x.com');
		openExternal.mockClear();
		openInSystemBrowser('system+ssh://host');
		expect(openExternal).not.toHaveBeenCalled();
	});

	it('openInCldexBrowser strips a hint and refuses an invalid one', () => {
		openInCldexBrowser('system+https://x.com');
		expect(openedCldexUrl()).toBe('https://x.com');
		setSessions.mockClear();
		openInCldexBrowser('cldex+file:///tmp/x');
		expect(setSessions).not.toHaveBeenCalled();
	});
});
