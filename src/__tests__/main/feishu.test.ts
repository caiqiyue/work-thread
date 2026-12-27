import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const mocks = vi.hoisted(() => ({ secrets: new Map<string, string>(), exec: vi.fn() }));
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
				`@${path.join(project, 'work.md')}`,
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
