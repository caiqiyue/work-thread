import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Terminal } from 'ghostty-web';
import wasmUrl from 'ghostty-web/ghostty-vt.wasm?url';
import { XTerminal, type XTerminalHandle, type XTerminalProps } from './XTerminal';

async function loadCore() {
	const { Ghostty, Terminal, FitAddon } = await import('ghostty-web');
	return { ghostty: await Ghostty.load(wasmUrl), Terminal, FitAddon };
}
let core: ReturnType<typeof loadCore> | undefined;

export const GhostTerminal = forwardRef<XTerminalHandle, XTerminalProps>(
	function GhostTerminal(props, ref) {
		const { sessionId, isActive, theme, fontFamily, fontSize } = props;
		const container = useRef<HTMLDivElement>(null);
		const term = useRef<Terminal | null>(null);
		const pending = useRef<string[]>([]);
		const fit = useRef(() => {});
		const latest = useRef(props);
		latest.current = props;
		const [fallback, setFallback] = useState(false);
		const light = theme.mode === 'light';
		const palette = light
			? {
					background: theme.colors.bgMain,
					foreground: theme.colors.textMain,
					cursor: theme.colors.accent,
				}
			: {
					background: '#2b303b',
					foreground: '#d8dee9',
					cursor: '#d8dee9',
					selectionBackground: '#4f5b70',
					black: '#343d46',
					red: '#ec5f67',
					green: '#a3be8c',
					yellow: '#ebcb8b',
					blue: '#8fa1b3',
					magenta: '#b48ead',
					cyan: '#96b5b4',
					white: '#c0c5ce',
				};
		const appearance = {
			theme: palette,
			fontFamily: fontFamily || 'Menlo, monospace',
			fontSize: fontSize || 14,
		};
		const style = useRef(appearance);
		style.current = appearance;
		const write = (data: string) => {
			if (term.current) term.current.write(data);
			else pending.current.push(data);
		};
		const sync = () => {
			const t = term.current;
			if (t) void window.cldex.process.resize(sessionId, t.cols, t.rows).catch(() => {});
		};
		const lines = () => {
			const b = term.current?.buffer.active;
			return b
				? Array.from({ length: b.length }, (_, i) => b.getLine(i)?.translateToString(true) ?? '')
				: [];
		};
		const searchState = useRef({ query: '', index: -1 });
		function search(query: string, step = 1) {
			const t = term.current;
			if (!query || !t) return false;
			const rows = lines();
			const matches = rows.flatMap((row, y) => {
				const x = row.toLowerCase().indexOf(query.toLowerCase());
				return x < 0 ? [] : [{ x, y }];
			});
			if (!matches.length) return false;
			const prev = searchState.current;
			const index =
				prev.query === query
					? (prev.index + step + matches.length) % matches.length
					: matches.length - 1;
			searchState.current = { query, index };
			const { x, y } = matches[index];
			t.scrollToLine(Math.max(0, y - Math.floor(t.rows / 2)));
			t.select(x, y, query.length);
			return true;
		}
		useImperativeHandle(fallback ? null : ref, () => ({
			write,
			focus: () => term.current?.focus(),
			clear: () => term.current?.clear(),
			scrollToBottom: () => term.current?.scrollToBottom(),
			search: (query) => search(query),
			searchNext: () => search(searchState.current.query),
			searchPrevious: () => search(searchState.current.query, -1),
			clearSearch: () => {
				term.current?.clearSelection();
				searchState.current = { query: '', index: -1 };
			},
			getSelection: () => term.current?.getSelection() ?? '',
			getBuffer: () => lines().join('\n'),
			resize: () => fit.current(),
			refresh: () => fit.current(),
			syncSize: sync,
			getSize: () => (term.current ? { cols: term.current.cols, rows: term.current.rows } : null),
		}));
		useEffect(() => {
			if (fallback) return;
			let disposed = false;
			const node = container.current!;
			const off = window.cldex.process.onData((id, data) => {
				if (id === sessionId) write(data);
			});
			const observer = new ResizeObserver(() => fit.current());
			core ??= loadCore();
			core
				.then(({ Terminal, FitAddon, ghostty }) => {
					if (disposed) return;
					const t = new Terminal({
						...style.current,
						ghostty,
						scrollback: 10000,
						cursorStyle: 'block',
					});
					term.current = t;
					const addon = new FitAddon();
					t.loadAddon(addon);
					t.open(node);
					t.onData((data) => {
						void window.cldex.process.write(sessionId, data).catch(() => {});
					});
					t.attachCustomKeyEventHandler((e) => {
						if ((e.metaKey || (e.ctrlKey && e.shiftKey)) && e.code === 'KeyC' && t.hasSelection()) {
							const text = t.getSelection();
							if (latest.current.onCopySelection) latest.current.onCopySelection(text);
							else void navigator.clipboard.writeText(text);
							return true;
						}
						return false;
					});
					fit.current = () => {
						if (node.clientWidth && node.clientHeight) {
							addon.fit();
							sync();
						}
					};
					observer.observe(node);
					fit.current();
					for (const chunk of pending.current.splice(0)) t.write(chunk);
					if (latest.current.isActive) t.focus();
				})
				.catch((error) => {
					if (!disposed) {
						console.error('Ghostty initialization failed', error);
						core = undefined;
						setFallback(true);
					}
				});
			return () => {
				disposed = true;
				off();
				observer.disconnect();
				fit.current = () => {};
				term.current?.dispose();
				term.current = null;
				node.replaceChildren();
			};
		}, [sessionId, fallback]);
		useEffect(() => {
			if (term.current) {
				Object.assign(term.current.options, style.current);
				fit.current();
			}
		}, [theme, fontSize, fontFamily]);
		useEffect(() => {
			if (isActive) {
				fit.current();
				term.current?.focus();
			}
		}, [isActive]);
		if (fallback)
			return (
				<XTerminal
					{...props}
					ref={(handle) => {
						if (handle) for (const data of pending.current.splice(0)) handle.write(data);
						if (typeof ref === 'function') ref(handle);
						else if (ref) ref.current = handle;
					}}
				/>
			);
		return (
			<div className="w-full h-full overflow-hidden p-2" style={{ background: palette.background }}>
				<div
					ref={container}
					data-terminal="ghostty"
					className="h-full w-full relative outline-none"
				/>
			</div>
		);
	}
);
