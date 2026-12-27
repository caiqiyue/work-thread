import { ipcRenderer } from 'electron';
import type { CldexCliStatus, CldexCliInstallResult } from '../../shared/cldex-cli';

export interface CldexCliApi {
	checkStatus: () => Promise<CldexCliStatus>;
	installOrUpdate: () => Promise<CldexCliInstallResult>;
}

export function createCldexCliApi(): CldexCliApi {
	return {
		checkStatus: () => ipcRenderer.invoke('cldexCli:checkStatus'),
		installOrUpdate: () => ipcRenderer.invoke('cldexCli:installOrUpdate'),
	};
}
