/**
 * The macOS DMG window: electron-builder places the icons from `build.dmg` in
 * package.json, and build/dmg/background.svg draws the arrow and title
 * between those positions. The two files must agree.
 *
 * electron-builder uses the pixel size of the image as the window size and
 * ignores `dmg.window`, so the first TIFF image must be the 1x one.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

const root = path.join(__dirname, '../../..');
const { build } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf-8')) as {
	build: {
		directories: { buildResources: string };
		dmg: {
			background: string;
			contents: Array<{ x: number; y: number; type?: string; path?: string }>;
		};
	};
};
const tiffPath = path.join(root, build.directories.buildResources, build.dmg.background);
const svg = readFileSync(tiffPath.replace(/\.tiff$/, '.svg'), 'utf-8');

/** Pixel size of every image in a TIFF, in file order. */
function tiffImageSizes(file: Buffer): Array<{ width: number; height: number }> {
	const little = file.toString('latin1', 0, 2) === 'II';
	const u16 = (at: number) => (little ? file.readUInt16LE(at) : file.readUInt16BE(at));
	const u32 = (at: number) => (little ? file.readUInt32LE(at) : file.readUInt32BE(at));
	const sizes: Array<{ width: number; height: number }> = [];
	for (let ifd = u32(4); ifd !== 0; ) {
		const count = u16(ifd);
		const tags = new Map<number, number>();
		for (let i = 0; i < count; i++) {
			const entry = ifd + 2 + i * 12;
			// Type 3 is SHORT, type 4 is LONG.
			tags.set(u16(entry), u16(entry + 2) === 3 ? u16(entry + 8) : u32(entry + 8));
		}
		sizes.push({ width: tags.get(256) ?? 0, height: tags.get(257) ?? 0 });
		ifd = u32(ifd + 2 + count * 12);
	}
	return sizes;
}

describe('DMG window layout', () => {
	it('offers the app and a link to /Applications', () => {
		const [app, link] = build.dmg.contents;
		expect(app.type).toBeUndefined();
		expect(link).toMatchObject({ type: 'link', path: '/Applications' });
		expect(link.y).toBe(app.y);
	});

	it('ships the background at 1x first, then 2x', () => {
		const [, width, height] = svg.match(/<svg[^>]* width="(\d+)" height="(\d+)"/)!.map(Number);
		expect(tiffImageSizes(readFileSync(tiffPath))).toEqual([
			{ width, height },
			{ width: width * 2, height: height * 2 },
		]);
	});

	it('draws the cldex title and an arrow between the app and Applications', () => {
		expect(svg).toContain('Drag cldex into Applications');
		const [, start, end] = svg.match(/M(\d+) 168H(\d+)/)!;
		expect(Number(start)).toBeGreaterThan(build.dmg.contents[0].x);
		expect(Number(end)).toBeLessThan(build.dmg.contents[1].x);
	});
});
