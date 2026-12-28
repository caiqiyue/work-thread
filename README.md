# cldex

![cldex 图标](docs/assets/icon.png)

cldex 是一个 AI 编程代理桌面工作区。把本地项目、SSH 远程项目、代理会话、终端和文档放在同一个界面中管理，适合同时推进多个开发任务。

本项目处于二次开发阶段，当前以源码开发运行为主，暂不提供本次开发的安装包。

## 主要功能

- **代理与项目管理**。在多个项目中运行 Codex、Claude Code 等已安装的代理 CLI，管理标签页、任务队列和 Git 工作树。
- **SSH 远程项目**。通过 SSH 配置连接服务器，浏览远程目录并选择项目文件夹。
- **Codex 历史会话**。查看对应项目的已有会话，在新标签页中恢复历史，分页加载更早的对话并缓存会话列表。历史浏览不会自动接管其他进程中正在运行的代理。
- **文件与终端**。浏览项目文件、预览文档和代码、查看 Git 差异，并使用集成终端。
- **飞书扩展**。在设置中按需安装官方飞书 CLI，填写应用 App ID 和 App Secret 并测试连接。在文件侧栏浏览授权知识库和文档，上传本地文件或 SSH 项目中的 Markdown / TXT 文档，也可将飞书文档以 Markdown 下载到本地或 SSH 项目。传输结果通过统一弹出通知显示，可在通知中心回看。项目文档支持预览、编辑和保存。
- **界面设置**。支持简体中文和 English 切换，提供浅色、深色和跟随系统的外观。路径、模型标识及用户自定义内容保留原文。
- **自动化与协作**。提供 Auto Run、任务队列、群聊、跨代理协作和 Cue 工作流。
- **命令行与 Web Desktop**。提供 `cldex-cli` 命令行入口及浏览器界面。

## 仓库协作

仓库协作支持 GitHub/GitLab、本地及 SSH 仓库设置、分支与 Worktree 查看、Agent 提交草稿、确认提交和推送、PR/MR 创建，以及红绿 Diff 旁的独立只读解释式审核聊天。详细使用方式与自动交付边界见 [仓库协作指南](docs/repository.md)。

## 开发环境

- Node.js 22 或更高版本和 npm
- Git
- 至少一个已安装并完成认证的代理 CLI
- 使用 SSH 时，需要本机 SSH 客户端以及可用的服务器连接配置
- 原生依赖安装可能需要 Python 和平台编译工具，Windows 详见 [构建指南](BUILDING_WINDOWS.md)

```bash
git clone https://github.com/caiqiyue/work-thread.git
cd work-thread
npm ci
npm run dev
```

依赖安装会下载 Electron 并处理原生模块，需要能够访问相应的下载源。开发模式使用独立的应用数据目录。

## 飞书配置

1. 打开设置中的扩展面板，开启飞书扩展并安装 CLI。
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
