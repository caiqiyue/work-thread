import { win32 as path } from 'node:path';
import { tmuxArgs, type TmuxBinding } from '../../../../shared/tmux';

function msysPath(value: string) {
	return value
		.replaceAll('\\', '/')
		.replace(/^([a-z]):\//i, (_, drive: string) => '/' + drive.toLowerCase() + '/');
}

// Keep MSYS2 scoped to the child. Both control commands and clients must use
// the same user-writable socket directory, including under Program Files.
export function windowsTmux(root: string, home: string, temp: string, searchPath: string) {
	const bin = path.join(root, 'usr', 'bin');
	return {
		command: path.join(bin, 'tmux.exe'),
		client: path.join(bin, 'script.exe'),
		env: {
			PATH: bin + ';' + searchPath,
			MSYSTEM: 'MSYS',
			SHELL: '/usr/bin/bash',
			HOME: msysPath(home),
			TERM: 'xterm-256color',
			TERMINFO: '/usr/share/terminfo',
			LANG: 'C.UTF-8',
			TMUX_TMPDIR: msysPath(temp),
			TMPDIR: msysPath(temp),
		},
	};
}

export function windowsClientArgs(binding: TmuxBinding) {
	// tmuxArgs validates the name before it is used in script's shell command.
	const attach = tmuxArgs({ ...binding, create: false }, null);
	return ['-q', '-e', '-c', 'exec /usr/bin/tmux ' + attach.join(' '), '/dev/null'];
}
