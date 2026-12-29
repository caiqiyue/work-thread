import { ipcMain } from 'electron';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { SkillRequest, SkillResult } from '../../../shared/projectSkills';
import { projectSkills } from '../../projectSkills/service';
import { getSshRemoteById } from '../../stores/getters';
import { buildSshCommand, execSshCommand } from '../../utils/ssh-command-builder';

export function registerProjectSkills() {
	ipcMain.handle('projectSkills:inspect', async (_, input: SkillRequest): Promise<SkillResult> => {
		if (input?.remoteId === undefined) return projectSkills(input);
		try {
			const remote = getSshRemoteById(input.remoteId);
			if (!remote?.enabled || remote.id !== input.remoteId) return { error: 'remote' };
			const command = await buildSshCommand(remote, {
				command: 'node',
				args: ['-'],
				useStdin: true,
			});
			const worker = await readFile(
				path.join(__dirname, '../../project-skills-worker.cjs'),
				'utf8'
			);
			const encoded = Buffer.from(JSON.stringify(input)).toString('base64');
			const result = await execSshCommand(remote, command, {
				input:
					"const skillRequest=JSON.parse(Buffer.from('" +
					encoded +
					"','base64').toString());\n" +
					worker,
				timeout: 120000,
			});
			const row = result.stdout.split(/\r?\n/).find((line) => line.startsWith('CLDEX_SKILLS:'));
			if (result.exitCode !== 0 || !row) return { error: 'remote' };
			return JSON.parse(row.slice('CLDEX_SKILLS:'.length));
		} catch {
			return { error: 'remote' };
		}
	});
}
