import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositoryService } from '../../main/repository/service';
const exec = vi.hoisted(() => vi.fn());
const hosting = vi.hoisted(() => vi.fn());
vi.mock('../../main/utils/remote-git', () => ({ execGit: exec }));
vi.mock('../../main/utils/execFile', () => ({ execFileNoThrow: hosting }));
describe('repository service boundaries', () => {
	beforeEach(() => {
		exec.mockReset();
		hosting.mockReset();
	});
	it('refuses non Git projects before any configuration change', async () => {
		exec.mockResolvedValue({ exitCode: 128, stdout: '', stderr: 'not a repository' });
		const result = await new RepositoryService().request({
			action: 'configure',
			cwd: '/fixture',
			config: {
				provider: 'github',
				remote: 'origin',
				hostname: 'github.com',
				targetBranch: 'main',
				deliveryMode: 'confirm',
				requirements: '',
				design: '',
				standards: '',
			},
		});
		expect(result.ok).toBe(false);
		expect(exec).toHaveBeenCalledTimes(1);
	});
	it('never falls back to local execution for an unknown SSH remote', async () => {
		const result = await new RepositoryService(() => undefined).request({
			action: 'inspect',
			cwd: '/fixture',
			sshRemoteId: 'missing',
		});
		expect(result.ok).toBe(false);
		expect(exec).not.toHaveBeenCalled();
	});
	it('routes known SSH requests through the existing remote Git executor', async () => {
		const remote = {
			id: 'fixture-ssh',
			name: 'Fixture',
			host: 'fixture.invalid',
			port: 22,
			username: 'fixture',
			enabled: true,
		};
		exec.mockResolvedValue({ exitCode: 128, stdout: '', stderr: 'fixture' });
		await new RepositoryService(() => remote).request({
			action: 'inspect',
			cwd: '/remote/project',
			sshRemoteId: remote.id,
		});
		expect(exec).toHaveBeenCalledWith(
			['--literal-pathspecs', 'rev-parse', '--show-toplevel'],
			'/remote/project',
			remote,
			'/remote/project',
			expect.objectContaining({ timeout: 60000 })
		);
	});
	it('rejects malformed requests with a safe result', async () => {
		const result = await new RepositoryService().request({
			action: 'commit',
			cwd: '/fixture',
			paths: ['../outside'],
			message: 'test',
			expectedHead: 'a'.repeat(40),
		} as never);
		expect(result.ok).toBe(false);
	});
	it('posts host-scoped requests as JSON stdin after checking the pushed source', async () => {
		const head = 'a'.repeat(40);
		const config = {
			provider: 'github',
			remote: 'origin',
			hostname: 'github.example.invalid',
			targetBranch: 'main',
			deliveryMode: 'confirm',
			requirements: '',
			design: '',
			standards: '',
		};
		exec.mockImplementation(async (args: string[]) => {
			const command = args.slice(1);
			let stdout = '';
			if (command[0] === 'rev-parse')
				stdout = command.includes('--show-toplevel') ? '/fixture\n' : `${head}\n`;
			if (command[0] === 'config') stdout = JSON.stringify(config);
			if (command[0] === 'remote') stdout = 'git@github.example.invalid:team/project.git\n';
			if (command[0] === 'ls-remote') stdout = `${head}\trefs/heads/feature\n`;
			return { exitCode: 0, stdout, stderr: '' };
		});
		hosting.mockResolvedValue({
			exitCode: 0,
			stdout: JSON.stringify({ html_url: 'https://github.example.invalid/team/project/pull/1' }),
			stderr: '',
		});
		const reply = await new RepositoryService().request({
			action: 'create-request',
			cwd: '/fixture',
			source: 'feature',
			target: 'main',
			title: 'Fixture & title',
			body: 'untrusted @body',
			expectedHead: head,
		});
		expect(reply.ok, reply.error).toBe(true);
		expect(hosting).toHaveBeenCalledWith(
			'gh',
			[
				'api',
				'--hostname',
				config.hostname,
				'repos/team/project/pulls',
				'--method',
				'POST',
				'--input',
				'-',
			],
			'/fixture',
			expect.objectContaining({
				input: JSON.stringify({
					head: 'feature',
					base: 'main',
					title: 'Fixture & title',
					body: 'untrusted @body',
				}),
			})
		);
	});
	it('pushes only the expected current branch without force', async () => {
		const head = 'a'.repeat(40);
		exec.mockImplementation(async (args: string[]) => {
			const command = args.slice(1);
			return {
				exitCode: command[0] === 'config' ? 1 : 0,
				stderr: '',
				stdout:
					command[0] === 'rev-parse'
						? command.includes('--show-toplevel')
							? '/fixture\n'
							: head
						: command[0] === 'symbolic-ref'
							? 'feature\n'
							: 'git@github.com:team/project.git\n',
			};
		});
		const service = new RepositoryService();
		expect(
			(
				await service.request({
					action: 'push',
					cwd: '/fixture',
					expectedHead: head,
					expectedBranch: 'other',
				})
			).ok
		).toBe(false);
		expect(exec.mock.calls.some(([args]) => args.includes('push'))).toBe(false);
		expect(
			(
				await service.request({
					action: 'push',
					cwd: '/fixture',
					expectedHead: head,
					expectedBranch: 'feature',
				})
			).ok
		).toBe(true);
		expect(exec.mock.calls.find(([args]) => args.includes('push'))?.[0]).toEqual([
			'--literal-pathspecs',
			'push',
			'--set-upstream',
			'origin',
			'HEAD:refs/heads/feature',
		]);
	});
});
