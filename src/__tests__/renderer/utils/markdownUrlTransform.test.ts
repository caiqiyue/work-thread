import { describe, it, expect } from 'vitest';
import { urlTransformAllowingCldex } from '../../../renderer/utils/markdownUrlTransform';

describe('urlTransformAllowingCldex', () => {
	it('keeps http(s) and internal schemes', () => {
		expect(urlTransformAllowingCldex('https://x.com')).toBe('https://x.com');
		expect(urlTransformAllowingCldex('cldex://agent/1')).toBe('cldex://agent/1');
		expect(urlTransformAllowingCldex('file:///tmp/a.png')).toBe('file:///tmp/a.png');
	});

	it('keeps routing-hinted http(s) URLs intact for the click handler', () => {
		expect(urlTransformAllowingCldex('cldex+https://x.com/p')).toBe('cldex+https://x.com/p');
		expect(urlTransformAllowingCldex('system+http://localhost:5173')).toBe(
			'system+http://localhost:5173'
		);
	});

	it('blanks a hint in front of a dangerous scheme', () => {
		expect(urlTransformAllowingCldex('cldex+javascript:alert(1)')).toBe('');
		expect(urlTransformAllowingCldex('javascript:alert(1)')).toBe('');
	});
});
