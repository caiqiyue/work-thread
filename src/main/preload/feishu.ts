import { ipcRenderer } from 'electron';
import type { FeishuApi } from '../../shared/feishu';

export function createFeishuApi(): FeishuApi {
	return { request: (request) => ipcRenderer.invoke('feishu:request', request) };
}
