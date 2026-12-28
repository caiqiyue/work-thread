import { app, ipcMain } from 'electron';
import { FeishuService } from '../../feishu/service';
import type { FeishuRequest } from '../../../shared/feishu';
import { getSshRemoteById } from '../../stores/getters';

export function registerFeishuHandlers(): void {
	const service = new FeishuService(app.getPath('userData'), getSshRemoteById);
	// Do not use generic argument/error logging around credential submissions.
	ipcMain.handle('feishu:request', (_event, request: FeishuRequest) => service.request(request));
}
