import { describe, it, expect } from 'vitest';
import MarkdownIt from 'markdown-it';
import { applyFileLinks } from '../../../../renderer/utils/fileLinks/markdownItAdapter';
import {
	buildFileTreeIndices,
	type FileTreeIndices,
} from '../../../../renderer/utils/fileLinks/matcher';
import type { FileNode } from '../../../../renderer/types/fileTree';

function indicesFor(paths: string[]): FileTreeIndices {
	const root: FileNode[] = [];
	for (const p of paths) {
		const parts = p.split('/');
		let cursor = root;
		for (let i = 0; i < parts.length; i++) {
			const seg = parts[i];
			const isLast = i === parts.length - 1;
			let node = cursor.find((n) => n.name === seg);
			if (!node) {
				node = {
					name: seg,
					type: isLast ? 'file' : 'folder',
					children: isLast ? undefined : [],
				};
				cursor.push(node);
			}
			if (!isLast) {
				cursor = node.children ?? (node.children = []);
			}
		}
	}
	return buildFileTreeIndices(root);
}

function render(
	source: string,
	opts: {
		indices?: FileTreeIndices;
		cwd?: string;
		projectRoot?: string;
		homeDir?: string;
	} = {}
): string {
	const md = new MarkdownIt({ html: true, linkify: true });
	const tokens = md.parse(source, {});
	applyFileLinks(md, tokens, {
		indices: opts.indices,
		cwd: opts.cwd ?? '',
		projectRoot: opts.projectRoot,
		homeDir: opts.homeDir,
	});
	return md.renderer.render(tokens, md.options, {});
}

describe('applyFileLinks - standard markdown link rewriting', () => {
	it('rewrites a relative href that resolves in the tree', () => {
		const indices = indicesFor(['docs/Notes.md']);
		const html = render('[click](docs/Notes.md)', { indices });
		expect(html).toContain('href="cldex-file://docs/Notes.md"');
		expect(html).toContain('data-cldex-file="docs/Notes.md"');
	});

	it('leaves external https links untouched', () => {
		const html = render('[ext](https://example.com)');
		expect(html).toContain('href="https://example.com"');
		expect(html).not.toContain('cldex-file://');
	});

	it('leaves mailto / tel URIs untouched', () => {
		// (markdown-it's default validateLink rejects file:// links so they
		// never become anchor tokens - no rewrite path to assert against.)
		expect(render('[m](mailto:a@b.com)')).toContain('href="mailto:a@b.com"');
		expect(render('[t](tel:+1234)')).toContain('href="tel:+1234"');
	});

	it('leaves bare anchor links untouched', () => {
		const html = render('[anchor](#section)');
		expect(html).toContain('href="#section"');
		expect(html).not.toContain('cldex-file://');
	});

	it('does not rewrite a relative href that does not resolve', () => {
		const indices = indicesFor(['docs/Notes.md']);
		const html = render('[broken](does/not/exist.md)', { indices });
		expect(html).not.toContain('cldex-file://');
		expect(html).toContain('href="does/not/exist.md"');
	});

	it('decodes URL-encoded paths before resolving', () => {
		const indices = indicesFor(['docs/My Note.md']);
		const html = render('[doc](docs/My%20Note.md)', { indices });
		expect(html).toContain('cldex-file://docs/My Note.md');
	});

	it('rewrites an absolute href inside projectRoot to cldex-file://', () => {
		const html = render('[doc](/Users/developer/Project/docs/Notes.md)', {
			projectRoot: '/Users/developer/Project',
		});
		expect(html).toContain('href="cldex-file://docs/Notes.md"');
	});

	it('rewrites an absolute href outside projectRoot to file://', () => {
		// Same file, different spelling from the tilde case below. Left as a bare
		// absolute href nothing in the click router claims it, so the link is dead.
		const html = render('[sample](/Users/developer/Downloads/sample.wav)', {
			projectRoot: '/Users/developer/Project',
		});
		expect(html).toContain('href="file:///Users/developer/Downloads/sample.wav"');
		expect(html).not.toContain('cldex-file://');
	});

	it('rewrites a tilde href outside projectRoot to file://', () => {
		const html = render('[sample](~/Downloads/sample.wav)', {
			projectRoot: '/Users/developer/Project',
			homeDir: '/Users/developer',
		});
		expect(html).toContain('href="file:///Users/developer/Downloads/sample.wav"');
	});

	it('does not rewrite an absolute href when projectRoot is unknown', () => {
		const html = render('[sample](/Users/developer/Downloads/sample.wav)');
		expect(html).toContain('href="/Users/developer/Downloads/sample.wav"');
		expect(html).not.toContain('file://');
	});

	it('does not rewrite already-rewritten cldex-file:// hrefs', () => {
		const html = render('[doc](cldex-file://docs/Notes.md)');
		expect(html).toContain('href="cldex-file://docs/Notes.md"');
	});
});

