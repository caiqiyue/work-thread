// Status command - check if Cldex desktop app is running and reachable

import { readCliServerInfo, isCliServerRunning } from '../../shared/cli-server-discovery';
import { withCldexClient } from '../services/cldex-client';
import { ExitCode } from '../exit-codes';
import { describeAppUptime } from '../../shared/appUptime';

export async function status(): Promise<void> {
	const info = readCliServerInfo();
	if (!info) {
		console.log('Cldex desktop app is not running');
		process.exit(ExitCode.NotRunning);
	}

	if (!isCliServerRunning()) {
		console.log('Cldex discovery file is stale (app may have crashed)');
		process.exit(ExitCode.NotRunning);
	}

	try {
		// Ping to verify WebSocket connectivity
		await withCldexClient(async (client) => {
			await client.sendCommand<{ type: string }>({ type: 'ping' }, 'pong');

			// Get session count
			const sessionsResult = await client.sendCommand<{ type: string; sessions: unknown[] }>(
				{ type: 'get_sessions' },
				'sessions_list'
			);

			const sessionCount = sessionsResult.sessions?.length ?? 0;
			const appInfo = await client.sendCommand<{ type: string; startedAt?: number }>(
				{ type: 'get_app_info' },
				'app_info'
			);
			const uptime =
				typeof appInfo.startedAt === 'number' ? describeAppUptime(appInfo.startedAt) : null;
			console.log(
				`Cldex is running on port ${info.port} with ${sessionCount} agent${sessionCount !== 1 ? 's' : ''}` +
					(uptime ? `, up ${uptime.duration} (since ${uptime.since})` : '')
			);
		});
	} catch (error) {
		console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
		process.exit(ExitCode.NotRunning);
	}
}
