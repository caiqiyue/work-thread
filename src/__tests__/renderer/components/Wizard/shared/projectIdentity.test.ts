import { describe, expect, it } from 'vitest';
import {
	defaultAgentNameForPath,
	projectNameFromPath,
} from '../../../../../renderer/components/Wizard/shared/projectIdentity';

describe('projectNameFromPath', () => {
	it('names the project after its folder', () => {
		expect(projectNameFromPath('/Users/developer/Projects/Cldex')).toBe('Cldex');
	});

	it('ignores a trailing separator', () => {
		expect(projectNameFromPath('/Users/developer/Projects/Cldex/')).toBe('Cldex');
	});

	it('reads a Windows path', () => {
		expect(projectNameFromPath('C:\\Users\\developer\\Projects\\Cldex')).toBe('Cldex');
	});

	it('falls back when there is no folder name', () => {
		expect(projectNameFromPath('')).toBe('this project');
		expect(projectNameFromPath('   ')).toBe('this project');
	});
});

describe('defaultAgentNameForPath', () => {
	it('suggests the folder name when it is free', () => {
		expect(defaultAgentNameForPath('/Projects/Cldex', ['Something Else'])).toBe('Cldex');
	});

	it('avoids a name already in use, case-insensitively', () => {
		expect(defaultAgentNameForPath('/Projects/Cldex', ['cldex'])).toBe('Cldex 2');
	});

	it('keeps counting past the first collision', () => {
		expect(defaultAgentNameForPath('/Projects/Cldex', ['Cldex', 'Cldex 2'])).toBe('Cldex 3');
	});

	it('returns an empty string when the path yields no name', () => {
		expect(defaultAgentNameForPath('', [])).toBe('');
	});
});
