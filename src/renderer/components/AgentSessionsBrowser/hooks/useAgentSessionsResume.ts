import { useCallback, useRef, useState } from 'react';
import type { AgentSession, SessionMessage } from '../../../hooks/agent/useSessionViewer';
import type { LogEntry, UsageStats } from '../../../types';
import { buildUsageStats } from '../utils/buildUsageStats';
import { messagesToLogEntries } from '../utils/messagesToLogEntries';

interface UseAgentSessionsResumeArgs {
	viewingSession: AgentSession | null;
	messages: SessionMessage[];
	starredSessions: Set<string>;
	onResumeSession: (
		agentSessionId: string,
		messages: LogEntry[],
		sessionName?: string,
		starred?: boolean,
		usageStats?: UsageStats
	) => void | boolean | Promise<void | boolean>;
	onClose: () => void;
}

export function useAgentSessionsResume({
	viewingSession,
	messages,
	starredSessions,
	onResumeSession,
	onClose,
}: UseAgentSessionsResumeArgs) {
	const pending = useRef(false);
	const [resuming, setResuming] = useState(false);
	const [resumeError, setResumeError] = useState(false);
	const resume = useCallback(
		async (session: AgentSession, entries: LogEntry[]) => {
			if (pending.current) return;
			pending.current = true;
			setResuming(true);
			setResumeError(false);
			try {
				const result = await onResumeSession(
					session.sessionId,
					entries,
					session.sessionName,
					starredSessions.has(session.sessionId),
					buildUsageStats(session)
				);
				if (result === false) setResumeError(true);
				else onClose();
			} catch {
				setResumeError(true);
			} finally {
				pending.current = false;
				setResuming(false);
			}
		},
		[onResumeSession, onClose, starredSessions]
	);
	const handleResume = useCallback(async () => {
		if (viewingSession)
			await resume(viewingSession, messagesToLogEntries(messages, viewingSession.sessionId));
	}, [viewingSession, messages, resume]);
	const handleQuickResume = useCallback(
		async (session: AgentSession, e: React.MouseEvent) => {
			e.stopPropagation();
			await resume(session, []);
		},
		[resume]
	);
	return { handleResume, handleQuickResume, resuming, resumeError };
}
