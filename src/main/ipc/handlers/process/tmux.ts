import { parseTmuxSessions, type TmuxListing, type TmuxBinding } from '../../../../shared/tmux';
import { execFileNoThrow } from '../../../utils/execFile';
import { buildSshCommand, execSshCommand } from '../../../utils/ssh-command-builder';
import type { SshRemoteConfig } from '../../../../shared/types';

import { app } from 'electron';
import path from 'node:path';
import os from 'node:os';
import { windowsTmux, windowsClientArgs } from './windowsTmux';
import { buildPtyTerminalEnv } from '../../../process-manager/utils/envBuilder';

function bundledWindowsTmux(vars: Record<string, string> = {}) {
	const root = app.isPackaged
		? path.join(process.resourcesPath, 'msys2')
		: path.join(app.getAppPath(), '.cldex-msys2', 'runtime');
	return windowsTmux(
		root,
		os.homedir(),
		os.tmpdir(),
		vars.PATH || vars.Path || process.env.PATH || ''
	);
}

export async function prepareLocalTmux(
	binding: TmuxBinding,
	args: string[],
	cwd: string,
	vars: Record<string, string>
) {
	if (process.platform !== 'win32') return { command: localTmux(), args, shellEnvVars: vars };
	const runtime = bundledWindowsTmux(vars);
	const clientArgs = windowsClientArgs(binding);
	const shellEnvVars = { ...vars, ...runtime.env };
	if (binding.create) {
		// Start the server outside ConPTY. Windows kills the client's process tree on tab close.
		const result = await execFileNoThrow(
			runtime.command,
			['new-session', '-d', '-s', binding.name],
			cwd,
			{ timeout: 10000, env: buildPtyTerminalEnv(shellEnvVars) }
		);
		if (result.exitCode !== 0 && !/duplicate session:/i.test(result.stderr))
			throw new Error('MSYS2 tmux: ' + result.stderr);
	}
	return { command: runtime.client, args: clientArgs, shellEnvVars };
}

export function localTmux() {
	const executable = require.resolve(`@rynx-ai/tmux-${process.platform}-${process.arch}/bin/tmux`);
	return executable.replace(/([\\/])app\.asar([\\/])/, '$1app.asar.unpacked$2');
}

export async function listTmuxSessions(remote: SshRemoteConfig | null): Promise<TmuxListing> {
	const args = [
		'list-sessions',
		'-F',
		'cldex-tmux:#{session_windows}:#{session_attached}:#{session_name}',
	];
	const result = await runTmux(remote, args);
	if (result.exitCode === 0) return { sessions: parseTmuxSessions(result.stdout) };
	if (
		result.exitCode === 1 &&
		/no server running|no sessions|error connecting to .*No such file/i.test(result.stderr)
	)
		return { sessions: [] };
	return {
		sessions: [],
		error:
			result.exitCode === 'ENOENT' || result.exitCode === 127
				? 'missing'
				: remote && result.exitCode === 255
					? 'connection'
					: 'failed',
	};
}

export async function runTmux(remote: SshRemoteConfig | null, args: string[]) {
	const options = { timeout: 10000 };
	if (!remote && process.platform === 'win32') {
		const runtime = bundledWindowsTmux();
		return execFileNoThrow(runtime.command, args, undefined, {
			...options,
			env: buildPtyTerminalEnv(runtime.env),
		});
	}
	return remote
		? await execSshCommand(
				remote,
				await buildSshCommand(remote, { command: 'tmux', args }),
				options
			)
		: await execFileNoThrow(localTmux(), args, undefined, options);
}
