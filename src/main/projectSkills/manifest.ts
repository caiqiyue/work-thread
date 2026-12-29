import { load, JSON_SCHEMA } from 'js-yaml';
import type { SkillProvider } from '../../shared/projectSkills';

export function skillManifest(text: string, provider: SkillProvider, fallback: string) {
	const codex = provider === 'codex';
	const content = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
	if (content.includes('\0') || content.includes('\uFFFD')) throw Error('invalid');
	const front = /^---[ \t]*\n([\s\S]*?)^---[ \t]*(?:\n|$)/m.exec(content);
	const hasHeader = front?.index === 0;
	if (content.startsWith('---') && !hasHeader) throw Error('invalid');
	const body = (hasHeader ? content.slice(front[0].length) : content).trim();
	if (!body) throw Error('empty');
	let meta: Record<string, unknown> = {};
	if (hasHeader) {
		try {
			const parsed = load(front[1], { schema: JSON_SCHEMA }) ?? {};
			if (typeof parsed !== 'object' || Array.isArray(parsed)) throw Error();
			meta = parsed as Record<string, unknown>;
		} catch {
			throw Error('invalid');
		}
	}
	if (codex && (!meta.name || !meta.description)) throw Error('required');
	if (
		codex &&
		[
			'allowed-tools',
			'disable-model-invocation',
			'user-invocable',
			'context',
			'agent',
			'hooks',
			'argument-hint',
			'model',
			'shell',
		].some((k) => Object.hasOwn(meta, k))
	)
		throw Error('claudeOnly');
	const name = meta.name === undefined ? fallback : meta.name;
	const description = meta.description === undefined ? body.split('\n')[0] : meta.description;
	if (
		typeof name !== 'string' ||
		!/^([a-zA-Z0-9][a-zA-Z0-9_-]{0,63})$/.test(name) ||
		/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name) ||
		(!codex && name.toLowerCase() === 'synced')
	)
		throw Error('name');
	if (typeof description !== 'string' || !description.trim()) throw Error('description');
	if (!codex) {
		for (const key of ['disable-model-invocation', 'user-invocable'])
			if (key in meta && typeof meta[key] !== 'boolean') throw Error('invalid');
		if ('context' in meta && meta.context !== 'fork') throw Error('invalid');
	}
	return { name, description: description.trim().slice(0, 350) };
}
