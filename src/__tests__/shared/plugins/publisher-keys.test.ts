import { describe, it, expect } from 'vitest';
import { CLDEX_PUBLISHER_KEYS, resolveTrustedKeys } from '../../../shared/plugins/publisher-keys';

describe('resolveTrustedKeys', () => {
	it('unions the built-in publisher anchor with user keys, trimmed and de-duplicated', () => {
		expect(resolveTrustedKeys(['userA', '  userB  ', 'userA', ''])).toEqual([
			...CLDEX_PUBLISHER_KEYS,
			'userA',
			'userB',
		]);
	});

	it('returns just the anchor when there are no user keys', () => {
		expect(resolveTrustedKeys([])).toEqual([...CLDEX_PUBLISHER_KEYS]);
	});

	it('drops blank and whitespace-only user keys', () => {
		expect(resolveTrustedKeys(['', '   '])).toEqual([...CLDEX_PUBLISHER_KEYS]);
	});
});
