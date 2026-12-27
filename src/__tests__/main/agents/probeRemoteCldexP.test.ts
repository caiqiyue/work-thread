import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the SSH plumbing so the probe never touches a real network.
const execFileNoThrow = vi.fn();
vi.mock('../../../main/utils/execFile', () => ({
	execFileNoThrow: (...args: unknown[]) => execFileNoThrow(...args),
}));
const buildSshCommand = vi
	.fn()
	.mockResolvedValue({ command: 'ssh', args: ['host', 'cldex-p --version'] });
vi.mock('../../../main/utils/ssh-command-builder', async (importOriginal) => ({
	// The real execSshCommand runs the mocked execFileNoThrow.
	...(await importOriginal<typeof import('../../../main/utils/ssh-command-builder')>()),
	buildSshCommand: (...args: unknown[]) => buildSshCommand(...args),
}));

import {
	probeRemoteCldexP,
	ensureRemoteCldexPProbed,
} from '../../../main/agents/probeRemoteCldexP';
import {
	getRemoteCldexPAvailable,
	__clearRemoteCldexPCache,
} from '../../../main/agents/remoteCldexPCache';
import type { SshRemoteConfig } from '../../../shared/types';

const remote: SshRemoteConfig = {
	id: 'remote-1',
	name: 'Test',
	host: 'example.com',
	port: 22,
	username: '',
	privateKeyPath: '',
	enabled: true,
};

describe('probeRemoteCldexP', () => {
	beforeEach(() => {
		__clearRemoteCldexPCache();
		execFileNoThrow.mockReset();
		buildSshCommand.mockClear();
	});

	it('launch-tests `cldex-p --version` rather than checking the path', async () => {
		execFileNoThrow.mockResolvedValue({ exitCode: 0, stdout: '0.16.20-RC\n', stderr: '' });
		await probeRemoteCldexP(remote);
		// The probe must actually run cldex-p, not just `command -v` it.
		expect(buildSshCommand).toHaveBeenCalledWith(
			remote,
			expect.objectContaining({ command: 'cldex-p', args: ['--version'] })
		);
	});

	it('caches true when cldex-p launches (exit 0 with a version line)', async () => {
		execFileNoThrow.mockResolvedValue({ exitCode: 0, stdout: '0.16.20-RC\n', stderr: '' });
		const r = await probeRemoteCldexP(remote);
		expect(r).toBe(true);
		expect(getRemoteCldexPAvailable('remote-1')).toBe(true);
	});

	it('caches false when cldex-p is not installed (exit 127)', async () => {
		execFileNoThrow.mockResolvedValue({
			exitCode: 127,
			stdout: '',
			stderr: 'bash: cldex-p: command not found',
		});
		const r = await probeRemoteCldexP(remote);
		expect(r).toBe(false);
		expect(getRemoteCldexPAvailable('remote-1')).toBe(false);
	});

	it('caches false when cldex-p exists but cannot launch (node/node-pty missing)', async () => {
		// The file is on PATH (so a `command -v` check would wrongly pass), but the
		// launch fails - exactly the case a path-only probe would miss.
		execFileNoThrow.mockResolvedValue({
			exitCode: 1,
			stdout: '',
			stderr: "Error: Cannot find module 'node-pty'",
		});
		const r = await probeRemoteCldexP(remote);
		expect(r).toBe(false);
		expect(getRemoteCldexPAvailable('remote-1')).toBe(false);
	});

	it('caches false when exit is 0 but the output is not a version (unexpected shell echo)', async () => {
		execFileNoThrow.mockResolvedValue({
			exitCode: 0,
			stdout: 'welcome to my server\n',
			stderr: '',
		});
		const r = await probeRemoteCldexP(remote);
		expect(r).toBe(false);
		expect(getRemoteCldexPAvailable('remote-1')).toBe(false);
	});

	it('returns null and leaves the cache unknown on a connection error', async () => {
		execFileNoThrow.mockResolvedValue({
			exitCode: 255,
			stdout: '',
			stderr: 'ssh: connect to host example.com port 22: Connection refused',
		});
		const r = await probeRemoteCldexP(remote);
		expect(r).toBeNull();
		expect(getRemoteCldexPAvailable('remote-1')).toBeUndefined();
	});
});

describe('ensureRemoteCldexPProbed', () => {
	beforeEach(() => {
		__clearRemoteCldexPCache();
		execFileNoThrow.mockReset();
	});

	it('probes once on a cold cache, then serves the cached result without re-probing', async () => {
		execFileNoThrow.mockResolvedValue({ exitCode: 1, stdout: '', stderr: '' });
		const first = await ensureRemoteCldexPProbed(remote);
		expect(first).toBe(false);
		expect(execFileNoThrow).toHaveBeenCalledTimes(1);

		// Fresh cache: no second probe.
		const second = await ensureRemoteCldexPProbed(remote);
		expect(second).toBe(false);
		expect(execFileNoThrow).toHaveBeenCalledTimes(1);
	});
});
