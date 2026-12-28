import { lazy, Suspense, useEffect, useState } from 'react';
import { useModalStore, selectModalOpen, selectModalData } from '../../stores/modalStore';
import { useSessionStore, selectActiveSession } from '../../stores/sessionStore';
import type { Theme } from '../../types';
import { resolveGitCwd, resolveGitSshRemoteId } from '../../hooks/git/useGitAgentActions';

const Workbench = lazy(() =>
	import('./RepositoryWorkbench').then((module) => ({ default: module.RepositoryWorkbench }))
);

/** Keep opened projects mounted so hiding the window preserves their review and prepared task. */
export function RepositoryWorkbenchHost({ theme }: { theme: Theme }) {
	const open = useModalStore(selectModalOpen('repository'));
	const data = useModalStore(selectModalData('repository'));
	const sessions = useSessionStore((state) => state.sessions);
	const active = useSessionStore(selectActiveSession);
	const targetId = data?.sessionId || active?.id;
	const [visited, setVisited] = useState<string[]>([]);
	useEffect(() => {
		if (open && targetId) setVisited((old) => (old.includes(targetId) ? old : [...old, targetId]));
	}, [open, targetId]);
	return (
		<Suspense fallback={null}>
			{visited.map((id) => {
				const session = sessions.find((item) => item.id === id);
				return session ? (
					<Workbench
						key={JSON.stringify([id, resolveGitCwd(session), resolveGitSshRemoteId(session)])}
						session={session}
						theme={theme}
						hidden={!open || targetId !== id}
						onClose={() => useModalStore.getState().closeModal('repository')}
					/>
				) : null;
			})}
		</Suspense>
	);
}
