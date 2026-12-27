import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, it, expect, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
vi.mock('../../../main/utils/remote-git', () => ({ execShellRemote: vi.fn() }));
vi.mock('../../../main/utils/remote-fs', () => ({ readFileRemote: vi.fn() }));
import { execShellRemote } from '../../../main/utils/remote-git';
import { readFileRemote } from '../../../main/utils/remote-fs';
import {
	CODEX_SUMMARY_PROJECTION,
	readCodexSummaryRemote,
	readCodexTranscriptRemote,
	buildCodexPageScript,
} from '../../../main/storage/codex-remote-summary';
import type { SshRemoteConfig } from '../../../shared/types';
const remote = { id: 'test' } as SshRemoteConfig;
const python = ['python3', 'python'].find(
	(command) => spawnSync(command, ['--version']).status === 0
);

describe('remote Codex summary', () => {
	it.skipIf(!python)('preserves summary inputs and timestamps while excluding tool output', () => {
		const records = [
			{ type: 'session_meta', payload: { id: 'one', cwd: '/project' } },
			{
				type: 'response_item',
				payload: {
					type: 'message',
					role: 'user',
					content: [{ type: 'input_text', text: 'hello' }],
				},
			},
			{ type: 'message', role: 'assistant', content: [{ type: 'text', text: 'done' }] },
			{
				type: 'event_msg',
				payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 30 } } },
			},
			{ type: 'turn.completed', usage: { input_tokens: 10 } },
			{ type: 'item.completed', item: { type: 'agent_message', text: 'answer' } },
			{
				type: 'response_item',
				timestamp: '2026-12-27T10:00:00Z',
				payload: { type: 'function_call_output', output: 'large tool output' },
			},
			{
				type: 'message',
				role: 'assistant',
				content: [{ type: 'text', text: 'preview'.repeat(3000) }],
			},
		];
		const file = join(tmpdir(), `cldex-summary-${randomUUID()}.jsonl`);
		try {
			writeFileSync(file, records.map((r) => JSON.stringify(r)).join('\n') + '\ninvalid\n');
			const result = spawnSync(python!, ['-c', CODEX_SUMMARY_PROJECTION, file], {
				encoding: 'utf8',
			});
			expect(result.status).toBe(0);
			const projected = gunzipSync(Buffer.from(result.stdout, 'base64'))
				.toString('utf8')
				.trim()
				.split('\n')
				.map((line) => JSON.parse(line));
			expect(projected.slice(0, 6)).toEqual(records.slice(0, 6));
			expect(projected[6]).toEqual({ timestamp: records[6].timestamp });
			expect(projected[7].content[0].text).toBe('preview'.repeat(3000).slice(0, 8192));
		} finally {
			unlinkSync(file);
		}
	});

	it('runs the shared paginated parser in a remote-style Node process', () => {
		const file = join(tmpdir(), `cldex-page-${randomUUID()}.jsonl`);
		const entries = Array.from({ length: 30 }, (_, i) => ({
			type: 'response_item',
			payload: {
				type: 'message',
				role: i % 2 ? 'assistant' : 'user',
				id: `msg-${i}`,
				content: [{ type: 'text', text: `message ${i}` }],
			},
		}));
		try {
			writeFileSync(file, entries.map((entry) => JSON.stringify(entry)).join('\n'));
			const result = spawnSync(
				process.execPath,
				['-e', buildCodexPageScript({ offset: 5, limit: 3 }), file],
				{ encoding: 'utf8' }
			);
			expect(result.status).toBe(0);
			const page = JSON.parse(gunzipSync(Buffer.from(result.stdout, 'base64')).toString('utf8'));
			expect(page.total).toBe(30);
			expect(page.hasMore).toBe(true);
			expect(page.messages.map((m: { content: string }) => m.content)).toEqual([
				'message 22',
				'message 23',
				'message 24',
			]);
		} finally {
			unlinkSync(file);
		}
	});

	it('pages conversations without counting tool messages', () => {
		const file = join(tmpdir(), `cldex-conversation-${randomUUID()}.jsonl`);
		const entries = [
			{
				type: 'response_item',
				payload: { type: 'message', role: 'user', content: [{ type: 'text', text: 'question' }] },
			},
			...Array.from({ length: 20 }, (_, i) => ({
				type: 'response_item',
				payload: { type: 'function_call', call_id: `tool-${i}`, name: 'execTool', arguments: '{}' },
			})),
			{
				type: 'response_item',
				payload: {
					type: 'message',
					role: 'assistant',
					content: [{ type: 'text', text: 'answer' }],
				},
			},
		];
		try {
			writeFileSync(file, entries.map((e) => JSON.stringify(e)).join('\n'));
			const result = spawnSync(
				process.execPath,
				['-e', buildCodexPageScript({ limit: 10, excludeToolMessages: true }), file],
				{ encoding: 'utf8' }
			);
			expect(result.status).toBe(0);
			const page = JSON.parse(gunzipSync(Buffer.from(result.stdout, 'base64')).toString('utf8'));
			expect(page.total).toBe(2);
			expect(page.messages.map((m: { content: string }) => m.content)).toEqual([
				'question',
				'answer',
			]);
		} finally {
			unlinkSync(file);
		}
	});
	it('uses the projection without falling back after a successful read', async () => {
		vi.mocked(execShellRemote).mockResolvedValue({
			exitCode: 0,
			stdout: gzipSync('summary').toString('base64'),
			stderr: '',
		});
		const result = await readCodexSummaryRemote("~/project's/file.jsonl", remote);
		expect(result).toEqual({ success: true, data: 'summary' });
		expect(execShellRemote).toHaveBeenLastCalledWith(
			expect.stringContaining('python3 -c'),
			remote,
			{ timeoutMs: 30000 }
		);
	});

	it('keeps full transcript text and allows extra time for a large history', async () => {
		const transcript = '{"message":"完整记录"}\n';
		vi.mocked(execShellRemote).mockResolvedValue({
			exitCode: 0,
			stdout: gzipSync(transcript).toString('base64'),
			stderr: '',
		});
		expect(await readCodexTranscriptRemote('/file', remote)).toEqual({
			success: true,
			data: transcript,
		});
		expect(execShellRemote).toHaveBeenLastCalledWith(expect.any(String), remote, {
			timeoutMs: 120000,
		});
	});
	it('rejects a malformed compressed response', async () => {
		vi.mocked(execShellRemote).mockResolvedValue({ exitCode: 0, stdout: 'invalid', stderr: '' });
		expect(await readCodexSummaryRemote('/file', remote)).toEqual({
			success: false,
			error: 'Invalid compressed remote Codex summary',
		});
	});
	it('falls back when Python is unavailable', async () => {
		vi.mocked(execShellRemote).mockResolvedValue({ exitCode: 127, stdout: '', stderr: '' });
		vi.mocked(readFileRemote).mockResolvedValue({ success: true, data: 'full' });
		expect(await readCodexSummaryRemote('/file', remote)).toEqual({ success: true, data: 'full' });
	});
	it('returns read failures instead of treating them as an empty transcript', async () => {
		vi.mocked(execShellRemote).mockResolvedValue({
			exitCode: 1,
			stdout: '',
			stderr: 'permission denied',
		});
		expect(await readCodexSummaryRemote('/file', remote)).toEqual({
			success: false,
			error: 'permission denied',
		});
	});
});
