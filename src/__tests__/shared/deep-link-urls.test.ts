/**
 * Tests for src/shared/deep-link-urls.ts
 */

import { describe, it, expect } from 'vitest';
import {
	buildSessionDeepLink,
	buildGroupDeepLink,
	buildFileDeepLink,
	buildPromptLinkUrl,
	parseCldexDeepLink,
	redactDeepLinkUrl,
} from '../../shared/deep-link-urls';

describe('buildSessionDeepLink', () => {
	it('should build a session-only deep link', () => {
		expect(buildSessionDeepLink('abc123')).toBe('cldex://session/abc123');
	});

	it('should build a session + tab deep link', () => {
		expect(buildSessionDeepLink('abc123', 'tab456')).toBe('cldex://session/abc123/tab/tab456');
	});

	it('should URI-encode session IDs with special characters', () => {
		expect(buildSessionDeepLink('id/with/slashes')).toBe(
			`cldex://session/${encodeURIComponent('id/with/slashes')}`
		);
	});

	it('should URI-encode tab IDs with special characters', () => {
		expect(buildSessionDeepLink('sess', 'tab?special')).toBe(
			`cldex://session/sess/tab/${encodeURIComponent('tab?special')}`
		);
	});

	it('should not include tab segment when tabId is undefined', () => {
		expect(buildSessionDeepLink('abc123', undefined)).toBe('cldex://session/abc123');
	});
});

describe('buildGroupDeepLink', () => {
	it('should build a group deep link', () => {
		expect(buildGroupDeepLink('grp789')).toBe('cldex://group/grp789');
	});

	it('should URI-encode group IDs with special characters', () => {
		expect(buildGroupDeepLink('group/name')).toBe(
			`cldex://group/${encodeURIComponent('group/name')}`
		);
	});
});

describe('parseCldexDeepLink', () => {
	it('parses focus URLs', () => {
		expect(parseCldexDeepLink('cldex://focus')).toEqual({ action: 'focus' });
		expect(parseCldexDeepLink('cldex://')).toEqual({ action: 'focus' });
		expect(parseCldexDeepLink('cldex:')).toEqual({ action: 'focus' });
	});

	it('parses session URLs with and without tabs', () => {
		expect(parseCldexDeepLink('cldex://session/abc123')).toEqual({
			action: 'session',
			sessionId: 'abc123',
		});
		expect(parseCldexDeepLink('cldex://session/abc123/tab/tab456')).toEqual({
			action: 'session',
			sessionId: 'abc123',
			tabId: 'tab456',
		});
	});

	it('decodes URI-encoded IDs', () => {
		expect(parseCldexDeepLink('cldex://session/session%20with%20space')).toEqual({
			action: 'session',
			sessionId: 'session with space',
		});
		expect(parseCldexDeepLink('cldex://group/group%20name')).toEqual({
			action: 'group',
			groupId: 'group name',
		});
	});

	it('parses Windows-style URLs without double slash', () => {
		expect(parseCldexDeepLink('cldex:session/abc123')).toEqual({
			action: 'session',
			sessionId: 'abc123',
		});
	});

	it('returns null for unrecognized resources and malformed inputs', () => {
		expect(parseCldexDeepLink('cldex://unknown/abc')).toBeNull();
		expect(parseCldexDeepLink('cldex://session')).toBeNull();
		expect(parseCldexDeepLink('cldex://session/')).toBeNull();
		expect(parseCldexDeepLink('cldex://group')).toBeNull();
	});

	it('parses file URLs with and without line fragments', () => {
		const path = '/Users/me/proj/notes.md';
		expect(parseCldexDeepLink(buildFileDeepLink('sess1', path))).toEqual({
			action: 'file',
			sessionId: 'sess1',
			filePath: path,
		});
		expect(parseCldexDeepLink(buildFileDeepLink('sess1', path, 42))).toEqual({
			action: 'file',
			sessionId: 'sess1',
			filePath: path,
			line: 42,
		});
	});

	it('ignores malformed line fragments on file URLs', () => {
		const url = `${buildFileDeepLink('sess1', '/x/y.md')}#L0`;
		expect(parseCldexDeepLink(url)).toEqual({
			action: 'file',
			sessionId: 'sess1',
			filePath: '/x/y.md',
		});
		const url2 = `${buildFileDeepLink('sess1', '/x/y.md')}#Lfoo`;
		expect(parseCldexDeepLink(url2)).toEqual({
			action: 'file',
			sessionId: 'sess1',
			filePath: '/x/y.md',
		});
	});

	it('round-trips file paths with spaces and special characters', () => {
		const path = '/Users/me/My Notes/2026 plan & ideas.md';
		const url = buildFileDeepLink('s', path, 7);
		expect(parseCldexDeepLink(url)).toEqual({
			action: 'file',
			sessionId: 's',
			filePath: path,
			line: 7,
		});
	});
});

