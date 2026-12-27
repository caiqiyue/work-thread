import { describe, expect, it } from 'vitest';
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

describe('cldex product identity', () => {
	it('keeps old branding only in legal attribution and isolated data compatibility', () => {
		const root = process.cwd();
		const exceptions = new Set([
			'LICENSE',
			'UPSTREAM.md',
			'src/shared/legacyData.ts',
			'src/__tests__/shared/legacyData.test.ts',
		]);
		const files = execFileSync(
			'git',
			['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
			{
				cwd: root,
				encoding: 'utf8',
			}
		).split('\0');
		const violations: string[] = [];
		const oldName = /mae(?:stro)/i;
		for (const file of new Set(files.filter(Boolean))) {
			if (exceptions.has(file)) continue;
			const absolute = path.join(root, file);
			if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) continue;
			if (oldName.test(file)) violations.push(`${file} (file name)`);
			const bytes = fs.readFileSync(absolute);
			if (bytes.includes(0)) continue;
			const text = bytes.toString('utf8');
			if (text.includes('\uFFFD')) continue;
			text.split('\n').forEach((line, index) => {
				if (oldName.test(line) && !/copyright|SPDX-License-Identifier/i.test(line)) {
					violations.push(`${file}:${index + 1}`);
				}
			});
		}
		expect(violations).toEqual([]);
	}, 30_000);

	it('uses its own package, CLI, update repository and README', () => {
		const root = process.cwd();
		const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
		expect(pkg.name).toBe('cldex');
		expect(pkg.build.productName).toBe('cldex');
		expect(pkg.build.publish.owner).toBe('caiqiyue');
		expect(pkg.build.publish.repo).toBe('work-thread');
		expect(Object.keys(pkg.bin)).toEqual(['cldex-cli', 'cldex-p']);
		const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
		expect(readme).toContain('# cldex');
		expect(readme).toContain('飞书');
		expect(readme).toContain('SSH');
		expect(readme).toContain('npm run dev');
		expect(readme).not.toMatch(/runmae(?:stro)|Workflow|Swag|Born on/i);
	});
});
