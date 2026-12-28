import { useCallback, useEffect, useState } from 'react';
import type { FeishuRequest, FeishuResult, FeishuStatus } from '../../shared/feishu';

const CHANGED = 'cldex-feishu-changed';
export function useFeishu() {
	const [status, setStatus] = useState<FeishuStatus>();
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState('');
	const [failed, setFailed] = useState(false);
	const [authorization, setAuthorization] = useState<FeishuResult['authorization']>();
	useEffect(() => {
		let active = true;
		const refresh = () => {
			void window.cldex.feishu
				?.request({ action: 'status' })
				.then((result) => {
					if (active && result.ok && result.status) setStatus(result.status);
				})
				.catch(() => {
					if (active) setMessage('无法连接本机飞书扩展。');
				});
		};
		refresh();
		window.addEventListener(CHANGED, refresh);
		return () => {
			active = false;
			window.removeEventListener(CHANGED, refresh);
		};
	}, []);
	const request = useCallback(async (input: FeishuRequest): Promise<FeishuResult> => {
		setBusy(true);
		setMessage('');
		setFailed(false);
		setAuthorization(undefined);
		try {
			if (!window.cldex.feishu) throw new Error('飞书扩展仅在本机桌面端可用。');
			const result = await window.cldex.feishu.request(input);
			setFailed(!result.ok);
			setAuthorization(result.authorization);
			setMessage(result.error || result.message || '');
			if (result.status) {
				setStatus(result.status);
				window.dispatchEvent(new Event(CHANGED));
			}
			return result;
		} catch {
			const result = { ok: false, error: '无法连接本机飞书扩展，请重启应用后重试。' };
			setFailed(true);
			setMessage(result.error);
			return result;
		} finally {
			setBusy(false);
		}
	}, []);
	return { status, busy, message, failed, authorization, request };
}