describe('applyFileLinks - wiki-style [[references]]', () => {
	it('resolves [[Note]] to its full path when unique', () => {
		const indices = indicesFor(['notes/Hello.md']);
		const html = render('See [[Hello]] for context.', { indices });
		expect(html).toContain('href="cldex-file://notes/Hello.md"');
		expect(html).toContain('>Hello</a>');
	});

	it('honors the |alias suffix for display text', () => {
		const indices = indicesFor(['notes/Hello World.md']);
		const html = render('See [[Hello World|the intro]] for context.', { indices });
		expect(html).toContain('cldex-file://notes/Hello World.md');
		expect(html).toContain('>the intro</a>');
	});

	it('leaves unresolved wiki references as plain text', () => {
		const indices = indicesFor(['notes/Hello.md']);
		const html = render('[[Missing]] should not link.', { indices });
		expect(html).toContain('[[Missing]]');
		expect(html).not.toContain('cldex-file://');
	});

	it('disambiguates duplicate basenames using cwd proximity', () => {
		const indices = indicesFor(['a/README.md', 'b/README.md']);
		const html = render('Read [[README]].', { indices, cwd: 'b' });
		expect(html).toContain('cldex-file://b/README.md');
		expect(html).not.toContain('cldex-file://a/README.md');
	});

	it('does not double-process when the same wiki link appears in two paragraphs', () => {
		const indices = indicesFor(['notes/Hello.md']);
		const html = render('[[Hello]] in para 1.\n\n[[Hello]] in para 2.', { indices });
		const matches = html.match(/cldex-file:\/\/notes\/Hello\.md/g) || [];
		expect(matches.length).toBe(2);
	});
});

describe('applyFileLinks - ![[image]] embeds', () => {
	it('rewrites image embeds to <img> tokens pointing at the resolved path', () => {
		const indices = indicesFor(['assets/diagram.png']);
		const html = render('See ![[diagram.png]] below.', { indices });
		expect(html).toContain('src="cldex-file://assets/diagram.png"');
	});

	it('preserves the width suffix when present', () => {
		const indices = indicesFor(['assets/wide.png']);
		const html = render('![[wide.png|420]]', { indices });
		expect(html).toContain('src="cldex-file://assets/wide.png"');
		expect(html).toContain('width="420"');
	});

	it('falls back to _attachments/<file> when the image is not in the tree', () => {
		const indices = indicesFor([]);
		const html = render('![[orphan.png]]', { indices });
		expect(html).toContain('src="cldex-file://_attachments/orphan.png"');
	});

	it('uses the bare filename as the alt text', () => {
		const indices = indicesFor(['assets/x.png']);
		const html = render('![[x.png]]', { indices });
		expect(html).toMatch(/alt="x\.png"/);
	});

	it('image embeds prevent the contained [[…]] from also matching as a wiki link', () => {
		const indices = indicesFor(['notes/x.png']);
		const html = render('![[x.png]]', { indices });
		// Should be exactly one src and no <a> link
		expect((html.match(/<img/g) || []).length).toBe(1);
		expect(html).not.toContain('<a ');
	});
});

