import { useSettingsStore } from '../../stores/settingsStore';
export function HarnessToggle({
	enabled,
	onChange,
}: {
	enabled: boolean;
	onChange: (value: boolean) => void;
}) {
	const zh = useSettingsStore((s) => s.appLanguage === 'zh-CN');
	return (
		<label className="flex items-start gap-2 cursor-pointer text-sm">
			<input
				type="checkbox"
				className="mt-1"
				checked={enabled}
				onChange={(e) => onChange(e.target.checked)}
			/>
			<span>
				{zh ? '启用项目 Harness' : 'Enable project Harness'}
				<span className="block text-xs opacity-70 mt-1">
					{zh
						? '首次启用时由 Agent 在项目中创建交接文档。每个新会话会自动读取进度，使用模型额度。'
						: 'The agent writes project handoff files on activation and reads progress in each new session. Uses model quota.'}
				</span>
			</span>
		</label>
	);
}
