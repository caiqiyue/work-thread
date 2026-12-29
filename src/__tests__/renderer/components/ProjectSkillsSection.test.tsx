import { render, screen, fireEvent } from '@testing-library/react';
import { it, expect, vi, afterEach } from 'vitest';
import { ProjectSkillsSection } from '../../../renderer/components/shared/ProjectSkillsSection';
import { THEMES } from '../../../shared/themes';

const inspect = vi.fn();
const props = { theme: THEMES['github-dark'], project: '/work', provider: 'codex' };
const original = window.cldex.projectSkills;
afterEach(() => {
	window.cldex.projectSkills = original;
	inspect.mockReset();
});
it('previews candidates before a version-pinned installation and resets on provider change', async () => {
	window.cldex.projectSkills = { inspect };
	const source = 'https://example.org/skills.git';
	const { rerender } = render(<ProjectSkillsSection {...props} remoteId="server" />);
	fireEvent.change(screen.getByRole('textbox'), { target: { value: source } });
	inspect.mockResolvedValueOnce({
		commit: 'abc',
		candidates: [
			{ file: 'one/SKILL.md', name: 'one', description: 'Read logs' },
			{ file: 'two/SKILL.md', name: 'two', issue: 'required', description: '' },
		],
	});
	fireEvent.click(screen.getByText(/Check skills|检查格式/));
	expect(await screen.findByText('Read logs')).toBeVisible();
	expect(inspect).toHaveBeenCalledTimes(1);
	expect(screen.getAllByText(/^(Install|安装)$/)).toHaveLength(1);
	inspect.mockResolvedValueOnce({ installed: '.agents/skills/one' });
	fireEvent.click(screen.getByText(/^(Install|安装)$/));
	expect(await screen.findByRole('status')).toHaveTextContent('.agents/skills/one');
	expect(inspect).toHaveBeenLastCalledWith({
		source,
		provider: 'codex',
		project: '/work',
		remoteId: 'server',
		install: { file: 'one/SKILL.md', commit: 'abc' },
	});
	rerender(<ProjectSkillsSection {...props} provider="claude-code" />);
	expect(screen.getByRole('textbox')).toHaveValue('');
	expect(screen.queryByText('two')).toBeNull();
});
