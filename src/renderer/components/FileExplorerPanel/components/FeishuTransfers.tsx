import { useTranslate } from '../../../i18n/translate';
import { useState } from 'react';
import type { Theme } from '../../../types';
import type { FeishuNode, FeishuSpace } from '../../../../shared/feishu';
import { useFeishu } from '../../../hooks/useFeishu';
import { FormInput } from '../../ui/FormInput';

interface Props {
	theme: Theme;
	projectPath: string;
	selectedFile?: string;
	remote: boolean;
	onDownloaded: () => void;
}

/** Inline transfer controls inside the existing Files surface. */
export function FeishuTransfers({ theme, projectPath, selectedFile, remote, onDownloaded }: Props) {
	const t = useTranslate();
	const { status, busy, message, failed, request } = useFeishu();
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
			setParent(parents.at(-1)?.node_token || '');
		}
	};
	if (!status?.enabled) return null;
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
			<div className="space-y-2 mt-2 max-h-96 overflow-y-auto">
				{remote ? (
					<p>{t('当前为 SSH 项目。请切换到本地项目后传输文档。')}</p>
				) : !status.installed || !status.configured ? (
					<p>{t('请先在设置的扩展面板中安装飞书 CLI 并配置应用。')}</p>
				) : (
					<>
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
								<div className="break-words">
									{t('当前位置：')}
									{trail.map((item) => item.title).join(' / ') || '知识库根目录'}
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
											style={style}
											disabled={busy}
											title={node.title}
											onClick={() => {
												setParent(node.node_token);
												setSource(`https://feishu.cn/wiki/${node.node_token}`);
												setFileName(
													`${node.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_') || '文档'}${node.obj_type === 'file' ? '' : '.md'}`
												);
												setAsDocument(node.obj_type !== 'file');
											}}
										>
											{node.title || node.node_token}
										</button>
										<button
											type="button"
											className={button}
											style={style}
											disabled={busy}
											onClick={() => {
												void loadNodes(space, [...trail, node]);
											}}
										>
											{t('进入')}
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
						<FormInput
							theme={theme}
							label={t('上传目标：知识库节点链接或 token')}
							value={parent}
							onChange={setParent}
							disabled={busy}
						/>
						<p className="break-all">
							{t('本地文件：')}
							{selectedFile || '请先点击文件列表中的一个文件'}
						</p>
						<button
							type="button"
							className={button}
							style={style}
							disabled={busy || !selectedFile || !parent.trim()}
							onClick={() => {
								void request({
									action: 'upload',
									projectPath,
									filePath: selectedFile!,
									parentToken: parent.trim(),
									asDocument: /\.(md|markdown|txt)$/i.test(selectedFile || ''),
								});
							}}
						>
							{t('上传所选文件到此节点')}
						</button>
						<p className="opacity-70">
							{t(
								'Markdown / TXT 创建为在线文档；其他文件作为附件上传。每次上传新建，不覆盖已有内容。'
							)}
						</p>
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
						<label className="flex items-center gap-2">
							<input
								type="checkbox"
								checked={asDocument}
								disabled={busy}
								onChange={(event) => setAsDocument(event.target.checked)}
							/>
							{t('在线文档转为 Markdown（取消则下载原始附件）')}
						</label>
						<button
							type="button"
							className={button}
							style={style}
							disabled={busy || !source.trim() || !fileName.trim()}
							onClick={async () => {
								const result = await request({
									action: 'download',
									projectPath,
									document: source.trim(),
									fileName: fileName.trim(),
									asDocument,
								});
								if (result.ok) onDownloaded();
							}}
						>
							{t('下载到当前项目')}
						</button>
					</>
				)}
				{busy && <p role="status">{t('正在处理，请稍候…')}</p>}
				{message && (
					<p
						role={failed ? 'alert' : 'status'}
						className="break-words"
						style={{ color: failed ? theme.colors.error : theme.colors.textMain }}
					>
						{message}
					</p>
				)}
			</div>
		</details>
	);
}
