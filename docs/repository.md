# 仓库协作与解释式代码审核

## 入口

选中已初始化 Git 的 Agent 项目，从左上角菜单进入「仓库协作」。也可以在命令面板搜索「Git 仓库协作」，使用可自定义快捷键，或运行 `cldex-cli open repository`。默认快捷键为 Ctrl+Alt+Shift+J，macOS 使用 Command+Option+Shift+J。

面板可以调整大小。关闭按钮或 Escape 隐藏面板，保留本次应用运行期间的审核聊天和交付准备。退出应用后，审核聊天和准备状态不会恢复。

## GitHub 和 GitLab 设置

支持本地仓库、SSH 仓库、GitHub 和自托管 GitLab。选择 Git remote、平台主机名和默认目标分支，填写需求、设计和开发规范，保存后测试连接。

非密钥设置写入仓库本地 Git 配置 `cldex.repository`，不会成为源文件。本版本提供登录指引和连接测试，需要在仓库所在机器预先安装并登录官方 CLI。本地仓库使用本机 CLI，SSH 仓库使用服务器 CLI。

```shell
gh auth login --hostname github.com
glab auth login --hostname gitlab.example.com
```

凭据的保存方式由官方 CLI 和操作系统决定，cldex 不收集令牌。连接测试验证平台登录和 API 访问，Git 推送仍使用该机器的 Git 凭据。

## 提交和推送

「提交与推送」列出改动文件。勾选文件后让 Agent 生成提交说明，也可以自行填写和修改。默认分别确认 Commit 和 Push。

- 只提交明确勾选的文件，已有其他暂存内容时拒绝提交。
- 提交核对 HEAD、分支和文件内容快照，内容变化后需要刷新重试。
- 推送核对 HEAD 和分支，不使用强制推送。
- Git hooks 仍按仓库现有配置运行。失败时需要检查本机或服务器的 Git、凭据和 hooks 配置。

可选自动交付需要先保存自动策略，再为下一次任务准备精确文件路径，每行一个。准备时这些文件必须没有已有改动，当前开发 Agent 不在执行任务。下一次成功结束的开发任务只处理这些路径。默认策略生成草稿后等待人工确认，自动策略才会提交并推送。

准备只生效一次，隐藏面板后仍有效，可以重新进入取消。Agent 成功退出不代表独立测试通过。启用自动策略前应明确测试要求。同一窗口不能为同一仓库在多个 Agent 上同时准备交付。多个应用窗口或外部 Git 进程仍可能并发操作，无法提供跨进程事务保证。

## 分支与合并请求

「分支与 Worktree」展示分支和工作树，复用已有切换分支和 Worktree 配置入口。创建工作树继续使用现有 `cldex-cli create-worktree` 流程。

「PR / MR」读取所选 remote 项目的前 100 个打开的合并请求，支持在源分支已推送后创建请求。创建前核对远端源分支提交，不会自动合并或发布审核评论。来自 fork 的 PR 如不能从所选 remote 获取提交，会报告失败，可以先自行获取提交。

## 解释式代码审核

在「代码审核」选择源分支和目标分支，或打开 PR/MR 的审核入口。左侧列出改动文件及新增、删除行数，中间显示红绿 Diff。每个改动块都有解释与审核按钮，也可选中代码提问。

右侧聊天自动接收所选改动、比较版本、需求、设计和规范，支持追问及标记待确认、已理解、需要修改，列宽可横向调整。解释覆盖需求正确性、边界条件、测试依据、冗余、复杂度、复用及对现有模块的影响。缺少需求或设计时显示提醒，回答需要人工判断。

审核使用项目 Agent 的独立进程，要求支持 CLI 强制只读。不会恢复开发线程，也不会自动修改代码。所选代码和上下文会发送给项目配置的模型服务。点击「交给开发 Agent 修改」才会把明确修改要求加入开发会话队列。

Diff 是固定提交版本的快照，使用共同祖先比较。外部分支更新后需重新点击比较或重新读取 PR/MR。重新比较发现版本或审核依据变化时，旧解释标为过期，不能继续追问或交给开发 Agent。单次 Diff 上限 4 MiB，二进制文件无法逐行审核。

## CLI

`cldex-cli repository request` 从标准输入读取 JSON，和界面共用仓库服务。每个请求包含 `cwd`，SSH 项目额外提供 `sshRemoteId`。

```json
{ "action": "inspect", "cwd": "/path/to/project" }
```

支持 `inspect`、`configure`、`test`、`working-diff`、`commit`、`push`、`compare`、`requests`、`request-diff`、`create-request`。提交需要 `paths`、`message`、`expectedHead`、`expectedSnapshot`，推送需要 `expectedHead`、`expectedBranch`。先读取 inspect 结果供核对。

`cldex-cli repository ui --agent <agent>` 复用已有审核命令的桌面往返通道，读取标准输入中的面板操作并返回 JSON，需要运行中的桌面应用。

```json
{ "verb": "compare", "base": "main", "head": "feature/example" }
```

```json
{ "verb": "explain", "path": "src/example.ts", "hunk": 0, "text": "解释这块改动的边界条件" }
```

其他 verb 包括 `state`、`tab`、`generate-message`、`prepare`、`disarm`、`ask`、`mark`、`send-fix`、`stop`。tab 使用 settings、branches、delivery、requests、review。prepare 和 generate-message 使用 paths 数组。ask 和 send-fix 使用 text。mark 的 status 使用 pending、understood、changes。state 可读取当前审核记录。

打开链接、切换分支和 Worktree 配置继续使用已有 CLI。写操作均需调用者明确请求，查看状态和比较分支不会触发 commit、push 或创建请求。
