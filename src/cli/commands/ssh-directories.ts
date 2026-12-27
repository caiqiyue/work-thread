import { readSshRemotes, resolveSshRemoteId } from '../services/storage';
import { readDirRemote } from '../../main/utils/remote-fs';
import { joinPath } from '../../shared/formatters';

/** Same SSH filesystem implementation used by the desktop folder browser. */
export async function sshDirectories(
	remote: string,
	directory: string,
	options: { all?: boolean }
) {
	try {
		const id = resolveSshRemoteId(remote);
		const config = readSshRemotes().find((item) => item.id === id);
		if (!config?.enabled) throw new Error('SSH remote is missing or disabled');
		const result = await readDirRemote(directory, config);
		if (!result.success) throw new Error(result.error || 'Unable to list remote directory');
		const directories = (result.data || [])
			.filter((item) => item.isDirectory && (options.all || !item.name.startsWith('.')))
			.map((item) => ({ name: item.name, path: joinPath(directory, item.name) }))
			.sort((a, b) => a.name.localeCompare(b.name));
		console.log(JSON.stringify({ success: true, remoteId: id, path: directory, directories }));
	} catch (error) {
		console.log(
			JSON.stringify({
				success: false,
				error: error instanceof Error ? error.message : 'Unable to list remote directory',
			})
		);
		process.exitCode = 1;
	}
}
