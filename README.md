# cldex

**简体中文** · [English](README.en.md)　　[快速开始](#快速开始) · [Mac 与 Windows](#平台差异) · [交互演示](#试用产品页) · [使用文档](docs/index.md)

cldex 是给同时使用 Codex、Claude Code 等命令行代理的开发者做的桌面工作台。左侧按项目找会话，中间和 Agent 对话，右侧查文件与历史。项目可以在本机，也可以在 SSH 服务器上。

<p align="center">
  <a href="https://caiqiyue.github.io/work-thread/">
    <img src="https://raw.githubusercontent.com/caiqiyue/work-thread/main/site/pair.png" alt="打开 cldex 互动产品页" width="680">
  </a>
  <br>
  <a href="https://caiqiyue.github.io/work-thread/"><strong>打开互动产品页 ↗</strong></a>
  ·
  <a href="https://github.com/caiqiyue/work-thread/releases/latest">下载 macOS 和 Windows 版</a>
  ·
  <a href="docs/index.md">阅读使用文档</a>
</p>

GitHub 会将仓库首页显示为静态 README。上方图片和入口会带你前往可交互的 [GitHub Pages 产品页](https://caiqiyue.github.io/work-thread/)。

新配置默认简体中文，可在设置里切换 English。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/zh-CN-dark.png">
  <img alt="cldex 工作台实拍。左侧是项目与代理，中间排查订单超时，右侧是项目文件。" src="site/zh-CN-light.png">
</picture>

_实机截图使用演示数据。查看[深色界面](site/zh-CN-dark.png)或[浅色界面](site/zh-CN-light.png)。_

## 在 Diff 里问一句「这会不会重复下单？」

假设一个 PR 给所有 HTTP 请求加了两次重试。查询订单时这通常没问题，但如果订单已经写入数据库，只是响应超时呢？

1. **选中改动。** 打开「仓库协作 → 代码审核」，比较两个分支，或从 PR / MR 进入。选中调用重试函数的几行，问它如何处理创建订单的请求。
2. **核对依据。** 审核 Agent 在独立的只读进程中查看改动和项目规范。你可以追问测试覆盖了哪些情况，给这段改动标记「需要修改」。审核不会改写开发会话。
3. **交给开发 Agent。** 写下明确要求，例如「模拟订单已保存但响应超时，断言只生成一个订单」。点击交接后，这条要求才会进入开发队列。
4. **检查交付范围。** 在「提交与推送」勾选文件，检查 Agent 起草的提交说明。默认分别确认 Commit 和 Push。

审核需要支持强制只读的代理 CLI。所选代码与上下文会发送给配置的模型服务。重新比较后，旧解释可能过期。[了解审核边界与 GitHub / GitLab 配置](docs/repository.md)

## 不同项目，按各自的方式继续

| 要做的事              | 在 cldex 中                                                        |
| --------------------- | ------------------------------------------------------------------ |
| 接着昨天的 Codex 对话 | 打开项目历史，在新标签页恢复。浏览历史不会接管其他进程里的会话     |
| 在远程机器上调试      | 配置 SSH，选取远程目录，在服务器上运行已安装的代理和终端命令       |
| 同时处理两个分支      | 创建 Git 工作树，分别检查每个目录里的改动                          |
| 对照需求文档          | 可选启用飞书扩展，在文件侧栏查看授权的知识库、文档和 Markdown 文件 |

## 让新会话接上项目进度

在桌面端新建或编辑 Agent 时勾选「启用项目 Harness」。默认关闭。首次启用时，Agent 参考内置手册，在项目的 `.cldex/harness/` 下创建工作流程和 `session-handoff.md`。之后每个新会话都会先只读检查项目进度、阻塞和已知问题。等待期间暂停输入，失败时可以重试。

自动提示不会显示在聊天窗口中，但会发给所选模型，消耗模型额度，也可能保存在提供商的记录中。关闭开关会保留已生成的项目文件。提交代码前请检查这些文件。

## 给项目安装 Skill

在新建或编辑 Agent 时选择 Codex 或 Claude Code，指定 Git 工作目录。在「项目 Skill」粘贴可信的 HTTP、HTTPS 或 SSH Git 仓库地址，点击「检查格式」，按名称、说明和来源路径选择要安装的 Skill。检查只读取默认分支的文件，不执行仓库脚本。点击「安装」立即写入，取消表单不会撤销。重新开始会话后使用，点「查看已安装」可查看项目目录中的 Skill。

- [Codex](https://developers.openai.com/codex/skills/) 使用 `.agents/skills/<name>/SKILL.md`，需要 YAML 中的 `name` 和 `description`。cldex 会拦截依赖 Claude 专有行为的配置。
- [Claude Code](https://code.claude.com/docs/en/skills) 使用 `.claude/skills/<name>/SKILL.md`，缺少名称或描述时可用目录名和正文首行。两个提供商都需要非空正文。
- 同一工作目录下使用同一提供商的 Agent 共享这些文件。cldex 不安装全局 Skill，不覆盖同名文件。项目主机需能通过已有 Git 凭据读取源仓库，SSH 项目还需远端 Node.js 18+。不要在地址中粘贴令牌。
- 本地 Git 排除规则写入 `info/exclude`，不修改共享的 `.gitignore`。普通 `git add -A` 会跳过安装目录。强制添加、手动修改忽略规则或其他同步工具仍可能让内容离开本机。

## 关掉标签，回来继续跑任务

桌面端点「＋ → 新建终端 · Ghostty」直接进入当前项目的 Shell。cldex 通过 ghostty-web 内嵌 Ghostty 的终端解析核心，无需安装 Ghostty 桌面应用。Shell 插件由所用的 Shell 加载，Ghostty 桌面配置不会自动导入。

点「新建 tmux」直接在当前项目所在的本机或 SSH 主机创建会话。macOS 和 Linux 的 arm64、x64 版本随应用提供本地 tmux。Windows x64 安装版和便携版内置 MSYS2、Bash 和 tmux，无需另装 WSL。本地 tmux 窗格使用 Bash，普通终端仍使用你设置的 Shell。远程主机需要已有可用的 tmux。

在「＋ → tmux 会话」选择本机或设置中已配置的 SSH 主机，创建或连接会话。把鼠标移到标签上可以左右或上下分屏。使用 tmux 默认配置时，按 `Ctrl+B` 再按 `D` 可分离，点击标签上的重连按钮即可回来。

普通终端中手动输入的 `ssh` 不会自动纳入管理。默认情况下，关闭标签只断开连接，退出最后一个 Shell 或重启目标机器会结束会话。

## 快速开始

从 [Releases](https://github.com/caiqiyue/work-thread/releases/latest) 选择对应的安装包。Apple 芯片 Mac 使用 DMG，将 cldex 拖入「应用程序」。Windows x64 选择 Setup 安装版或 Portable 便携版。当前版本没有开发者身份签名或 Apple 公证，打开前请核对发布页上的 SHA-256。首次使用前，在项目所在主机上安装并登录 Codex 或 Claude Code。

### 从源码启动

准备 Git、Node.js 22 或更高版本（推荐仓库指定的 24）、npm、Python 3，以及至少一个已安装并登录的代理 CLI。先按下表准备原生编译工具，再在终端或 PowerShell 中运行以下命令。

```sh
git clone https://github.com/caiqiyue/work-thread.git
cd work-thread
npm ci
npm run dev
```

首次安装会下载 Electron 并编译原生依赖，需要能访问 npm 和 Electron 下载源。再次启动时，在仓库目录运行 `npm run dev` 即可。开发模式使用独立的数据目录。

## 平台差异

| 项目             | macOS                                             | Windows                                                                                               |
| ---------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 编译工具         | 运行 `xcode-select --install`                     | 安装 Visual Studio 2022 生成工具，勾选「使用 C++ 的桌面开发」。见 [Windows 指南](BUILDING_WINDOWS.md) |
| 开发版图标       | 首次启动生成带小老虎图标的 cldex.app，显示在 Dock | 直接使用 Electron 启动，窗口使用项目的 ICO 图标                                                       |
| 快捷键与菜单     | 常用 ⌘，应用菜单在屏幕顶部                        | 常用 Ctrl，默认使用系统标题栏                                                                         |
| 关闭最后一个窗口 | 应用留在 Dock，点击可重新打开。按 ⌘Q 退出         | 应用退出                                                                                              |

**语言和外观**　新配置默认简体中文。在「设置 → 常规 → 界面语言」切换 English。主题设置可调整面板配色，选择浅色、深色或跟随系统。重启保留选择。模型标识、命令、路径和用户内容保持原样。

## 试用产品页

[页面源码](site/)没有构建依赖。直接用浏览器打开 `site/index.html`，或在仓库根目录运行 `python3 -m http.server 8080 --bind 127.0.0.1 --directory site`，访问 [localhost:8080](http://localhost:8080/)。Windows 可将 `python3` 换为 `py`。示例不会连接你的 SSH 主机或执行命令。

## 飞书配置

1. 在文件栏点击「飞书文档 · 上传 / 下载」进入设置，启用飞书扩展。已识别本机官方 CLI 时可直接配置，否则点击安装。
2. 填写自己申请的应用 App ID 和 App Secret，执行连接测试。
3. 在飞书开放平台申请所需 API 权限，并让应用身份或已授权用户获得目标文档、知识库及节点的访问权限。
4. 在项目文件侧栏选择目标知识库位置上传，或点击文档旁的下载按钮保存为 Markdown。

凭据保存在本机安全存储中，不应写入仓库。SSH 项目上传时，所选 Markdown / TXT 文档通过现有 SSH 连接读取，由本机飞书 CLI 创建在线文档，传输结束后删除临时副本。Markdown 传输上限为 10 MB，下载保存到当前本地或服务器项目根目录，不覆盖同名文件。实际可访问的内容取决于飞书应用及用户授权。

## 常用开发命令

```bash
npm run dev
npm run lint
npm run lint:eslint
npm test -- <测试文件路径>
npm run build:main
npm run build:renderer
npm run build:cli
```

`build` 系列命令用于编译开发产物。安装包构建与发布单独执行，不会因为提交代码而自动打包。

## 数据与安全

- 代理进程继承运行软件的用户权限，执行前请确认项目和指令可信。
- 不要提交 API Key、App Secret、SSH 私钥、会话内容或个人配置。
- Web Desktop 和远程控制链接具有访问权限，请勿公开分享。
- 默认不连接原项目的遥测、排行榜或固定链接中继服务。这些在线服务未作为 cldex 服务部署。
- 旧版本地数据通过兼容读取和非覆盖迁移保留，新建配置和工具使用 cldex 标识。

## 项目文档

- [贡献指南](CONTRIBUTING.md)
- [Windows 构建指南](BUILDING_WINDOWS.md)
- [架构说明](ARCHITECTURE.md)
- [主题说明](THEMES.md)
- [安全策略](SECURITY.md)
- [功能文档](docs/index.md)

## 代码与反馈

- [GitHub 仓库](https://github.com/caiqiyue/work-thread)
- [问题反馈与功能建议](https://github.com/caiqiyue/work-thread/issues)

## 许可证

使用 [AGPL-3.0](LICENSE) 许可证。原始代码来源和必要的版权归属保留在 [来源说明](UPSTREAM.md) 及相应许可证文件中。
