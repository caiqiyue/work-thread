import type { Command } from 'commander';
import { FeishuService } from '../../main/feishu/service';
import { getConfigDir, readSshRemotes } from '../services/storage';
import type { FeishuRequest } from '../../shared/feishu';

/** JSON stdin keeps secrets out of command arguments and shell history. */
export function registerFeishuCommands(program: Command) {
	const group = program
		.command('feishu')
		.description('Manage the local Feishu extension and transfer project documents');
	group
		.command('request')
		.description(
			'Read a Feishu request as JSON from stdin; same operations as the desktop extension'
		)
		.action(async () => {
			try {
				const chunks: Buffer[] = [];
				let size = 0;
				for await (const chunk of process.stdin) {
					size += Buffer.byteLength(chunk);
					if (size > 65536) throw new Error('Request too large');
					chunks.push(Buffer.from(chunk));
				}
				const result = await new FeishuService(getConfigDir(), (id) =>
					readSshRemotes().find((remote) => remote.id === id)
				).request(JSON.parse(Buffer.concat(chunks).toString('utf8')) as FeishuRequest);
				console.log(JSON.stringify(result));
				if (!result.ok) process.exitCode = 1;
			} catch {
				console.error('Invalid Feishu request. Supply JSON on stdin.');
				process.exitCode = 1;
			}
		});
	for (const action of ['status', 'install', 'test', 'login', 'logout'] as const) {
		group.command(action).action(async () => {
			const service = new FeishuService(getConfigDir());
			const result = await service.request({ action });
			console.log(JSON.stringify(result));
			if (!result.ok) process.exitCode = 1;
		});
	}
}
