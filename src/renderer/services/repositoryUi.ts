import type { RepositoryUiCommand } from '../../shared/repository';
import { validateRepositoryUiCommand } from '../../shared/repository';
import type {
	DiffReviewCommandRequest,
	DiffReviewCommandResult,
} from '../../shared/diffReviewCommands';
import { useModalStore } from '../stores/modalStore';
import { useSessionStore } from '../stores/sessionStore';

type Handler = (command: RepositoryUiCommand) => Promise<unknown>;
const handlers = new Map<string, Handler>();
const deliveryOwners = new Map<string, string>();
export function reserveRepositoryDelivery(key: string, owner: string): boolean {
	if (deliveryOwners.has(key) && deliveryOwners.get(key) !== owner) return false;
	deliveryOwners.set(key, owner);
	return true;
}
export function releaseRepositoryDelivery(key: string, owner: string): void {
	if (deliveryOwners.get(key) === owner) deliveryOwners.delete(key);
}
export function registerRepositoryUiHandler(id: string, handler: Handler): () => void {
	handlers.set(id, handler);
	return () => {
		if (handlers.get(id) === handler) handlers.delete(id);
	};
}
export async function runRepositoryUiCommand(
	request: DiffReviewCommandRequest
): Promise<DiffReviewCommandResult> {
	try {
		const command = validateRepositoryUiCommand(request.repository);
		const session = useSessionStore
			.getState()
			.sessions.find((item) => item.id === request.sessionId);
		if (!session?.isGitRepo) throw new Error('Select a Git project first');
		useModalStore.getState().openModal('repository', { sessionId: session.id });
		for (let attempt = 0; attempt < 100 && !handlers.has(session.id); attempt++)
			await new Promise((resolve) => setTimeout(resolve, 50));
		const handler = handlers.get(session.id);
		if (!handler) throw new Error('Repository panel did not become ready');
		return { success: true, repository: await handler(command) };
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : 'Repository UI command failed',
		};
	}
}
