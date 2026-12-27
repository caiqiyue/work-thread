/**
 * Tests for claudeTokenMode.ts - the canonical collapse of the persisted
 * `(enableCldexP, cldexPMode)` pair into the tri-state token mode, and its
 * inverse. This pair is read by every Claude Code spawn surface, so the
 * migration semantics (legacy Adaptive toggle -> 'dynamic') must stay exact.
 */

import { describe, it, expect } from 'vitest';
import {
	getClaudeTokenMode,
	toClaudeTokenModeSource,
	getClaudeTokenSourceFields,
	autoRunCldexPMaxWaitSeconds,
	claudeTurnMayUseTui,
	isCldexPBinaryPath,
	type ClaudeTokenMode,
} from '../../shared/claudeTokenMode';

describe('getClaudeTokenMode', () => {
	it('returns api for null/undefined source', () => {
		expect(getClaudeTokenMode(null)).toBe('api');
		expect(getClaudeTokenMode(undefined)).toBe('api');
	});

	it('returns api when the opt-in is off (or absent)', () => {
		expect(getClaudeTokenMode({})).toBe('api');
		expect(getClaudeTokenMode({ enableCldexP: false })).toBe('api');
		// Even an explicit refinement is ignored while the opt-in is off.
		expect(getClaudeTokenMode({ enableCldexP: false, cldexPMode: 'interactive' })).toBe('api');
	});

	it('migrates a legacy opt-in with no refinement to dynamic', () => {
		// A pre-refinement session that only had the Adaptive toggle on must read
		// as its historical behavior: dynamic auto-switching.
		expect(getClaudeTokenMode({ enableCldexP: true })).toBe('dynamic');
	});

	it('honors an explicit refinement when the opt-in is on', () => {
		expect(getClaudeTokenMode({ enableCldexP: true, cldexPMode: 'interactive' })).toBe(
			'interactive'
		);
		expect(getClaudeTokenMode({ enableCldexP: true, cldexPMode: 'dynamic' })).toBe('dynamic');
	});

	describe('SSH default (sshEnabled option)', () => {
		it('defaults an UNCONFIGURED SSH agent to interactive (the remote TUI)', () => {
			// enableCldexP unset over SSH => default to the Max-plan TUI, not API.
			expect(getClaudeTokenMode({}, { sshEnabled: true })).toBe('interactive');
			expect(getClaudeTokenMode(undefined, { sshEnabled: true })).toBe('interactive');
			expect(getClaudeTokenMode(null, { sshEnabled: true })).toBe('interactive');
			expect(getClaudeTokenMode({ cldexPMode: 'dynamic' }, { sshEnabled: true })).toBe(
				'interactive'
			);
		});

		it('still honors an EXPLICIT api choice over SSH (false is not unset)', () => {
			expect(getClaudeTokenMode({ enableCldexP: false }, { sshEnabled: true })).toBe('api');
			expect(
				getClaudeTokenMode({ enableCldexP: false, cldexPMode: 'interactive' }, { sshEnabled: true })
			).toBe('api');
		});

		it('honors an explicit opt-in over SSH unchanged', () => {
			expect(
				getClaudeTokenMode({ enableCldexP: true, cldexPMode: 'interactive' }, { sshEnabled: true })
			).toBe('interactive');
			// dynamic is still surfaced here; resolveClaudeSpawnMode falls it back to api on SSH.
			expect(
				getClaudeTokenMode({ enableCldexP: true, cldexPMode: 'dynamic' }, { sshEnabled: true })
			).toBe('dynamic');
		});

		it('does NOT change the local (non-SSH) default for an unconfigured agent', () => {
			expect(getClaudeTokenMode({}, { sshEnabled: false })).toBe('api');
			expect(getClaudeTokenMode(undefined)).toBe('api');
		});

		describe('remote cldex-p availability (sshCldexPAvailable option)', () => {
			it('flips the unconfigured SSH default to api when the remote has no cldex-p', () => {
				expect(getClaudeTokenMode({}, { sshEnabled: true, sshCldexPAvailable: false })).toBe('api');
				expect(getClaudeTokenMode(undefined, { sshEnabled: true, sshCldexPAvailable: false })).toBe(
					'api'
				);
			});

			it('keeps the optimistic interactive default when availability is unknown or present', () => {
				expect(getClaudeTokenMode({}, { sshEnabled: true, sshCldexPAvailable: undefined })).toBe(
					'interactive'
				);
				expect(getClaudeTokenMode({}, { sshEnabled: true, sshCldexPAvailable: true })).toBe(
					'interactive'
				);
			});

			it('does not override an EXPLICIT opt-in even when the remote has no cldex-p', () => {
				// The selector / resolver enforce availability at spawn time; the stored
				// preference is left intact so it survives a transient probe miss.
				expect(
					getClaudeTokenMode(
						{ enableCldexP: true, cldexPMode: 'interactive' },
						{ sshEnabled: true, sshCldexPAvailable: false }
					)
				).toBe('interactive');
			});
		});
	});
});

describe('toClaudeTokenModeSource', () => {
	it('encodes each mode into the persisted pair, keeping the legacy boolean in sync', () => {
		expect(toClaudeTokenModeSource('api')).toEqual({
			enableCldexP: false,
			cldexPMode: 'dynamic',
		});
		expect(toClaudeTokenModeSource('interactive')).toEqual({
			enableCldexP: true,
			cldexPMode: 'interactive',
		});
		expect(toClaudeTokenModeSource('dynamic')).toEqual({
			enableCldexP: true,
			cldexPMode: 'dynamic',
		});
	});
});

