/** Rotating cldex project tips and Markdown link helpers. */

import { shuffle } from './shuffle';

const WORKFLOW_FACTS = [
	'Review the selected project folder before starting an agent.',
	'Keep API keys and application secrets out of Git.',
	'Use the session list to browse saved conversations for this project.',
	'Switch the interface language and appearance in Settings.',
	'Select a destination knowledge-base folder before uploading to Feishu.',
	'Check SSH connectivity before opening a remote project.',
	'Review Git changes and run relevant tests before committing.',
	'User-defined file names and paths keep their original language.',
];

let workflowFactQueue: string[] = [];

/**
 * Get the next random Workflow fact.
 * Uses a shuffled queue to avoid repetition until all facts are shown.
 */
export function getNextWorkflowFact(): string {
	if (workflowFactQueue.length === 0) {
		workflowFactQueue = shuffle(WORKFLOW_FACTS);
	}
	return workflowFactQueue.pop()!;
}

/**
 * Reset the fact queue (useful for testing)
 */
export function resetWorkflowFactQueue(): void {
	workflowFactQueue = [];
}

/**
 * Parse a fact string and extract any markdown-style links.
 * Returns an array of segments that are either plain text or link objects.
 *
 * Example: "Check out [Google Maps](https://example.com) for more."
 * Returns: [
 *   { type: 'text', content: 'Check out ' },
 *   { type: 'link', text: 'Google Maps', url: 'https://example.com' },
 *   { type: 'text', content: ' for more.' }
 * ]
 */
export type FactSegment =
	| { type: 'text'; content: string }
	| { type: 'link'; text: string; url: string };

export function parseFactWithLinks(fact: string): FactSegment[] {
	const segments: FactSegment[] = [];
	const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;

	let lastIndex = 0;
	let match;

	// Use RegExp.prototype.exec to find all matches
	while ((match = linkRegex.exec(fact)) !== null) {
		// Add text before the link
		if (match.index > lastIndex) {
			segments.push({
				type: 'text',
				content: fact.slice(lastIndex, match.index),
			});
		}

		// Add the link
		segments.push({
			type: 'link',
			text: match[1],
			url: match[2],
		});

		lastIndex = match.index + match[0].length;
	}

	// Add remaining text after last link
	if (lastIndex < fact.length) {
		segments.push({
			type: 'text',
			content: fact.slice(lastIndex),
		});
	}

	// If no segments were added (no links found), return the whole fact as text
	if (segments.length === 0) {
		segments.push({ type: 'text', content: fact });
	}

	return segments;
}

/**
 * Check if a fact contains any links
 */
export function factHasLinks(fact: string): boolean {
	return /\[([^\]]+)\]\(([^)]+)\)/.test(fact);
}

export { WORKFLOW_FACTS };
