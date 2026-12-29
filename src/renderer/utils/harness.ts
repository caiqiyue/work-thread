import type { Session, AITab } from '../types';

export function harnessTask(session: Session, tab?: AITab) {
	if (!session.harnessEnabled || !tab || session.toolType === 'terminal') return;
	if (!session.harnessReady) return 'build';
	if (!tab.harnessSkipped && !tab.agentSessionId && !tab.logs.some((log) => log.source === 'user'))
		return 'read';
}
