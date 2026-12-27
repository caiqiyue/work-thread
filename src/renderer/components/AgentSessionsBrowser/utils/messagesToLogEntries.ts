import { transcriptMessagesToLogEntries } from '../../../utils/transcriptMessages';
import type { LogEntry } from '../../../types';
import type { SessionMessage } from '../../../hooks/agent/useSessionViewer';

// Tool-call messages are filtered OUT to match live-session behavior: tool entries
// are only added when showThinking is on, and restored tabs start with thinking off.
export function messagesToLogEntries(messages: SessionMessage[], sessionId: string): LogEntry[] {
	return transcriptMessagesToLogEntries(
		messages.map((msg, idx) => ({
			...msg,
			content: msg.content || (msg.images?.length ? '' : '[No content]'),
			uuid: msg.uuid || `${sessionId}-${idx}`,
		}))
	);
}
