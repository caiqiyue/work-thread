import { createHash } from 'node:crypto';
import type { SshRemoteConfig } from '../../shared/types';
import type {
	RepositoryConfig,
	RepositoryInfo,
	RepositoryRequest,
	RepositoryResult,
	RepositoryTarget,
} from '../../shared/repository';
import { parseRepositoryRemote, validateRepositoryRef } from '../../shared/repository';
import { execGit } from '../utils/remote-git';
import { execFileNoThrow, type ExecResult } from '../utils/execFile';
import { buildSshCommand, execSshCommand } from '../utils/ssh-command-builder';

const CONFIG_KEY = 'cldex.repository';
const MAX_DIFF = 4 * 1024 * 1024;
const locks = new Set<string>();

function validatePaths(paths: string[]): void {
	if (
		!Array.isArray(paths) ||
		!paths.length ||
		paths.length > 300 ||
		paths.some(
			(p) =>
				typeof p !== 'string' ||
				!p ||
				/^[\\/]|^[a-z]:|^-/i.test(p) ||
				/[\x00-\x1f]/.test(p) ||
				p.split(/[\\/]/).some((s) => s === '..' || s.toLowerCase() === '.git')
		)
	)
		throw new Error('Invalid selected paths');
}
function checkConfig(config: RepositoryConfig): RepositoryConfig {
	if (
		!config ||
		!['github', 'gitlab'].includes(config.provider) ||
		!/^[a-zA-Z0-9][a-zA-Z0-9.-]*(?::\d+)?$/.test(config.hostname) ||
		!/^[\w][\w.-]*$/.test(config.remote) ||
		!['confirm', 'auto'].includes(config.deliveryMode)
	)
		throw new Error('Invalid repository configuration');
	validateRepositoryRef(config.targetBranch);
	for (const text of [config.requirements, config.design, config.standards])
		if (typeof text !== 'string' || text.length > 24000)
			throw new Error('Repository context too large');
	return config;
}
function statusChanges(raw: string): RepositoryInfo['changes'] {
	const fields = raw.split('\0');
	const changes: RepositoryInfo['changes'] = [];
	for (let i = 0; i < fields.length; i++) {
		const line = fields[i];
		if (!line) continue;
		changes.push({ status: line.slice(0, 2), path: line.slice(3) });
		if (/[RC]/.test(line.slice(0, 2))) i++;
	}
	return changes;
}

