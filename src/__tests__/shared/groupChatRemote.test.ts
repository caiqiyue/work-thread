import { describe, it, expect } from 'vitest';
import { toRemoteGroupChatState, withParticipantMentions } from '../../shared/groupChatRemote';
import type { GroupChat } from '../../shared/group-chat-types';

const baseChat: GroupChat = {
	id: 'chat-1',
	name: 'Cldex Release',
	createdAt: 0,
	moderatorAgentId: 'claude-code',
	moderatorSessionId: 'group-chat-chat-1-moderator',
	participants: [
		{ name: 'rc', agentId: 'claude-code', sessionId: 'proc-rc', addedAt: 0 },
		{ name: 'cldex.invalid', agentId: 'codex', sessionId: 'proc-web', addedAt: 0 },
	],
	logPath: '/tmp/log',
	imagesDir: '/tmp/images',
};

describe('toRemoteGroupChatState', () => {
	it('maps the chat name to topic and each participant agent type to toolType', () => {
		const state = toRemoteGroupChatState(baseChat, 'idle');
		expect(state.topic).toBe('Cldex Release');
		expect(state.participants).toEqual([
			{ sessionId: 'proc-rc', name: 'rc', toolType: 'claude-code' },
			{ sessionId: 'proc-web', name: 'cldex.invalid', toolType: 'codex' },
		]);
		expect(state.messages).toEqual([]);
		expect(state.moderatorAgentId).toBe('claude-code');
	});

	it('reports any non-idle state as active', () => {
		expect(toRemoteGroupChatState(baseChat, 'idle').isActive).toBe(false);
		expect(toRemoteGroupChatState(baseChat, 'moderator-thinking').isActive).toBe(true);
		expect(toRemoteGroupChatState(baseChat, 'agent-working')).toMatchObject({
			isActive: true,
			state: 'agent-working',
		});
	});

	it('carries the unread dot, defaulting to false', () => {
		expect(toRemoteGroupChatState(baseChat, 'idle').unread).toBe(false);
		expect(toRemoteGroupChatState(baseChat, 'idle', [], true).unread).toBe(true);
	});

	it('marks user lines as user and everything else as assistant, with epoch timestamps', () => {
		const state = toRemoteGroupChatState(baseChat, 'idle', [
			{ timestamp: '2026-09-26T10:00:00.000Z', from: 'user', content: 'go' },
			{ timestamp: '2026-09-26T10:00:05.000Z', from: 'moderator', content: 'on it' },
		]);
		expect(state.messages.map((m) => [m.role, m.participantName, m.content])).toEqual([
			['user', 'user', 'go'],
			['assistant', 'moderator', 'on it'],
		]);
		expect(state.messages[1].timestamp).toBe(Date.parse('2026-09-26T10:00:05.000Z'));
		expect(new Set(state.messages.map((m) => m.id)).size).toBe(2);
	});
});

describe('withParticipantMentions', () => {
	it('prefixes every participant the body does not mention', () => {
		expect(withParticipantMentions('Cut the release.', ['rc', 'cldex.invalid'])).toBe(
			'@rc @cldex.invalid\n\nCut the release.'
		);
	});

	it('leaves the body alone when every participant is already mentioned', () => {
		const body = '@rc owns the RC. **@cldex.invalid** announces.';
		expect(withParticipantMentions(body, ['rc', 'cldex.invalid'])).toBe(body);
	});

	it('only adds the missing ones, hyphenating names with spaces', () => {
		expect(withParticipantMentions('@rc go', ['rc', 'Web Site'])).toBe('@Web-Site\n\n@rc go');
	});

	it('treats a hyphenated mention as matching a spaced name', () => {
		expect(withParticipantMentions('@Web-Site go', ['Web Site'])).toBe('@Web-Site go');
	});
});
