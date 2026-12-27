/** Local-only Feishu extension contract, shared by desktop and CLI. */
export type FeishuRequest =
	| { action: 'status' | 'install' | 'test' | 'login' | 'finish-login' | 'logout' }
	| { action: 'enable'; enabled: boolean }
	| { action: 'identity'; identity: 'bot' | 'user' }
	| { action: 'configure'; appId: string; appSecret: string; identity: 'bot' | 'user' }
	| { action: 'spaces'; pageToken?: string }
	| { action: 'nodes'; spaceId: string; parentToken?: string; pageToken?: string }
	| {
			action: 'upload';
			projectPath: string;
			filePath: string;
			parentToken: string;
			asDocument: boolean;
	  }
	| {
			action: 'download';
			projectPath: string;
			document: string;
			fileName: string;
			asDocument: boolean;
	  };

export interface FeishuStatus {
	enabled: boolean;
	installed: boolean;
	appId: string;
	configured: boolean;
	identity: 'bot' | 'user';
}

export interface FeishuSpace {
	space_id: string;
	name: string;
}
export interface FeishuNode {
	node_token: string;
	title: string;
	obj_type: string;
	has_child?: boolean;
}
export interface FeishuResult {
	ok: boolean;
	error?: string;
	status?: FeishuStatus;
	message?: string;
	url?: string;
	filePath?: string;
	spaces?: FeishuSpace[];
	nodes?: FeishuNode[];
	hasMore?: boolean;
	pageToken?: string;
}
export interface FeishuApi {
	request: (request: FeishuRequest) => Promise<FeishuResult>;
}
