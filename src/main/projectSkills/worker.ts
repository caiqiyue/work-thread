import { projectSkills } from './service';
import type { SkillRequest } from '../../shared/projectSkills';
declare const skillRequest: SkillRequest;
void projectSkills(skillRequest).then((result) =>
	console.log('CLDEX_SKILLS:' + JSON.stringify(result))
);
