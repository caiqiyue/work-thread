import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RepositoryReview } from '../../../renderer/components/Repository/RepositoryReview';
import { createMockSession } from '../../helpers/mockSession';
import { THEMES } from '../../../shared/themes';
import { useSettingsStore } from '../../../renderer/stores/settingsStore';
import type { RepositoryConfig } from '../../../shared/repository';

const assistant = vi.hoisted(() => vi.fn());
const deliver = vi.hoisted(() => vi.fn());
vi.mock('../../../renderer/services/repositoryAssistant', () => ({
	runRepositoryAssistant: assistant,
}));
vi.mock('../../../renderer/services/reviewDelivery', () => ({ sendReviewPrompt: deliver }));
const diff =
	'diff --git a/one.ts b/one.ts\nindex 3367afd..3e75765 100644\n--- a/one.ts\n+++ b/one.ts\n@@ -1 +1 @@\n-old\n+new\n';
const config: RepositoryConfig = {
	provider: 'github',
	remote: 'origin',
	hostname: 'github.com',
	targetBranch: 'main',
	deliveryMode: 'confirm',
	requirements: 'List users',
	design: 'Reuse the existing service',
	standards: 'Keep complexity low',
};
const props = {
	session: createMockSession(),
	theme: THEMES['github-dark'],
	diff,
	baseSha: 'a'.repeat(40),
	headSha: 'b'.repeat(40),
	config,
};

describe('explanatory repository review', () => {
	beforeEach(() => {
		useSettingsStore.setState({ appLanguage: 'zh-CN' });
		assistant.mockReset().mockResolvedValue('This changes the behavior.');
		deliver.mockReset().mockReturnValue(true);
	});
	it('sends the selected change, immutable revisions and design to independent review', async () => {
		render(<RepositoryReview {...props} />);
		fireEvent.click(screen.getByRole('button', { name: '解释 / 审核' }));
		expect(await screen.findByText('This changes the behavior.')).toBeInTheDocument();
		const prompt = assistant.mock.calls[0][1];
		for (const context of [
			'-old',
			'+new',
			props.baseSha,
			props.headSha,
			config.requirements,
			config.design,
			config.standards,
		])
			expect(prompt).toContain(context);
		expect(deliver).not.toHaveBeenCalled();
		fireEvent.change(screen.getByRole('textbox', { name: '审核问题' }), {
			target: { value: 'Can it be simpler?' },
		});
		fireEvent.click(screen.getByRole('button', { name: '发送问题' }));
		await waitFor(() => expect(assistant).toHaveBeenCalledTimes(2));
		expect(assistant.mock.calls[1][1]).toContain('Can it be simpler?');
	});
	it('marks old explanations stale after revisions change and blocks handoff', async () => {
		const { rerender } = render(<RepositoryReview {...props} />);
		fireEvent.click(screen.getByRole('button', { name: '解释 / 审核' }));
		await screen.findByText('This changes the behavior.');
		rerender(<RepositoryReview {...props} headSha={'c'.repeat(40)} />);
		expect(screen.getByRole('alert')).toHaveTextContent('已过期');
		expect(screen.getByRole('button', { name: '交给开发 Agent 修改' })).toBeDisabled();
	});
	it('only forwards a fix on explicit handoff and allows marking understanding', async () => {
		render(<RepositoryReview {...props} />);
		fireEvent.click(screen.getByRole('button', { name: '解释 / 审核' }));
		await screen.findByText('This changes the behavior.');
		fireEvent.change(screen.getByRole('combobox', { name: '审核状态' }), {
			target: { value: 'understood' },
		});
		expect(screen.getByRole('combobox', { name: '审核状态' })).toHaveValue('understood');
		fireEvent.change(screen.getByRole('textbox', { name: '审核问题' }), {
			target: { value: 'Reuse the helper' },
		});
		fireEvent.click(screen.getByRole('button', { name: '交给开发 Agent 修改' }));
		expect(deliver).toHaveBeenCalledWith(
			props.session.id,
			expect.stringContaining('Reuse the helper'),
			{ background: true }
		);
		expect(deliver.mock.calls[0][1]).not.toContain('Do not modify files');
	});
	it('renders English labels when English is selected', () => {
		useSettingsStore.setState({ appLanguage: 'en' });
		render(<RepositoryReview {...props} />);
		expect(screen.getByRole('button', { name: 'Explain / Review' })).toBeInTheDocument();
		expect(screen.queryByText('代码解释与审核')).not.toBeInTheDocument();
	});
});
