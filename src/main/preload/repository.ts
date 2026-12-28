import { ipcRenderer } from 'electron';
import type { RepositoryApi } from '../../shared/repository';
export function createRepositoryApi(): RepositoryApi {
	return { request: (input) => ipcRenderer.invoke('repository:request', input) };
}
