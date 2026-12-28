import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { RepositoryService } from '../../main/repository/service';

// Real Git commands in an isolated temporary repository, with hosting calls intercepted.
const hosting = vi.hoisted(() => vi.fn());
vi.mock('../../main/utils/execFile', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../../main/utils/execFile')>();
	return {
		...actual,
		execFileNoThrow: (...args: Parameters<typeof actual.execFileNoThrow>) =>
			args[0] === 'gh' || args[0] === 'glab' ? hosting(...args) : actual.execFileNoThrow(...args),
	};
});

describe('repository real Git workflow', () => {
	let cwd: string;
	const service = new RepositoryService();
	function git(...args: string[]) {
		const result = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });
		if (result.status !== 0) throw new Error(result.stderr);
		return result.stdout.trim();
	}
	beforeEach(() => {
		cwd = mkdtempSync(join(tmpdir(), 'cldex-repository-'));
		git('init', '-b', 'main');
		git('config', 'user.email', 'fixture@example.invalid');
		git('config', 'user.name', 'Fixture');
		git('config', 'core.autocrlf', 'false');
		writeFileSync(join(cwd, 'one.ts'), 'old\n');
		writeFileSync(join(cwd, 'two.ts'), 'keep\n');
		git('add', '.');
		git('commit', '-m', 'initial');
		git('remote', 'add', 'origin', 'https://github.com/fixture/project.git');
		hosting.mockReset();
	});
	afterEach(() => rmSync(cwd, { recursive: true, force: true }));
	it('inspects branches/worktrees and includes tracked and UTF-8 untracked changes', async () => {
		writeFileSync(join(cwd, 'one.ts'), 'new\n');
		writeFileSync(join(cwd, '文档.md'), '# fixture\n');
		const result = await service.request({ action: 'inspect', cwd });
		expect(result.ok, result.error).toBe(true);
		expect(result.info?.branch).toBe('main');
		expect(result.info?.worktrees).toHaveLength(1);
		expect(result.info?.changes.map((f) => f.path)).toContain('文档.md');
		const diff = await service.request({
			action: 'working-diff',
			cwd,
			paths: ['one.ts', '文档.md'],
			expectedSnapshot: result.info!.snapshot,
		});
		expect(diff.ok, diff.error).toBe(true);
		expect(diff.diff).toContain('+new');
		expect(diff.diff).toContain('+# fixture');
	});
	it('commits only explicitly selected files and retains other changes', async () => {
		writeFileSync(join(cwd, 'one.ts'), 'new\n');
		writeFileSync(join(cwd, 'two.ts'), 'unrelated\n');
		const { info } = await service.request({ action: 'inspect', cwd });
		const result = await service.request({
			action: 'commit',
			cwd,
			paths: ['one.ts'],
			message: 'fix: one',
			expectedHead: info!.head,
			expectedSnapshot: info!.snapshot,
		});
		expect(result.ok, result.error).toBe(true);
		expect(git('show', '--format=', '--name-only', 'HEAD')).toBe('one.ts');
		expect(git('status', '--porcelain')).toContain('two.ts');
	});
	it('rejects stale content, including new file edits, and unrelated staged files', async () => {
		writeFileSync(join(cwd, 'new.ts'), 'first\n');
		const { info } = await service.request({ action: 'inspect', cwd });
		writeFileSync(join(cwd, 'new.ts'), 'second\n');
		const stale = await service.request({
			action: 'commit',
			cwd,
			paths: ['new.ts'],
			message: 'test',
			expectedHead: info!.head,
			expectedSnapshot: info!.snapshot,
		});
		expect(stale.ok).toBe(false);
		writeFileSync(join(cwd, 'two.ts'), 'staged\n');
		git('add', 'two.ts');
		const fresh = await service.request({ action: 'inspect', cwd });
		const staged = await service.request({
			action: 'commit',
			cwd,
			paths: ['new.ts'],
			message: 'test',
			expectedHead: fresh.info!.head,
			expectedSnapshot: fresh.info!.snapshot,
		});
		expect(staged.ok).toBe(false);
		expect(git('log', '--format=%s', '-1')).toBe('initial');
	});
	it('treats wildcard filenames literally and blocks pathspec magic', async () => {
		writeFileSync(join(cwd, 'one.ts'), 'new\n');
		const { info } = await service.request({ action: 'inspect', cwd });
		const result = await service.request({
			action: 'commit',
			cwd,
			paths: [':(glob)**'],
			message: 'test',
			expectedHead: info!.head,
			expectedSnapshot: info!.snapshot,
		});
		expect(result.ok).toBe(false);
		expect(git('log', '--format=%s', '-1')).toBe('initial');
	});
	it('compares immutable branch revisions without switching the working branch', async () => {
		git('switch', '-c', 'feature');
		writeFileSync(join(cwd, 'one.ts'), 'feature\n');
		git('commit', '-am', 'feature');
		git('switch', 'main');
		const result = await service.request({ action: 'compare', cwd, base: 'main', head: 'feature' });
		expect(result.ok, result.error).toBe(true);
		expect(result.diff).toContain('+feature');
		expect(result.headSha).toBe(git('rev-parse', 'feature'));
		expect(git('branch', '--show-current')).toBe('main');
	});
	it('saves local hosting settings without tracking them and scopes the API project', async () => {
		const config = {
			provider: 'gitlab' as const,
			remote: 'origin',
			hostname: 'gitlab.example.invalid',
			targetBranch: 'main',
			deliveryMode: 'confirm' as const,
			requirements: 'fixture',
			design: '',
			standards: '',
		};
		git('remote', 'set-url', 'origin', 'git@gitlab.example.invalid:team/sub/project.git');
		expect((await service.request({ action: 'configure', cwd, config })).ok).toBe(true);
		expect(git('status', '--porcelain')).toBe('');
		hosting.mockResolvedValue({
			exitCode: 0,
			stdout: JSON.stringify([
				{
					iid: 7,
					title: 'Fixture',
					source_branch: 'feature',
					target_branch: 'main',
					web_url: 'https://gitlab.example.invalid/team/sub/project/-/merge_requests/7',
				},
			]),
			stderr: '',
		});
		const listed = await service.request({ action: 'requests', cwd });
		expect(listed.ok, listed.error).toBe(true);
		expect(listed.requests?.[0].id).toBe(7);
		expect(hosting.mock.calls[0][1]).toContain(
			'projects/team%2Fsub%2Fproject/merge_requests?state=opened&per_page=100'
		);
	});
	it('rejects stale push and unpushed requests without invoking a remote write', async () => {
		expect(
			(
				await service.request({
					action: 'push',
					cwd,
					expectedHead: 'stale',
					expectedBranch: 'main',
				})
			).ok
		).toBe(false);
		expect(
			(
				await service.request({
					action: 'create-request',
					cwd,
					source: 'feature',
					target: 'main',
					title: 'fixture',
					body: '',
					expectedHead: 'stale',
				})
			).ok
		).toBe(false);
		expect(hosting).not.toHaveBeenCalled();
	});
});