/** CLI and desktop call this implementation. No generic command execution API is exposed. */
export class RepositoryService {
	constructor(
		private readonly getRemote: (id: string) => SshRemoteConfig | undefined = () => undefined
	) {}
	private remote(target: RepositoryTarget): SshRemoteConfig | undefined {
		if (!target.sshRemoteId) return;
		const remote = this.getRemote(target.sshRemoteId);
		if (!remote) throw new Error('SSH connection not found');
		return remote;
	}
	private git(target: RepositoryTarget, args: string[]): Promise<ExecResult> {
		return execGit(
			['--literal-pathspecs', ...args],
			target.cwd,
			this.remote(target),
			target.sshRemoteId ? target.cwd : undefined,
			{ timeout: 60000, env: { GIT_TERMINAL_PROMPT: '0' }, redactCommand: true }
		);
	}
	private async checked(target: RepositoryTarget, args: string[]): Promise<string> {
		const result = await this.git(target, args);
		if (result.exitCode !== 0)
			throw new Error(
				`Git operation failed (${args[0]}). Check repository access, credentials and Git output in your terminal.`
			);
		return result.stdout;
	}
	private async cli(
		target: RepositoryTarget,
		provider: RepositoryConfig['provider'],
		args: string[],
		input?: string
	): Promise<ExecResult> {
		const command = provider === 'github' ? 'gh' : 'glab';
		const remote = this.remote(target);
		if (remote) {
			const built = await buildSshCommand(remote, {
				redactCommand: true,
				command,
				args,
				cwd: target.cwd,
				env: { ...remote.remoteEnv, GH_PROMPT_DISABLED: '1', GIT_TERMINAL_PROMPT: '0' },
			});
			return execSshCommand(remote, built, {
				timeout: 60000,
				...(input !== undefined ? { input } : {}),
			});
		}
		return execFileNoThrow(command, args, target.cwd, {
			timeout: 60000,
			input,
			env: { ...process.env, GH_PROMPT_DISABLED: '1', GIT_TERMINAL_PROMPT: '0' },
		});
	}
	private async config(target: RepositoryTarget): Promise<RepositoryConfig> {
		const saved = await this.git(target, ['config', '--local', '--get', CONFIG_KEY]);
		if (saved.exitCode === 0) return checkConfig(JSON.parse(saved.stdout));
		const remote = await this.git(target, ['remote', 'get-url', 'origin']);
		const parsed = parseRepositoryRemote(remote.stdout.trim());
		return {
			provider: parsed?.provider || 'github',
			remote: 'origin',
			hostname: parsed?.hostname || 'github.com',
			targetBranch: 'main',
			deliveryMode: 'confirm',
			requirements: '',
			design: '',
			standards: '',
		};
	}
	private async head(target: RepositoryTarget): Promise<string> {
		const result = await this.git(target, ['rev-parse', '--verify', 'HEAD']);
		return result.exitCode === 0 ? result.stdout.trim() : '';
	}
	private async snapshot(
		target: RepositoryTarget,
		head: string
	): Promise<{ snapshot: string; changes: RepositoryInfo['changes'] }> {
		const raw = await this.checked(target, [
			'status',
			'--porcelain=v1',
			'-z',
			'--untracked-files=all',
		]);
		const changes = statusChanges(raw);
		const diff = await this.checked(target, [
			'diff',
			'--no-ext-diff',
			'--no-textconv',
			'--binary',
			...(head ? [head] : []),
			'--',
		]);
		const staged = await this.checked(target, [
			'diff',
			'--cached',
			'--no-ext-diff',
			'--no-textconv',
			'--binary',
			'--',
		]);
		const branch = await this.git(target, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
		const hash = createHash('sha256')
			.update(head)
			.update(branch.stdout)
			.update(raw)
			.update(diff)
			.update(staged);
		const untracked = changes.filter((file) => file.status === '??').map((file) => file.path);
		for (let offset = 0; offset < untracked.length; offset += 100) {
			const paths = untracked.slice(offset, offset + 100);
			const content = await this.checked(target, ['hash-object', '--', ...paths]);
			hash.update(JSON.stringify(paths)).update(content);
		}
		return { snapshot: hash.digest('hex'), changes };
	}
	private async inspect(target: RepositoryTarget, root: string): Promise<RepositoryInfo> {
		const config = await this.config(target);
		const head = await this.head(target);
		const branch = await this.git(target, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
		const branchList = await this.checked(target, [
			'for-each-ref',
			'--format=%(refname:short)',
			'refs/heads',
			'refs/remotes',
		]);
		const treeText = await this.checked(target, ['worktree', 'list', '--porcelain', '-z']);
		const worktrees: RepositoryInfo['worktrees'] = [];
		let tree: RepositoryInfo['worktrees'][number] | undefined;
		for (const part of treeText.split('\0')) {
			if (part.startsWith('worktree ')) {
				tree = { path: part.slice(9), head: '', branch: '' };
				worktrees.push(tree);
			} else if (tree && part.startsWith('HEAD ')) tree.head = part.slice(5);
			else if (tree && part.startsWith('branch '))
				tree.branch = part.slice(7).replace(/^refs\/heads\//, '');
			else if (tree && part.startsWith('locked')) tree.locked = true;
		}
		const names = (await this.checked(target, ['remote'])).trim().split(/\r?\n/).filter(Boolean);
		const remotes: RepositoryInfo['remotes'] = [];
		for (const name of names) {
			const url = (await this.checked(target, ['remote', 'get-url', name])).trim();
			// Credential-bearing or unsupported remotes are never returned to renderer/logs.
			remotes.push({ name, url: parseRepositoryRemote(url) ? url : '' });
		}
		return {
			root,
			head,
			branch: branch.exitCode === 0 ? branch.stdout.trim() : '',
			...(await this.snapshot(target, head)),
			branches: branchList.trim().split(/\r?\n/).filter(Boolean),
			worktrees,
			remotes,
			config,
		};
	}
	private async hosted(
		target: RepositoryTarget,
		config: RepositoryConfig,
		endpoint: string,
		body?: Record<string, string>
	): Promise<unknown> {
		const result = await this.cli(
			target,
			config.provider,
			[
				'api',
				'--hostname',
				config.hostname,
				endpoint,
				...(body ? ['--method', 'POST', '--input', '-'] : []),
			],
			body ? JSON.stringify(body) : undefined
		);
		if (result.exitCode !== 0)
			throw new Error(
				`Hosting request failed. Check ${config.provider === 'github' ? 'gh' : 'glab'} installation, login for ${config.hostname}, project permissions and branch availability.`
			);
		return JSON.parse(result.stdout);
	}
	async request(input: RepositoryRequest): Promise<RepositoryResult> {
		let lock: string | undefined;
		try {
			if (
				!input ||
				typeof input.cwd !== 'string' ||
				!input.cwd ||
				input.cwd.length > 4096 ||
				/[\x00-\x1f]/.test(input.cwd)
			)
				throw new Error('Invalid project path');
			if (input.action === 'commit' || input.action === 'working-diff') validatePaths(input.paths);
			this.remote(input);
			const rootResult = await this.git(input, ['rev-parse', '--show-toplevel']);
			if (rootResult.exitCode !== 0)
				return { ok: false, error: '此项目尚未初始化 Git，或当前路径不可访问。' };
			const root = rootResult.stdout.trim();
			const target = { cwd: root, sshRemoteId: input.sshRemoteId };
			if (['configure', 'commit', 'push', 'create-request'].includes(input.action)) {
				lock = `${target.sshRemoteId || 'local'}:${root}`;
				if (locks.has(lock)) {
					lock = undefined;
					throw new Error('Another repository operation is running');
				}
				locks.add(lock);
			}
			if (input.action === 'inspect') return { ok: true, info: await this.inspect(target, root) };
			if (input.action === 'configure') {
				const config = checkConfig(input.config);
				const remote = await this.checked(target, ['remote', 'get-url', config.remote]);
				const parsed = parseRepositoryRemote(remote.trim());
				if (!parsed || parsed.hostname !== config.hostname.split(':')[0])
					throw new Error('Selected remote and hosting hostname do not match');
				await this.checked(target, ['config', '--local', CONFIG_KEY, JSON.stringify(config)]);
				return { ok: true, message: '仓库设置已保存。', info: await this.inspect(target, root) };
			}
			const config = await this.config(target);
			if (input.action === 'working-diff') {
				const head = await this.head(target),
					snapshot = await this.snapshot(target, head);
				if (snapshot.snapshot !== input.expectedSnapshot)
					throw new Error('项目改动已变化，请刷新后重试。');
				let diff = await this.checked(target, [
					'diff',
					'--no-ext-diff',
					'--no-textconv',
					'--find-renames',
					...(head ? [head] : []),
					'--',
					...input.paths,
				]);
				for (const path of input.paths.filter((p) =>
					snapshot.changes.some((c) => c.path === p && c.status === '??')
				)) {
					const result = await this.git(target, [
						'diff',
						'--no-index',
						'--no-ext-diff',
						'--no-textconv',
						'--',
						'/dev/null',
						path,
					]);
					if (result.exitCode !== 0 && result.exitCode !== 1)
						throw new Error('Cannot read selected new file');
					diff += result.stdout;
				}
				if (Buffer.byteLength(diff) > MAX_DIFF) throw new Error('Selected diff exceeds 4 MiB');
				return { ok: true, diff, baseSha: head, headSha: head };
			}
			if (input.action === 'test') {
				const auth = await this.cli(target, config.provider, [
					'auth',
					'status',
					'--hostname',
					config.hostname,
				]);
				if (auth.exitCode !== 0)
					return {
						ok: false,
						error: `请在${target.sshRemoteId ? '服务器' : '本机'}安装并登录 ${config.provider === 'github' ? 'gh' : 'glab'}，目标主机为 ${config.hostname}。`,
					};
				await this.hosted(target, config, 'user');
				return {
					ok: true,
					message: '平台登录与 API 访问测试成功。Git push 使用仓库所在机器的 Git 凭据。',
				};
			}
			if (input.action === 'compare') {
				const base = validateRepositoryRef(input.base),
					head = validateRepositoryRef(input.head);
				const baseSha = (
					await this.checked(target, ['rev-parse', '--verify', `${base}^{commit}`])
				).trim();
				const headSha = (
					await this.checked(target, ['rev-parse', '--verify', `${head}^{commit}`])
				).trim();
				const ancestor = (await this.checked(target, ['merge-base', baseSha, headSha])).trim();
				const diff = await this.checked(target, [
					'diff',
					'--no-ext-diff',
					'--no-textconv',
					'--find-renames',
					ancestor,
					headSha,
					'--',
				]);
				if (Buffer.byteLength(diff) > MAX_DIFF)
					throw new Error('Diff exceeds 4 MiB. Compare a smaller branch change.');
				return { ok: true, diff, baseSha: ancestor, headSha };
			}
			if (input.action === 'commit') {
				if (
					typeof input.message !== 'string' ||
					!input.message.trim() ||
					input.message.length > 16000
				)
					throw new Error('Commit message is required');
				const head = await this.head(target);
				const snap = await this.snapshot(target, head);
				if (head !== input.expectedHead || snap.snapshot !== input.expectedSnapshot)
					throw new Error('项目改动已变化，请刷新并重新核对提交文件。');
				if (input.paths.some((p) => !snap.changes.some((f) => f.path === p)))
					throw new Error('Selected file is not changed');
				const staged = (await this.checked(target, ['diff', '--cached', '--name-only', '-z', '--']))
					.split('\0')
					.filter(Boolean);
				if (staged.some((p) => !input.paths.includes(p)))
					throw new Error('暂存区包含其他文件，请先处理已有暂存内容。');
				await this.checked(target, ['add', '--', ...input.paths]);
				await this.checked(target, [
					'commit',
					'--only',
					'-m',
					input.message.trim(),
					'--',
					...input.paths,
				]);
				return { ok: true, commitHash: await this.head(target), message: '所选文件已提交。' };
			}
			if (input.action === 'push') {
				const head = await this.head(target);
				if (!head || head !== input.expectedHead)
					throw new Error('HEAD changed. Refresh before pushing.');
				const branch = (
					await this.checked(target, ['symbolic-ref', '--quiet', '--short', 'HEAD'])
				).trim();
				validateRepositoryRef(branch);
				if (branch !== input.expectedBranch)
					throw new Error('Branch changed. Refresh before pushing.');
				await this.checked(target, [
					'push',
					'--set-upstream',
					config.remote,
					`HEAD:refs/heads/${branch}`,
				]);
				return { ok: true, message: '当前分支已推送。', commitHash: head };
			}
			const remoteUrl = await this.checked(target, ['remote', 'get-url', config.remote]);
			const parsed = parseRepositoryRemote(remoteUrl.trim());
			if (!parsed || parsed.hostname !== config.hostname.split(':')[0])
				throw new Error('Hosting remote does not match configured hostname');
			const project =
				config.provider === 'github'
					? `repos/${parsed.project}`
					: `projects/${encodeURIComponent(parsed.project)}`;
			const collection = config.provider === 'github' ? 'pulls' : 'merge_requests';
			if (input.action === 'requests') {
				const raw = await this.hosted(
					target,
					config,
					`${project}/${collection}?state=${config.provider === 'github' ? 'open' : 'opened'}&per_page=100`
				);
				if (!Array.isArray(raw)) throw new Error('Unexpected hosting response');
				return {
					ok: true,
					requests: raw.map((r) => ({
						id: r.number ?? r.iid,
						title: r.title,
						url: r.html_url ?? r.web_url,
						sourceBranch: r.head?.ref ?? r.source_branch,
						targetBranch: r.base?.ref ?? r.target_branch,
					})),
				};
			}
			if (input.action === 'create-request') {
				const source = validateRepositoryRef(input.source),
					targetBranch = validateRepositoryRef(input.target);
				if (
					source === targetBranch ||
					!input.title?.trim() ||
					input.title.length > 250 ||
					typeof input.body !== 'string' ||
					input.body.length > 48000
				)
					throw new Error('Invalid pull/merge request');
				if ((await this.head(target)) !== input.expectedHead)
					throw new Error('HEAD changed. Refresh before creating request.');
				const remoteHead = await this.checked(target, [
					'ls-remote',
					'--heads',
					config.remote,
					`refs/heads/${source}`,
				]);
				if (remoteHead.split(/\s/)[0] !== input.expectedHead)
					throw new Error('请先推送源分支，再创建 PR/MR。');
				const raw = (await this.hosted(
					target,
					config,
					`${project}/${collection}`,
					config.provider === 'github'
						? { head: source, base: targetBranch, title: input.title, body: input.body }
						: {
								source_branch: source,
								target_branch: targetBranch,
								title: input.title,
								description: input.body,
							}
				)) as Record<string, string>;
				return { ok: true, url: raw.html_url ?? raw.web_url, message: 'PR/MR 已创建。' };
			}
			if (input.action === 'request-diff') {
				if (!Number.isSafeInteger(input.id) || input.id < 1) throw new Error('Invalid request id');
				const raw = (await this.hosted(target, config, `${project}/${collection}/${input.id}`)) as {
					base?: { sha: string };
					head?: { sha: string };
					diff_refs?: { base_sha: string; head_sha: string };
				};
				const baseSha = raw.base?.sha ?? raw.diff_refs?.base_sha,
					headSha = raw.head?.sha ?? raw.diff_refs?.head_sha;
				if (
					!baseSha ||
					!headSha ||
					!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(baseSha) ||
					!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(headSha)
				)
					throw new Error('Merge request revision is not ready');
				// Fetch explicitly into object storage, without changing any branch or worktree.
				await this.checked(target, ['fetch', '--no-tags', config.remote, baseSha, headSha]);
				const ancestor = (await this.checked(target, ['merge-base', baseSha, headSha])).trim();
				const diff = await this.checked(target, [
					'diff',
					'--no-ext-diff',
					'--no-textconv',
					'--find-renames',
					ancestor,
					headSha,
					'--',
				]);
				if (Buffer.byteLength(diff) > MAX_DIFF) throw new Error('Diff exceeds 4 MiB');
				return { ok: true, diff, baseSha: ancestor, headSha };
			}
			return { ok: false, error: 'Unknown repository action' };
		} catch (error) {
			return {
				ok: false,
				error: error instanceof Error ? error.message : 'Repository operation failed',
			};
		} finally {
			if (lock) locks.delete(lock);
		}
	}
}
