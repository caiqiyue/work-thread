/**
 * Tests for AboutTab - the large-format informational About panel.
 *
 * Verifies the cldex wordmark, tagline, version, and independent project copy.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { Theme } from '../../../../../renderer/types';
import { AboutTab } from '../../../../../renderer/components/Settings/tabs/AboutTab';

// __APP_VERSION__ / __COMMIT_HASH__ are injected by the bundler at build time.
(globalThis as unknown as { __APP_VERSION__: string }).__APP_VERSION__ = '1.0.0';
(globalThis as unknown as { __COMMIT_HASH__: string }).__COMMIT_HASH__ = '';

const theme = {
	colors: {
		accent: '#a78bfa',
		textMain: '#ffffff',
		textDim: '#888888',
		bgMain: '#1e1f29',
	},
} as unknown as Theme;

describe('AboutTab', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('renders the wordmark and tagline', () => {
		render(<AboutTab theme={theme} />);
		expect(screen.getByText('CLDEX')).toBeInTheDocument();
		expect(screen.getByText('Agent Orchestration Command Center')).toBeInTheDocument();
	});

	it('renders the version from __APP_VERSION__', () => {
		render(<AboutTab theme={theme} />);
		expect(screen.getByText('v1.0.0')).toBeInTheDocument();
	});

	it('renders independent project copy', () => {
		render(<AboutTab theme={theme} />);
		expect(screen.getByText(/independent open-source workspace/i)).toBeInTheDocument();
		expect(screen.queryByText(/Workflow|Discord|Swag|Privacy/i)).not.toBeInTheDocument();
	});
});