describe('applyFileLinks - plain path references in running text', () => {
	it('rewrites a path-style reference when the path exists', () => {
		const indices = indicesFor(['src/utils/helpers.ts']);
		const html = render('See src/utils/helpers.ts.', { indices });
		expect(html).toContain('cldex-file://src/utils/helpers.ts');
	});

	it('does not rewrite a path-style reference that does not exist', () => {
		const indices = indicesFor(['src/utils/helpers.ts']);
		const html = render('See src/nope/missing.ts.', { indices });
		expect(html).not.toContain('cldex-file://');
	});

	it('does not rewrite single-word identifiers', () => {
		const indices = indicesFor(['x.md']);
		const html = render('Just word here.', { indices });
		expect(html).not.toContain('cldex-file://');
	});
});

describe('applyFileLinks - bare cldex:// deep links', () => {
	it('auto-linkifies a bare cldex:// URL in running text', () => {
		const html = render('See cldex://session/abc/tab/xyz now.');
		expect(html).toContain('href="cldex://session/abc/tab/xyz"');
		expect(html).toContain('>cldex://session/abc/tab/xyz</a>');
	});

	it('does not rewrite an existing markdown link with a cldex:// href', () => {
		const html = render('[label](cldex://group/grp1)');
		// Should leave the href unchanged (not turned into cldex-file://)
		expect(html).toContain('href="cldex://group/grp1"');
		expect(html).not.toContain('cldex-file://');
	});
});

describe('applyFileLinks - edge cases', () => {
	it('is safe to call with no fileLinks options at all', () => {
		const md = new MarkdownIt({ html: true });
		const tokens = md.parse('[a](b.md) and [[c]]', {});
		expect(() => applyFileLinks(md, tokens, {})).not.toThrow();
	});

	it('is a no-op when indices are empty', () => {
		const html = render('[a](docs/x.md) and [[y]]', { indices: indicesFor([]) });
		expect(html).not.toContain('cldex-file://');
	});

	it('does not mutate the token stream when no patterns match', () => {
		const md = new MarkdownIt({ html: true });
		const before = md.parse('just words', {});
		const cloned = JSON.parse(JSON.stringify(before, (k, v) => (k === 'meta' ? null : v)));
		applyFileLinks(md, before, { indices: indicesFor(['x.md']) });
		const after = JSON.parse(JSON.stringify(before, (k, v) => (k === 'meta' ? null : v)));
		expect(after).toEqual(cloned);
	});
});

describe('applyFileLinks - links into a note (#heading, #^block)', () => {
	const readiness = 'NorseStar Golden Path - Run Readiness and Gaps';
	const heading = 'Fixes landed (2026-10-27, the answer key is sealed at rest)';
	const indices = indicesFor([`Labs/${readiness}.md`, 'Notes.md', 'C#.md']);

	it('links a heading reference to its note (the reported case)', () => {
		const html = render(`Source: [[${readiness}#${heading}]].`, { indices });
		expect(html).toContain(`data-cldex-file="Labs/${readiness}.md"`);
		expect(html).toContain(`>${readiness} &gt; ${heading}</a>`);
		expect(html).not.toContain('[[');
	});

	it('uses the alias as the label', () => {
		const html = render('[[Notes#Today|today]]', { indices });
		expect(html).toContain('data-cldex-file="Notes.md"');
		expect(html).toContain('>today</a>');
	});

	it('links a block reference to the note', () => {
		const html = render('[[Notes#^abc]]', { indices });
		expect(html).toContain('data-cldex-file="Notes.md"');
		expect(html).toContain('>Notes &gt; ^abc</a>');
	});

	it('turns a same-note heading into an in-page anchor with no file attribute', () => {
		const html = render(`[[#${heading}]]`, { indices });
		expect(html).toContain('href="#fixes-landed-2026-10-27-the-answer-key-is-sealed-at-rest"');
		expect(html).not.toContain('data-cldex-file');
	});

	it('still prefers a file whose name contains #', () => {
		expect(render('[[C#]]', { indices })).toContain('data-cldex-file="C#.md"');
	});

	it('leaves a heading reference to a missing note as text', () => {
		const html = render('[[Missing#Heading]]', { indices });
		expect(html).toContain('[[Missing#Heading]]');
		expect(html).not.toContain('<a');
	});

	it('resolves a markdown link with a #fragment to its file', () => {
		const html = render('[n](Notes.md#today)', { indices });
		expect(html).toContain('href="cldex-file://Notes.md"');
		expect(html).toContain('data-cldex-file="Notes.md"');
	});
});
