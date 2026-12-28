import type { Command } from 'commander';
import { RepositoryService } from '../../main/repository/service';
import { readSshRemotes } from '../services/storage';
import type { RepositoryRequest } from '../../shared/repository';
import { validateRepositoryUiCommand } from '../../shared/repository';
import { withCldexClient } from '../services/cldex-client';
import { resolveAgentOrFail } from '../services/session-command';
import type { DiffReviewCommandResult } from '../../shared/diffReviewCommands';
export function registerRepositoryCommands(program: Command): void {
	const repository = program
		.command('repository')
		.description('Inspect, configure and deliver Git repositories and review branch changes');
	repository
		.command('ui')
		.requiredOption('--agent <agent>', 'Project agent name or ID')
		.description('Read a repository panel/review command as JSON from stdin')
		.action(async (options) => {
			try {
				let input = '';
				for await (const chunk of process.stdin) {
					input += chunk.toString();
					if (Buffer.byteLength(input) > 64000) throw new Error('Request too large');
				}
				const command = validateRepositoryUiCommand(JSON.parse(input));
				const sessionId = resolveAgentOrFail(options.agent, true);
				const reply = await withCldexClient((client) =>
					client.sendCommand<DiffReviewCommandResult>(
						{ type: 'diff_review_command', action: 'repository', sessionId, repository: command },
						'diff_review_command_result',
						245000
					)
				);
				console.log(JSON.stringify(reply));
				if (!reply.success) process.exitCode = 1;
			} catch {
				console.error('Repository UI request failed. Supply valid JSON and a running desktop app.');
				process.exitCode = 1;
			}
		});
	repository
		.command('request')
		.description('Read a repository request as JSON from stdin, same implementation as desktop')
		.action(async () => {
			try {
				const chunks: Buffer[] = [];
				let size = 0;
				for await (const chunk of process.stdin) {
					size += Buffer.byteLength(chunk);
					if (size > 256 * 1024) throw new Error('Request too large');
					chunks.push(Buffer.from(chunk));
				}
				const result = await new RepositoryService((id) =>
					readSshRemotes().find((r) => r.id === id)
				).request(JSON.parse(Buffer.concat(chunks).toString('utf8')) as RepositoryRequest);
				console.log(JSON.stringify(result));
				if (!result.ok) process.exitCode = 1;
			} catch {
				console.error('Invalid repository request. Supply JSON on stdin.');
				process.exitCode = 1;
			}
		});
}
