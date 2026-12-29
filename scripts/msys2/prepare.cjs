// The same pinned runtime is used for development, NSIS and portable builds.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { zstdDecompressSync } = require('node:zlib');
const tar = require('tar');
const packages = require('./packages.json');
const root = path.resolve(__dirname, '../..');
const cache = path.join(root, 'node_modules/.cache/cldex-msys2');
const runtime = path.join(root, '.cldex-msys2/runtime');
const hash = (data) => createHash('sha256').update(data).digest('hex');
const required = [
	'script.exe',
	'tmux.exe',
	'bash.exe',
	'sh.exe',
	'msys-2.0.dll',
	'msys-z.dll',
	'msys-zstd-1.dll',
	'msys-intl-8.dll',
	'msys-iconv-2.dll',
	'msys-ncursesw6.dll',
	'msys-event_core-2-1-7.dll',
].map((n) => 'usr/bin/' + n);
required.push(
	'usr/share/terminfo/78/xterm-256color',
	'usr/share/terminfo/73/screen-256color',
	'usr/share/doc/Cygwin/COPYING'
);

async function archive({ file, sha256 }) {
	const dest = path.join(cache, file);
	let data = await fs.readFile(dest).catch(() => null);
	if (data && hash(data) === sha256) return data;
	const response = await fetch('https://repo.msys2.org/msys/x86_64/' + file, {
		signal: AbortSignal.timeout(90000),
	});
	if (!response.ok) throw new Error(file + ' HTTP ' + response.status);
	data = Buffer.from(await response.arrayBuffer());
	if (hash(data) !== sha256) throw new Error('MSYS2 checksum mismatch: ' + file);
	await fs.writeFile(dest, data);
	return data;
}

async function prepare() {
	if (!zstdDecompressSync) throw new Error('Building MSYS2 requires Node.js 22.15+ or 24.');
	await fs.mkdir(cache, { recursive: true });
	const stamp = hash(JSON.stringify(packages) + (await fs.readFile(__filename, 'utf8')));
	const check = (dir) => Promise.all(required.map((file) => fs.access(path.join(dir, file))));
	if (
		(await fs.readFile(path.join(runtime, '.stamp'), 'utf8').catch(() => null)) === stamp &&
		(await check(runtime).catch(() => false))
	)
		return;
	const stage = runtime + '.' + process.pid;
	await fs.mkdir(stage, { recursive: true });
	try {
		for (const pkg of Object.values(packages)) {
			const data = await archive(pkg);
			await tar.x({
				input: zstdDecompressSync(data),
				cwd: stage,
				strict: true,
				filter: (file, entry) =>
					entry.type === 'File' &&
					(!pkg.file.startsWith('util-linux-') ||
						!file.startsWith('usr/bin/') ||
						file === 'usr/bin/script.exe') &&
					/^usr\/(bin\/[^/]+\.(exe|dll)|share\/(licenses|doc|terminfo)\/.+)$/.test(file),
			});
		}
		await check(stage);
		await fs.copyFile(path.join(__dirname, 'packages.json'), path.join(stage, 'SOURCES.json'));
		await fs.writeFile(path.join(stage, '.stamp'), stamp);
		await fs.rm(runtime, { recursive: true, force: true });
		await fs.rename(stage, runtime);
	} finally {
		await fs.rm(stage, { recursive: true, force: true });
	}
}
module.exports = async (context) => {
	if (context.electronPlatformName === 'win32') await prepare();
};
if (require.main === module && (process.platform === 'win32' || process.argv.includes('--force')))
	prepare().catch((error) => {
		console.error(error);
		process.exitCode = 1;
	});
