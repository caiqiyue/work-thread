/**
 * Tests for the platform window icon resolver.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as path from 'path';

const { mockIsLinux, mockIsWindows, mockExistsSync } = vi.hoisted(() => ({
	mockIsLinux: vi.fn(() => true),
	mockIsWindows: vi.fn(() => false),
	mockExistsSync: vi.fn((_p: string) => false),
}));

vi.mock('../../../shared/platformDetection', () => ({
	isLinux: mockIsLinux,
	isWindows: mockIsWindows,
}));

vi.mock('fs', async (importOriginal) => {
	const actual = await importOriginal<typeof import('fs')>();
	return { ...actual, existsSync: mockExistsSync };
});

import { resolveWindowIconPath } from '../../../main/app-lifecycle/app-icon';

const DEV_ICON = path.resolve(__dirname, '..', '..', '..', '..', 'build', 'icon.png');

describe('app-lifecycle/app-icon', () => {
	const originalResourcesPath = process.resourcesPath;

	beforeEach(() => {
		mockIsLinux.mockReturnValue(true);
		mockIsWindows.mockReturnValue(false);
		mockExistsSync.mockReset();
		mockExistsSync.mockReturnValue(false);
		Object.defineProperty(process, 'resourcesPath', {
			value: '/opt/Cldex/resources',
			configurable: true,
			writable: true,
		});
	});

	afterEach(() => {
		Object.defineProperty(process, 'resourcesPath', {
			value: originalResourcesPath,
			configurable: true,
			writable: true,
		});
	});

	it('uses bundle defaults on macOS without touching the disk', () => {
		mockIsLinux.mockReturnValue(false);
		expect(resolveWindowIconPath()).toBeUndefined();
		expect(mockExistsSync).not.toHaveBeenCalled();
	});

	it('prefers the packaged icon in resources', () => {
		const packaged = path.join('/opt/Cldex/resources', 'icon.png');
		mockExistsSync.mockImplementation((p: string) => p === packaged || p === DEV_ICON);
		expect(resolveWindowIconPath()).toBe(packaged);
	});

	it('falls back to the repo build/icon.png in dev', () => {
		mockExistsSync.mockImplementation((p: string) => p === DEV_ICON);
		expect(resolveWindowIconPath()).toBe(DEV_ICON);
	});

	it('skips the resources candidate when resourcesPath is unset', () => {
		Object.defineProperty(process, 'resourcesPath', {
			value: undefined,
			configurable: true,
			writable: true,
		});
		mockExistsSync.mockImplementation((p: string) => p === DEV_ICON);
		expect(resolveWindowIconPath()).toBe(DEV_ICON);
		expect(mockExistsSync).toHaveBeenCalledTimes(1);
	});

	it('returns undefined when no icon exists', () => {
		expect(resolveWindowIconPath()).toBeUndefined();
	});

	it('loads the project ICO for Windows development', () => {
		mockIsLinux.mockReturnValue(false);
		mockIsWindows.mockReturnValue(true);
		const ico = path.join(path.dirname(DEV_ICON), 'icon.ico');
		mockExistsSync.mockImplementation((p: string) => p === ico || p === DEV_ICON);
		expect(resolveWindowIconPath()).toBe(ico);
	});

	it('prefers a bundled Windows ICO when provided', () => {
		mockIsLinux.mockReturnValue(false);
		mockIsWindows.mockReturnValue(true);
		const ico = path.join('/opt/Cldex/resources', 'icon.ico');
		mockExistsSync.mockReturnValue(true);
		expect(resolveWindowIconPath()).toBe(ico);
	});

	it('leaves the packaged Windows executable icon as fallback', () => {
		mockIsLinux.mockReturnValue(false);
		mockIsWindows.mockReturnValue(true);
		expect(resolveWindowIconPath()).toBeUndefined();
	});
});
