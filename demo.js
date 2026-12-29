const $ = (id) => document.getElementById(id);
let en = new URLSearchParams(location.search).get('lang') === 'en';
let hunk = 0,
	light = false,
	expanded = false,
	os = /Win/.test(navigator.platform) ? 1 : 0;
const questions = [
	[
		['所有请求都能重试两次吗？', 'Can every request be retried twice?'],
		[
			'这里没有检查请求方法。查询订单可以重试，但创建订单可能已经成功，只是响应丢了。再次提交可能生成第二笔订单。',
			'The retry count ignores the method. A lookup can be repeated, but a successful order with a lost response could be created twice.',
		],
		[
			'只为查询请求开启重试。创建订单超时后，先查询原订单状态。',
			'Limit automatic retries to reads. Check the original order after a creation timeout.',
		],
	],
	[
		['这行会把哪些错误再发一次？', 'Which errors trigger a retry?'],
		[
			'这里只传入了次数。还需检查 retry 的实现，确认它能区分临时网络故障和参数错误。原样重发无效参数只会让用户等得更久。',
			'The call only specifies a count. Check whether retry distinguishes network problems from invalid input. Repeating invalid data just makes the user wait.',
		],
		[
			'检查 retry 的错误分类，补一个 HTTP 400 只发送一次的测试。',
			'Check retry classification and add a test that sends an HTTP 400 request only once.',
		],
	],
];
const t = (zh, english) => (en ? english : zh);
const labels = [...document.querySelectorAll('[data-en]')].map((el) => [el, el.innerHTML]);
let step = 1;
const stages = [
	[
		'orders-api / src/client.ts',
		['同一笔订单，收到了两个请求', 'Two requests for one order'],
		[
			'第一笔请求在服务端已成功，客户端等了五秒没收到响应，又发了一次。先检查共享客户端的重试逻辑。',
			'The first request succeeded, but the client timed out after five seconds and retried. Check the shared HTTP client.',
		],
	],
	[
		'.cldex/harness/session-handoff.md',
		['已复现，等待确认幂等规则', 'Reproduced · Idempotency rules pending'],
		[
			'已确认查询订单可以重试。创建订单的接口尚未确认支持幂等键。下一步，补一个服务端成功但响应超时的测试。',
			'Reads can be retried. Support for idempotency keys on order creation is unconfirmed. Next, test a successful write whose response times out.',
		],
	],
	[
		'orders-api / session 02',
		['从那条失败用例开始', 'Start with the failing test'],
		[
			'新会话已读完交接文档和当前改动。现在可以直接问：“如果用户已经付款，怎样保证只生成一笔订单？”',
			'The new session has checked the handoff and current diff. Ask “How can we guarantee one order if the customer already paid?”',
		],
	],
];
const steps = document.querySelectorAll('[data-step]');
steps.forEach(
	(el, i) =>
		(el.onclick = () => {
			step = i;
			render();
		})
);
function render() {
	steps.forEach((el, i) => el.setAttribute('aria-pressed', i === step));
	const [path, finding, next] = stages[step];
	$('path').textContent = path;
	$('finding').textContent = t(...finding);
	$('next').textContent = t(...next);

	document.documentElement.lang = t('zh-CN', 'en');
	document.title = t('cldex · AI 编程工作台', 'cldex · AI coding workspace');
	$('lang').textContent = t('English', '简体中文');
	$('guide').href =
		'https://github.com/caiqiyue/work-thread/blob/main/' + t('README.md', 'README.en.md');
	for (const [el, zh] of labels) el.innerHTML = t(zh, el.dataset.en);
	$('shot').src = $('full').href = t('zh-CN', 'en') + '-' + (light ? 'light' : 'dark') + '.png';
	$('shot').alt = t(
		'cldex 订单请求排查示例，点击查看原图',
		'Order review in cldex. Open full size'
	);
	$('theme').textContent = light
		? t('查看深色界面', 'Preview dark mode')
		: t('查看浅色界面', 'Preview light mode');
	$('theme').setAttribute('aria-pressed', light);
	for (const [key, index] of Object.entries({ os, hunk })) {
		document
			.querySelectorAll('[data-' + key + ']')
			.forEach((el) => el.setAttribute('aria-pressed', Number(el.dataset[key]) === index));
	}
	const [question, explanation, task] = questions[hunk];
	$('question').textContent = t(...question);
	$('explain').textContent = t(...explanation);
	$('task').hidden = !expanded;
	$('task').textContent = t(...task);
	$('draft').textContent = expanded
		? t('收起草稿 ↑', 'Hide draft ↑')
		: t('预览给开发 Agent 的修改要求 ↓', 'Preview a handoff ↓');
	$('draft').setAttribute('aria-expanded', expanded);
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
$('theme').onclick = () => {
	light = !light;
	render();
};
$('draft').onclick = () => {
	expanded = !expanded;
	render();
};
document.querySelectorAll('[data-hunk],[data-os]').forEach(
	(el) =>
		(el.onclick = () => {
			if ('hunk' in el.dataset) {
				hunk = Number(el.dataset.hunk);
				expanded = false;
			} else os = Number(el.dataset.os);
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
