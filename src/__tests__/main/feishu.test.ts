import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const mocks = vi.hoisted(() => ({
	secrets: new Map<string, string>(),
	exec: vi.fn(),
	readRemote: vi.fn(),
	createRemote: vi.fn(),
}));
vi.mock('../../main/utils/remote-fs', () => ({
	readProjectDocumentRemote: mocks.readRemote,
	createProjectDocumentRemote: mocks.createRemote,
}));
vi.mock('@napi-rs/keyring', () => ({
	Entry: class {
		constructor(
			private service: string,
			private account: string
		) {}
		getPassword() {
			return mocks.secrets.get(this.service + this.account) ?? null;
		}
		setPassword(secret: string) {
			mocks.secrets.set(this.service + this.account, secret);
		}
	},
}));
vi.mock('../../main/utils/execFile', () => ({ execFileNoThrow: mocks.exec }));
import { findSystemCli, systemCliRoots } from '../../main/feishu/systemCli';
import { FeishuService, containedPath, wikiToken } from '../../main/feishu/service';

describe('Feishu local extension', () => {
	let temp: string;
	let project: string;
	let service: FeishuService;
	const secret = 'fixture-secret-not-a-real-key';
	beforeEach(() => {
		temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cldex-feishu-'));
		project = path.join(temp, 'project');
		fs.mkdirSync(project);
		service = new FeishuService(temp);
		mocks.secrets.clear();
		mocks.exec.mockReset();
		mocks.readRemote.mockReset();
		mocks.createRemote.mockReset();
		mocks.exec.mockResolvedValue({
			exitCode: 0,
			stdout: JSON.stringify({ ok: true, data: {} }),
			stderr: '',
		});
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue({
				ok: true,
				json: async () => ({ code: 0, tenant_access_token: 'fixture-token' }),
			})
		);
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		fs.rmSync(temp, { force: true, recursive: true });
	});
	it.each(['darwin', 'win32'] as const)(
		'detects official global npm binaries on %s without running them',
		(platform) => {
			const roots = systemCliRoots(platform, { APPDATA: temp }, temp);
			const root = platform === 'win32' ? roots[0] : roots.at(-1)!;
			const dir = path.join(root, '@larksuite', 'cli');
			fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
			const bin = path.join(dir, 'bin', platform === 'win32' ? 'lark-cli.exe' : 'lark-cli');
			fs.writeFileSync(bin, 'fixture', { mode: 0o755 });
			expect(findSystemCli([root], platform)).toBeUndefined();
			fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: '@larksuite/cli' }));
			expect(findSystemCli([root], platform)).toBe(bin);
			expect(mocks.exec).not.toHaveBeenCalled();
		}
	);
	async function ready() {
		const bin = path.join(
			temp,
			'feishu/runtime/node_modules/@larksuite/cli/bin',
			process.platform === 'win32' ? 'lark-cli.exe' : 'lark-cli'
		);
		fs.mkdirSync(path.dirname(bin), { recursive: true });
		fs.writeFileSync(bin, 'fixture');
		await service.request({ action: 'enable', enabled: true });
		expect(
			(
				await service.request({
					action: 'configure',
					appId: 'cli_example',
					appSecret: secret,
					identity: 'bot',
				})
			).ok
		).toBe(true);
		mocks.exec.mockClear();
	}
	it('starts disabled and blocks document access without invoking CLI', async () => {
		expect(await service.request({ action: 'spaces' })).toMatchObject({ ok: false });
		expect((await service.request({ action: 'status' })).status?.enabled).toBe(false);
		expect(mocks.exec).not.toHaveBeenCalled();
	});
	it('verifies before storage and initializes the CLI using stdin, never argv', async () => {
		await ready();
		await service.request({
			action: 'configure',
			appId: 'cli_example',
			appSecret: secret,
			identity: 'bot',
		});
		const [, args, , options] = mocks.exec.mock.calls[0];
		expect(args).toContain('--app-secret-stdin');
		expect(JSON.stringify(args)).not.toContain(secret);
		expect(options.input).toBe(secret);
		const file = fs.readFileSync(path.join(temp, 'feishu/extension.json'), 'utf8');
		expect(file).not.toContain(secret);
		expect(JSON.stringify(await service.request({ action: 'status' }))).not.toContain(secret);
		expect(mocks.secrets.size).toBe(1);
		expect(fetch).toHaveBeenCalledWith(
			'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
			expect.objectContaining({ method: 'POST' })
		);
	});
	it('does not save a rejected credential or disclose upstream response data', async () => {
		await ready();
		vi.mocked(fetch).mockResolvedValue({
			ok: true,
			json: async () => ({ code: 999, msg: secret }),
		} as Response);
		const result = await service.request({
			action: 'configure',
			appId: 'cli_new',
			appSecret: 'new-fixture',
			identity: 'bot',
		});
		expect(result.ok).toBe(false);
		expect(JSON.stringify(result)).not.toContain(secret);
		expect((await service.request({ action: 'status' })).status?.appId).toBe('cli_example');
	});
	it('isolates config and strips inherited credentials from child processes', async () => {
		await ready();
		vi.stubEnv('LARKSUITE_CLI_USER_ACCESS_TOKEN', 'unrelated-fixture');
		await service.request({ action: 'spaces' });
		const [command, args, , options] = mocks.exec.mock.calls[0];
		expect(command).toContain('feishu');
		expect(args).toContain('bot');
		expect(options.env.LARKSUITE_CLI_USER_ACCESS_TOKEN).toBeUndefined();
		expect(options.env.LARKSUITE_CLI_APP_SECRET).toBeUndefined();
		expect(options.env.LARKSUITE_CLI_CONFIG_DIR).toBe(
			path.join(temp, 'feishu/accounts/cli_example')
		);
		vi.unstubAllEnvs();
	});
	it('uses the requested wiki destination when importing Markdown', async () => {
		await ready();
		fs.writeFileSync(path.join(project, 'work.md'), '# Work');
		const result = await service.request({
			action: 'upload',
			projectPath: project,
			filePath: 'work.md',
			parentToken: 'https://example.feishu.cn/wiki/ABC123',
			asDocument: true,
		});
		expect(result.ok).toBe(true);
		expect(mocks.exec.mock.calls[0][1]).toEqual(
			expect.arrayContaining([
				'docs',
				'+create',
				'--parent-token',
				'ABC123',
				'--content',
				`@${fs.realpathSync(path.join(project, 'work.md'))}`,
			])
		);
	});
	it('uploads binary files as attachments without reading them as text', async () => {
		await ready();
		fs.writeFileSync(path.join(project, 'work.pdf'), Buffer.from([0, 1, 255]));
		await service.request({
			action: 'upload',
			projectPath: project,
			filePath: 'work.pdf',
			parentToken: 'ABC',
			asDocument: false,
		});
		expect(mocks.exec.mock.calls[0][1]).toEqual(
			expect.arrayContaining(['drive', '+upload', '--wiki-token', 'ABC'])
		);
	});
	it('stages a remote Markdown document locally and removes it after upload', async () => {
		await ready();
		const remote = { id: 'remote-1' } as import('../../shared/types').SshRemoteConfig;
		service = new FeishuService(temp, (id) => (id === remote.id ? remote : undefined));
		mocks.readRemote.mockResolvedValue({ success: true, data: '# Remote notes\n中文' });
		let staged = '';
		mocks.exec.mockImplementation(async (_command, args, cwd, options) => {
			staged = args[args.indexOf('--content') + 1].slice(1);
			expect(fs.readFileSync(staged, 'utf8')).toBe('# Remote notes\n中文');
			expect(cwd).toBe(path.dirname(staged));
			expect(args).toEqual(
				expect.arrayContaining(['--title', 'My research', '--parent-token', 'ABC123'])
			);
			expect(options.env.LARKSUITE_CLI_CONFIG_DIR).toContain('cli_example');
			return {
				exitCode: 0,
				stdout: JSON.stringify({
					ok: true,
					data: { document: { url: 'https://example.feishu.cn/docx/DOC' } },
				}),
				stderr: '',
			};
		});
		const result = await service.request({
			action: 'upload',
			sshRemoteId: 'remote-1',
			projectPath: '~/project',
			filePath: 'docs/notes.md',
			parentToken: 'ABC123',
			title: 'My research',
			asDocument: true,
		});
		expect(result).toMatchObject({ ok: true, url: 'https://example.feishu.cn/docx/DOC' });
		expect(mocks.readRemote).toHaveBeenCalledWith(
			'~/project',
			'docs/notes.md',
			remote,
			10 * 1024 * 1024
		);
		expect(fs.existsSync(path.dirname(staged))).toBe(false);
	});
	it('removes the staged copy when Feishu rejects the upload', async () => {
		await ready();
		service = new FeishuService(
			temp,
			() => ({ id: 'remote-1' }) as import('../../shared/types').SshRemoteConfig
		);
		mocks.readRemote.mockResolvedValue({ success: true, data: '# Sensitive fixture' });
		let staged = '';
		mocks.exec.mockImplementation(async (_command, args) => {
			staged = args[args.indexOf('--content') + 1].slice(1);
			return {
				exitCode: 1,
				stdout: '',
				stderr: JSON.stringify({ error: { type: 'permission_denied' } }),
			};
		});
		expect(
			(
				await service.request({
					action: 'upload',
					sshRemoteId: 'remote-1',
					projectPath: '/project',
					filePath: 'notes.md',
					parentToken: 'ABC',
					asDocument: true,
				})
			).ok
		).toBe(false);
		expect(fs.existsSync(path.dirname(staged))).toBe(false);
	});
	it('blocks missing SSH remotes and unsupported remote attachments before reading content', async () => {
		await ready();
		const request = {
			action: 'upload' as const,
			sshRemoteId: 'missing',
			projectPath: '/project',
			filePath: 'notes.md',
			parentToken: 'ABC',
			asDocument: true,
		};
		expect((await service.request(request)).ok).toBe(false);
		expect(
			(await service.request({ ...request, filePath: 'data.bin', asDocument: false })).ok
		).toBe(false);
		expect(mocks.readRemote).not.toHaveBeenCalled();
		expect(mocks.exec).not.toHaveBeenCalled();
	});
	it('stops on SSH read failure or oversized documents without invoking Feishu', async () => {
		await ready();
		service = new FeishuService(
			temp,
			() => ({ id: 'remote-1' }) as import('../../shared/types').SshRemoteConfig
		);
		const request = {
			action: 'upload' as const,
			sshRemoteId: 'remote-1',
			projectPath: '/project',
			filePath: 'notes.md',
			parentToken: 'ABC',
			asDocument: true,
		};
		mocks.readRemote.mockResolvedValueOnce({ success: false, error: 'SSH unavailable' });
		expect(await service.request(request)).toMatchObject({ ok: false, error: 'SSH unavailable' });
		mocks.readRemote.mockResolvedValueOnce({
			success: true,
			data: 'x'.repeat(10 * 1024 * 1024 + 1),
		});
		expect((await service.request(request)).ok).toBe(false);
		expect(mocks.exec).not.toHaveBeenCalled();
		expect(
			fs.readdirSync(path.join(temp, 'feishu')).some((name) => name.startsWith('ssh-upload-'))
		).toBe(false);
	});
	it('downloads actual Markdown content and refuses to overwrite it', async () => {
		await ready();
		mocks.exec.mockResolvedValue({
			exitCode: 0,
			stdout: JSON.stringify({ ok: true, data: { document: { content: '# Downloaded' } } }),
			stderr: '',
		});
		const request = {
			action: 'download' as const,
			projectPath: project,
			document: 'DOC123',
			fileName: 'result.md',
			asDocument: true,
		};
		expect((await service.request(request)).ok).toBe(true);
		expect(fs.readFileSync(path.join(project, 'result.md'), 'utf8')).toBe('# Downloaded');
		expect((await service.request(request)).ok).toBe(false);
		expect(mocks.exec).toHaveBeenCalledTimes(1);
	});
	it('downloads Markdown into an SSH project through the remote no-overwrite writer', async () => {
		await ready();
		const remote = { id: 'remote-1' } as import('../../shared/types').SshRemoteConfig;
		service = new FeishuService(temp, () => remote);
		mocks.exec.mockResolvedValue({
			exitCode: 0,
			stdout: JSON.stringify({ ok: true, data: { document: { content: '# 中文' } } }),
			stderr: '',
		});
		mocks.createRemote.mockResolvedValue({ success: true, data: '/project/笔记.md' });
		const request = {
			action: 'download' as const,
			sshRemoteId: 'remote-1',
			projectPath: '~/project',
			document: 'DOC123',
			fileName: '笔记.md',
			asDocument: true,
		};
		expect(await service.request(request)).toMatchObject({
			ok: true,
			filePath: '/project/笔记.md',
		});
		expect(mocks.createRemote).toHaveBeenCalledWith('~/project', '笔记.md', '# 中文', remote);
		mocks.createRemote.mockResolvedValue({ success: false, error: '同名文件已存在' });
		expect(await service.request(request)).toMatchObject({ ok: false, error: '同名文件已存在' });
	});
	it('rejects invalid remote downloads before fetching or writing', async () => {
		await ready();
		const request = {
			action: 'download' as const,
			sshRemoteId: 'missing',
			projectPath: '/project',
			document: 'DOC123',
			fileName: 'notes.md',
			asDocument: true,
		};
		for (const input of [
			request,
			{ ...request, fileName: '../notes.md' },
			{ ...request, asDocument: false },
			{ ...request, fileName: 'notes.txt' },
		]) {
			expect((await service.request(input)).ok).toBe(false);
		}
		expect(mocks.exec).not.toHaveBeenCalled();
		expect(mocks.createRemote).not.toHaveBeenCalled();
	});
	it.each([undefined, 'x'.repeat(10 * 1024 * 1024 + 1)])(
		'does not write missing or oversized Markdown to SSH',
		async (content) => {
			await ready();
			service = new FeishuService(
				temp,
				() => ({ id: 'remote-1' }) as import('../../shared/types').SshRemoteConfig
			);
			mocks.exec.mockResolvedValue({
				exitCode: 0,
				stdout: JSON.stringify({ ok: true, data: { document: { content } } }),
				stderr: '',
			});
			expect(
				(
					await service.request({
						action: 'download',
						sshRemoteId: 'remote-1',
						projectPath: '/project',
						document: 'DOC123',
						fileName: 'notes.md',
						asDocument: true,
					})
				).ok
			).toBe(false);
			expect(mocks.createRemote).not.toHaveBeenCalled();
		}
	);
	it('rejects traversal and symlink escapes', () => {
		expect(() => containedPath(project, '../outside.md')).toThrow();
		const outside = path.join(temp, 'outside');
		fs.mkdirSync(outside);
		fs.symlinkSync(
			outside,
			path.join(project, 'linked'),
			process.platform === 'win32' ? 'junction' : 'dir'
		);
		expect(() => containedPath(project, 'linked/new.md')).toThrow();
	});
	it('returns a sanitized CLI failure without credentials or document text', async () => {
		await ready();
		mocks.exec.mockResolvedValue({
			exitCode: 1,
			stdout: '',
			stderr: JSON.stringify({
				error: { type: 'permission_denied', code: 131006, message: secret },
			}),
		});
		const result = await service.request({ action: 'spaces' });
		expect(result.ok).toBe(false);
		expect(result.error).toContain('131006');
		expect(result.error).not.toContain(secret);
	});
	it('reports missing application scopes with safe permission guidance', async () => {
		await ready();
		mocks.exec.mockResolvedValue({
			exitCode: 3,
			stdout: '',
			stderr: JSON.stringify({
				ok: false,
				error: {
					type: 'authorization',
					subtype: 'app_scope_not_applied',
					code: 99991672,
					missing_scopes: [
						'wiki:wiki',
						'wiki:wiki:readonly',
						'wiki:space:retrieve',
						secret,
						'<script>',
					],
					message: secret,
					console_url: 'https://evil.example/?token=secret',
				},
			}),
		});
		const result = await service.request({ action: 'spaces' });
		expect(result).toMatchObject({
			ok: false,
			authorization: {
				reason: 'app_scope_not_applied',
				missingScopes: ['wiki:wiki', 'wiki:wiki:readonly', 'wiki:space:retrieve'],
				permissionsUrl: 'https://open.feishu.cn/app/cli_example/auth',
			},
		});
		expect(result.error).toContain('99991672');
		expect(JSON.stringify(result)).not.toContain(secret);
		expect(JSON.stringify(result)).not.toContain('evil.example');
	});
	it('preserves pagination so large knowledge bases remain accessible', async () => {
		await ready();
		mocks.exec.mockResolvedValue({
			exitCode: 0,
			stdout: JSON.stringify({ ok: true, data: { nodes: [], has_more: true, page_token: 'next' } }),
			stderr: '',
		});
		expect(
			await service.request({ action: 'nodes', spaceId: '123', pageToken: 'cursor' })
		).toMatchObject({ ok: true, hasMore: true, pageToken: 'next' });
		expect(mocks.exec.mock.calls[0][1]).toEqual(expect.arrayContaining(['--page-token', 'cursor']));
	});
	it('disabling retains configuration but blocks subsequent transfers', async () => {
		await ready();
		await service.request({ action: 'enable', enabled: false });
		expect((await service.request({ action: 'spaces' })).ok).toBe(false);
		expect((await service.request({ action: 'status' })).status).toMatchObject({
			enabled: false,
			configured: true,
		});
	});
	it('rejects invalid wiki locations', () => {
		expect(() => wikiToken('https://example.com/not-a-wiki')).toThrow();
	});
	it('reports missing user authorization without pretending the app is logged in', async () => {
		await ready();
		mocks.exec.mockResolvedValue({
			exitCode: 0,
			stdout: JSON.stringify({ identity: 'bot' }),
			stderr: '',
		});
		expect(await service.request({ action: 'finish-login' })).toMatchObject({ ok: false });
	});
	it('changes identity without asking for the application secret again', async () => {
		await ready();
		expect((await service.request({ action: 'identity', identity: 'user' })).status?.identity).toBe(
			'user'
		);
		expect(mocks.exec).not.toHaveBeenCalled();
	});
	it('accepts a user login only after the CLI reports user identity', async () => {
		await ready();
		mocks.exec.mockResolvedValue({
			exitCode: 0,
			stdout: JSON.stringify({ identity: 'user' }),
			stderr: '',
		});
		expect((await service.request({ action: 'finish-login' })).status?.identity).toBe('user');
		expect(mocks.exec.mock.calls[0][1]).toEqual(['auth', 'status', '--json']);
	});
});
