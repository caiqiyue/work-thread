// @vitest-environment node
import { it, expect, describe } from 'vitest';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { skillManifest } from '../../main/projectSkills/manifest';
import { projectSkills } from '../../main/projectSkills/service';

const valid = '---\nname: qa-check\ndescription: Review change\n---\nRun the checks.';
describe('project skills', () => {
	it('applies provider metadata rules', () => {
		expect(skillManifest(valid, 'codex', 'other').name).toBe('qa-check');
		expect(skillManifest('Read code.', 'claude-code', 'review')).toEqual({
			name: 'review',
			description: 'Read code.',
		});
		expect(() => skillManifest('Read code.', 'codex', 'review')).toThrow('required');
		expect(() =>
			skillManifest(valid.replace('name:', 'context: fork\nname:'), 'codex', 'demo')
		).toThrow('claudeOnly');
		expect(() =>
			skillManifest(valid.replace('qa-check', '../evil'), 'claude-code', 'demo')
		).toThrow('name');
		expect(() => skillManifest(valid.replace('qa-check', '['), 'codex', 'demo')).toThrow('invalid');
	});
	it.each([
		'file:///tmp/sk',
		'--help',
		'http://user:secret@example.org/repo',
		'ext::cmd',
		'git@host:repo;exit',
	])('refuses %s', async (source) => {
		expect(await projectSkills({ source, provider: 'codex', project: '/' })).toEqual({
			error: 'source',
		});
	});
	it('checks a real multi-skill Git repo and only installs the chosen ignored files', async () => {
		const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cldex-skill-test-'));
		const repo = path.join(tmp, 'repo');
		const project = path.join(tmp, 'project', 'sub [1]');
		const git = (cwd: string, ...args: string[]) =>
			execFileSync(
				'git',
				['-c', 'core.hooksPath=' + os.devNull, '-c', 'commit.gpgsign=false', ...args],
				{ cwd, encoding: 'utf8' }
			);
		const server = createServer(async (req, res) => {
			const url = new URL(req.url!, 'http://localhost');
			const input: Buffer[] = [];
			for await (const data of req) input.push(data);
			const output = execFileSync('git', ['http-backend'], {
				cwd: tmp,
				input: Buffer.concat(input),
				env: {
					...process.env,
					GIT_PROJECT_ROOT: tmp,
					GIT_HTTP_EXPORT_ALL: '1',
					PATH_INFO: url.pathname,
					QUERY_STRING: url.search.slice(1),
					REQUEST_METHOD: req.method,
					CONTENT_TYPE: req.headers['content-type'],
					CONTENT_LENGTH: req.headers['content-length'],
				},
			});
			const end = output.indexOf('\r\n\r\n');
			const type = output
				.subarray(0, end)
				.toString()
				.match(/Content-Type: ([^\r]+)/i);
			if (type) res.setHeader('Content-Type', type[1]);
			res.end(output.subarray(end + 4));
		});
		try {
			fs.mkdirSync(project, { recursive: true });
			git(path.dirname(project), 'init', '-q');
			fs.mkdirSync(path.join(repo, 'skills', 'qa', 'scripts'), { recursive: true });
			fs.mkdirSync(path.join(repo, 'other'));
			fs.writeFileSync(path.join(repo, 'skills/qa/SKILL.md'), valid);
			fs.writeFileSync(path.join(repo, 'skills/qa/scripts/run.sh'), 'echo fixture');
			fs.writeFileSync(path.join(repo, 'other/SKILL.md'), 'Claude only');
			git(repo, 'init', '-q');
			git(repo, 'add', '.');
			git(
				repo,
				'-c',
				'user.name=Fixture',
				'-c',
				'user.email=test@example.org',
				'commit',
				'-qm',
				'fixture'
			);
			await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
			const addr = server.address();
			if (!addr || typeof addr === 'string') throw Error();
			const request = {
				source: 'http://127.0.0.1:' + addr.port + '/repo/.git',
				provider: 'codex' as const,
				project,
			};
			const result = await projectSkills(request);
			expect(result.error).toBeUndefined();
			expect(result.candidates?.map((c) => c.issue)).toEqual(['required', undefined]);
			expect(fs.existsSync(path.join(project, '.agents'))).toBe(false);
			const file = 'skills/qa/SKILL.md';
			const install = { file, commit: result.commit! };
			expect(await projectSkills({ ...request, install: { file, commit: 'old' } })).toEqual({
				error: 'changed',
			});
			expect(await projectSkills({ ...request, install })).toEqual({
				installed: '.agents/skills/qa-check',
			});
			expect(
				fs.readFileSync(path.join(project, '.agents/skills/qa-check/scripts/run.sh'), 'utf8')
			).toBe('echo fixture');
			expect(await projectSkills({ ...request, install })).toEqual({ error: 'conflict' });
			expect(
				await projectSkills({
					...request,
					provider: 'claude-code',
					install: { ...install, file: 'other/SKILL.md' },
				})
			).toEqual({ installed: '.claude/skills/other' });
			const other = path.join(tmp, 'other');
			fs.mkdirSync(other);
			git(other, 'init', '-q');
			fs.writeFileSync(
				path.join(other, '.gitignore'),
				'!.agents/skills/qa-check/\n!.agents/skills/qa-check/SKILL.md\n'
			);
			expect(await projectSkills({ ...request, project: other, install })).toEqual({
				error: 'ignored',
			});
			expect(fs.existsSync(path.join(other, '.agents/skills/qa-check'))).toBe(false);
			if (process.platform !== 'win32') {
				fs.symlinkSync(tmp, path.join(other, '.agents'));
				expect(await projectSkills({ ...request, project: other, install })).toEqual({
					error: 'unsafe',
				});
			}
			expect(await projectSkills({ ...request, list: true, source: '' })).toEqual({
				existing: ['qa-check'],
			});
			git(project, 'add', '-A');
			expect(git(project, 'status', '--porcelain')).toBe('');
			expect(fs.existsSync(path.join(project, '.gitignore'))).toBe(false);
		} finally {
			server.close();
			fs.rmSync(tmp, { force: true, recursive: true });
		}
	}, 30000);
});
