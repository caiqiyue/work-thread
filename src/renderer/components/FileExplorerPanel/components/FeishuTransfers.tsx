import { useTranslate } from '../../../i18n/translate';
import { useEffect, useId, useRef, useState } from 'react';
import { getModalActions } from '../../../stores/modalStore';
import { isWebDesktop } from '../../../utils/runtimeContext';
import { Cloud, Upload, Download, FolderOpen, ChevronRight, FileText } from 'lucide-react';
import type { Theme } from '../../../types';
import type {
	FeishuNode,
	FeishuSpace,
	FeishuRequest,
	FeishuResult,
} from '../../../../shared/feishu';
import { useFeishu } from '../../../hooks/useFeishu';
import { FormInput } from '../../ui/FormInput';
import { openInSystemBrowser } from '../../../utils/openUrl';
import { notifyToast } from '../../../stores/notificationStore';

interface Props {
	theme: Theme;
	projectPath: string;
	selectedFile?: string;
	sshRemoteId?: string;
	onDownloaded: () => void;
}

/** Inline transfer controls inside the existing Files surface. */
export function FeishuTransfers({
	theme,
	projectPath,
	selectedFile,
	sshRemoteId,
	onDownloaded,
}: Props) {
	const t = useTranslate();
	const tabId = useId();
	const {
		status,
		busy: requestBusy,
		message,
		failed,
		authorization,
		request: sendRequest,
	} = useFeishu();
	const [showInlineMessage, setShowInlineMessage] = useState(true);
	const request = (input: FeishuRequest) => {
		setShowInlineMessage(input.action !== 'upload' && input.action !== 'download');
		return sendRequest(input);
	};
	const [spaces, setSpaces] = useState<FeishuSpace[]>([]);
	const [space, setSpace] = useState('');
	const [nodes, setNodes] = useState<FeishuNode[]>([]);
	const [trail, setTrail] = useState<FeishuNode[]>([]);
	const [parent, setParent] = useState('');
	const [source, setSource] = useState('');
	const [fileName, setFileName] = useState('飞书文档.md');
	const [asDocument, setAsDocument] = useState(true);
	const [pageToken, setPageToken] = useState('');
	const [spacePage, setSpacePage] = useState('');
	const [title, setTitle] = useState('');
	const [parentTitle, setParentTitle] = useState('');
	const [transfer, setTransfer] = useState<'upload' | 'download'>();
	const busy = requestBusy || !!transfer;
	const [mode, setMode] = useState<'upload' | 'download'>('upload');
	const [feedback, setFeedback] = useState<{
		ok: boolean;
		title: string;
		message: string;
		url?: string;
	}>();
	const transferInFlight = useRef(false);
	const transferFile = async (input: Extract<FeishuRequest, { action: 'upload' | 'download' }>) => {
		if (transferInFlight.current) return;
		transferInFlight.current = true;
		setTransfer(input.action);
		setFeedback(undefined);
		let result: FeishuResult;
		try {
			result = await request(input);
		} catch {
			result = { ok: false, error: t('Please try again') };
		} finally {
			transferInFlight.current = false;
			setTransfer(undefined);
		}
		const feedback = {
			ok: result.ok,
			title: t(
				result.ok
					? input.action === 'upload'
						? 'Upload succeeded'
						: 'Download succeeded'
					: input.action === 'upload'
						? 'Upload failed'
						: 'Download failed'
			),
			message: result.ok
				? [result.message, result.filePath].filter(Boolean).join('\n')
				: result.error || t('Please try again'),
			url: result.ok ? result.url : undefined,
		};
		setFeedback(feedback);
		notifyToast({
			color: result.ok ? 'green' : 'red',
			title: feedback.title,
			message: feedback.message,
			...(result.ok && result.url
				? { actionUrl: result.url, actionLabel: t('Open uploaded document') }
				: {}),
			dismissible: true,
			showWhenToastsOff: true,
			skipCustomNotification: true,
			skipOsNotification: true,
		});
		if (result.ok && input.action === 'download') onDownloaded();
	};
	const isDocument = /\.(md|markdown|txt)$/i.test(selectedFile || '');
	useEffect(() => {
		setTitle((selectedFile?.split(/[\\/]/).pop() || '').replace(/\.(md|markdown|txt)$/i, ''));
	}, [selectedFile]);
	const loadNodes = async (id: string, parents: FeishuNode[], cursor?: string) => {
		const result = await request({
			action: 'nodes',
			spaceId: id,
			parentToken: parents.at(-1)?.node_token,
			pageToken: cursor,
		});
		if (result.ok) {
			setSpace(id);
			setTrail(parents);
			setNodes(cursor ? [...nodes, ...(result.nodes || [])] : result.nodes || []);
			setPageToken(result.hasMore ? result.pageToken || '' : '');
			if (mode === 'upload') {
				setParent(parents.at(-1)?.node_token || '');
				setParentTitle(parents.map((item) => item.title).join(' / '));
			}
		}
	};
	if (isWebDesktop()) return null;
	if (!status?.enabled || !status.installed || !status.configured) {
		return (
			<button
				type="button"
				className="flex items-center gap-2 shrink-0 border-b px-3 py-2 text-xs hover:bg-white/5"
				style={{ borderColor: theme.colors.border, color: theme.colors.textMain }}
				onClick={() => getModalActions().openSettings('encore', 'extensions-feishu')}
			>
				<Cloud size={14} style={{ color: theme.colors.accent }} />
				<span>{t('Feishu documents · Upload / Download')}</span>
				<span className="ml-auto" style={{ color: theme.colors.accent }}>
					{status && !status.enabled ? t('Enable in settings') : t('Set up')}
				</span>
			</button>
		);
	}
	const style = {
		backgroundColor: theme.colors.bgActivity,
		borderColor: theme.colors.border,
		color: theme.colors.textMain,
	};
	const button = 'px-2 py-1.5 border rounded text-xs disabled:opacity-50';
	return (
		<details
			className="shrink-0 border-b p-2 text-xs select-text"
			style={{ borderColor: theme.colors.border }}
		>
			<summary className="cursor-pointer font-medium">{t('飞书文档 · 上传 / 下载')}</summary>
			<div className="flex gap-2 mt-2" role="tablist" aria-label={t('Feishu transfers')}>
				{(['upload', 'download'] as const).map((value) => (
					<button
						type="button"
						role="tab"
						key={value}
						id={`${tabId}-${value}`}
						aria-controls={`${tabId}-panel`}
						aria-selected={mode === value}
						tabIndex={mode === value ? 0 : -1}
						className={`${button} flex-1`}
						style={{
							...style,
							borderColor: mode === value ? theme.colors.accent : theme.colors.border,
						}}
						onClick={() => setMode(value)}
						onKeyDown={(event) => {
							if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
							event.preventDefault();
							const next =
								event.key === 'Home'
									? 'upload'
									: event.key === 'End'
										? 'download'
										: value === 'upload'
											? 'download'
											: 'upload';
							setMode(next);
							document.getElementById(`${tabId}-${next}`)?.focus();
						}}
					>
						{t(value === 'upload' ? 'Upload' : 'Download')}
					</button>
				))}
			</div>
			{transfer && (
				<p role="status" aria-live="polite" className="mt-2">
					{t(transfer === 'upload' ? 'Uploading document…' : 'Downloading document…')}
				</p>
			)}
			{feedback && !transfer && (
				<div
					role={feedback.ok ? 'status' : 'alert'}
					aria-live="polite"
					className="mt-2 border rounded p-2 break-words"
					style={{ borderColor: feedback.ok ? theme.colors.success : theme.colors.error }}
				>
					<strong>{feedback.title}</strong>
					{feedback.message && <p className="whitespace-pre-wrap">{feedback.message}</p>}
					{feedback.url && (
						<button
							type="button"
							className="underline mt-1"
							onClick={() => void openInSystemBrowser(feedback.url!)}
						>
							{t('Open uploaded document')}
						</button>
					)}
				</div>
			)}
			<div
				id={`${tabId}-panel`}
				role="tabpanel"
				aria-labelledby={`${tabId}-${mode}`}
				className="space-y-2 mt-2 max-h-96 overflow-y-auto"
			>
				<button
					type="button"
					className={button}
					style={style}
					disabled={busy}
					onClick={async () => {
						const result = await request({ action: 'spaces' });
						if (result.ok) {
							setSpaces(result.spaces || []);
							setSpacePage(result.hasMore ? result.pageToken || '' : '');
						}
					}}
				>
					<FolderOpen className="inline h-3.5 w-3.5 mr-1" aria-hidden="true" />
					{t('浏览知识库')}
				</button>
				{spacePage && (
					<button
						type="button"
						className={button}
						style={style}
						disabled={busy}
						onClick={async () => {
							const result = await request({ action: 'spaces', pageToken: spacePage });
							if (result.ok) {
								setSpaces([...spaces, ...(result.spaces || [])]);
								setSpacePage(result.hasMore ? result.pageToken || '' : '');
							}
						}}
					>
						{t('更多知识库')}
					</button>
				)}
				<select
					aria-label={t('知识库')}
					className="w-full border rounded p-1"
					style={style}
					value={space}
					disabled={busy}
					onChange={(event) => {
						if (event.target.value) void loadNodes(event.target.value, []);
					}}
				>
					<option value="">{t('选择知识库')}</option>
					{status.identity === 'user' && <option value="my_library">{t('我的文档库')}</option>}
					{spaces.map((item) => (
						<option key={item.space_id} value={item.space_id}>
							{item.name}
						</option>
					))}
				</select>
				{space && (
					<div className="space-y-1">
						<p className="opacity-70">
							{t(
								mode === 'upload'
									? 'Select an upload destination. Use the arrow to browse child pages.'
									: 'Select a document to download. Use the arrow to browse child pages.'
							)}
						</p>
						<div className="break-words">
							{t('当前位置：')}
							{spaces.find((item) => item.space_id === space)?.name}
							{' / '}
							{trail.map((item) => item.title).join(' / ') || t('Knowledge space root')}
						</div>
						{trail.length > 0 && (
							<button
								type="button"
								className={button}
								style={style}
								disabled={busy}
								onClick={() => {
									void loadNodes(space, trail.slice(0, -1));
								}}
							>
								{t('上一级')}
							</button>
						)}
						{nodes.map((node) => (
							<div key={node.node_token} className="flex gap-1 items-center">
								<button
									type="button"
									className="text-left flex-1 truncate p-1 rounded"
									style={{
										...style,
										backgroundColor: (
											mode === 'upload'
												? parent === node.node_token
												: source === `https://feishu.cn/wiki/${node.node_token}`
										)
											? theme.colors.bgSidebar
											: style.backgroundColor,
									}}
									disabled={busy}
									title={node.title}
									aria-pressed={
										mode === 'upload'
											? parent === node.node_token
											: source === `https://feishu.cn/wiki/${node.node_token}`
									}
									onClick={() => {
										if (mode === 'upload') {
											setParent(node.node_token);
											setParentTitle([...trail.map((item) => item.title), node.title].join(' / '));
										} else {
											setSource(`https://feishu.cn/wiki/${node.node_token}`);
											setFileName(
												`${node.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_') || '文档'}${node.obj_type === 'file' ? '' : '.md'}`
											);
											setAsDocument(node.obj_type !== 'file');
										}
									}}
								>
									{node.obj_type === 'docx' || node.obj_type === 'doc' ? (
										<FileText className="inline h-3.5 w-3.5 mr-1" aria-hidden="true" />
									) : (
										<FolderOpen className="inline h-3.5 w-3.5 mr-1" aria-hidden="true" />
									)}
									{node.title || node.node_token}
								</button>
								{mode === 'download' && (node.obj_type === 'docx' || node.obj_type === 'doc') && (
									<button
										type="button"
										className={button}
										style={style}
										disabled={busy}
										aria-label={`${t('Download Markdown')}: ${node.title}`}
										title={t('Download Markdown')}
										onClick={() => {
											void transferFile({
												action: 'download',
												projectPath,
												...(sshRemoteId ? { sshRemoteId } : {}),
												document: `https://feishu.cn/wiki/${node.node_token}`,
												fileName: `${node.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_') || '文档'}.md`,
												asDocument: true,
											});
										}}
									>
										<Download className="h-3.5 w-3.5" aria-hidden="true" />
									</button>
								)}
								<button
									type="button"
									className={button}
									style={style}
									disabled={busy || node.has_child === false}
									aria-label={`${t('Enter folder')}: ${node.title}`}
									title={t('Enter folder')}
									onClick={() => {
										void loadNodes(space, [...trail, node]);
									}}
								>
									<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
								</button>
							</div>
						))}
						{pageToken && (
							<button
								type="button"
								className={button}
								style={style}
								disabled={busy}
								onClick={() => {
									void loadNodes(space, trail, pageToken);
								}}
							>
								{t('加载更多')}
							</button>
						)}
					</div>
				)}
				{mode === 'upload' ? (
					<>
						<FormInput
							theme={theme}
							label={t('上传目标：知识库节点链接或 token')}
							value={parent}
							onChange={(value) => {
								setParent(value);
								setParentTitle('');
							}}
							disabled={busy}
						/>
						{parentTitle && <p className="break-words">{parentTitle}</p>}
						<p className="break-all">
							{t(sshRemoteId ? 'Remote file:' : 'Local file:')}
							{selectedFile || t('Select a file in the file list')}
						</p>
						{isDocument && (
							<FormInput
								theme={theme}
								label={t('Document title')}
								value={title}
								onChange={setTitle}
								disabled={busy}
							/>
						)}
						{sshRemoteId && selectedFile && !isDocument && (
							<p>{t('SSH projects support Markdown and TXT uploads.')}</p>
						)}
						<button
							type="button"
							className={button}
							style={style}
							disabled={busy || !selectedFile || !parent.trim() || (!!sshRemoteId && !isDocument)}
							onClick={() => {
								void transferFile({
									action: 'upload',
									projectPath,
									filePath: selectedFile!,
									...(sshRemoteId ? { sshRemoteId } : {}),
									...(isDocument && title.trim() ? { title: title.trim() } : {}),
									parentToken: parent.trim(),
									asDocument: /\.(md|markdown|txt)$/i.test(selectedFile || ''),
								});
							}}
						>
							<Upload className="inline h-3.5 w-3.5 mr-1" aria-hidden="true" />
							{t(transfer === 'upload' ? 'Uploading document…' : '上传所选文件到此节点')}
						</button>
						<p className="opacity-70">
							{t(
								sshRemoteId
									? 'Each upload creates a new online document without overwriting existing content.'
									: 'Markdown / TXT 创建为在线文档；其他文件作为附件上传。每次上传新建，不覆盖已有内容。'
							)}
						</p>
					</>
				) : (
					<>
						<FormInput
							theme={theme}
							label={t('下载来源：飞书文档链接或 token')}
							value={source}
							onChange={setSource}
							disabled={busy}
						/>
						<FormInput
							theme={theme}
							label={t('保存到当前项目的文件名')}
							value={fileName}
							onChange={setFileName}
							disabled={busy}
						/>
						{!sshRemoteId && (
							<label className="flex items-center gap-2">
								<input
									type="checkbox"
									checked={asDocument}
									disabled={busy}
									onChange={(event) => setAsDocument(event.target.checked)}
								/>
								{t('在线文档转为 Markdown（取消则下载原始附件）')}
							</label>
						)}
						<button
							type="button"
							className={button}
							style={style}
							disabled={busy || !source.trim() || !fileName.trim()}
							onClick={async () => {
								await transferFile({
									action: 'download',
									projectPath,
									...(sshRemoteId ? { sshRemoteId } : {}),
									document: source.trim(),
									fileName: fileName.trim(),
									asDocument: sshRemoteId ? true : asDocument,
								});
							}}
						>
							<Download className="inline h-3.5 w-3.5 mr-1" aria-hidden="true" />
							{t(transfer === 'download' ? 'Downloading document…' : '下载到当前项目')}
						</button>
					</>
				)}
				{busy && !transfer && <p role="status">{t('正在处理，请稍候…')}</p>}
				{message && showInlineMessage && (
					<p
						role={failed ? 'alert' : 'status'}
						className="break-words"
						style={{ color: failed ? theme.colors.error : theme.colors.textMain }}
					>
						{message}
					</p>
				)}
				{authorization && (
					<div className="space-y-2 break-words">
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
								className={button}
								style={style}
								onClick={() => {
									void openInSystemBrowser(authorization.permissionsUrl!);
								}}
							>
								{t('Open Feishu permission settings')}
							</button>
						)}
						<p>
							{t(
								'After permissions take effect, browse the knowledge base again. Uploads also require document creation permission and access to the target node.'
							)}
						</p>
					</div>
				)}
			</div>
		</details>
	);
}
