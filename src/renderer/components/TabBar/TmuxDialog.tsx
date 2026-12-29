import { useEffect, useState } from 'react';
import { PanelsTopLeft, RefreshCw } from 'lucide-react';
import { validTmuxName, type TmuxListing } from '../../../shared/tmux';
import { useSshRemotes } from '../../hooks/remote/useSshRemotes';
import { selectActiveSession, useSessionStore } from '../../stores/sessionStore';
import { useTabStore } from '../../stores/tabStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { MODAL_PRIORITIES } from '../../constants/modalPriorities';
import { Modal } from '../ui/Modal';
import type { Theme } from '../../types';

export function TmuxDialog({ theme, onClose }: { theme: Theme; onClose: () => void }) {
	const zh = useSettingsStore((s) => s.appLanguage === 'zh-CN');
	const t = (cn: string, en: string) => (zh ? cn : en);
	const session = useSessionStore(selectActiveSession);
	const { configs } = useSshRemotes();
	const projectRemote = session?.sessionSshRemoteConfig?.enabled
		? session.sessionSshRemoteConfig.remoteId
		: session?.sshRemoteId;
	const [target, setTarget] = useState(
		projectRemote ? 'ssh:' + projectRemote : session?.sessionSshRemoteConfig?.enabled ? '' : 'local'
	);
	const remoteId = target === 'local' ? null : target.slice(4);
	const [name, setName] = useState('');
	const [revision, setRevision] = useState(0);
	const [listing, setListing] = useState<TmuxListing>();
	const { colors: c } = theme;
	const field = { background: c.bgActivity, color: c.textMain, borderColor: c.border };
	useEffect(() => {
		let active = true;
		if (target && window.cldex.process.listTmuxSessions)
			window.cldex.process
				.listTmuxSessions(remoteId)
				.then((value) => {
					if (active) setListing(value);
				})
				.catch(() => {
					if (active) setListing({ sessions: [], error: remoteId ? 'connection' : 'failed' });
				});
		return () => {
			active = false;
		};
	}, [target, remoteId, revision]);
	const open = (key: string, create: boolean) => {
		if (
			!session ||
			session.id !== selectActiveSession(useSessionStore.getState())?.id ||
			!target ||
			!validTmuxName(key)
		)
			return;
		const tabs = useTabStore.getState();
		const existing = session.terminalTabs?.find(
			(tab) => tab.tmux?.name === key && tab.tmux.remoteId === remoteId
		);
		if (existing) {
			if (existing.state === 'exited') tabs.restartTerminalTab(existing.id, create);
			tabs.selectTerminalTab(existing.id);
		} else {
			const host = configs.find((r) => r.id === remoteId)?.name;
			tabs.createTerminalTab({
				name: 'tmux · ' + key + (remoteId ? ' @ ' + (host || 'SSH') : ''),
				tmux: { name: key, remoteId, create },
			});
		}
		onClose();
	};
	if (!window.cldex.process.listTmuxSessions)
		return (
			<Modal
				portal
				title="tmux"
				theme={theme}
				priority={MODAL_PRIORITIES.TERMINAL_STARTUP_COMMAND}
				onClose={onClose}
			>
				<p className="p-4">
					{t(
						'请先保存终端任务，然后重启 cldex 加载 tmux 支持。',
						'Save your terminal work and restart cldex to load tmux support.'
					)}
				</p>
			</Modal>
		);
	const messages = {
		missing: t(
			'目标机器上找不到 tmux。请先安装并检查 PATH。',
			'Install tmux on the target and check its PATH.'
		),
		connection: t('SSH 连接失败，请检查主机配置和认证。', 'Check the SSH host and authentication.'),
		unsupported: t('请选择 SSH 主机。', 'Choose an SSH host.'),
		failed: t('无法读取会话。请检查 tmux 和套接字权限。', 'Check tmux and socket permissions.'),
	};
	const exists = listing?.sessions.some((s) => s.name === name);
	return (
		<Modal
			portal
			theme={theme}
			title={t('tmux 会话', 'tmux sessions')}
			width={520}
			headerIcon={<PanelsTopLeft size={17} />}
			priority={MODAL_PRIORITIES.TERMINAL_STARTUP_COMMAND}
			onClose={onClose}
		>
			<div className="space-y-4 p-4 text-sm" style={{ color: c.textMain }}>
				<div className="flex items-center gap-3">
					<select
						className="flex-1 min-w-0 rounded border px-2 py-2"
						aria-label={t('目标机器', 'Target host')}
						value={target}
						style={field}
						onChange={(e) => {
							setListing(undefined);
							setTarget(e.target.value);
						}}
					>
						{!target && (
							<option value="" disabled>
								{t('选择 SSH 主机', 'Choose an SSH host')}
							</option>
						)}
						{!projectRemote && <option value="local">{t('此电脑', 'This computer')}</option>}
						{projectRemote && !configs.some((r) => r.id === projectRemote && r.enabled) && (
							<option value={'ssh:' + projectRemote}>SSH · {session?.name}</option>
						)}
						{configs
							.filter((r) => r.enabled)
							.map((r) => (
								<option key={r.id} value={'ssh:' + r.id}>
									SSH · {r.name} ({r.host})
								</option>
							))}
					</select>
					<button
						type="button"
						disabled={!target || !listing}
						className="flex gap-1 items-center disabled:opacity-50"
						onClick={() => {
							setListing(undefined);
							setRevision((v) => v + 1);
						}}
					>
						<RefreshCw size={14} />
						{t('刷新', 'Refresh')}
					</button>
				</div>
				{!projectRemote && (
					<p className="text-xs" style={{ color: c.textDim }}>
						{t(
							'手动输入 ssh 不会改变这里的目标。可在设置中添加 SSH 主机。',
							'Typing ssh in another terminal does not change this target. Add SSH hosts in Settings.'
						)}
					</p>
				)}
				<div
					aria-live="polite"
					className="max-h-60 overflow-auto rounded border"
					style={{ borderColor: c.border }}
				>
					{!listing?.sessions.length ? (
						<p className="p-3" style={{ color: c.textDim }}>
							{!target
								? messages.unsupported
								: !listing
									? t('正在读取会话…', 'Loading sessions…')
									: listing.error
										? messages[listing.error]
										: t('还没有会话，在下方创建一个。', 'No sessions yet. Create one below.')}
						</p>
					) : (
						listing.sessions.map((s) => (
							<button
								key={s.name}
								disabled={!validTmuxName(s.name)}
								onClick={() => open(s.name, false)}
								className="flex justify-between items-center px-3 py-2 w-full text-left hover:bg-white/10 gap-2"
							>
								<span className="truncate">
									<b>{s.name}</b>
									<span className="block text-xs" style={{ color: c.textDim }}>
										{s.windows}
										{t(' 个窗口', ' windows')} · {s.clients}
										{t(' 个连接', ' attached')}
									</span>
								</span>
								<span style={{ color: c.accent }}>
									{validTmuxName(s.name) ? t('连接', 'Attach') : t('请在终端连接', 'Use terminal')}
								</span>
							</button>
						))
					)}
				</div>
				<form
					className="flex gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						if (validTmuxName(name)) open(name, !exists);
					}}
				>
					<input
						aria-label={t('会话名称', 'Session name')}
						maxLength={64}
						className="flex-1 min-w-0 border rounded px-3 py-2"
						style={field}
						value={name}
						onChange={(e) => setName(e.target.value)}
						placeholder={t('会话名称，例如 train-01', 'Session name, e.g. train-01')}
					/>
					<button
						disabled={
							!session ||
							!target ||
							!validTmuxName(name) ||
							!listing ||
							listing.error === 'missing' ||
							listing.error === 'unsupported'
						}
						className="rounded px-3 disabled:opacity-40"
						style={{ background: c.accent, color: c.bgMain }}
					>
						{exists ? t('连接', 'Attach') : t('创建或连接', 'Create or attach')}
					</button>
				</form>
				{name && !validTmuxName(name) && (
					<p role="alert">
						{t(
							'使用字母、数字、下划线或短横线，不能以短横线开头。',
							'Use letters, digits, underscores or hyphens. No leading hyphen.'
						)}
					</p>
				)}
				<p className="text-xs leading-5" style={{ color: c.textDim }}>
					{t(
						'关闭标签只断开客户端。默认快捷键先按 Ctrl+B，再按 D 分离、% 左右分屏、" 上下分屏、W 选择窗口。',
						'Closing the tab disconnects the client. Default: Ctrl+B, then D to detach, % or " to split, W for windows.'
					)}
				</p>
			</div>
		</Modal>
	);
}
