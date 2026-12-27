import { useCallback, useEffect, useRef, useState } from 'react';
import { Folder, ArrowUp, Home, RefreshCw, X } from 'lucide-react';
import type { Theme } from '../../types';
import type { DirectoryEntry } from '../../../shared/types';
import { useTranslate } from '../../i18n/translate';
import { FormInput } from '../ui/FormInput';

interface Props {
	theme: Theme;
	remoteId: string;
	initialPath?: string;
	onSelect: (path: string) => void;
	onClose: () => void;
}

/** Inline, read-only SSH browser. Every result is tied to its remote and request. */
export function RemoteDirectoryBrowser({ theme, remoteId, initialPath, onSelect, onClose }: Props) {
	const t = useTranslate();
	const [current, setCurrent] = useState('');
	const [draft, setDraft] = useState(initialPath?.trim() || '~');
	const [entries, setEntries] = useState<DirectoryEntry[]>([]);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [showHidden, setShowHidden] = useState(false);
	const sequence = useRef(0);
	const navigate = useCallback(
		async (path: string) => {
			const request = ++sequence.current;
			setBusy(true);
			setError('');
			setEntries([]);
			setCurrent('');
			try {
				const result = await window.maestro.fs.readDir(path, remoteId);
				if (request !== sequence.current) return;
				setEntries(
					result.filter((entry) => entry.isDirectory).sort((a, b) => a.name.localeCompare(b.name))
				);
				setCurrent(path);
				setDraft(path);
			} catch {
				if (request === sequence.current)
					setError(
						'Unable to read this remote directory. Check the connection, path and permissions.'
					);
			} finally {
				if (request === sequence.current) setBusy(false);
			}
		},
		[remoteId]
	);
	useEffect(() => {
		void navigate(initialPath?.trim() || '~');
		return () => {
			sequence.current++;
		};
		// Restart only when the remote changes; draft edits are explicitly submitted.
	}, [remoteId]);
	const style = {
		borderColor: theme.colors.border,
		color: theme.colors.textMain,
		backgroundColor: theme.colors.bgActivity,
	};
	const buttonClass = 'p-2 rounded border text-xs disabled:opacity-50';
	const parent = current === '~' ? '/' : current.replace(/\/+$/, '').replace(/\/[^/]*$/, '') || '/';
	return (
		<div
			className="mt-2 p-3 border rounded space-y-2 select-none"
			style={style}
			role="group"
			aria-label={t('Remote folders')}
			onKeyDown={(event) => {
				if (event.key === 'Escape') {
					event.preventDefault();
					event.stopPropagation();
					onClose();
				}
			}}
		>
			<div className="flex items-center justify-between">
				<strong className="text-sm">{t('Remote folders')}</strong>
				<button type="button" onClick={onClose} aria-label={t('Close folder browser')}>
					<X className="w-4 h-4" />
				</button>
			</div>
			<FormInput
				theme={theme}
				label="Remote path"
				value={draft}
				onChange={setDraft}
				onSubmit={() => {
					if (draft.trim()) void navigate(draft.trim());
				}}
				addon={
					<button
						type="button"
						className={buttonClass}
						style={style}
						disabled={busy || !draft.trim()}
						onClick={() => {
							void navigate(draft.trim());
						}}
					>
						{t('Go')}
					</button>
				}
			/>
			<div className="flex flex-wrap items-center gap-2">
				<button
					type="button"
					className={buttonClass}
					style={style}
					disabled={busy || !current || current === '/'}
					onClick={() => {
						void navigate(parent);
					}}
				>
					<ArrowUp className="w-3 h-3 inline mr-1" />
					{t('Parent folder')}
				</button>
				<button
					type="button"
					className={buttonClass}
					style={style}
					disabled={busy}
					onClick={() => {
						void navigate('~');
					}}
				>
					<Home className="w-3 h-3 inline mr-1" />
					{t('Home folder')}
				</button>
				<button
					type="button"
					className={buttonClass}
					style={style}
					disabled={busy}
					onClick={() => {
						void navigate('/');
					}}
				>
					{t('Filesystem root')}
				</button>
				<button
					type="button"
					className={buttonClass}
					style={style}
					disabled={busy}
					onClick={() => {
						void navigate(draft.trim() || '~');
					}}
					aria-label={t('Refresh folders')}
				>
					<RefreshCw className="w-3 h-3" />
				</button>
				<label className="text-xs flex gap-1">
					<input
						type="checkbox"
						checked={showHidden}
						onChange={(event) => setShowHidden(event.target.checked)}
					/>
					{t('Show hidden folders')}
				</label>
			</div>
			{busy && (
				<p role="status" className="text-xs">
					{t('Loading folders...')}
				</p>
			)}
			{error && (
				<p role="alert" className="text-xs" style={{ color: theme.colors.error }}>
					{t(error)}
				</p>
			)}
			<div
				className="max-h-48 overflow-y-auto border rounded"
				style={{ borderColor: theme.colors.border }}
			>
				{entries
					.filter((entry) => showHidden || !entry.name.startsWith('.'))
					.map((entry) => (
						<button
							type="button"
							key={entry.path}
							className="flex items-center gap-2 w-full text-left p-2 text-sm row-hover"
							disabled={busy}
							onClick={() => {
								void navigate(entry.path);
							}}
						>
							<Folder className="w-4 h-4 shrink-0" />
							<span className="truncate">{entry.name}</span>
						</button>
					))}
				{!busy && !error && !entries.some((entry) => showHidden || !entry.name.startsWith('.')) && (
					<p className="p-2 text-xs">{t('No subfolders')}</p>
				)}
			</div>
			<div className="flex justify-end gap-2">
				<button type="button" className={buttonClass} style={style} onClick={onClose}>
					{t('Cancel')}
				</button>
				<button
					type="button"
					className={buttonClass}
					style={style}
					disabled={busy || !current || !!error}
					onClick={() => onSelect(current)}
				>
					{t('Select this folder')}
				</button>
			</div>
		</div>
	);
}
