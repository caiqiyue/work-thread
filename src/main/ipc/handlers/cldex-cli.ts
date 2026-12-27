import { ipcMain } from 'electron';
import { withIpcErrorLogging, CreateHandlerOptions } from '../../utils/ipcHandler';
import { CldexCliManager } from '../../cldex-cli-manager';

const LOG_CONTEXT = '[CldexCLI]';

const handlerOpts = (operation: string): Pick<CreateHandlerOptions, 'context' | 'operation'> => ({
	context: LOG_CONTEXT,
	operation,
});

export function registerCldexCliHandlers(cldexCliManager: CldexCliManager): void {
	ipcMain.handle(
		'cldexCli:checkStatus',
		withIpcErrorLogging(handlerOpts('checkStatus'), async () => cldexCliManager.checkStatus())
	);

	ipcMain.handle(
		'cldexCli:installOrUpdate',
		withIpcErrorLogging(handlerOpts('installOrUpdate'), async () =>
			cldexCliManager.installOrUpdate()
		)
	);
}
