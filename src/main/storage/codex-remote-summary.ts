import { MessagePageCollector } from './base-session-storage';
import { extractTextFromContent } from '../transcript-parse/codex-session-info';
import { createCodexMessageCollector } from './codex-message-collector';
import type { SessionReadOptions, SessionMessagesResult } from '../agents/session-storage';
import { gunzipSync } from 'node:zlib';
import type { SshRemoteConfig } from '../../shared/types';
import { execShellRemote } from '../utils/remote-git';
import { readFileRemote } from '../utils/remote-fs';
import { shellEscape, shellEscapeRemotePath } from '../utils/shell-escape';

/** Keep the records consumed by the summary parser, without transporting tool output. */
export const CODEX_SUMMARY_PROJECTION = `import base64, gzip, io, json, sys
output = io.StringIO()
has_cwd = False

def preview(text):
    if not isinstance(text, str) or len(text) <= 8192:
        return text
    prefix = text[:8192]
    return prefix if prefix.strip() else prefix + text.lstrip()[:8192]

with open(sys.argv[1], encoding="utf-8") as source:
    for line in source:
        try:
            entry = json.loads(line)
            if not isinstance(entry, dict):
                continue
            kind = entry.get("type")
            payload = entry.get("payload") or {}
            item = entry.get("item") or {}
            keep = kind in ("session_meta", "message", "turn.completed")
            keep = keep or (kind == "response_item" and isinstance(payload, dict) and payload.get("type") == "message")
            keep = keep or (kind == "event_msg" and isinstance(payload, dict) and payload.get("type") == "token_count")
            keep = keep or (kind == "item.completed" and isinstance(item, dict) and item.get("type") == "agent_message")
            keep = keep or ("id" in entry and "timestamp" in entry)
            if kind == "session_meta" and isinstance(payload, dict) and payload.get("cwd"):
                has_cwd = True
            if keep and has_cwd:
                message = payload if kind == "response_item" else entry if kind == "message" else None
                if isinstance(message, dict) and isinstance(message.get("content"), list):
                    for part in message["content"]:
                        if isinstance(part, dict) and part.get("type") in ("text", "input_text", "output_text"):
                            part["text"] = preview(part.get("text"))
                if kind == "item.completed" and isinstance(item, dict) and item.get("type") == "agent_message":
                    item["text"] = preview(item.get("text"))
            if keep:
                print(json.dumps(entry, ensure_ascii=False), file=output)
            elif entry.get("timestamp"):
                print(json.dumps({"timestamp": entry["timestamp"]}), file=output)
        except (ValueError, TypeError):
            continue
sys.stdout.write(base64.b64encode(gzip.compress(output.getvalue().encode("utf-8"))).decode("ascii"))
`;

/** Read-only projection; hosts without Python retain the full-file compatibility path. */
async function readCompressedCodexFile(
	filePath: string,
	remote: SshRemoteConfig,
	script: string,
	timeoutMs = 30000
) {
	const command = `if command -v python3 >/dev/null 2>&1; then python3 -c ${shellEscape(script)} ${shellEscapeRemotePath(filePath)}; else exit 127; fi`;
	const result = await execShellRemote(command, remote, { timeoutMs });
	if (result.exitCode === 127) return readFileRemote(filePath, remote);
	if (result.exitCode !== 0) {
		return { success: false, error: result.stderr || 'Unable to read remote Codex summary' };
	}
	try {
		const data = gunzipSync(Buffer.from(result.stdout.trim(), 'base64'), {
			maxOutputLength: 100 * 1024 * 1024,
		}).toString('utf8');
		return { success: true, data };
	} catch {
		return { success: false, error: 'Invalid compressed remote Codex summary' };
	}
}

export function readCodexSummaryRemote(filePath: string, remote: SshRemoteConfig) {
	return readCompressedCodexFile(filePath, remote, CODEX_SUMMARY_PROJECTION);
}

/** Preserve the exact original transcript while reducing SSH transfer size. */
export function readCodexTranscriptRemote(filePath: string, remote: SshRemoteConfig) {
	return readCompressedCodexFile(
		filePath,
		remote,
		`import base64, gzip, sys
with open(sys.argv[1], "rb") as source:
    sys.stdout.write(base64.b64encode(gzip.compress(source.read())).decode("ascii"))
`,
		120000
	);
}

/** Run the same bounded collector remotely and transfer only the requested page. */
export function buildCodexPageScript(options?: SessionReadOptions): string {
	return `const PageCollector = ${MessagePageCollector.toString()};
const extractText = ${extractTextFromContent.toString()};
const createCollector = ${createCodexMessageCollector.toString()};
const collector = createCollector(PageCollector, extractText, ${JSON.stringify(options ?? {})});
const lines = require('readline').createInterface({input:require('fs').createReadStream(process.argv[1], {encoding:'utf8'}), crlfDelay:Infinity});
lines.on('line', line => collector.collect(line));
lines.on('close', () => process.stdout.write(require('zlib').gzipSync(JSON.stringify(collector.result())).toString('base64')));
lines.on('error', () => process.exit(1));`;
}

export async function readCodexPageRemote(
	filePath: string,
	remote: SshRemoteConfig,
	options?: SessionReadOptions
): Promise<SessionMessagesResult | null> {
	const script = buildCodexPageScript(options);
	const result = await execShellRemote(
		`if command -v node >/dev/null 2>&1; then node -e ${shellEscape(script)} ${shellEscapeRemotePath(filePath)}; else exit 127; fi`,
		remote,
		{ timeoutMs: 30000 }
	);
	if (result.exitCode === 127) return null;
	if (result.exitCode !== 0)
		throw new Error(result.stderr || 'Unable to read remote conversation page');
	const page = JSON.parse(
		gunzipSync(Buffer.from(result.stdout.trim(), 'base64'), {
			maxOutputLength: 100 * 1024 * 1024,
		}).toString('utf8')
	) as SessionMessagesResult;
	if (!Array.isArray(page.messages) || typeof page.total !== 'number')
		throw new Error('Invalid remote conversation page');
	return page;
}
