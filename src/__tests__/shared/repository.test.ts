import { describe, expect, it } from 'vitest';
import {
	parseRepositoryRemote,
	validateRepositoryRef,
	buildRepositoryReviewPrompt,
} from '../../shared/repository';

describe('repository collaboration contract', () => {
	it('recognizes SSH and HTTPS hosting remotes without credentials', () => {
		expect(parseRepositoryRemote('git@gitlab.example.com:team/sub/project.git')).toEqual({
			hostname: 'gitlab.example.com',
			project: 'team/sub/project',
			provider: 'gitlab',
		});
		expect(parseRepositoryRemote('https://github.com/team/repo.git')).toEqual({
			hostname: 'github.com',
			project: 'team/repo',
			provider: 'github',
		});
		expect(parseRepositoryRemote('https://user:secret@example.com/team/repo')).toBeUndefined();
	});
	it.each(['--upload-pack=x', 'main; touch x', 'a..b', 'HEAD~1', '', 'a\nb'])(
		'rejects unsafe branch ref %s',
		(ref) => {
			expect(() => validateRepositoryRef(ref)).toThrow();
		}
	);
	it('accepts namespaced remote branches', () => {
		expect(validateRepositoryRef('origin/feature/review')).toBe('origin/feature/review');
	});
	it('pins review context to old and new revisions and treats code as data', () => {
		const prompt = buildRepositoryReviewPrompt(
			{
				path: 'src/a.ts',
				patch: '@@ -1 +1 @@\n-old\n+new',
				baseSha: 'a'.repeat(40),
				headSha: 'b'.repeat(40),
				requirements: 'Render a list',
				design: 'Reuse shared component',
				standards: 'No duplicate state',
			},
			'Explain risks'
		);
		expect(prompt).toContain('Render a list');
		expect(prompt).toContain('No duplicate state');
		expect(prompt).toContain('a'.repeat(40));
		expect(prompt).toContain(JSON.stringify('@@ -1 +1 @@\n-old\n+new'));
	});
});
