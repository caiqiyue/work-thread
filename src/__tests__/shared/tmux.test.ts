import { describe, it, expect } from 'vitest';
import {
	shouldReconnectTmux,
	splitTmuxArgs,
	validTmuxName,
	tmuxArgs,
	parseTmuxSessions,
} from '../../shared/tmux';
describe('tmux tab targets', () => {
	it.each(['', '-x', 'a.b', 'a:b', 'a;exit', '$(whoami)', 'a b', 'a\n', 'x'.repeat(65), null])(
		'rejects %j',
		(value) => expect(validTmuxName(value)).toBe(false)
	);
	it('keeps detached and attached sessions separate from login output', () => {
		expect(parseTmuxSessions('welcome\r\ncldex-tmux:2:0:训练-1\ncldex-tmux:1:3:dev_env\n')).toEqual(
			[
				{ name: '训练-1', windows: 2, clients: 0 },
				{ name: 'dev_env', windows: 1, clients: 3 },
			]
		);
	});
	it('attaches exactly without evicting clients or creating a missing session', () => {
		const binding = { name: 'dev', remoteId: 'remote', create: false };
		expect(tmuxArgs(binding, 'remote')).toEqual(['attach-session', '-t', '=dev']);
		expect(() => tmuxArgs(binding, null)).toThrow();
		expect(() => tmuxArgs(binding, 'other')).toThrow();
		expect(tmuxArgs({ ...binding, create: true }, 'remote')).toEqual([
			'new-session',
			'-A',
			'-s',
			'dev',
		]);
	});
});

it('limits reconnection to an established SSH transport failure', () => {
	expect(shouldReconnectTmux(255, 15000, undefined)).toBe(true);
	expect(shouldReconnectTmux(255, 1000, undefined)).toBe(false);
	expect(shouldReconnectTmux(255, 60000, 9)).toBe(false);
	expect(shouldReconnectTmux(0, 60000, undefined)).toBe(false);
});
it('targets the exact session and inherits its working directory', () => {
	expect(splitTmuxArgs('job', 'left-right')).toEqual([
		'split-window',
		'-h',
		'-t',
		'=job:',
		'-c',
		'#{pane_current_path}',
	]);
	expect(splitTmuxArgs('job', 'top-bottom')[1]).toBe('-v');
	expect(() => splitTmuxArgs('a;echo', 'left-right')).toThrow();
});
