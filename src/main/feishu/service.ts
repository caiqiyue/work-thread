import { findSystemCli } from './systemCli';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Entry } from '@napi-rs/keyring';
import { execFileNoThrow } from '../utils/execFile';
import { atomicWriteFileSync, withFileLockSync } from '../../shared/crossProcessLock';
import type { FeishuRequest, FeishuResult, FeishuStatus } from '../../shared/feishu';
import type { SshRemoteConfig } from '../../shared/types';

const CLI_VERSION = '1.0.102';
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
type Config = { enabled: boolean; appId: string; identity: 'bot' | 'user' };
type Json = Record<string, any>;

class FeishuPermissionError extends Error {
	constructor(readonly authorization: NonNullable<FeishuResult['authorization']>) {
		super(
			'飞书应用尚未开通当前操作所需的接口权限（99991672）。请在开放平台的“权限管理”中开通下列权限之一，并按平台要求发布版本、完成管理员审批后重试。重新登录或修改 SSH 设置不能补齐应用权限。'
		);
	}
}

export function containedPath(root: string, candidate: string): string {
	const base = fs.realpathSync(root);
	const resolved = path.resolve(base, candidate);
	const relative = path.relative(base, resolved);
	if (
		!relative ||
		relative.startsWith(`..${path.sep}`) ||
		relative === '..' ||
		path.isAbsolute(relative)
	) {
		throw new Error('文件必须位于当前项目文件夹内。');
	}
	const existing = fs.existsSync(resolved) ? resolved : path.dirname(resolved);
	const realRelative = path.relative(base, fs.realpathSync(existing));
	if (
		realRelative === '..' ||
		realRelative.startsWith(`..${path.sep}`) ||
		path.isAbsolute(realRelative)
	) {
		throw new Error('不能通过符号链接访问项目以外的文件。');
	}
	return resolved;
}

export function wikiToken(value: string): string {
	const input = value.trim();
	const token = /^https:\/\//i.test(input)
		? new URL(input).pathname.match(/\/wiki\/([A-Za-z0-9]+)/)?.[1]
		: input;
	if (!token || !/^[A-Za-z0-9]+$/.test(token))
		throw new Error('请填写知识库节点链接或节点 token。');
	return token;
}

