/**
 * openCldexLink - handle `cldex://` URLs clicked from inside the renderer
 * (markdown previews, AI output, etc.) without round-tripping through the OS
 * protocol handler.
 *
 * The renderer already listens for OS-delivered deep links via
 * `window.cldex.app.onDeepLink` (see useSessionSwitchCallbacks.ts). To avoid
 * duplicating navigation logic, in-app clicks fan out through the same handler
 * by dispatching a CustomEvent that the hook also subscribes to.
 */

import { parseCldexDeepLink } from '../../shared/deep-link-urls';
import type { ParsedDeepLink } from '../../shared/types';
import { explainInAppPromptLinkClick } from '../services/promptLinks';

export const CLDEX_LINK_EVENT = 'cldex:in-app-deep-link';

/**
 * Parse a `cldex://` URL and dispatch it to the in-renderer deep link
 * subscriber. Returns true if the URL was recognized and dispatched.
 */
export function openCldexLink(url: string): boolean {
	const parsed = parseCldexDeepLink(url);
	if (!parsed) return false;
	// Handled (by refusing): a Prompt Link only runs when the OS delivers it.
	if (parsed.action === 'run') {
		explainInAppPromptLinkClick();
		return true;
	}
	window.dispatchEvent(new CustomEvent<ParsedDeepLink>(CLDEX_LINK_EVENT, { detail: parsed }));
	return true;
}

/**
 * Subscribe to in-renderer `cldex://` link clicks. Returns an unsubscribe.
 */
export function subscribeToInAppDeepLinks(cb: (deepLink: ParsedDeepLink) => void): () => void {
	const handler = (event: Event) => {
		const detail = (event as CustomEvent<ParsedDeepLink>).detail;
		if (detail) cb(detail);
	};
	window.addEventListener(CLDEX_LINK_EVENT, handler);
	return () => window.removeEventListener(CLDEX_LINK_EVENT, handler);
}
