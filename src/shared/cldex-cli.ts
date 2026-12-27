/**
 * argv flag prefix used to pass the resolved on-disk cldex-cli.js path from
 * the main process into the (sandboxed) renderer preload. The preload strips
 * this prefix off its process.argv entry and exposes the value as
 * `window.cldex.cldexCliPath`.
 */
export const CLDEX_CLI_PATH_ARG_PREFIX = '--cldex-cli-path=';

export interface CldexCliStatus {
	expectedVersion: string;
	installed: boolean;
	inPath: boolean;
	inShellPath: boolean;
	commandPath: string | null;
	installedVersion: string | null;
	versionMatch: boolean;
	needsInstallOrUpdate: boolean;
	installDir: string;
	bundledCliPath: string | null;
}

export interface CldexCliInstallResult {
	success: boolean;
	status: CldexCliStatus;
	pathUpdated: boolean;
	pathUpdateError?: string;
	restartRequired: boolean;
	shellFilesUpdated: string[];
}
