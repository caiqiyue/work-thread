import { useSettingsStore } from '../stores/settingsStore';
import type { AppLanguage } from '../../shared/appLanguage';
import { useCallback } from 'react';
import { ZH_CN_INTERFACE } from './zhCN';

const ZH_CN: Record<string, string> = {
	...ZH_CN_INTERFACE,
	'New AI Chat': '新建 AI 对话',
	'New Terminal': '新建终端 · Ghostty',
	'New tmux': '新建 tmux',
	'New File': '新建文件',
	'New Browser': '新建浏览器',
	'New Incognito Browser': '新建无痕浏览器',
	'tmux sessions…': 'tmux 会话…',
	'New tab…': '新建标签页…',
	'Browsing data is kept in memory only and discarded when the app closes':
		'浏览数据仅保存在内存中，退出应用后清除',
	About: '关于',
	'AI Commands': 'AI 命令',
	Appearance: '外观',
	'Application language': '界面语言',
	Automatic: '跟随系统',
	Upload: '上传',
	Download: '下载',
	'Set up': '去配置',
	'Enable in settings': '去启用',
	'Using the system Feishu CLI': '已识别本机飞书 CLI',
	'Install a separate CLI': '安装独立 CLI',
	'Feishu transfers': '飞书传输',
	'Select an upload destination. Use the arrow to browse child pages.':
		'选择上传目标节点，点击右侧箭头浏览子页面。',
	Close: '关闭',
	Dark: '深色',
	'Dark Mode': '深色模式',
	Display: '显示',
	English: 'English',
	Environment: '环境变量',
	General: '常规',
	'GitHub Dark': 'GitHub 深色',
	'GitHub Light': 'GitHub 浅色',
	'Keyboard Shortcuts': '键盘快捷键',
	Language: '语言',
	Light: '浅色',
	'Light Mode': '浅色模式',
	'Cldex Prompts': 'Cldex 提示词',
	'More themes': '更多主题',
	'New Agent': '新建 Agent',
	'New Agent Wizard': '新建 Agent 向导',
	Notifications: '通知',
	'Pick a language for menus and settings.': '选择菜单和设置界面的显示语言。',
	Plugins: '插件',
	Settings: '设置',
	'Settings tabs': '设置选项卡',
	Shortcuts: '快捷键',
	'Simplified Chinese': '简体中文',
	'SSH Hosts': 'SSH 主机',
	'System Logs': '系统日志',
	'The main interface uses neutral GitHub colors. Other themes stay available under More themes.':
		'主界面使用 GitHub 中性色。其他主题仍可在“更多主题”中选择。',
	Theme: '主题',
	Themes: '主题',
	'Turn on web interface at launch': '启动时开启 Web 界面',
	'Use your computer’s light or dark appearance.': '跟随电脑的浅色或深色外观。',
	'View all available shortcuts': '查看全部快捷键',
	'Configure preferences': '配置偏好设置',
	'Create a new agent session': '创建新的 Agent 会话',
	'Get started with AI': '开始使用 AI',
	GitHub: 'GitHub',
	'Surface Gloss': '表面光泽',
	'Follow System Appearance': '跟随系统外观',
	'Follow system appearance': '跟随系统外观',
	'Search settings...': '搜索设置…',
	'Search settings': '搜索设置',
	'About cldex': '关于 cldex',
	'Quick Actions': '快捷操作',
	'Notification Center': '通知中心',
	'View application logs': '查看应用日志',
	'Process Monitor': '进程监视器',
	'Usage Dashboard': '用量统计',
	Files: '文件',
	History: '历史记录',
	'Auto Run': '自动运行',
	'New Group': '新建分组',
	'New Group Chat': '新建群聊',
	'New Tab': '新建标签页',
	Cancel: '取消',
	Save: '保存',
	Delete: '删除',
	Apply: '应用',
	Reset: '重置',
	Continue: '继续',
	Back: '返回',
	Create: '创建',
	'Create Agent': '创建 Agent',
	Menu: '菜单',
	'New agent': '新建 Agent',
	'Input Send Behavior': '消息发送方式',
	'AI Interaction Mode': 'AI 交互模式',
	'Expanded AI Interaction Mode': '展开的 AI 交互模式',
	'Default Terminal Shell': '默认终端 Shell',
	'Global Hotkey': '全局快捷键',
	'Global Hotkey to Show Cldex': '唤出应用的全局快捷键',
	'Conductor Profile (About Me)': '个人资料',
	'About Me': '关于我',
	'System Log Level': '系统日志级别',
	'Utility Agent': '辅助 Agent',
	'Spell Check': '拼写检查',
	Power: '电源管理',
	Rendering: '渲染',
	Updates: '更新',
	Privacy: '隐私',
	'Storage Location': '存储位置',
	'Web Interface': 'Web 界面',
	Browser: '浏览器',
	'Tab Behavior': '标签页行为',
	'Thinking Mode': '思考模式',
	'Font Configuration': '字体设置',
	Fonts: '字体',
	Zoom: '缩放',
	'Window Chrome': '窗口外观',
	'Color Blind Mode': '色觉辅助模式',
	'Context Warnings': '上下文警告',
	Accessibility: '辅助功能',
	On: '开启',
	Off: '关闭',
	Enabled: '已启用',
	Disabled: '已禁用',
	Confirm: '确认',
	'New Session': '新建会话',
	'Check for Updates': '检查更新',
	'Keyboard shortcuts': '键盘快捷键',
	'Get Started': '开始使用',
	'Create your first agent': '创建第一个 Agent',
	'Welcome to Cldex': '欢迎使用 cldex',
	'Version, Credits, Stats': '版本、致谢和统计',
	Documentation: '文档',
	'Send Feedback': '发送反馈',
	'New Agent Session': '新建 Agent 会话',
	'Theme Selection': '选择主题',
	'Welcome to cldex': '欢迎使用 cldex',
	'cldex helps you manage AI agents and projects.': 'cldex 帮你管理 AI Agent 和项目。',
	'Manage multiple AI agents in parallel': '并行管理多个 AI Agent',
	'Run several coding assistants simultaneously, each in their own session.':
		'同时运行多个编程助手，每个助手都有独立会话。',
	'Automate work with Auto Run': '通过自动运行功能自动执行任务',
	'Queue tasks in Markdown documents and let your agents work through them.':
		'将任务写入 Markdown 文档，让 Agent 逐项执行。',
	'Use your own AI tools': '使用你自己的 AI 工具',
	'Your providers, MCP tools, skills and permissions remain under your control.':
		'AI 服务商、MCP 工具、技能与权限都由你控制。',
	'Create your first agent to get started.': '创建第一个 Agent 即可开始。',
	'Read the getting started guide': '阅读入门指南',
	AI: 'AI',
	Terminal: '终端',
	'Create a new agent': '创建 Agent',
	'No agents yet': '尚无 Agent',
	'Add Agent': '添加 Agent',
	'Configure your preferences': '配置偏好设置',
	'System logs': '系统日志',
	'Send all drafts': '发送全部草稿',
	'Show system logs': '查看系统日志',
	'View live process information': '查看实时进程信息',
	'New agent wizard': '新建 Agent 向导',
	'Settings and preferences': '设置与偏好',
	Exit: '退出',
	Minimize: '最小化',
	Maximize: '最大化',
	Search: '搜索',
	'Get started': '开始使用',
	Intensity: '强度',
	'Vibe Mode': '彩色模式',
};

