/**
 * Window icon for Windows and Linux.
 *
 * Windows development runs use Electron's executable, so set the project's
 * `.ico` explicitly. Packaged Windows builds can use the executable's embedded
 * icon when no external asset is present. macOS uses the bundle's `.icns`.
 * Linux ELF binaries carry no icon, so unless the window sets one
 * the desktop can only find it by matching the window to an installed
 * `.desktop` entry. An AppImage has no installed entry at all, and a deb/rpm
 * only matches when `desktopName` lines up with `StartupWMClass` (see
 * `desktopName` + `build.linux.syncDesktopName` in package.json). Without this
 * the window and its taskbar entry draw the generic Electron/gear icon.
 *
 * - Packaged: `build/icon.png` ships via `linux.extraResources` as
 *   `<resources>/icon.png`.
 * - Dev: the repo's `build/icon.png` or `build/icon.ico` (this file compiles to
 *   `dist/main/app-lifecycle/app-icon.js`).
 */

import * as fs from 'fs';
import * as path from 'path';
import { isLinux, isWindows } from '../../shared/platformDetection';

/** Absolute window icon path, or undefined for bundle defaults / missing assets. */
export function resolveWindowIconPath(): string | undefined {
	if (!isLinux() && !isWindows()) return undefined;
	const filename = isWindows() ? 'icon.ico' : 'icon.png';
	const candidates: string[] = [];
	if (typeof process.resourcesPath === 'string' && process.resourcesPath.length > 0) {
		candidates.push(path.join(process.resourcesPath, filename));
	}
	candidates.push(path.resolve(__dirname, '..', '..', '..', 'build', filename));
	return candidates.find((candidate) => fs.existsSync(candidate));
}
