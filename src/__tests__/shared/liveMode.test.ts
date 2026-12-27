import { describe, it, expect } from 'vitest';
import {
	isTunnelToken,
	namedTunnelKind,
	normalizeTunnelHostname,
	parseNamedTunnelInput,
	readNamedTunnelConfig,
	summarizeNamedTunnel,
} from '../../shared/liveMode';

const TOKEN = btoa(
	JSON.stringify({
		a: '0123456789abcdef0123456789abcdef',
		t: '11111111-2222-3333-4444-555555555555',
		s: 'c2VjcmV0LXNlY3JldC1zZWNyZXQ=',
	})
);

describe('normalizeTunnelHostname', () => {
	it('keeps a plain hostname, lowercased', () => {
		expect(normalizeTunnelHostname('Cldex.Example.com')).toBe('cldex.example.com');
	});

	it('drops a scheme, a path, a query, and a trailing dot', () => {
		expect(normalizeTunnelHostname('https://cldex.example.com/abc?x=1')).toBe('cldex.example.com');
		expect(normalizeTunnelHostname('  cldex.example.com.  ')).toBe('cldex.example.com');
	});

	it('rejects something that is not a hostname', () => {
		expect(normalizeTunnelHostname('')).toBeNull();
		expect(normalizeTunnelHostname('localhost')).toBeNull();
		expect(normalizeTunnelHostname('not a host.com')).toBeNull();
		expect(normalizeTunnelHostname('-bad.example.com')).toBeNull();
	});

	it('rejects a quick tunnel address, which cannot be kept', () => {
		expect(normalizeTunnelHostname('https://abc-def.trycloudflare.com')).toBeNull();
	});
});

describe('isTunnelToken / namedTunnelKind', () => {
	it('recognizes a dashboard connector token', () => {
		expect(isTunnelToken(TOKEN)).toBe(true);
		expect(namedTunnelKind(TOKEN)).toBe('token');
	});

	it('treats a tunnel name or UUID as a locally managed tunnel', () => {
		expect(isTunnelToken('cldex')).toBe(false);
		expect(namedTunnelKind('cldex')).toBe('name');
		expect(namedTunnelKind('11111111-2222-3333-4444-555555555555')).toBe('name');
	});

	it('rejects base64 that is not a token, and junk', () => {
		const notToken = btoa(JSON.stringify({ hello: 'world', padding: 'x'.repeat(40) }));
		expect(isTunnelToken(notToken)).toBe(false);
		expect(namedTunnelKind('has spaces in it')).toBeNull();
		expect(namedTunnelKind('')).toBeNull();
	});
});

describe('parseNamedTunnelInput', () => {
	it('returns a normalized config', () => {
		expect(
			parseNamedTunnelInput({ hostname: 'https://Cldex.example.com/', tunnel: `  ${TOKEN}\n` })
		).toEqual({ config: { hostname: 'cldex.example.com', tunnel: TOKEN } });
	});

	it('says what to fix', () => {
		expect(parseNamedTunnelInput({ hostname: 'nope', tunnel: TOKEN })).toMatchObject({
			error: expect.stringMatching(/public hostname/),
		});
		expect(parseNamedTunnelInput({ hostname: 'cldex.example.com', tunnel: 'a b' })).toMatchObject({
			error: expect.stringMatching(/tunnel token/),
		});
	});
});

describe('parseNamedTunnelInput: a cut-short token', () => {
	it('says the token is incomplete instead of treating it as a tunnel name', () => {
		expect(
			parseNamedTunnelInput({ hostname: 'cldex.example.com', tunnel: TOKEN.slice(0, 50) })
		).toMatchObject({ error: expect.stringMatching(/incomplete/) });
	});
});

describe('readNamedTunnelConfig', () => {
	it('reads a saved config back and drops a malformed one', () => {
		expect(readNamedTunnelConfig({ hostname: 'cldex.example.com', tunnel: 'cldex' })).toEqual({
			hostname: 'cldex.example.com',
			tunnel: 'cldex',
		});
		expect(readNamedTunnelConfig(null)).toBeNull();
		expect(readNamedTunnelConfig({ hostname: 'cldex.example.com' })).toBeNull();
		expect(readNamedTunnelConfig({ hostname: 'x', tunnel: 'cldex' })).toBeNull();
	});
});

describe('summarizeNamedTunnel', () => {
	it('never carries the token', () => {
		const summary = summarizeNamedTunnel({ hostname: 'cldex.example.com', tunnel: TOKEN }, 4321);
		expect(summary).toEqual({
			hostname: 'cldex.example.com',
			kind: 'token',
			name: null,
			service: 'http://127.0.0.1:4321',
		});
		expect(JSON.stringify(summary)).not.toContain(TOKEN);
	});

	it('names a locally managed tunnel and has no service while Live is off', () => {
		expect(summarizeNamedTunnel({ hostname: 'cldex.example.com', tunnel: 'cldex' }, null)).toEqual({
			hostname: 'cldex.example.com',
			kind: 'name',
			name: 'cldex',
			service: null,
		});
	});
});