describe('round-trip', () => {
	it('getClaudeTokenMode(toClaudeTokenModeSource(m)) === m for every mode', () => {
		const modes: ClaudeTokenMode[] = ['api', 'interactive', 'dynamic'];
		for (const mode of modes) {
			expect(getClaudeTokenMode(toClaudeTokenModeSource(mode))).toBe(mode);
		}
	});
});

describe('getClaudeTokenSourceFields', () => {
	// This extractor is the single source of truth every spawn surface that
	// can't hydrate from the persisted session (tab naming, background synopsis)
	// forwards. The contract: it always carries the COMPLETE triple so a Claude
	// turn resolves the same provider the chat would - a partial forward is the
	// bug class that silently downgrades Dynamic to TUI.
	const KEYS = ['enableCldexP', 'cldexPMode', 'cldexPPath'] as const;

	it('carries all three fields verbatim for every mode', () => {
		expect(
			getClaudeTokenSourceFields({
				enableCldexP: true,
				cldexPMode: 'dynamic',
				cldexPPath: '/opt/cldex-p',
			})
		).toEqual({ enableCldexP: true, cldexPMode: 'dynamic', cldexPPath: '/opt/cldex-p' });

		expect(getClaudeTokenSourceFields({ enableCldexP: true, cldexPMode: 'interactive' })).toEqual({
			enableCldexP: true,
			cldexPMode: 'interactive',
			cldexPPath: undefined,
		});

		expect(getClaudeTokenSourceFields({ enableCldexP: false })).toEqual({
			enableCldexP: false,
			cldexPMode: undefined,
			cldexPPath: undefined,
		});
	});

	it('preserves an explicit API opt-out (false must NOT collapse to undefined)', () => {
		// An explicit `false` is "user picked API". If a forward dropped it to
		// undefined, an SSH agent would revert to the interactive default.
		const out = getClaudeTokenSourceFields({ enableCldexP: false });
		expect(out.enableCldexP).toBe(false);
	});

	it('returns the full key set (never a partial) for null/undefined/empty input', () => {
		for (const src of [null, undefined, {}]) {
			const out = getClaudeTokenSourceFields(src);
			expect(Object.keys(out).sort()).toEqual([...KEYS].sort());
			expect(out).toEqual({
				enableCldexP: undefined,
				cldexPMode: undefined,
				cldexPPath: undefined,
			});
		}
	});

	it('ignores unrelated fields on the source object', () => {
		const out = getClaudeTokenSourceFields({
			enableCldexP: true,
			cldexPMode: 'dynamic',
			// @ts-expect-error - extra session fields must not leak through
			customModel: 'opus',
			cwd: '/tmp',
		});
		expect(Object.keys(out).sort()).toEqual([...KEYS].sort());
	});
});

describe('autoRunCldexPMaxWaitSeconds', () => {
	it("uses the Auto Run inactivity budget, not cldex-p's 300s", () => {
		expect(autoRunCldexPMaxWaitSeconds({ autoRunInactivityTimeoutMin: 30 })).toBe(1800);
	});

	it('treats an unset setting as its documented default (240 min)', () => {
		expect(autoRunCldexPMaxWaitSeconds({})).toBe(240 * 60);
	});

	it('falls back to the task duration cap when the inactivity watchdog is off', () => {
		expect(
			autoRunCldexPMaxWaitSeconds({
				autoRunInactivityTimeoutMin: 0,
				autoRunMaxTaskDurationMin: 90,
			})
		).toBe(5400);
	});

	it('gives a day when both watchdogs are off', () => {
		expect(
			autoRunCldexPMaxWaitSeconds({
				autoRunInactivityTimeoutMin: 0,
				autoRunMaxTaskDurationMin: 0,
			})
		).toBe(86400);
	});

	it('ignores non-numeric raw settings values', () => {
		expect(
			autoRunCldexPMaxWaitSeconds({
				autoRunInactivityTimeoutMin: '30',
				autoRunMaxTaskDurationMin: 0,
			})
		).toBe(86400);
	});
});

describe('claudeTurnMayUseTui', () => {
	it('is the TUI for an unset source over SSH and the API locally (the default is the difference)', () => {
		expect(claudeTurnMayUseTui({}, { sshEnabled: true })).toBe(true);
		expect(claudeTurnMayUseTui({})).toBe(false);
		expect(claudeTurnMayUseTui({}, { sshEnabled: true, sshCldexPAvailable: false })).toBe(false);
	});

	it('runs a stored Dynamic on the TUI locally and on the API over SSH', () => {
		const dynamic = { enableCldexP: true, cldexPMode: 'dynamic' as const };
		expect(claudeTurnMayUseTui(dynamic)).toBe(true);
		expect(claudeTurnMayUseTui(dynamic, { sshEnabled: true })).toBe(false);
	});

	it('runs the TUI locally when the Path field points at cldex-p, whatever the token mode', () => {
		expect(claudeTurnMayUseTui({ enableCldexP: false, customPath: 'C:\\tools\\cldex-p.exe' })).toBe(
			true
		);
		expect(
			claudeTurnMayUseTui({ enableCldexP: false, customPath: '/opt/cldex-p' }, { sshEnabled: true })
		).toBe(false);
		expect(claudeTurnMayUseTui({ enableCldexP: false, customPath: '/usr/bin/claude' })).toBe(false);
	});

	it('recognises a cldex-p binary by its basename', () => {
		expect(isCldexPBinaryPath('/a/cldex-p.js')).toBe(true);
		expect(isCldexPBinaryPath('/a/claude')).toBe(false);
		expect(isCldexPBinaryPath(undefined)).toBe(false);
	});
});
