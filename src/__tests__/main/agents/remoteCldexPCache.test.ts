import { describe, it, expect, beforeEach } from 'vitest';
import {
	setRemoteCldexPAvailable,
	getRemoteCldexPAvailable,
	isRemoteCldexPProbeStale,
	REMOTE_CLDEX_P_TTL_MS,
	__clearRemoteCldexPCache,
} from '../../../main/agents/remoteCldexPCache';

describe('remoteCldexPCache', () => {
	beforeEach(() => {
		__clearRemoteCldexPCache();
	});

	it('returns undefined for a never-probed remote', () => {
		expect(getRemoteCldexPAvailable('remote-1')).toBeUndefined();
	});

	it('returns undefined for a missing/empty remote id', () => {
		expect(getRemoteCldexPAvailable(undefined)).toBeUndefined();
		expect(getRemoteCldexPAvailable(null)).toBeUndefined();
		expect(getRemoteCldexPAvailable('')).toBeUndefined();
	});

	it('records and reads back availability keyed by remote id', () => {
		setRemoteCldexPAvailable('remote-1', true);
		setRemoteCldexPAvailable('remote-2', false);
		expect(getRemoteCldexPAvailable('remote-1')).toBe(true);
		expect(getRemoteCldexPAvailable('remote-2')).toBe(false);
	});

	it('ignores a set with an empty remote id', () => {
		setRemoteCldexPAvailable('', true);
		expect(getRemoteCldexPAvailable('')).toBeUndefined();
	});

	it('treats a never-probed (or empty) remote as stale', () => {
		expect(isRemoteCldexPProbeStale('remote-1')).toBe(true);
		expect(isRemoteCldexPProbeStale(undefined)).toBe(true);
	});

	it('treats a fresh result as not stale and an expired one as stale', () => {
		const t0 = 1_000_000;
		setRemoteCldexPAvailable('remote-1', true, t0);
		expect(isRemoteCldexPProbeStale('remote-1', t0 + REMOTE_CLDEX_P_TTL_MS - 1)).toBe(false);
		expect(isRemoteCldexPProbeStale('remote-1', t0 + REMOTE_CLDEX_P_TTL_MS + 1)).toBe(true);
	});
});
