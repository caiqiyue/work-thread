export const skillDirs = { codex: '.agents/skills', 'claude-code': '.claude/skills' } as const;
export type SkillProvider = keyof typeof skillDirs;
export interface SkillRequest {
	project: string;
	provider: SkillProvider;
	remoteId?: string;
	source: string;
	list?: boolean;
	install?: { commit: string; file: string };
}
export interface SkillCandidate {
	file: string;
	name: string;
	description: string;
	issue?: string;
}
export interface SkillResult {
	error?: string;
	commit?: string;
	candidates?: SkillCandidate[];
	installed?: string;
	existing?: string[];
}
export interface ProjectSkillsApi {
	inspect: (input: SkillRequest) => Promise<SkillResult>;
}
