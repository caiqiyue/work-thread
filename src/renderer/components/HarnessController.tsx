import {
	usePermissionRequestStore,
	selectActivePermissionRequest,
} from '../stores/permissionRequestStore';
import { useEffect, useRef, useState } from 'react';
import type { Theme } from '../types';
import { useSettingsStore } from '../stores/settingsStore';
import { selectActiveSession, updateSessionWith, useSessionStore } from '../stores/sessionStore';
import { getActiveTab } from '../utils/tabHelpers';
import { harnessTask } from '../utils/harness';
import { runHarness } from '../services/harness';

export function HarnessController({ theme }: { theme: Theme }) {
	const session = useSessionStore((s) => {
		const current = selectActiveSession(s);
		return current?.harnessEnabled ? current : null;
	});
	const tab = session && getActiveTab(session);
	const task = session && tab && harnessTask(session, tab);
	if (!session || !tab || !task || tab.state === 'busy') return null;
	return (
		<HarnessProgress
			theme={theme}
			key={JSON.stringify([
				session.id,
				tab.id,
				session.projectRoot,
				session.toolType,
				session.sessionSshRemoteConfig,
				task,
			])}
			sessionId={session.id}
			tabId={tab.id}
			task={task}
		/>
	);
}

function HarnessProgress({
	theme,
	sessionId,
	tabId,
	task,
}: {
	theme: Theme;
	sessionId: string;
	tabId: string;
	task: 'build' | 'read';
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [attempt, retry] = useState(0);
	const [failed, setFailed] = useState('');
	const zh = useSettingsStore((s) => s.appLanguage === 'zh-CN');
	const t = (cn: string, en: string) => (zh ? cn : en);
	const permission = usePermissionRequestStore(selectActivePermissionRequest);
	const build = task === 'build';
	useEffect(() => {
		if (permission) return;
		const el = dialog.current!;
		el.showModal();
		return () => el.close();
	}, [permission]);
	useEffect(() => {
		const session = useSessionStore.getState().sessions.find((s) => s.id === sessionId);
		const tab = session?.aiTabs.find((t) => t.id === tabId);
		if (!session || !tab) return;
		const controller = new AbortController();
		const { signal } = controller;
		const timer = setTimeout(() => {
			controller.abort();
			setFailed('timeout');
		}, 600000);
		void runHarness(session, tab, task, signal)
			.then(
				(agentSessionId) => {
					if (signal.aborted) return;
					updateSessionWith(sessionId, (s) => {
						const target = s.aiTabs.find((t) => t.id === tabId);
						if (
							!target ||
							target.agentSessionId !== tab.agentSessionId ||
							harnessTask(s, target) !== task ||
							s.projectRoot !== session.projectRoot ||
							s.toolType !== session.toolType
						)
							return s;
						return {
							...s,
							harnessReady: true,
							aiTabs: s.aiTabs.map((t) => (t.id === tabId ? { ...t, agentSessionId } : t)),
						};
					});
				},
				(error) => {
					if (!signal.aborted) setFailed(error.message || 'failed');
				}
			)
			.finally(() => clearTimeout(timer));
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	}, [sessionId, tabId, task, attempt]);
	function skip() {
		updateSessionWith(sessionId, (s) =>
			build
				? { ...s, harnessEnabled: false, harnessReady: false }
				: {
						...s,
						aiTabs: s.aiTabs.map((tab) =>
							tab.id === tabId ? { ...tab, harnessSkipped: true } : tab
						),
					}
		);
	}
	return (
		<dialog
			ref={dialog}
			onCancel={(e) => e.preventDefault()}
			style={{
				background: theme.colors.bgMain,
				color: theme.colors.textMain,
				borderColor: theme.colors.border,
			}}
			className="m-auto w-96 max-w-[90vw] rounded-xl border p-5 shadow-xl backdrop:bg-black/40"
		>
			<h3 className="flex items-center gap-3 text-sm font-semibold" role="status">
				{!failed && (
					<span className="w-4 h-4 rounded-full border-2 border-t-transparent animate-spin" />
				)}
				{failed
					? t('Harness 未完成', 'Harness did not finish')
					: build
						? t('正在构建 Harness 机制', 'Building project Harness')
						: t('正在读取项目进度信息', 'Reading project progress')}
			</h3>
			<p className="my-3 text-xs opacity-75">
				{failed
					? failed === 'readonly'
						? t('当前会话只读，请在可写会话中启用。', 'Enable Harness in a writable session.')
						: t(
								'请检查模型连接、项目权限和交接文档。',
								'Check model access, project permissions and the handoff file.'
							)
					: t('完成后将自动恢复会话输入。', 'Input resumes automatically when ready.')}
			</p>
			<div className="flex justify-end gap-4 text-xs">
				<button onClick={skip}>
					{build ? t('关闭 Harness', 'Disable Harness') : t('本次跳过', 'Skip this time')}
				</button>
				{failed && (
					<button
						className="font-bold"
						onClick={() => {
							setFailed('');
							retry((n) => n + 1);
						}}
					>
						{t('重试', 'Retry')}
					</button>
				)}
			</div>
		</dialog>
	);
}