describe('buildFileDeepLink', () => {
	it('encodes the file path so slashes do not break path-segment parsing', () => {
		const url = buildFileDeepLink('sess', '/a/b.md');
		expect(url).toBe(`cldex://file/sess/${encodeURIComponent('/a/b.md')}`);
	});

	it('omits the line fragment when line is undefined or non-positive', () => {
		expect(buildFileDeepLink('s', '/x.md')).not.toMatch(/#/);
		expect(buildFileDeepLink('s', '/x.md', 0)).not.toMatch(/#/);
		expect(buildFileDeepLink('s', '/x.md', -1)).not.toMatch(/#/);
	});

	it('emits #L<n> when line is a positive integer', () => {
		expect(buildFileDeepLink('s', '/x.md', 3)).toMatch(/#L3$/);
	});
});

describe('parseCldexDeepLink with malformed percent encoding', () => {
	it('preserves the raw segment instead of dropping the whole link', () => {
		expect(parseCldexDeepLink('cldex://session/abc%')).toEqual({
			action: 'session',
			sessionId: 'abc%',
		});
		expect(parseCldexDeepLink('cldex://session/s1/tab/tab%zz')).toEqual({
			action: 'session',
			sessionId: 's1',
			tabId: 'tab%zz',
		});
		expect(parseCldexDeepLink('cldex://group/g%E0%A4')).toEqual({
			action: 'group',
			groupId: 'g%E0%A4',
		});
	});

	it('still resolves file links whose path has a stray percent sign', () => {
		expect(parseCldexDeepLink('cldex://file/sess/report%20100%#L12')).toEqual({
			action: 'file',
			sessionId: 'sess',
			filePath: 'report%20100%',
			line: 12,
		});
	});

	it('decodes the segments that are well-formed even when a sibling is not', () => {
		expect(parseCldexDeepLink('cldex://file/my%20sess/bad%')).toEqual({
			action: 'file',
			sessionId: 'my sess',
			filePath: 'bad%',
		});
	});
});

describe('Prompt Link URLs (cldex://run/<token>)', () => {
	it('builds a run URL that carries only the token', () => {
		expect(buildPromptLinkUrl('abcDEF123_-')).toBe('cldex://run/abcDEF123_-');
	});

	it('parses a run URL into a run action with its token', () => {
		expect(parseCldexDeepLink('cldex://run/abcDEF123_-')).toEqual({
			action: 'run',
			token: 'abcDEF123_-',
		});
	});

	it('round-trips through the builder', () => {
		expect(parseCldexDeepLink(buildPromptLinkUrl('tok'))).toEqual({
			action: 'run',
			token: 'tok',
		});
	});

	it('refuses a run URL with extra path segments rather than ignoring them', () => {
		expect(parseCldexDeepLink('cldex://run/tok/agent/abc')).toBeNull();
	});

	it('refuses a run URL with no token', () => {
		expect(parseCldexDeepLink('cldex://run')).toBeNull();
		expect(parseCldexDeepLink('cldex://run/')).toBeNull();
	});

	it('handles the Windows cldex: form', () => {
		expect(parseCldexDeepLink('cldex:run/tok')).toEqual({ action: 'run', token: 'tok' });
	});
});

describe('redactDeepLinkUrl', () => {
	it('cuts a Prompt Link token to its first four characters', () => {
		expect(redactDeepLinkUrl('cldex://run/abcdefghijklmnop')).toBe('cldex://run/abcd...');
	});

	it('redacts the Windows form too', () => {
		expect(redactDeepLinkUrl('cldex:run/abcdefghijklmnop')).toBe('cldex:run/abcd...');
	});

	it('leaves every other cldex:// URL unchanged', () => {
		expect(redactDeepLinkUrl('cldex://session/abc/tab/def')).toBe('cldex://session/abc/tab/def');
		expect(redactDeepLinkUrl('cldex://focus')).toBe('cldex://focus');
	});
});
