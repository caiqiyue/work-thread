/** Read older local profiles without changing their files or user-authored paths. */
import * as fs from 'fs';
import path from 'path';
import { atomicWriteFileSync, withFileLockSync } from './crossProcessLock';

// These names exist only for backwards compatibility with previously saved data.
const LEGACY_NAME = 'maestro';
const LEGACY_TITLE = 'Maestro';

export function resolveLegacyProfileDir(preferred: string): string {
	if (fs.existsSync(preferred)) return preferred;
	const name = path.basename(preferred);
	const candidates = name.endsWith('-dev') ? [`${LEGACY_NAME}-dev`] : [LEGACY_NAME, LEGACY_TITLE];
	return (
		candidates
			.map((candidate) => path.join(path.dirname(preferred), candidate))
			.find((candidate) => {
				try {
					return fs.statSync(candidate).isDirectory();
				} catch {
					return false;
				}
			}) ?? preferred
	);
}

const settingsKeys = new Map([
	['maestroCue', 'cldexCue'],
	['maestroPMode', 'cldexPMode'],
	['maestroPPath', 'cldexPPath'],
	['enableMaestroP', 'enableCldexP'],
]);

function migrateKeys(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(migrateKeys);
	if (value && typeof value === 'object') {
		return Object.fromEntries(
			Object.entries(value).map(([key, item]) => [settingsKeys.get(key) ?? key, migrateKeys(item)])
		);
	}
	// Paths, credentials, transcripts and other user values must remain byte-for-byte intact.
	return value;
}

/** Copy legacy JSON stores once. Existing cldex stores and originals are never overwritten. */
export function migrateLegacyStoreFiles(directory: string): void {
	if (!fs.existsSync(directory)) return;
	const names = fs
		.readdirSync(directory)
		.filter((name) => name.startsWith(`${LEGACY_NAME}-`) && name.endsWith('.json'));
	if (names.length === 0) return;
	withFileLockSync(path.join(directory, '.cldex-profile-migration.lock'), () => {
		for (const name of names) {
			const destination = path.join(directory, name.replace(LEGACY_NAME, 'cldex'));
			if (fs.existsSync(destination)) continue;
			const source = path.join(directory, name);
			const parsed: unknown = JSON.parse(fs.readFileSync(source, 'utf8').replace(/^\uFEFF/, ''));
			atomicWriteFileSync(destination, JSON.stringify(migrateKeys(parsed), null, '\t'));
		}
	});
}
