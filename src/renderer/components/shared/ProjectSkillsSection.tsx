import { useState } from 'react';
import { skillDirs, type SkillProvider, type SkillResult } from '../../../shared/projectSkills';
import type { Theme } from '../../types';
import { useSettingsStore } from '../../stores/settingsStore';
import { isWebDesktop } from '../../utils/runtimeContext';

interface Props {
	theme: Theme;
	project: string;
	provider: string;
	remoteId?: string;
}
export function ProjectSkillsSection(props: Props) {
	const { project, provider, remoteId } = props;
	if (isWebDesktop() || (provider !== 'codex' && provider !== 'claude-code')) return null;
	return (
		<SkillPicker
			key={JSON.stringify([project, provider, remoteId])}
			{...props}
			provider={provider}
		/>
	);
}
function SkillPicker({ theme, provider, project, remoteId }: Props & { provider: SkillProvider }) {
	const zh = useSettingsStore((s) => s.appLanguage === 'zh-CN');
	const t = (cn: string, en: string) => (zh ? cn : en);
	const [source, setSource] = useState('');
	const [busy, setBusy] = useState('');
	const [result, setResult] = useState<SkillResult>({});
	const [installed, setInstalled] = useState<string[]>([]);
	const c = theme.colors;
	const errors: Record<string, string> = {
		source: t(
			'请输入 HTTP、HTTPS 或 SSH Git 地址，不要包含密码或令牌。',
			'Use an HTTP, HTTPS or SSH Git URL without credentials.'
		),
		project: t(
			'请选择有效的 Git 项目目录，不能使用用户主目录。',
			'Select a Git project outside the home directory root.'
		),
		clone: t(
			'无法读取仓库。请检查网络、地址和项目所在机器的 Git 权限。',
			'Check network access, repository URL and Git credentials on the project host.'
		),
		remote: t(
			'无法连接项目主机，请检查 SSH 和远端 Node.js、Git。',
			'Check SSH, Node.js and Git on the remote host.'
		),
		changed: t('仓库已变化，请重新检查。', 'Repository changed. Check again.'),
		unsafe: t(
			'包含链接、嵌套 Skill 或不安全路径。',
			'Contains links, nested skills or unsafe paths.'
		),
		conflict: t('同名目录已存在或已被 Git 跟踪。', 'Already present or tracked by Git.'),
		ignored: t(
			'项目的 Git 规则阻止了本地忽略，未安装。',
			'Git ignore rules conflict. Installation stopped.'
		),
		invalid: t('SKILL.md 的 YAML 或字段格式不正确。', 'Invalid SKILL.md YAML or fields.'),
		empty: t('SKILL.md 正文为空。', 'SKILL.md has no instructions.'),
		required: t(
			'Codex 要求 YAML 中包含 name 和 description。',
			'Codex requires name and description in YAML.'
		),
		claudeOnly: t(
			'含 Claude Code 专用字段，无法保证在 Codex 中保持原行为。',
			'Claude-specific fields cannot be applied by Codex.'
		),
		name: t(
			'名称不适合作为跨平台目录名，请检查 name。',
			'Check the skill name for cross-platform compatibility.'
		),
		description: t('description 必须是非空文本。', 'Description must be nonempty text.'),
		limit: t('超出大小或文件数量限制。', 'Size or file count limit exceeded.'),
		missing: t('仓库中没有 SKILL.md。', 'No SKILL.md found.'),
		restart: t('请重启 cldex 加载项目 Skill 功能。', 'Restart cldex to load project skills.'),
	};
	const message = (code: string) =>
		errors[code] ||
		t('操作失败，请检查项目写权限和 Git 配置。', 'Check project permissions and Git settings.');
	async function run(file?: string, list = false) {
		if (busy) return;
		setBusy(list ? 'list' : file || 'check');
		try {
			const output = await window.cldex.projectSkills?.inspect({
				project,
				provider,
				remoteId,
				source: list ? '' : source.trim(),
				list: list || undefined,
				install: file && result.commit ? { file, commit: result.commit } : undefined,
			});
			if (!output) {
				setResult({ error: 'restart' });
				return;
			}
			if (output.installed) {
				setInstalled((old) => [...old, output.installed!]);
				setResult({
					...result,
					error: undefined,
					candidates: result.candidates?.filter((entry) => entry.file !== file),
				});
			} else setResult(output);
		} catch {
			setResult({ error: 'failure' });
		} finally {
			setBusy('');
		}
	}
	const button = 'px-3 py-1.5 text-xs border rounded hover:bg-white/5 disabled:opacity-50 shrink-0';
	return (
		<section className="text-xs space-y-2" style={{ color: c.textMain }}>
			<div className="flex items-center justify-between gap-2">
				<strong className="uppercase opacity-70">{t('项目 Skill', 'Project skills')}</strong>
				<button
					type="button"
					disabled={!!busy || !project || remoteId === ''}
					className="mr-auto hover:underline disabled:opacity-50"
					style={{ color: c.accent }}
					onClick={() => void run(undefined, true)}
				>
					{busy === 'list' ? '…' : t('查看已安装', 'View installed')}
				</button>
				<code style={{ color: c.textDim }}>
					{remoteId ? 'SSH · ' : ''}
					{skillDirs[provider]}/
				</code>
			</div>
			<div className="flex gap-2">
				<input
					className="min-w-0 flex-1 border rounded px-2.5 py-2"
					style={{ borderColor: c.border, background: c.bgActivity }}
					aria-label={t('Skill 仓库地址', 'Skill repository URL')}
					placeholder={t('粘贴 Git 仓库地址', 'Paste Git repository URL')}
					value={source}
					disabled={!!busy}
					onChange={(e) => {
						setSource(e.target.value);
						setResult({});
					}}
					onKeyDown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							e.stopPropagation();
							if (project && source.trim() && remoteId !== '') void run();
						}
					}}
				/>
				<button
					type="button"
					className={button}
					style={{ borderColor: c.border }}
					disabled={!!busy || !project || !source.trim() || remoteId === ''}
					onClick={() => void run()}
				>
					{busy === 'check' ? t('检查中…', 'Checking…') : t('检查格式', 'Check skills')}
				</button>
			</div>
			<p style={{ color: c.textDim }}>
				{t(
					'仅安装到当前项目，Git 默认忽略。全局 Skill 请自行管理。',
					'Installed in this project and ignored by Git. Manage global skills separately.'
				)}
			</p>
			{result.existing && (
				<div className="max-h-28 overflow-auto break-all" style={{ color: c.textMain }}>
					{result.existing.join(' · ') || t('当前项目暂无 Skill', 'No skills in this project')}
				</div>
			)}
			{result.error && (
				<p role="alert" style={{ color: c.error }}>
					{message(result.error)}
				</p>
			)}
			{!!result.candidates?.length && (
				<>
					<p className="break-all" style={{ color: c.textDim }}>
						{t(
							'只安装可信来源。点击安装立即写入，取消表单不会撤销。',
							'Install trusted skills only. Installation is immediate and independent of form changes.'
						)}{' '}
						· {result.commit?.slice(0, 8)} · {project}
					</p>
					<div className="max-h-52 overflow-auto">
						{result.candidates.map((item) => (
							<div
								key={item.file}
								className="flex items-center gap-3 border-t py-2"
								style={{ borderColor: c.border }}
							>
								<div className="flex-1 min-w-0 break-words">
									<strong>{item.name}</strong>
									<div style={{ color: c.textDim }}>{item.file}</div>
									<p style={{ color: item.issue ? c.warning : c.textMain }}>
										{item.issue ? message(item.issue) : item.description}
									</p>
								</div>
								{!item.issue && (
									<button
										type="button"
										className={button}
										style={{ borderColor: c.border, color: c.accent }}
										disabled={!!busy}
										onClick={() => void run(item.file)}
									>
										{busy === item.file ? t('安装中…', 'Installing…') : t('安装', 'Install')}
									</button>
								)}
							</div>
						))}
					</div>
				</>
			)}
			{installed.map((dir) => (
				<div role="status" key={dir} className="break-all" style={{ color: c.success }}>
					✓ {dir} · {t('已安装，开启新会话后使用', 'Installed. Start a new session to use it.')}
				</div>
			))}
		</section>
	);
}
