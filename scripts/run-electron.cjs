// Keep the stock Electron installation intact. The Dock reads bundle metadata
// before the main process starts and again after its runtime overrides disappear.
if (process.platform !== 'darwin' || process.env.ELECTRON_OVERRIDE_DIST_PATH) {
	require('electron/cli.js');
} else {
	const fs = require('node:fs');
	const path = require('node:path');
	const { execFileSync, spawn } = require('node:child_process');
	const source = path.resolve(require('electron'), '../../..');
	const icon = path.resolve(__dirname, '../build/icon.icns');
	const cache = path.resolve(__dirname, '../node_modules/.cache/cldex-mac');
	const bundle = path.join(cache, 'cldex.app');
	const contents = path.join(bundle, 'Contents');
	const binary = path.join(contents, 'MacOS/Electron');
	const stamp = path.join(cache, 'version');
	const version = [
		require('electron/package.json').version,
		fs.statSync(icon).mtimeMs,
		fs.statSync(__filename).mtimeMs,
	].join(':');

	if (
		!fs.existsSync(binary) ||
		!fs.existsSync(stamp) ||
		fs.readFileSync(stamp, 'utf8') !== version
	) {
		fs.mkdirSync(cache, { recursive: true });
		fs.rmSync(stamp, { force: true });
		fs.rmSync(bundle, { recursive: true, force: true });
		execFileSync('/usr/bin/ditto', [source, bundle]);
		fs.copyFileSync(icon, path.join(contents, 'Resources/electron.icns'));
		for (const [key, value] of Object.entries({
			CFBundleName: 'cldex',
			CFBundleDisplayName: 'cldex',
			CFBundleIdentifier: 'com.work-thread.cldex.dev',
		})) {
			execFileSync('/usr/bin/plutil', [
				'-replace',
				key,
				'-string',
				value,
				path.join(contents, 'Info.plist'),
			]);
		}
		execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', bundle]);
		fs.writeFileSync(stamp, version);
	}

	const child = spawn(binary, process.argv.slice(2), { stdio: 'inherit' });
	for (const signal of ['SIGINT', 'SIGTERM', 'SIGUSR2']) {
		process.once(signal, () => child.kill(signal));
	}
	child.once('close', (code) => {
		process.exitCode = code ?? 1;
	});
}
