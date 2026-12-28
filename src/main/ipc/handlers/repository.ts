import { ipcMain } from 'electron';
import { RepositoryService } from '../../repository/service';
import { getSshRemoteById } from '../../stores/getters';
import type { RepositoryRequest } from '../../../shared/repository';
export function registerRepositoryHandlers(): void {
	const service = new RepositoryService(getSshRemoteById);
	ipcMain.handle('repository:request', (_event, input: RepositoryRequest) =>
		service.request(input)
	);
}
