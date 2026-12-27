import { afterEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { migrateLegacyStoreFiles, resolveLegacyProfileDir } from '../../shared/legacyData';

const roots: string[] = [];
function createRoot(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cldex-migration-'));
	roots.push(root);
	return root;
}

afterEach(() => {
	for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe('local profile compatibility', () => {
	it('keeps new profiles independent and falls back only to an existing old profile', () => {
		const root = createRoot();
		const preferred = path.join(root, 'cldex-dev');
		const legacy = path.join(root, 'maestro-dev');
		expect(resolveLegacyProfileDir(preferred)).toBe(preferred);
		fs.mkdirSync(legacy);
		expect(resolveLegacyProfileDir(preferred)).toBe(legacy);
		fs.mkdirSync(preferred);
		expect(resolveLegacyProfileDir(preferred)).toBe(preferred);
	});

	it('copies stores and migrates application keys without changing paths or transcript text', () => {
		const root = createRoot();
		const original = JSON.stringify({
			encoreFeatures: { maestroCue: true },
			cwd: '/home/user/maestro-project',
			projectPaths: { '/home/user/maestro-project': true },
			text: 'maestro is user-authored text',
		});
		const source = path.join(root, 'maestro-settings.json');
		fs.writeFileSync(source, original);
		migrateLegacyStoreFiles(root);
		expect(JSON.parse(fs.readFileSync(path.join(root, 'cldex-settings.json'), 'utf8'))).toEqual({
			encoreFeatures: { cldexCue: true },
			cwd: '/home/user/maestro-project',
			projectPaths: { '/home/user/maestro-project': true },
			text: 'maestro is user-authored text',
		});
		expect(fs.readFileSync(source, 'utf8')).toBe(original);
	});

	it('never overwrites a new store on repeated migration', () => {
		const root = createRoot();
		fs.writeFileSync(path.join(root, 'maestro-sessions.json'), '{"sessions":[]}');
		const destination = path.join(root, 'cldex-sessions.json');
		fs.writeFileSync(destination, '{"sessions":[{"id":"keep"}]}');
		migrateLegacyStoreFiles(root);
		migrateLegacyStoreFiles(root);
		expect(fs.readFileSync(destination, 'utf8')).toBe('{"sessions":[{"id":"keep"}]}');
	});

	it('does not copy non-store credentials or create missing directories', () => {
		const root = createRoot();
		fs.writeFileSync(path.join(root, 'auth.json'), '{"secret":"synthetic"}');
		migrateLegacyStoreFiles(root);
		expect(fs.readdirSync(root)).toEqual(['auth.json']);
		migrateLegacyStoreFiles(path.join(root, 'absent'));
		expect(fs.existsSync(path.join(root, 'absent'))).toBe(false);
	});
});
