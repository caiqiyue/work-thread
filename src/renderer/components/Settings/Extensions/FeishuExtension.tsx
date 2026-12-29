import { useTranslate } from '../../../i18n/translate';
import { useEffect, useState } from 'react';
import { Cloud } from 'lucide-react';
import type { Theme } from '../../../types';
import { useFeishu } from '../../../hooks/useFeishu';
import { SettingsSectionHeading } from '../SettingsSectionHeading';
import { SectionCard } from '../tabs/DisplayTab/components/SectionCard';
import { ToggleSettingRow } from '../tabs/DisplayTab/components/ToggleSettingRow';
import { FormInput } from '../../ui/FormInput';
import { openInSystemBrowser } from '../../../utils/openUrl';

export function FeishuExtension({ theme }: { theme: Theme }) {
	const t = useTranslate();
	const { status, busy, message, failed, authorization, request } = useFeishu();
	const [appId, setAppId] = useState('');
	const [secret, setSecret] = useState('');
	const [identity, setIdentity] = useState<'bot' | 'user'>('bot');
	useEffect(() => {
		if (status) {
			setAppId(status.appId);
			setIdentity(status.identity);
		}
	}, [status]);
	const buttonStyle = {
		borderColor: theme.colors.border,
		backgroundColor: theme.colors.bgActivity,
		color: theme.colors.textMain,
	};
	const buttonClass = 'px-3 py-2 border rounded text-sm disabled:opacity-50';
	return (
		<div data-setting-id="extensions-feishu">
			<SettingsSectionHeading
				icon={Cloud}
				description={t('连接飞书知识库，在项目文件栏上传和下载文档。')}
			>
				{t('飞书 CLI 扩展')}
			</SettingsSectionHeading>
			<SectionCard theme={theme}>
				<ToggleSettingRow
					theme={theme}
					title={t('启用飞书 CLI')}
					description={t('开启后可安装官方 CLI。应用凭据只保存在本机系统凭据库。')}
					checked={!!status?.enabled}
					disabled={busy || !status}
					clickableRow
					onChange={(enabled) => {
						void request({ action: 'enable', enabled });
					}}
				/>
				{status?.enabled && (
					<>
						<div className="text-xs opacity-70">
							{status.systemCli
								? t('Using the system Feishu CLI')
								: t(status.installed ? '官方 CLI 已安装' : '尚未安装官方 CLI')}
						</div>
						<button
							type="button"
							className={buttonClass}
							style={buttonStyle}
							disabled={busy}
							onClick={() => {
								void request({ action: 'install' });
							}}
						>
							{status.systemCli
								? t('Install a separate CLI')
								: t(status.installed ? '重新安装 CLI' : '安装飞书 CLI')}
						</button>
						<FormInput
							theme={theme}
							label={t('App ID')}
							value={appId}
							onChange={setAppId}
							placeholder={t('cli_...')}
							disabled={busy}
						/>
						<FormInput
							theme={theme}
							label={t('App Secret（应用密钥）')}
							type="password"
							value={secret}
							onChange={setSecret}
							placeholder={status.configured ? '已保存，输入新密钥可重新配置' : '输入飞书应用密钥'}
							disabled={busy}
						/>
						<label className="block text-sm">
							{t('访问身份')}
							<select
								aria-label={t('访问身份')}
								className="mt-1 p-2 border rounded w-full"
								style={buttonStyle}
								disabled={busy}
								value={identity}
								onChange={(event) => {
									const value = event.target.value as 'bot' | 'user';
									setIdentity(value);
									void request({ action: 'identity', identity: value });
								}}
							>
								<option value="bot">{t('应用身份（需要知识库授权给应用）')}</option>
								<option value="user">{t('我的身份（需要登录飞书）')}</option>
							</select>
						</label>
						<div className="flex flex-wrap gap-2">
							<button
								type="button"
								className={buttonClass}
								style={buttonStyle}
								disabled={busy || !status.installed || !appId.trim() || !secret.trim()}
								onClick={async () => {
									const result = await request({
										action: 'configure',
										appId: appId.trim(),
										appSecret: secret,
										identity,
									});
									if (result.ok) setSecret('');
								}}
							>
								{t('保存并自动测试')}
							</button>
							<button
								type="button"
								className={buttonClass}
								style={buttonStyle}
								disabled={busy || !status.configured}
								onClick={() => {
									void request({ action: 'test' });
								}}
							>
								{t('测试已保存的凭据')}
							</button>
							<button
								type="button"
								className={buttonClass}
								style={buttonStyle}
								disabled={busy || !status.configured || !status.installed}
								onClick={() => {
									void request({ action: 'spaces' });
								}}
							>
								{t('Test knowledge base access')}
							</button>
							<button
								type="button"
								className={buttonClass}
								style={buttonStyle}
								disabled={busy || !status.configured || !status.installed}
								onClick={async () => {
									const result = await request({ action: 'login' });
									if (result.ok && result.url) await openInSystemBrowser(result.url);
								}}
							>
								{t('登录飞书')}
							</button>
							<button
								type="button"
								className={buttonClass}
								style={buttonStyle}
								disabled={busy || !status.configured || !status.installed}
								onClick={() => {
									void request({ action: 'finish-login' });
								}}
							>
								{t('检查授权')}
							</button>
							<button
								type="button"
								className={buttonClass}
								style={buttonStyle}
								disabled={busy || !status.configured || !status.installed}
								onClick={() => {
									void request({ action: 'logout' });
								}}
							>
								{t('退出登录')}
							</button>
						</div>
						<p className="text-xs opacity-70">
							{t(
								'App ID 和密钥验证成功不代表已获得文档权限。个人文档请登录飞书；应用身份需要文档或知识库管理员授权。'
							)}
						</p>
					</>
				)}
				{busy && (
					<p role="status" className="text-xs">
						{t('正在处理，请稍候…')}
					</p>
				)}
				{message && (
					<p
						role={failed ? 'alert' : 'status'}
						className="text-xs break-words"
						style={{ color: failed ? theme.colors.error : theme.colors.textMain }}
					>
						{message}
					</p>
				)}
				{authorization && (
					<div className="space-y-2 text-xs break-words">
						<p>{t('Required application permissions (one of)')}</p>
						<ul className="list-disc pl-4">
							{authorization.missingScopes.map((scope) => (
								<li key={scope}>
									<code>{scope}</code>
								</li>
							))}
						</ul>
						{authorization.permissionsUrl && (
							<button
								type="button"
								className={buttonClass}
								style={buttonStyle}
								onClick={() => {
									void openInSystemBrowser(authorization.permissionsUrl!);
								}}
							>
								{t('Open Feishu permission settings')}
							</button>
						)}
					</div>
				)}
			</SectionCard>
		</div>
	);
}