const EN_INTERFACE = Object.fromEntries(Object.entries(ZH_CN).map(([en, zh]) => [zh, en]));

export function translateText(text: string, language: AppLanguage): string {
	if (language !== 'zh-CN') {
		const english = EN_INTERFACE[text.trim()];
		return english ? text.replace(text.trim(), english) : text;
	}
	const key = text.trim().replace(/\s+/g, ' ');
	const translated = ZH_CN[key];
	if (translated) return text.replace(text.trim(), translated);
	const remote = key.match(/^Enter remote path(?: on (.+?))? \(e.g., \/home\/user\/project\)$/);
	if (remote)
		return `输入${remote[1] ? ` ${remote[1]} 上的` : ''}远程路径（例如 /home/user/project）`;
	if (key.startsWith('Checking path on '))
		return `正在检查 ${key.slice(17).replace(/\.\.\.$/, '')} 上的路径…`;
	if (key.startsWith('Directory found on ')) return `已在 ${key.slice(19)} 找到目录`;
	if (key.startsWith('Browse remote folders'))
		return key.replace('Browse remote folders', '浏览远程文件夹');
	if (key.startsWith('Browse folders (')) return key.replace('Browse folders', '浏览文件夹');
	const counts = key.match(/^(\d+) of (\d+) (.+)$/);
	if (counts)
		return `${counts[1]} / ${counts[2]} 可用 · ${counts[3].replace(/^on /, '').replace(/^locally$/, '本机')}`;
	const models = key.match(/^(\d+) models available$/);
	if (models) return `${models[1]} 个可用模型`;
	const binary = key.match(/^Path to the (.+) binary\. Edit to override the auto-detected path\.$/);
	if (binary) return `${binary[1]} 可执行文件的路径，可修改以覆盖自动检测结果。`;
	const command = key.match(/^Remote command\/binary for (.+)\. Leave empty to use default\.$/);
	if (command) return `${command[1]} 的远程命令或可执行文件，留空使用默认值。`;
	return text;
}

export function useTranslate(): (text: string) => string {
	const language = useSettingsStore((state) => state.appLanguage);
	return useCallback((text: string) => translateText(text, language), [language]);
}
