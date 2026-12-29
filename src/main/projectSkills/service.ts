import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
	skillDirs,
	type SkillRequest,
	type SkillResult,
	type SkillCandidate,
} from '../../shared/projectSkills';
import { skillManifest } from './manifest';

const exec = promisify(execFile);
const MAX = 16 * 1024 * 1024;
const errors = new Set([
	'source',
	'project',
	'clone',
	'changed',
	'unsafe',
	'conflict',
	'ignored',
	'empty',
	'invalid',
	'required',
	'claudeOnly',
	'name',
	'description',
	'limit',
	'missing',
	'provider',
]);
function reason(e: unknown) {
	return e instanceof Error && errors.has(e.message) ? e.message : 'failure';
}
function sourceName(value: string) {
	if (typeof value !== 'string' || value.length > 2048 || /[\s\\?#\x00-\x1f]/.test(value))
		throw Error('source');
	if (!/^git@[\w.-]+:[\w./-]+$/.test(value)) {
		let url: URL;
		try {
			url = new URL(value);
		} catch {
			throw Error('source');
		}
		if (
			!/^(https?|ssh):\/\//.test(value) ||
			!url.hostname ||
			url.password ||
			(url.username && !(url.protocol === 'ssh:' && url.username === 'git'))
		)
			throw Error('source');
	}
	return value
		.replace(/\/$/, '')
		.split(/[/:]/)
		.pop()!
		.replace(/\.git$/, '');
}
async function git(cwd: string, ...args: string[]) {
	const env = {
		...process.env,
		GIT_TERMINAL_PROMPT: '0',
		GIT_ALLOW_PROTOCOL: 'https:http:ssh',
		GIT_SSH_COMMAND: 'ssh -o BatchMode=yes',
	};
	for (const key of [
		'GIT_DIR',
		'GIT_WORK_TREE',
		'GIT_INDEX_FILE',
		'GIT_COMMON_DIR',
		'GIT_OBJECT_DIRECTORY',
	])
		Reflect.deleteProperty(env, key);
	const { stdout } = await exec(
		'git',
		['-c', 'core.hooksPath=' + os.devNull, '-c', 'core.fsmonitor=false', ...args],
		{ cwd, env, encoding: 'buffer', timeout: 45000, maxBuffer: MAX, windowsHide: true }
	);
	return stdout;
}
async function projectRoot(project: string) {
	if (typeof project !== 'string' || /[\0\r\n]/.test(project)) throw Error('project');
	if (project.startsWith('~/')) project = path.join(os.homedir(), project.slice(2));
	if (!path.isAbsolute(project)) throw Error('project');
	const cwd = await fs.realpath(project);
	const home = await fs.realpath(os.homedir());
	if (
		cwd === home ||
		cwd === path.parse(cwd).root ||
		cwd === path.join(home, '.claude') ||
		cwd === path.join(home, '.agents')
	)
		throw Error('project');
	if ((await git(cwd, 'rev-parse', '--is-inside-work-tree')).toString().trim() !== 'true')
		throw Error('project');
	return cwd;
}
async function stat(file: string) {
	return fs.lstat(file).catch((e) => {
		if (e.code === 'ENOENT') return undefined;
		throw e;
	});
}
interface Entry {
	file: string;
	oid: string;
	mode: string;
	size: number;
}
function filesFor(tree: Entry[], manifest: string) {
	const prefix = manifest.slice(0, -'SKILL.md'.length);
	const files = tree.filter(
		(e) =>
			e.file.startsWith(prefix) &&
			!['.gitignore', '.gitattributes'].includes(path.posix.basename(e.file))
	);
	if (files.length > 500 || files.reduce((sum, f) => sum + f.size, 0) > MAX) throw Error('limit');
	for (const f of files) {
		if (
			!/^100(644|755)$/.test(f.mode) ||
			f.file
				.split('/')
				.some(
					(part) =>
						!part ||
						/^\.{1,2}$|^\.git$|^\.gitmodules$|^\.gitignore$|[. ]$|[\\:*?"<>|\x00-\x1f]/i.test(part)
				)
		)
			throw Error('unsafe');
	}
	return files.map((e) => ({ ...e, file: e.file.slice(prefix.length) }));
}
async function checkedFolder(cwd: string, dir: string) {
	let folder = cwd;
	for (const segment of dir.split('/')) {
		folder = path.join(folder, segment);
		const s = await stat(folder);
		if (s && (!s.isDirectory() || s.isSymbolicLink() || (await stat(path.join(folder, '.git')))))
			throw Error('unsafe');
	}
	return folder;
}
async function listSkills(cwd: string, dir: string) {
	const folder = await checkedFolder(cwd, dir);
	if (!(await stat(folder))) return [];
	const entries = await fs.readdir(folder, { withFileTypes: true });
	const existing: string[] = [];
	for (const e of entries) {
		if (e.isDirectory() && (await stat(path.join(folder, e.name, 'SKILL.md')))?.isFile())
			existing.push(e.name);
	}
	return existing.sort();
}
async function checkTarget(cwd: string, dir: string, name: string) {
	const dest = dir + '/' + name;
	await checkedFolder(cwd, dir);
	if ((await stat(path.join(cwd, dest))) || (await git(cwd, 'ls-files', '--', dest)).length)
		throw Error('conflict');
	return dest;
}
async function install(
	cwd: string,
	dir: string,
	skill: SkillCandidate,
	files: Entry[],
	repo: string
) {
	const dest = await checkTarget(cwd, dir, skill.name);
	const prefix = (await git(cwd, 'rev-parse', '--show-prefix')).toString().trimEnd();
	const exclude = path.resolve(
		cwd,
		(await git(cwd, 'rev-parse', '--git-path', 'info/exclude')).toString().trimEnd()
	);
	if (
		(await stat(exclude))?.isSymbolicLink() ||
		(await stat(path.dirname(exclude)))?.isSymbolicLink()
	)
		throw Error('unsafe');
	const pattern = '/' + (prefix + dest).replace(/[\\*?\[\]]/g, '\\$&') + '/';
	await fs.mkdir(path.dirname(exclude), { recursive: true });
	if (
		!(await stat(exclude)) ||
		!(await fs.readFile(exclude, 'utf8')).split(/\r?\n/).includes(pattern)
	) {
		await fs.appendFile(exclude, '\n' + pattern + '\n');
	}
	// Check precedence against the project's own .gitignore before writing any content.
	try {
		await git(cwd, 'check-ignore', '-q', '--', dest + '/SKILL.md');
	} catch {
		throw Error('ignored');
	}
	await fs.mkdir(path.join(cwd, dir), { recursive: true });
	await checkTarget(cwd, dir, skill.name);
	const target = path.join(cwd, dest);
	await fs.mkdir(target);
	try {
		for (const f of files.sort(
			(a, b) => Number(a.file === 'SKILL.md') - Number(b.file === 'SKILL.md')
		)) {
			const file = path.join(target, f.file);
			await fs.mkdir(path.dirname(file), { recursive: true });
			await fs.writeFile(file, await git(repo, 'cat-file', 'blob', f.oid), {
				flag: 'wx',
				mode: f.mode === '100755' ? 0o755 : 0o644,
			});
		}
		if ((await git(cwd, 'ls-files', '--others', '--exclude-standard', '--', dest)).length)
			throw Error('ignored');
	} catch (e) {
		await fs.rm(target, { recursive: true, force: true });
		throw e;
	}
	return dest;
}
export async function projectSkills(input: SkillRequest): Promise<SkillResult> {
	let tmp: string | undefined;
	try {
		const { source, project, provider } = input;
		if (provider !== 'codex' && provider !== 'claude-code') throw Error('provider');
		const fallback = input.list ? '' : sourceName(source);
		const cwd = await projectRoot(project).catch(() => {
			throw Error('project');
		});
		if (input.list) return { existing: await listSkills(cwd, skillDirs[provider]) };
		tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cldex-skills-'));
		const repo = path.join(tmp, 'source');
		// Never check out the supplied repository. Read only regular Git blobs.
		await git(
			tmp,
			'clone',
			'--depth=1',
			'--single-branch',
			'--no-tags',
			'--no-checkout',
			'--',
			source,
			repo
		).catch(() => {
			throw Error('clone');
		});
		const commit = (await git(repo, 'rev-parse', 'HEAD')).toString().trim();
		if (input.install && input.install.commit !== commit) throw Error('changed');
		const tree: Entry[] = (await git(repo, 'ls-tree', '-rlz', 'HEAD'))
			.toString()
			.split('\0')
			.filter(Boolean)
			.map((row) => {
				const [info, ...parts] = row.split('\t');
				const [mode, , oid, size] = info.split(/ +/);
				return { file: parts.join('\t'), mode, oid, size: Number(size) };
			});
		const manifests = tree.filter((e) => path.posix.basename(e.file) === 'SKILL.md');
		if (!manifests.length) throw Error('missing');
		if (manifests.length > 100) throw Error('limit');
		const candidates: SkillCandidate[] = [];
		for (const entry of manifests) {
			const file = entry.file;
			if (input.install && input.install.file !== file) continue;
			const name = file === 'SKILL.md' ? fallback : path.posix.basename(path.posix.dirname(file));
			try {
				if (entry.size > 256 * 1024) throw Error('limit');
				if (
					manifests.some((m) => m !== entry && m.file.startsWith(file.slice(0, -'SKILL.md'.length)))
				)
					throw Error('unsafe');
				const files = filesFor(tree, file);
				const data = skillManifest(
					(await git(repo, 'cat-file', 'blob', entry.oid)).toString(),
					provider,
					name
				);
				const item = { file, ...data };
				await checkTarget(cwd, skillDirs[provider], data.name);
				if (input.install)
					return { installed: await install(cwd, skillDirs[provider], item, files, repo) };
				candidates.push(item);
			} catch (e) {
				if (input.install) throw e;
				candidates.push({ file, name, description: '', issue: reason(e) });
			}
		}
		if (input.install) throw Error('changed');
		return { commit, candidates };
	} catch (e) {
		return { error: reason(e) };
	} finally {
		if (tmp) await fs.rm(tmp, { recursive: true, force: true });
	}
}
