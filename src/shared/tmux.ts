export interface TmuxBinding {
	name: string;
	remoteId: string | null;
	create: boolean;
}
export interface TmuxSessionInfo {
	name: string;
	windows: number;
	clients: number;
}
export interface TmuxListing {
	sessions: TmuxSessionInfo[];
	error?: 'missing' | 'connection' | 'unsupported' | 'failed';
}
export function validTmuxName(name: unknown): name is string {
	return typeof name === 'string' && /^[\p{L}\p{N}_][\p{L}\p{N}_-]{0,63}$/u.test(name);
}
export function tmuxArgs(binding: TmuxBinding, remoteId: string | null): string[] {
	if (
		!validTmuxName(binding?.name) ||
		binding.remoteId !== remoteId ||
		typeof binding.create !== 'boolean' ||
		(remoteId !== null && (typeof remoteId !== 'string' || !remoteId.trim()))
	)
		throw new Error('Invalid tmux target');
	return binding.create
		? ['new-session', '-A', '-s', binding.name]
		: ['attach-session', '-t', '=' + binding.name];
}
export function parseTmuxSessions(output: string): TmuxSessionInfo[] {
	return output.split(/\r?\n/).flatMap((line) => {
		const match = /^cldex-tmux:(\d+):(\d+):(.+)$/.exec(line);
		if (!match) return [];
		return [{ name: match[3], windows: Number(match[1]), clients: Number(match[2]) }];
	});
}

export type TmuxSplit = 'left-right' | 'top-bottom';
export function splitTmuxArgs(name: string, direction: TmuxSplit) {
	if (!validTmuxName(name) || (direction !== 'left-right' && direction !== 'top-bottom'))
		throw new Error('Invalid tmux split');
	return [
		'split-window',
		direction === 'left-right' ? '-h' : '-v',
		'-t',
		'=' + name + ':',
		'-c',
		'#{pane_current_path}',
	];
}
export function shouldReconnectTmux(
	exitCode: number | undefined,
	elapsedMs: number,
	signal: number | undefined
) {
	return exitCode === 255 && !signal && elapsedMs >= 15000;
}
