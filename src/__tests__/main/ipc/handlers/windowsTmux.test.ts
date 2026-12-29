// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { windowsTmux, windowsClientArgs } from '../../../../main/ipc/handlers/process/windowsTmux';
import { prepareLocalTmux, runTmux } from '../../../../main/ipc/handlers/process/tmux';
import { execFileNoThrow } from '../../../../main/utils/execFile';

vi.mock('electron', () => ({
	app: { isPackaged: false, getAppPath: () => 'C:/Projects/Work Thread' },
}));
vi.mock('../../../../main/utils/execFile', () => ({ execFileNoThrow: vi.fn() }));
vi.mock('../../../../main/utils/ssh-command-builder', () => ({}));
vi.mock('../../../../main/process-manager/utils/envBuilder', () => ({
	buildPtyTerminalEnv: (env: object) => env,
}));

const binding = { name: '任务-1', remoteId: null, create: true };
describe('Windows local tmux', () => {
	beforeEach(() => {
		vi.stubGlobal(
			'process',
			new Proxy(process, {
				get(target, key) {
					return key === 'platform' ? 'win32' : Reflect.get(target, key);
				},
			})
		);
		vi.mocked(execFileNoThrow).mockResolvedValue({ exitCode: 0, stdout: '', stderr: '' });
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.clearAllMocks();
	});
	it('keeps executable paths separate from arguments and uses writable user directories', () => {
		const r = windowsTmux(
			'C:/Program Files/cldex/resources/msys2',
			'D:/Users/小明',
			'D:/Temp Dir',
			'C:/Windows'
		);
		expect(r.command).toBe('C:\\Program Files\\cldex\\resources\\msys2\\usr\\bin\\tmux.exe');
		expect(r.env.HOME).toBe('/d/Users/小明');
		expect(r.env.TMUX_TMPDIR).toBe('/d/Temp Dir');
		expect(r.env.PATH).toContain('usr\\bin;C:/Windows');
	});
	it('creates a detached server before attaching through the terminal client', async () => {
		const launch = await prepareLocalTmux(binding, [], 'C:/Workspace', { PROJECT: 'dev' });
		expect(execFileNoThrow).toHaveBeenCalledWith(
			expect.stringMatching(/tmux.exe$/),
			['new-session', '-d', '-s', '任务-1'],
			'C:/Workspace',
			expect.objectContaining({ env: expect.objectContaining({ PROJECT: 'dev' }) })
		);
		expect(launch.command).toMatch(/script.exe$/);
		expect(launch.args).toContain('exec /usr/bin/tmux attach-session -t =任务-1');
		await runTmux(null, ['list-sessions']);
		expect(vi.mocked(execFileNoThrow).mock.calls[1][3]).toMatchObject({
			env: { TMUX_TMPDIR: launch.shellEnvVars.TMUX_TMPDIR },
		});
	});
	it('never recreates a session on reconnect', async () => {
		await prepareLocalTmux({ ...binding, create: false }, [], 'C:/Workspace', {});
		expect(execFileNoThrow).not.toHaveBeenCalled();
	});
	it('rejects shell syntax and remote targets before local launch', () => {
		expect(() => windowsClientArgs({ ...binding, name: 'abc;exit' })).toThrow();
		expect(() => windowsClientArgs({ ...binding, remoteId: 'ssh' })).toThrow();
	});
	it('reports server startup errors instead of silently launching another shell', async () => {
		vi.mocked(execFileNoThrow).mockResolvedValueOnce({
			exitCode: 1,
			stderr: 'no socket',
			stdout: '',
		});
		await expect(prepareLocalTmux(binding, [], 'C:/Workspace', {})).rejects.toThrow('no socket');
	});
});