/** One implementation for UI and CLI. Credentials never appear in results or arguments. */
export class FeishuService {
	private readonly home: string;
	private readonly configFile: string;
	private deviceCode?: string;
	private loginCompletion?: Promise<void>;
	private loginError?: string;
	constructor(
		userData: string,
		private readonly getSshRemote?: (id: string) => SshRemoteConfig | undefined
	) {
		this.home = path.join(userData, 'feishu');
		this.configFile = path.join(this.home, 'extension.json');
	}
	private config(): Config {
		if (!fs.existsSync(this.configFile)) return { enabled: false, appId: '', identity: 'bot' };
		return JSON.parse(fs.readFileSync(this.configFile, 'utf8'));
	}
	private save(next: Partial<Config>) {
		fs.mkdirSync(this.home, { recursive: true });
		withFileLockSync(`${this.configFile}.lock`, () => {
			atomicWriteFileSync(this.configFile, JSON.stringify({ ...this.config(), ...next }), {
				mode: 0o600,
			});
		});
	}
	private credential(appId: string) {
		const account = createHash('sha256')
			.update(this.home + ':' + appId)
			.digest('hex');
		return new Entry('cldex-feishu', account);
	}
	private managedBinary() {
		return path.join(
			this.home,
			'runtime',
			'node_modules',
			'@larksuite',
			'cli',
			'bin',
			process.platform === 'win32' ? 'lark-cli.exe' : 'lark-cli'
		);
	}
	private binary() {
		const managed = this.managedBinary();
		return fs.existsSync(managed) ? managed : (findSystemCli() ?? managed);
	}
	private status(): FeishuStatus {
		const binary = this.binary();
		const c = this.config();
		return {
			...c,
			installed: fs.existsSync(binary),
			systemCli: binary !== this.managedBinary(),
			configured: Boolean(c.appId && this.credential(c.appId).getPassword()),
		};
	}
	private environment(appId = this.config().appId): NodeJS.ProcessEnv {
		const env = { ...process.env };
		for (const key of Object.keys(env)) if (key.startsWith('LARKSUITE_CLI_')) delete env[key];
		if (!appId) throw new Error('请先在扩展设置中保存飞书应用信息。');
		return {
			...env,
			LARKSUITE_CLI_CONFIG_DIR: path.join(this.home, 'accounts', appId),
		};
	}
	private async run(args: string[], cwd = this.home, timeout = 120000): Promise<Json> {
		if (!this.config().enabled) throw new Error('飞书扩展尚未开启。');
		if (!fs.existsSync(this.binary())) throw new Error('请先安装飞书 CLI。');
		fs.mkdirSync(cwd, { recursive: true });
		const identity = args[0] === 'auth' ? [] : ['--as', this.config().identity];
		const result = await execFileNoThrow(this.binary(), [...args, ...identity], cwd, {
			env: this.environment(),
			timeout,
		});
		let parsed: Json;
		try {
			parsed = JSON.parse(result.exitCode === 0 ? result.stdout : result.stderr);
		} catch {
			throw new Error(`飞书 CLI 未返回有效结果（退出状态 ${result.exitCode}）。请检查安装和连接。`);
		}
		if (result.exitCode !== 0 || parsed.ok === false) {
			// Never return raw stderr: upstream errors may contain credentials or document content.
			if (
				String(parsed.error?.code) === '99991672' &&
				parsed.error?.subtype === 'app_scope_not_applied'
			) {
				const scopes: unknown = parsed.error.missing_scopes;
				const appId = this.config().appId;
				throw new FeishuPermissionError({
					reason: 'app_scope_not_applied',
					missingScopes: Array.isArray(scopes)
						? scopes
								.filter(
									(scope): scope is string =>
										typeof scope === 'string' &&
										/^(wiki|docs|docx|drive):[a-z_]+(?::[a-z_]+)*$/.test(scope)
								)
								.slice(0, 20)
						: [],
					...(/^cli_[A-Za-z0-9]+$/.test(appId)
						? { permissionsUrl: `https://open.feishu.cn/app/${appId}/auth` }
						: {}),
				});
			}
			const category = String(parsed.error?.type || 'api').replace(/[^a-z_]/gi, '');
			const code = String(parsed.error?.code || '').replace(/[^0-9-]/g, '');
			throw new Error(
				`飞书操作失败 (${category}${code ? ` / ${code}` : ''})。请检查登录、应用权限及目标文档访问权限。`
			);
		}
		return parsed.data ?? parsed;
	}
	private async install() {
		// Execute npm's JS entry point directly, never interpolate a shell command.
		const dirs = (process.env.PATH || '').split(path.delimiter);
		const candidates = [
			process.env.npm_execpath,
			...dirs.flatMap((dir) => [
				path.join(dir, 'node_modules/npm/bin/npm-cli.js'),
				path.resolve(dir, '../lib/node_modules/npm/bin/npm-cli.js'),
			]),
		];
		const npm = candidates.find(
			(file) => file && file.endsWith('npm-cli.js') && fs.existsSync(file)
		);
		if (!npm) throw new Error('未找到 npm，请先安装 Node.js 22 或更高版本并重启 cldex。');
		fs.mkdirSync(this.home, { recursive: true });
		const result = await execFileNoThrow(
			process.execPath,
			[
				npm,
				'install',
				'--prefix',
				path.join(this.home, 'runtime'),
				'--no-audit',
				'--no-fund',
				'--ignore-scripts',
				`@larksuite/cli@${CLI_VERSION}`,
			],
			this.home,
			{ env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, timeout: 300000 }
		);
		if (result.exitCode !== 0) throw new Error('飞书 CLI 安装失败，请检查 npm 和网络后重试。');
		// Run only the pinned official binary installer. npm's script approval
		// policies can skip postinstall, and no transitive install scripts are needed.
		const binaryInstall = await execFileNoThrow(
			process.execPath,
			[path.join(this.home, 'runtime/node_modules/@larksuite/cli/scripts/install.js')],
			this.home,
			{ env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, timeout: 300000 }
		);
		if (binaryInstall.exitCode !== 0 || !fs.existsSync(this.managedBinary()))
			throw new Error('飞书 CLI 安装失败，请检查 npm 和网络后重试。');
	}
	private async testCredentials(appId: string, secret: string) {
		const response = await fetch(
			'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ app_id: appId, app_secret: secret }),
				signal: AbortSignal.timeout(20000),
			}
		);
		const data = (await response.json()) as Json;
		if (!response.ok || data.code !== 0 || !data.tenant_access_token)
			throw new Error('飞书应用验证失败，请检查 App ID、App Secret 和应用发布状态。');
	}
	async request(request: FeishuRequest): Promise<FeishuResult> {
		try {
			return await this.execute(request);
		} catch (error) {
			if (error instanceof FeishuPermissionError)
				return { ok: false, error: error.message, authorization: error.authorization };
			return { ok: false, error: error instanceof Error ? error.message : '飞书操作失败。' };
		}
	}
	private async execute(r: FeishuRequest): Promise<FeishuResult> {
		if (r.action === 'status') return { ok: true, status: this.status() };
		if (r.action === 'enable') {
			if (typeof r.enabled !== 'boolean') throw new Error('无效的开启状态。');
			this.save({ enabled: r.enabled });
			return { ok: true, status: this.status() };
		}
		if (!this.config().enabled) throw new Error('飞书扩展尚未开启。');
		if (r.action === 'identity') {
			if (!['bot', 'user'].includes(r.identity)) throw new Error('无效的访问身份。');
			this.save({ identity: r.identity });
			return { ok: true, status: this.status() };
		}
		if (r.action === 'install') {
			await this.install();
			return { ok: true, status: this.status(), message: '飞书 CLI 已安装。' };
		}
		if (r.action === 'configure') {
			if (this.loginCompletion) throw new Error('请先完成当前用户授权，再更改应用配置。');
			if (!fs.existsSync(this.binary())) throw new Error('请先安装飞书 CLI。');
			if (
				!/^cli_[A-Za-z0-9]+$/.test(r.appId) ||
				!r.appSecret.trim() ||
				!['bot', 'user'].includes(r.identity)
			)
				throw new Error('请填写有效的 App ID 和 App Secret。');
			await this.testCredentials(r.appId, r.appSecret);
			// The CLI owns its OAuth profile and encrypted token storage. Send the
			// secret via stdin so it never enters argv, logs, or plaintext files.
			const initialized = await execFileNoThrow(
				this.binary(),
				['config', 'init', '--app-id', r.appId, '--app-secret-stdin', '--brand', 'feishu'],
				this.home,
				{ input: r.appSecret, env: this.environment(r.appId), timeout: 30000 }
			);
			if (initialized.exitCode !== 0)
				throw new Error('无法初始化飞书安全凭据库，请检查系统凭据服务。');
			this.credential(r.appId).setPassword(r.appSecret);
			this.save({ appId: r.appId, identity: r.identity });
			return {
				ok: true,
				status: this.status(),
				message: '应用凭据验证成功，已安全保存。文档权限将在访问目标时验证。',
			};
		}
		if (r.action === 'test') {
			const c = this.config();
			const secret = c.appId ? this.credential(c.appId).getPassword() : null;
			if (!secret) throw new Error('请先保存飞书应用信息。');
			await this.testCredentials(c.appId, secret);
			return { ok: true, status: this.status(), message: '应用凭据有效。' };
		}
		if (r.action === 'login') {
			if (this.loginCompletion) throw new Error('用户授权正在进行，请先完成当前授权。');
			const data = await this.run([
				'auth',
				'login',
				'--domain',
				'docs,wiki,drive',
				'--no-wait',
				'--json',
			]);
			this.deviceCode = data.device_code;
			const url = data.verification_url || data.verification_uri_complete;
			if (typeof this.deviceCode !== 'string' || typeof url !== 'string')
				throw new Error('未获得飞书授权链接。');
			const parsed = new URL(url);
			if (
				parsed.protocol !== 'https:' ||
				!(parsed.hostname === 'feishu.cn' || parsed.hostname.endsWith('.feishu.cn'))
			)
				throw new Error('飞书返回的授权地址无效。');
			this.loginError = undefined;
			this.loginCompletion = this.run(
				['auth', 'login', '--device-code', this.deviceCode, '--json'],
				this.home,
				300000
			)
				.then(() => {
					this.save({ identity: 'user' });
				})
				.catch((error: Error) => {
					this.loginError = error.message;
				})
				.finally(() => {
					this.loginCompletion = undefined;
					this.deviceCode = undefined;
				});
			return { ok: true, url, message: '请在浏览器中完成授权，然后点击检查授权。' };
		}
		if (r.action === 'finish-login') {
			if (this.loginCompletion) return { ok: true, message: '等待浏览器授权完成，请稍后再检查。' };
			if (this.loginError) throw new Error(this.loginError);
			const auth = await this.run(['auth', 'status', '--json']);
			if (auth.identity !== 'user') throw new Error('尚未完成用户授权，请点击登录飞书。');
			this.save({ identity: 'user' });
			return { ok: true, status: this.status(), message: '授权状态已刷新。' };
		}
		if (r.action === 'logout') {
			await this.run(['auth', 'logout', '--json']);
			this.save({ identity: 'bot' });
			return { ok: true, status: this.status(), message: '已退出用户登录。' };
		}
		if (r.action === 'spaces' || r.action === 'nodes') {
			const args = ['wiki', r.action === 'spaces' ? '+space-list' : '+node-list'];
			if (r.action === 'nodes') {
				if (!/^(\d+|my_library)$/.test(r.spaceId)) throw new Error('请选择知识库。');
				args.push('--space-id', r.spaceId);
				if (r.parentToken) args.push('--parent-node-token', wikiToken(r.parentToken));
			}
			if (r.pageToken) args.push('--page-token', r.pageToken);
			const data = await this.run(args);
			return {
				ok: true,
				spaces: data.spaces,
				nodes: data.nodes,
				hasMore: !!data.has_more,
				pageToken: data.page_token,
			};
		}
		if (r.action === 'upload') {
			const token = wikiToken(r.parentToken);
			if (r.asDocument && !/\.(md|markdown|txt)$/i.test(r.filePath))
				throw new Error('仅 Markdown 和 TXT 可以转为在线文档，其他文件请选择附件上传。');
			const title =
				r.title?.trim() ||
				(r.sshRemoteId ? path.posix : path).basename(
					r.filePath,
					(r.sshRemoteId ? path.posix : path).extname(r.filePath)
				);
			if (title.length > 256 || /[\0\r\n]/.test(title))
				throw new Error('文档标题不能超过 256 个字符或包含换行。');
			let temp: string | undefined;
			try {
				let file: string;
				if (r.sshRemoteId) {
					if (!r.asDocument || !/\.(md|markdown|txt)$/i.test(r.filePath))
						throw new Error('SSH 项目目前支持上传 Markdown 和 TXT 在线文档。');
					const remote = this.getSshRemote?.(r.sshRemoteId);
					if (!remote) throw new Error('SSH 连接配置不存在，请重新选择服务器。');
					const { readProjectDocumentRemote } = await import('../utils/remote-fs');
					const result = await readProjectDocumentRemote(
						r.projectPath,
						r.filePath,
						remote,
						MAX_DOCUMENT_BYTES
					);
					if (!result.success || typeof result.data !== 'string')
						throw new Error(result.error || '无法读取远程文档。');
					if (Buffer.byteLength(result.data, 'utf8') > MAX_DOCUMENT_BYTES)
						throw new Error('在线文档导入上限为 10 MB。');
					fs.mkdirSync(this.home, { recursive: true });
					temp = fs.mkdtempSync(path.join(this.home, 'ssh-upload-'));
					file = path.join(temp, 'document.md');
					fs.writeFileSync(file, result.data, { encoding: 'utf8', mode: 0o600 });
				} else {
					file = containedPath(r.projectPath, r.filePath);
					if (!fs.statSync(file).isFile()) throw new Error('请选择一个本地文件。');
					if (r.asDocument && fs.statSync(file).size > MAX_DOCUMENT_BYTES)
						throw new Error('在线文档导入上限为 10 MB。');
				}
				const data = await this.run(
					r.asDocument
						? [
								'docs',
								'+create',
								'--doc-format',
								'markdown',
								'--content',
								`@${file}`,
								'--title',
								title,
								'--parent-token',
								token,
							]
						: ['drive', '+upload', '--file', file, '--wiki-token', token],
					r.sshRemoteId ? temp! : r.projectPath
				);
				return {
					ok: true,
					url: data.document?.url,
					message: '上传成功。',
					...(data.warnings?.length
						? { message: '上传完成，但部分内容可能降级，请在飞书中核对。' }
						: {}),
				};
			} finally {
				if (temp) fs.rmSync(temp, { recursive: true, force: true });
			}
		}
		if (r.action === 'download') {
			if (
				!r.fileName ||
				path.basename(r.fileName) !== r.fileName ||
				/[<>:"/\\|?*\x00-\x1f]/.test(r.fileName)
			)
				throw new Error('请输入有效文件名，不要包含路径。');
			if (!r.document.trim() || r.document.length > 2048)
				throw new Error('请填写飞书文档链接或 token。');
			if (r.sshRemoteId) {
				if (!r.asDocument || !/\.md$/i.test(r.fileName))
					throw new Error('SSH 项目目前支持将在线文档下载为 Markdown。');
				const remote = this.getSshRemote?.(r.sshRemoteId);
				if (!remote) throw new Error('SSH 连接配置不存在，请重新选择服务器。');
				const data = await this.run([
					'docs',
					'+fetch',
					'--doc',
					r.document,
					'--doc-format',
					'markdown',
				]);
				if (typeof data.document?.content !== 'string') throw new Error('飞书未返回文档正文。');
				if (Buffer.byteLength(data.document.content, 'utf8') > MAX_DOCUMENT_BYTES)
					throw new Error('Markdown 下载上限为 10 MB。');
				const { createProjectDocumentRemote } = await import('../utils/remote-fs');
				const saved = await createProjectDocumentRemote(
					r.projectPath,
					r.fileName,
					data.document.content,
					remote
				);
				if (!saved.success) throw new Error(saved.error || '无法保存远程文档。');
				return {
					ok: true,
					filePath: saved.data,
					message: '已下载为 Markdown 并保存到服务器项目文件夹。',
				};
			}
			const output = containedPath(r.projectPath, r.fileName);
			if (fs.existsSync(output)) throw new Error('同名文件已存在，请更换文件名。');
			if (r.asDocument) {
				if (!/\.md$/i.test(output)) throw new Error('在线文档下载请使用 .md 文件名。');
				const data = await this.run(
					['docs', '+fetch', '--doc', r.document, '--doc-format', 'markdown'],
					r.projectPath
				);
				if (typeof data.document?.content !== 'string') throw new Error('飞书未返回文档正文。');
				if (Buffer.byteLength(data.document.content, 'utf8') > MAX_DOCUMENT_BYTES)
					throw new Error('Markdown 下载上限为 10 MB。');
				fs.writeFileSync(output, data.document.content, { flag: 'wx', encoding: 'utf8' });
			} else {
				await this.run(
					[
						'drive',
						'+download',
						/^https:\/\//i.test(r.document) ? '--url' : '--file-token',
						r.document,
						'--output',
						output,
					],
					r.projectPath
				);
			}
			return { ok: true, filePath: output, message: '已下载到当前项目文件夹。' };
		}
		throw new Error('不支持的飞书操作。');
	}
}
