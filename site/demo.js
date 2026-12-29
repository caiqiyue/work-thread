const $ = (id) => document.getElementById(id);
const projects = [
	[
		'storefront',
		'fix/cart-count',
		'cart.ts',
		'Codex',
		[
			'购物车里有两件同款，为什么角标只显示 1？',
			'Why does the badge say 1 when I added two of the same item?',
		],
		[
			'角标统计的是商品种类。我改成了累加每项数量，并补了同款商品的测试。',
			'The badge counted distinct items. It now adds their quantities. I added a test for duplicate items.',
		],
		'const count = items.length;',
		'const count = items.reduce((n, item) => n + item.qty, 0);',
		'npm test -- cart',
		'cart.test.ts · 4 passed',
	],
	[
		'api-server',
		'fix/pagination',
		'routes.py',
		'Claude Code',
		['第一页结果漏掉了第一条记录。', 'The first page skips the first record.'],
		[
			'前端页码从 1 开始，数据库偏移量从 0 开始。我修正了换算，重新测试了前两页。',
			'Page numbers start at 1, but database offsets start at 0. I corrected the conversion and tested both pages.',
		],
		'offset = page * limit',
		'offset = (page - 1) * limit',
		'pytest tests/test_pages.py',
		'2 passed',
	],
	[
		'docs',
		'docs/windows',
		'README.md',
		'Codex',
		[
			'把 Windows 的启动命令改成 PowerShell 能直接运行的形式。',
			'Make the Windows launch command work in PowerShell.',
		],
		[
			'删除了 Bash 专用的环境变量赋值。项目的开发脚本会自动设置运行环境。',
			'I removed the Bash-only assignment. The development script already sets the environment.',
		],
		'NODE_ENV=development npm run dev',
		'npm run dev',
		'npx markdownlint README.md',
		'0 errors',
	],
];
let en = new URLSearchParams(location.search).get('lang') === 'en';
let project = 0,
	tab = 0,
	os = /Win/.test(navigator.platform) ? 1 : 0;
const t = (zh, english) => (en ? english : zh);
const labels = [...document.querySelectorAll('[data-en]')].map((el) => [el, el.innerHTML]);
function render() {
	document.documentElement.lang = t('zh-CN', 'en');
	document.title = t('cldex · AI 编程工作台', 'cldex · AI coding workspace');
	$('lang').textContent = t('English', '简体中文');
	$('guide').href =
		'https://github.com/caiqiyue/work-thread/blob/main/' + t('README.md', 'README.en.md');
	for (const [el, zh] of labels) el.innerHTML = t(zh, el.dataset.en);
	for (const [key, value] of Object.entries({ project, tab, os }))
		document
			.querySelectorAll('[data-' + key + ']')
			.forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset[key]) === value));
	const [name, branch, file, agent, request, reply, oldLine, newLine, cmd, result] =
		projects[project];
	$('path').textContent = name;
	$('branch').textContent = '⑂  ' + branch;
	$('place').textContent = project === 1 ? 'SSH · devbox' : t('本地', 'Local') + ' · ~/' + name;
	const output = $('output');
	output.replaceChildren();
	function line(tag, text, cls = '') {
		const el = document.createElement(tag);
		el.className = cls;
		el.textContent = text;
		output.append(el);
		return el;
	}
	if (tab === 0) {
		line('p', t(...request), 'request');
		line('b', agent);
		line('p', t(...reply));
		line('button', file + '   +1  −1   →').onclick = () => {
			tab = 2;
			render();
		};
	} else if (tab === 1) {
		line('pre', (project === 1 ? 'devbox:' : '') + '~/' + name + ' $ ' + cmd);
		line('pre', '✓ ' + result, 'add');
	} else {
		line('pre', file);
		line('pre', '− ' + oldLine, 'del');
		line('pre', '+ ' + newLine, 'add');
	}
	$('shell').textContent = os ? 'PowerShell' : 'Terminal · zsh';
	$('req').textContent = os
		? t(
				'安装 Visual Studio 2022 生成工具，勾选「使用 C++ 的桌面开发」。使用 Ctrl 快捷键，关闭最后一个窗口即退出。',
				'Install Visual Studio 2022 Build Tools with Desktop development with C++. Use Ctrl shortcuts. Closing the last window quits cldex.'
			)
		: t(
				'先用 xcode-select --install 安装命令行工具。关闭窗口后可从 Dock 重新打开，按 ⌘Q 退出。',
				'Install Command Line Tools with xcode-select --install. Reopen closed windows from the Dock. Press ⌘Q to quit.'
			);
}
$('lang').onclick = () => {
	en = !en;
	const url = new URL(location.href);
	url.searchParams.set('lang', t('zh-CN', 'en'));
	if (location.protocol !== 'file:') history.replaceState(null, '', url);
	render();
};
document.querySelectorAll('[data-project],[data-tab],[data-os]').forEach(
	(b) =>
		(b.onclick = () => {
			if ('project' in b.dataset) project = Number(b.dataset.project);
			if ('tab' in b.dataset) tab = Number(b.dataset.tab);
			if ('os' in b.dataset) os = Number(b.dataset.os);
			render();
		})
);
$('copy').onclick = async () => {
	try {
		await navigator.clipboard.writeText($('cmd').textContent);
		$('copy').textContent = t('已复制', 'Copied');
	} catch {
		const selection = window.getSelection();
		selection.selectAllChildren($('cmd'));
		$('copy').textContent = t('请手动复制', 'Copy selection');
	}
	setTimeout(() => ($('copy').textContent = t('复制命令', 'Copy')), 2200);
};
render();
