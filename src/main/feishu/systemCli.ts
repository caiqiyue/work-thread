import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// Resolve the official npm package's native binary, never a shell shim or a
// project-local executable. It will receive the application secret on stdin.
export function systemCliRoots(
	platform = process.platform,
	env = process.env,
	home = os.homedir()
) {
	if (platform === 'win32')
		return [
			env.APPDATA && path.join(env.APPDATA, 'npm', 'node_modules'),
			env.ProgramFiles && path.join(env.ProgramFiles, 'nodejs', 'node_modules'),
		].filter((dir): dir is string => !!dir && path.isAbsolute(dir));
	return [
		'/opt/homebrew/lib/node_modules',
		'/usr/local/lib/node_modules',
		'/usr/lib/node_modules',
		path.join(home, '.npm-global/lib/node_modules'),
		path.join(home, '.local/lib/node_modules'),
	];
}
export function findSystemCli(roots = systemCliRoots(), platform = process.platform) {
	for (const root of roots) {
		const dir = path.join(root, '@larksuite', 'cli');
		const file = path.join(dir, 'bin', platform === 'win32' ? 'lark-cli.exe' : 'lark-cli');
		try {
			if (!fs.existsSync(file)) continue;
			const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
			if (pkg.name !== '@larksuite/cli' || !fs.statSync(file).isFile()) continue;
			fs.accessSync(file, fs.constants.X_OK);
			return file;
		} catch {
			continue;
		}
	}
}
