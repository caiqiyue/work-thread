import type { Session } from '../types';
import { buildSpawnConfigForAgent } from '../utils/sessionHelpers';
import { generateId } from '../utils/ids';
import { resolveGitCwd, resolveGitSshRemoteId } from '../hooks/git/useGitAgentActions';

/** A separate read-only process. Never resumes or queues into the developer's active thread. */
export async function runRepositoryAssistant(
	session: Session,
	prompt: string,
	onText: (text: string) => void,
	signal: AbortSignal
): Promise<string> {
	const agent = await window.cldex.agents.get(session.toolType);
	if (!agent?.available || !agent.readOnlyCliEnforced)
		throw new Error('请选择支持 CLI 强制只读模式的 Agent 进行审核。');
	if (signal.aborted) throw new Error('已停止审核。');
	const processId = `${session.id}-repository-review-${generateId()}`;
	const remoteId = resolveGitSshRemoteId(session);
	const cwd = resolveGitCwd(session);
	const config = await buildSpawnConfigForAgent({
		sessionId: processId,
		toolType: session.toolType,
		cwd,
		prompt,
		readOnlyMode: true,
		permissionMode: 'readonly',
		yoloMode: false,
		sessionCustomPath: session.customPath,
		// An explicit empty override also disables global custom permission arguments.
		sessionCustomArgs: '',
		sessionCustomEnvVars: session.customEnvVars,
		sessionCustomModel: session.customModel,
		sessionCustomEffort: session.customEffort,
		sessionCyberAccessProgram: session.cyberAccessProgram,
		sessionCustomContextWindow: session.customContextWindow,
		sessionSshRemoteConfig: remoteId
			? { enabled: true, remoteId, workingDirOverride: cwd }
			: undefined,
	});
	if (!config) throw new Error('Agent 不可用。');
	if (signal.aborted) throw new Error('已停止审核。');
	return new Promise<string>((resolve, reject) => {
		let text = '';
		let settled = false;
		const cleanups: (() => void)[] = [];
		const timer = setTimeout(() => {
			void window.cldex.process.kill(processId);
			finish(new Error('审核超时，请缩小改动范围后重试。'));
		}, 180000);
		const finish = (error?: Error) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			cleanups.forEach((fn) => fn());
			signal.removeEventListener('abort', cancel);
			if (error) reject(error);
			else if (!text.trim()) reject(new Error('Agent 未返回解释，请重试。'));
			else resolve(text.trim());
		};
		const cancel = () => {
			void window.cldex.process.kill(processId);
			finish(new Error('已停止审核。'));
		};
		signal.addEventListener('abort', cancel, { once: true });
		cleanups.push(
			window.cldex.process.onData((id, data) => {
				if (id === processId && !settled) {
					text += data;
					onText(text);
				}
			})
		);
		cleanups.push(
			window.cldex.process.onExit((id, code) => {
				if (id === processId)
					finish(code !== 0 ? new Error(`审核进程退出 (${code})。`) : undefined);
			})
		);
		cleanups.push(
			window.cldex.process.onAgentError((id, error) => {
				if (id === processId) finish(new Error(error.message || '审核进程发生错误。'));
			})
		);
		if (signal.aborted) {
			cancel();
			return;
		}
		void window.cldex.process
			.spawn(config)
			.then((reply) => {
				if (signal.aborted) {
					void window.cldex.process.kill(processId);
					return;
				}
				if (!reply.success) finish(new Error('无法启动审核 Agent，请检查模型和 SSH 配置。'));
			})
			.catch(() => finish(new Error('无法启动审核 Agent，请检查模型和 SSH 配置。')));
	});
}
